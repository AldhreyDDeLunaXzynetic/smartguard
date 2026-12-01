import { NextResponse } from "next/server";

import {
    enqueueCommandInBus,
    removeCommandFromBus,
    supersedeModeCommandsInBus,
} from "@/lib/command-bus";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export const runtime = "nodejs";

type SmartGuardCommand =
    | "TURN_ON"
    | "TURN_OFF"
    | "RESET_TRIP"
    | "SET_MODE_AUTO"
    | "SET_MODE_MAINTENANCE"
    | "SLEEP_CMD"
    | "WAKE_CMD"
    | "READ_SENSORS"
    | "TEST_BUZZER_ON"
    | "TEST_BUZZER_OFF"
    | "TEST_BUZZER_BEEP"
    | "TEST_LED_OFF"
    | "TEST_LED_RED"
    | "TEST_LED_GREEN"
    | "TEST_LED_YELLOW"
    | "TEST_LED_PWM"
    | "SET_LOG_INTERVAL";

type CommandBody = {
    deviceId?: unknown;
    command?: unknown;
    value?: unknown;
};

const ALLOWED_COMMANDS: SmartGuardCommand[] = [
    "TURN_ON",
    "TURN_OFF",
    "RESET_TRIP",
    "SET_MODE_AUTO",
    "SET_MODE_MAINTENANCE",
    "SLEEP_CMD",
    "WAKE_CMD",
    "READ_SENSORS",
    "TEST_BUZZER_ON",
    "TEST_BUZZER_OFF",
    "TEST_BUZZER_BEEP",
    "TEST_LED_OFF",
    "TEST_LED_RED",
    "TEST_LED_GREEN",
    "TEST_LED_YELLOW",
    "TEST_LED_PWM",
    "SET_LOG_INTERVAL",
];

const ONLINE_THRESHOLD_MS = 30_000;
const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX = 25;

const commandAttempts = new Map<
    string,
    {
        count: number;
        resetAt: number;
    }
>();

export async function POST(request: Request) {
    try {
        /* 1. AUTHENTICATE USER */
        const supabase = await createClient();
        const {
            data: { user },
            error: userError,
        } = await supabase.auth.getUser();

        if (userError || !user) {
            return NextResponse.json(
                { error: "You must be signed in." },
                { status: 401 },
            );
        }

        /* 2. SAME-ORIGIN CHECK */
        const fetchSite = request.headers.get("sec-fetch-site");
        if (
            fetchSite &&
            fetchSite !== "same-origin" &&
            fetchSite !== "same-site"
        ) {
            return NextResponse.json(
                { error: "Invalid request origin." },
                { status: 403 },
            );
        }

        /* 3. REQUEST BODY */
        let body: CommandBody;
        try {
            body = (await request.json()) as CommandBody;
        } catch {
            return NextResponse.json(
                { error: "Invalid command request." },
                { status: 400 },
            );
        }

        if (
            typeof body.deviceId !== "string" ||
            typeof body.command !== "string"
        ) {
            return NextResponse.json(
                { error: "Device and command are required." },
                { status: 400 },
            );
        }

        const deviceId = body.deviceId.trim();
        const command = body.command.trim().toUpperCase() as SmartGuardCommand;

        if (!deviceId) {
            return NextResponse.json(
                { error: "Invalid SmartGuard device." },
                { status: 400 },
            );
        }

        if (!ALLOWED_COMMANDS.includes(command)) {
            return NextResponse.json(
                { error: "Invalid SmartGuard command." },
                { status: 400 },
            );
        }

        /* Validate optional value for parameterized commands */
        let commandValue: string | null = null;
        if (command === "TEST_LED_PWM") {
            const rawVal = Number(body.value);
            if (!Number.isFinite(rawVal) || rawVal < 0 || rawVal > 100) {
                return NextResponse.json(
                    { error: "LED PWM brightness must be between 0 and 100." },
                    { status: 400 },
                );
            }
            commandValue = String(Math.round(rawVal));
        } else if (command === "SET_LOG_INTERVAL") {
            const rawSec = Number(body.value);
            if (!Number.isFinite(rawSec) || rawSec < 180 || rawSec > 300) {
                return NextResponse.json(
                    { error: "Log interval must be between 180 and 300 seconds (3 to 5 minutes)." },
                    { status: 400 },
                );
            }
            commandValue = String(Math.round(rawSec));
        } else if (
            typeof body.value === "string" ||
            typeof body.value === "number" ||
            typeof body.value === "boolean"
        ) {
            commandValue = String(body.value).slice(0, 64);
        }

        /* 4. RATE LIMIT */
        const rateKey = `${user.id}:${deviceId}`;
        if (!consumeRateLimit(rateKey)) {
            return NextResponse.json(
                {
                    error: "Too many command requests. Wait a moment and try again.",
                },
                { status: 429 },
            );
        }

        /* 5. ADMIN CLIENT */
        const admin = createAdminClient();

        /* 6 & 7 & 10. PARALLEL OWNER + DEVICE + EXISTING PENDING LOOKUP (1 RTT!) */
        type DeviceSnapshotRow = {
            id: string;
            device_code: string;
            relay_on: boolean;
            remote_on_allowed: boolean;
            safety_state: string;
            trip_reason: string | null;
            last_seen: string | null;
            operating_mode?: string;
            is_sleeping?: boolean;
            buzzer_on?: boolean;
            led_state?: string;
        };

        const [assignRes, extDevRes, pendingRes] = await Promise.all([
            admin
                .from("user_devices")
                .select("access_role")
                .eq("user_id", user.id)
                .eq("device_id", deviceId)
                .maybeSingle(),
            admin
                .from("devices")
                .select(
                    `
                    id,
                    device_code,
                    relay_on,
                    remote_on_allowed,
                    safety_state,
                    trip_reason,
                    last_seen,
                    operating_mode,
                    is_sleeping,
                    buzzer_on,
                    led_state
                    `,
                )
                .eq("id", deviceId)
                .maybeSingle(),
            admin
                .from("commands")
                .select("id, command, status")
                .eq("device_id", deviceId)
                .eq("status", "PENDING")
                .limit(20),
        ]);

        if (assignRes.error) {
            console.error("Command ownership lookup failed:", assignRes.error);
            return NextResponse.json(
                { error: "SmartGuard could not verify device ownership." },
                { status: 500 },
            );
        }

        if (!assignRes.data || assignRes.data.access_role !== "owner") {
            return NextResponse.json(
                { error: "Only the device owner can issue remote commands." },
                { status: 403 },
            );
        }

        let device: DeviceSnapshotRow | null = null;
        if (extDevRes.error) {
            const legacyDev = await admin
                .from("devices")
                .select(
                    `
                    id,
                    device_code,
                    relay_on,
                    remote_on_allowed,
                    safety_state,
                    trip_reason,
                    last_seen
                    `,
                )
                .eq("id", deviceId)
                .maybeSingle();

            if (legacyDev.error) {
                console.error("Command device lookup failed:", legacyDev.error);
                return NextResponse.json(
                    { error: "SmartGuard could not load the target device." },
                    { status: 500 },
                );
            }
            device = legacyDev.data;
        } else {
            device = extDevRes.data;
        }

        if (!device) {
            return NextResponse.json(
                { error: "SmartGuard device not found." },
                { status: 404 },
            );
        }

        if (pendingRes.error) {
            console.error("Pending command lookup failed:", pendingRes.error);
            return NextResponse.json(
                { error: "SmartGuard could not check existing command requests." },
                { status: 500 },
            );
        }

        const pendingRows = pendingRes.data ?? [];

        const safetyState = (device.safety_state ?? "UNKNOWN")
            .toString()
            .trim()
            .toUpperCase();
        const operatingMode = (device.operating_mode ?? "AUTO")
            .toString()
            .trim()
            .toUpperCase();
        const isSleeping = Boolean(device.is_sleeping) || operatingMode === "SLEEP";
        const currentLed = (device.led_state ?? "GREEN")
            .toString()
            .trim()
            .toUpperCase();
        const online = isFresh(device.last_seen);

        /* 7B. STATE-AWARE REDUNDANT COMMAND GUARDS (synchronized with hardware state) */
        if (command === "TURN_ON" && device.relay_on) {
            return NextResponse.json(
                { error: "Relay is already ON." },
                { status: 409 },
            );
        }
        if (command === "TURN_OFF" && !device.relay_on) {
            return NextResponse.json(
                { error: "Relay is already OFF." },
                { status: 409 },
            );
        }
        if (command === "SLEEP_CMD" && isSleeping) {
            return NextResponse.json(
                { error: "Controller is already in SLEEP mode." },
                { status: 409 },
            );
        }
        if (command === "WAKE_CMD" && !isSleeping) {
            return NextResponse.json(
                { error: "Controller is already awake." },
                { status: 409 },
            );
        }
        if (command === "SET_MODE_AUTO" && operatingMode === "AUTO" && !isSleeping) {
            return NextResponse.json(
                { error: "Controller is already in AUTO mode." },
                { status: 409 },
            );
        }
        if (
            command === "SET_MODE_MAINTENANCE" &&
            operatingMode === "MAINTENANCE" &&
            !isSleeping
        ) {
            return NextResponse.json(
                { error: "Controller is already in MAINTENANCE mode." },
                { status: 409 },
            );
        }
        if (command === "TEST_BUZZER_ON" && Boolean(device.buzzer_on)) {
            return NextResponse.json(
                { error: "Buzzer is already ON." },
                { status: 409 },
            );
        }
        if (command === "TEST_BUZZER_OFF" && !Boolean(device.buzzer_on)) {
            return NextResponse.json(
                { error: "Buzzer is already OFF." },
                { status: 409 },
            );
        }
        const ledCmdTarget: Partial<Record<SmartGuardCommand, string>> = {
            TEST_LED_RED: "RED",
            TEST_LED_YELLOW: "YELLOW",
            TEST_LED_GREEN: "GREEN",
            TEST_LED_OFF: "OFF",
        };
        if (ledCmdTarget[command] && currentLed === ledCmdTarget[command]) {
            return NextResponse.json(
                { error: `Status LED is already ${currentLed}.` },
                { status: 409 },
            );
        }

        /* 8. TURN ON SAFETY POLICY (relaxed only when explicitly in MAINTENANCE test mode) */
        if (command === "TURN_ON" && operatingMode !== "MAINTENANCE") {
            if (!device.remote_on_allowed) {
                return NextResponse.json(
                    {
                        error: "Remote TURN ON is disabled for this SmartGuard device.",
                    },
                    { status: 409 },
                );
            }

            if (!online) {
                return NextResponse.json(
                    {
                        error: "TURN ON is unavailable because SmartGuard cannot verify that the device is online.",
                    },
                    { status: 409 },
                );
            }

            if (safetyState !== "NORMAL") {
                return NextResponse.json(
                    {
                        error: `TURN ON requires NORMAL safety state. Current state: ${safetyState}.`,
                    },
                    { status: 409 },
                );
            }
        }

        /* 9. RESET TRIP POLICY */
        if (command === "RESET_TRIP") {
            if (!online && operatingMode !== "MAINTENANCE") {
                return NextResponse.json(
                    {
                        error: "The SmartGuard device must be online before requesting a trip reset.",
                    },
                    { status: 409 },
                );
            }

            if (
                safetyState !== "TRIPPED" &&
                safetyState !== "FAULT" &&
                operatingMode !== "MAINTENANCE"
            ) {
                return NextResponse.json(
                    {
                        error: "Reset Trip is only available while the device reports TRIPPED or FAULT.",
                    },
                    { status: 409 },
                );
            }
        }

        /* 10. CHECK DUPLICATE & EXPIRE CONTRADICTORY PENDING MODE COMMANDS */
        if (pendingRows.some((p) => p.command === command)) {
            return NextResponse.json(
                {
                    error: `${commandLabel(command)} already has a pending request for this device.`,
                },
                { status: 409 },
            );
        }

        const MODE_GROUP: SmartGuardCommand[] = [
            "SET_MODE_AUTO",
            "SET_MODE_MAINTENANCE",
            "SLEEP_CMD",
            "WAKE_CMD",
        ];
        const hasConflictingMode =
            MODE_GROUP.includes(command) &&
            pendingRows.some(
                (p) =>
                    MODE_GROUP.includes(p.command as SmartGuardCommand) &&
                    p.command !== command,
            );

        if (hasConflictingMode) {
            supersedeModeCommandsInBus(deviceId, command, MODE_GROUP);
        }

        /* 11. CREATE PENDING COMMAND (expire conflicting mode commands in parallel if needed) */
        const createPromise = admin
            .from("commands")
            .insert({
                user_id: user.id,
                requested_by: user.id,
                device_id: deviceId,
                command,
                value: commandValue,
                status: "PENDING",
                rejection_reason: null,
                executed_at: null,
            })
            .select("*")
            .single();

        const [{ data: created, error: createError }] = await Promise.all([
            createPromise,
            hasConflictingMode
                ? admin
                      .from("commands")
                      .update({
                          status: "EXPIRED",
                          hardware_message: `Superseded by ${command}`,
                          updated_at: new Date().toISOString(),
                      })
                      .eq("device_id", deviceId)
                      .eq("status", "PENDING")
                      .in("command", MODE_GROUP)
                      .neq("command", command)
                : Promise.resolve({ error: null }),
        ]);

        if (createError) {
            console.error("Command creation failed:", createError);

            const isCheckConstraint =
                createError.code === "23514" ||
                String(createError.message).includes("check constraint");

            return NextResponse.json(
                {
                    error: isCheckConstraint
                        ? "Database migration required: run supabase/modes-and-sleep-v3.sql in Supabase SQL Editor to enable operating mode, sleep, and actuator test commands."
                        : createError.message ||
                          "SmartGuard could not queue this command.",
                    code: createError.code ?? null,
                },
                { status: 500 },
            );
        }

        // Wake any connected ESP-01 long-poll socket in < 1 ms!
        if (created?.id) {
            enqueueCommandInBus(deviceId, {
                id: String(created.id),
                type: command,
                value: commandValue,
            });
        }

        return NextResponse.json(
            {
                success: true,
                message: `${commandLabel(command)} queued and awaiting hardware acknowledgement.`,
                command: created,
            },
            { status: 201 },
        );
    } catch (error) {
        console.error("Unexpected SmartGuard command error:", error);
        return NextResponse.json(
            {
                error:
                    error instanceof Error
                        ? error.message
                        : "Something went wrong while creating the SmartGuard command.",
            },
            { status: 500 },
        );
    }
}

export async function DELETE(request: Request) {
    try {
        const supabase = await createClient();
        const {
            data: { user },
            error: userError,
        } = await supabase.auth.getUser();

        if (userError || !user) {
            return NextResponse.json(
                { error: "You must be signed in." },
                { status: 401 },
            );
        }

        const fetchSite = request.headers.get("sec-fetch-site");
        if (
            fetchSite &&
            fetchSite !== "same-origin" &&
            fetchSite !== "same-site"
        ) {
            return NextResponse.json(
                { error: "Cross-site command request blocked." },
                { status: 403 },
            );
        }

        const url = new URL(request.url);
        let deviceId = url.searchParams.get("deviceId")?.trim() ?? "";
        let commandId = url.searchParams.get("commandId")?.trim() ?? "";

        if (!deviceId) {
            try {
                const body = (await request.json()) as {
                    deviceId?: unknown;
                    commandId?: unknown;
                };
                if (typeof body.deviceId === "string") {
                    deviceId = body.deviceId.trim();
                }
                if (typeof body.commandId === "string") {
                    commandId = body.commandId.trim();
                }
            } catch {
                // Allow query-param-only DELETE calls
            }
        }

        if (!deviceId) {
            return NextResponse.json(
                { error: "deviceId is required." },
                { status: 400 },
            );
        }

        const admin = createAdminClient();

        const { data: assignment, error: assignmentError } = await admin
            .from("user_devices")
            .select("access_role")
            .eq("user_id", user.id)
            .eq("device_id", deviceId)
            .maybeSingle();

        if (assignmentError) {
            console.error("Delete command access check failed:", assignmentError);
            return NextResponse.json(
                { error: "Unable to verify device permissions." },
                { status: 500 },
            );
        }

        if (!assignment || assignment.access_role !== "owner") {
            return NextResponse.json(
                { error: "Only a device Owner can delete pending commands." },
                { status: 403 },
            );
        }

        let query = admin
            .from("commands")
            .delete()
            .eq("device_id", deviceId)
            .eq("status", "PENDING");

        if (commandId) {
            query = query.eq("id", commandId);
        }

        const { data: deletedRows, error: deleteError } = await query.select("id");

        if (deleteError) {
            console.error("Delete pending command failed:", deleteError);
            return NextResponse.json(
                { error: "Failed to delete pending command(s)." },
                { status: 500 },
            );
        }

        const deletedCount = Array.isArray(deletedRows) ? deletedRows.length : 0;
        removeCommandFromBus(deviceId, commandId || undefined);

        return NextResponse.json({
            success: true,
            deletedCount,
            message: commandId
                ? deletedCount > 0
                    ? "Pending command deleted."
                    : "Pending command was already processed or removed."
                : deletedCount > 0
                    ? `Deleted ${deletedCount} pending command(s).`
                    : "No pending commands to clear.",
        });
    } catch (error) {
        console.error("Unexpected delete pending command error:", error);
        return NextResponse.json(
            {
                error:
                    error instanceof Error
                        ? error.message
                        : "Something went wrong while deleting pending commands.",
            },
            { status: 500 },
        );
    }
}

function isFresh(value: string | null) {
    if (!value) return false;
    const timestamp = new Date(value).getTime();
    if (!Number.isFinite(timestamp)) return false;
    return Date.now() - timestamp <= ONLINE_THRESHOLD_MS;
}

function consumeRateLimit(key: string) {
    const now = Date.now();
    const existing = commandAttempts.get(key);

    if (!existing || existing.resetAt <= now) {
        commandAttempts.set(key, {
            count: 1,
            resetAt: now + RATE_LIMIT_WINDOW_MS,
        });
        return true;
    }

    if (existing.count >= RATE_LIMIT_MAX) {
        return false;
    }

    commandAttempts.set(key, {
        ...existing,
        count: existing.count + 1,
    });
    return true;
}

function commandLabel(command: string) {
    const map: Record<string, string> = {
        TURN_ON: "Turn On Relay",
        TURN_OFF: "Turn Off Relay",
        RESET_TRIP: "Reset Protection Trip",
        SET_MODE_AUTO: "Switch to AUTO Mode",
        SET_MODE_MAINTENANCE: "Switch to MAINTENANCE Mode",
        SLEEP_CMD: "Enter Power-Down Sleep",
        WAKE_CMD: "Wake Microcontroller (Interrupt)",
        READ_SENSORS: "On-Demand Sensor Check",
        TEST_BUZZER_ON: "Buzzer ON Test",
        TEST_BUZZER_OFF: "Buzzer OFF Test",
        TEST_BUZZER_BEEP: "Buzzer 3x Beep Test",
        TEST_LED_OFF: "Status LED OFF",
        TEST_LED_RED: "Status LED Red Test",
        TEST_LED_GREEN: "Status LED Green Test",
        TEST_LED_YELLOW: "Status LED Yellow Test",
        TEST_LED_PWM: "Status LED PWM Brightness",
        SET_LOG_INTERVAL: "Set Data Log Interval",
    };
    return map[command] ?? command;
}

import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";

import { enqueueCommandInBus, removeCommandFromBus } from "@/lib/command-bus";
import { authenticateDeviceRequest, patchCachedDevice } from "@/lib/device-auth";
import { publishLiveDevicePatch } from "@/lib/live-telemetry-store";
import {
    cacheDeviceAuthSnapshot,
    closeOpenSleepLogOffline,
    isConnectivityError,
    saveSleepLogOffline,
    syncOfflineDatabaseToSupabase,
} from "@/lib/offline-db";

export const runtime = "nodejs";

type RouteContext = {
    params: Promise<{
        deviceCode: string;
    }>;
};

type AckBody = {
    commandId?: unknown;
    status?: unknown;
    relayOn?: unknown;
    buzzerOn?: unknown;
    ledState?: unknown;
    ledBrightness?: unknown;
    sensorsPowered?: unknown;
    operatingMode?: unknown;
    isSleeping?: unknown;
    logIntervalS?: unknown;
    safetyState?: unknown;
    tripReason?: unknown;
    message?: unknown;
    sensorSnapshot?: unknown;
};

type AckStatus = "ACKNOWLEDGED" | "REJECTED";

export async function POST(request: Request, context: RouteContext) {
    try {
        const { deviceCode } = await context.params;
        const auth = await authenticateDeviceRequest(request, deviceCode);

        if (!auth) {
            return NextResponse.json(
                { error: "Unauthorized device." },
                { status: 401 },
            );
        }

        const { admin, device, offline } = auth;

        let body: AckBody;
        try {
            body = (await request.json()) as AckBody;
        } catch {
            return NextResponse.json(
                { error: "Invalid acknowledgement payload." },
                { status: 400 },
            );
        }

        if (
            typeof body.commandId !== "string" ||
            typeof body.status !== "string"
        ) {
            return NextResponse.json(
                { error: "commandId and status are required." },
                { status: 400 },
            );
        }

        const commandId = body.commandId.trim();
        const status = body.status.trim().toUpperCase() as AckStatus;

        if (
            !commandId ||
            (status !== "ACKNOWLEDGED" && status !== "REJECTED")
        ) {
            return NextResponse.json(
                { error: "Invalid hardware acknowledgement." },
                { status: 400 },
            );
        }

        if (body.relayOn !== undefined && typeof body.relayOn !== "boolean") {
            return NextResponse.json(
                { error: "relayOn must be a boolean." },
                { status: 400 },
            );
        }

        if (body.buzzerOn !== undefined && typeof body.buzzerOn !== "boolean") {
            return NextResponse.json(
                { error: "buzzerOn must be a boolean." },
                { status: 400 },
            );
        }

        if (body.isSleeping !== undefined && typeof body.isSleeping !== "boolean") {
            return NextResponse.json(
                { error: "isSleeping must be a boolean." },
                { status: 400 },
            );
        }

        if (
            body.sensorsPowered !== undefined &&
            typeof body.sensorsPowered !== "boolean"
        ) {
            return NextResponse.json(
                { error: "sensorsPowered must be a boolean." },
                { status: 400 },
            );
        }

        const safetyState =
            typeof body.safetyState === "string"
                ? body.safetyState.trim().toUpperCase()
                : undefined;

        const operatingModeRaw =
            typeof body.operatingMode === "string"
                ? body.operatingMode.trim().toUpperCase()
                : undefined;

        const operatingMode =
            operatingModeRaw === "AUTO" ||
            operatingModeRaw === "MAINTENANCE" ||
            operatingModeRaw === "SLEEP"
                ? operatingModeRaw
                : undefined;

        const ledState =
            typeof body.ledState === "string"
                ? body.ledState.trim().toUpperCase().slice(0, 24)
                : undefined;

        const ledBrightness =
            typeof body.ledBrightness === "number" &&
            Number.isFinite(body.ledBrightness)
                ? Math.max(0, Math.min(100, Math.round(body.ledBrightness)))
                : undefined;

        const logIntervalS =
            typeof body.logIntervalS === "number" &&
            Number.isFinite(body.logIntervalS)
                ? Math.max(180, Math.min(300, Math.round(body.logIntervalS)))
                : undefined;

        const tripReason =
            body.tripReason === null
                ? null
                : typeof body.tripReason === "string"
                    ? body.tripReason.trim().slice(0, 500)
                    : undefined;

        const hardwareMessage =
            typeof body.message === "string"
                ? body.message.trim().slice(0, 500)
                : null;

        let sensorSnapshot: Record<string, unknown> | null = null;
        if (body.sensorSnapshot && typeof body.sensorSnapshot === "object") {
            const rawSnap = { ...(body.sensorSnapshot as Record<string, unknown>) };
            const snapVoltage =
                typeof rawSnap.voltage_v === "number" && Number.isFinite(rawSnap.voltage_v)
                    ? rawSnap.voltage_v
                    : null;
            if (snapVoltage !== null && snapVoltage < 0) {
                rawSnap.voltage_v = null;
                rawSnap.voltage_connected = false;
            } else if (snapVoltage !== null) {
                if (body.relayOn === false && snapVoltage < 150) {
                    rawSnap.voltage_v = 0;
                }
                rawSnap.voltage_connected = true;
            }
            const effectiveSnapV =
                typeof rawSnap.voltage_v === "number" ? rawSnap.voltage_v : snapVoltage;
            const snapCurrent =
                typeof rawSnap.current_a === "number" && Number.isFinite(rawSnap.current_a)
                    ? rawSnap.current_a
                    : null;
            if (snapCurrent !== null && snapCurrent < 0) {
                rawSnap.current_a = null;
                rawSnap.current_connected = false;
            } else if (snapCurrent !== null) {
                if (
                    body.relayOn === false ||
                    (effectiveSnapV !== null && effectiveSnapV >= 0 && effectiveSnapV < 35) ||
                    ((effectiveSnapV === null || effectiveSnapV < 0) && snapCurrent < 0.25)
                ) {
                    rawSnap.current_a = 0;
                }
                rawSnap.current_connected = true;
            }
            const snapPower =
                typeof rawSnap.power_w === "number" && Number.isFinite(rawSnap.power_w)
                    ? rawSnap.power_w
                    : null;
            if (
                (snapPower !== null && snapPower < 0) ||
                rawSnap.voltage_connected === false ||
                rawSnap.current_connected === false
            ) {
                rawSnap.power_w = null;
                rawSnap.power_connected = false;
            } else if (snapPower !== null) {
                if (
                    body.relayOn === false ||
                    (effectiveSnapV !== null &&
                        effectiveSnapV >= 0 &&
                        effectiveSnapV < 35 &&
                        rawSnap.current_a === 0)
                ) {
                    rawSnap.power_w = 0;
                }
                rawSnap.power_connected = true;
            }
            const snapTemp =
                typeof rawSnap.temp_c === "number" && Number.isFinite(rawSnap.temp_c)
                    ? rawSnap.temp_c
                    : null;
            if (snapTemp !== null && snapTemp <= -55) {
                rawSnap.temp_c = null;
                rawSnap.temp_connected = false;
            } else if (snapTemp !== null) {
                rawSnap.temp_connected = true;
            }
            sensorSnapshot = rawSnap;
        }

        const now = new Date().toISOString();

        const resolvedIsSleeping =
            typeof body.isSleeping === "boolean"
                ? body.isSleeping
                : operatingMode
                  ? operatingMode === "SLEEP"
                  : undefined;
        const modeChanged =
            Boolean(operatingMode) && operatingMode !== device.operating_mode;
        const sleepStateChanged =
            typeof resolvedIsSleeping === "boolean" &&
            resolvedIsSleeping !== Boolean(device.is_sleeping);

        const clearTripReasonOnAck =
            status === "ACKNOWLEDGED" &&
            body.tripReason === undefined &&
            safetyState !== "TRIPPED" &&
            safetyState !== "FAULT";

        // Update local snapshot asynchronously (don't block ESP-01 HTTP ACK reply)
        void cacheDeviceAuthSnapshot({
            id: device.id,
            device_code: device.device_code,
            name: device.name,
            relay_on:
                typeof body.relayOn === "boolean" ? body.relayOn : undefined,
            buzzer_on:
                typeof body.buzzerOn === "boolean" ? body.buzzerOn : undefined,
            led_state: ledState,
            led_brightness: ledBrightness,
            sensors_powered:
                typeof body.sensorsPowered === "boolean"
                    ? body.sensorsPowered
                    : undefined,
            operating_mode: operatingMode,
            mode_changed_at: modeChanged ? now : undefined,
            is_sleeping: resolvedIsSleeping,
            sleep_state_changed_at: sleepStateChanged ? now : undefined,
            log_interval_s: logIntervalS,
            safety_state: safetyState,
            trip_reason: clearTripReasonOnAck ? null : tripReason,
            last_seen: now,
        }).catch(() => undefined);

        if (offline || !admin) {
            return NextResponse.json(
                {
                    success: true,
                    storedOffline: true,
                    commandId,
                    status,
                    executedAt: now,
                },
                { status: 202 },
            );
        }

        const rejectionReason =
            status === "REJECTED"
                ? hardwareMessage ||
                  tripReason ||
                  "Rejected by the SmartGuard hardware controller."
                : null;

        const ackPayload = {
            relayOn: typeof body.relayOn === "boolean" ? body.relayOn : null,
            buzzerOn: typeof body.buzzerOn === "boolean" ? body.buzzerOn : null,
            ledState: ledState ?? null,
            ledBrightness: ledBrightness ?? null,
            sensorsPowered:
                typeof body.sensorsPowered === "boolean"
                    ? body.sensorsPowered
                    : null,
            operatingMode: operatingMode ?? null,
            isSleeping:
                typeof body.isSleeping === "boolean" ? body.isSleeping : null,
            safetyState: safetyState ?? null,
            tripReason: tripReason === undefined ? null : tripReason,
            message: hardwareMessage,
            sensorSnapshot,
        };

        // Build device state patch from hardware-reported values
        const extendedDevicePatch: Record<string, unknown> = {
            last_seen: now,
            updated_at: now,
        };
        const legacyDevicePatch: Record<string, unknown> = {
            last_seen: now,
            updated_at: now,
        };

        if (typeof body.relayOn === "boolean") {
            extendedDevicePatch.relay_on = body.relayOn;
            legacyDevicePatch.relay_on = body.relayOn;
        }
        if (safetyState) {
            extendedDevicePatch.safety_state = safetyState;
            legacyDevicePatch.safety_state = safetyState;
        }
        if (body.tripReason !== undefined) {
            extendedDevicePatch.trip_reason = tripReason;
            legacyDevicePatch.trip_reason = tripReason;
        } else if (clearTripReasonOnAck) {
            extendedDevicePatch.trip_reason = null;
            legacyDevicePatch.trip_reason = null;
        }
        if (typeof body.buzzerOn === "boolean") {
            extendedDevicePatch.buzzer_on = body.buzzerOn;
        }
        if (ledState) {
            extendedDevicePatch.led_state = ledState;
        }
        if (ledBrightness !== undefined) {
            extendedDevicePatch.led_brightness = ledBrightness;
        }
        if (typeof body.sensorsPowered === "boolean") {
            extendedDevicePatch.sensors_powered = body.sensorsPowered;
        }
        if (operatingMode) {
            extendedDevicePatch.operating_mode = operatingMode;
            if (modeChanged) {
                extendedDevicePatch.mode_changed_at = now;
            }
        }
        if (typeof resolvedIsSleeping === "boolean") {
            extendedDevicePatch.is_sleeping = resolvedIsSleeping;
            if (sleepStateChanged) {
                extendedDevicePatch.sleep_state_changed_at = now;
            }
        }
        if (logIntervalS !== undefined) {
            extendedDevicePatch.log_interval_s = logIntervalS;
        }

        // Fast-path: execute command ACK + device update in ONE single parallel Supabase RTT
        // (eliminates redundant pre-SELECT RTT!)
        const [cmdUpdRes, devUpdRes] = await Promise.all([
            admin
                .from("commands")
                .update({
                    status,
                    rejection_reason: rejectionReason,
                    hardware_message: hardwareMessage,
                    ack_payload: ackPayload,
                    executed_at: now,
                    acknowledged_at: now,
                    updated_at: now,
                })
                .eq("id", commandId)
                .eq("device_id", device.id)
                .eq("status", "PENDING")
                .select("id, device_id, user_id, requested_by, command, value, status, executed_at")
                .maybeSingle(),
            admin
                .from("devices")
                .update(extendedDevicePatch)
                .eq("id", device.id),
        ]);

        let updatedCmd = cmdUpdRes.data as {
            id: string;
            device_id: string;
            user_id?: string | null;
            requested_by?: string | null;
            command: string;
            value?: string | null;
            status: string;
            executed_at: string | null;
        } | null;

        if (cmdUpdRes.error) {
            const { data: fbData, error: fallbackErr } = await admin
                .from("commands")
                .update({
                    status,
                    rejection_reason: rejectionReason,
                    executed_at: now,
                    acknowledged_at: now,
                })
                .eq("id", commandId)
                .eq("device_id", device.id)
                .eq("status", "PENDING")
                .select("id, device_id, user_id, requested_by, command, status, executed_at")
                .maybeSingle();

            if (fallbackErr) {
                console.error("Command acknowledgement update failed:", fallbackErr);
                return NextResponse.json(
                    { error: "SmartGuard could not save the hardware acknowledgement." },
                    { status: 500 },
                );
            }
            updatedCmd = fbData as typeof updatedCmd;
        }

        // Only if zero rows matched PENDING, inspect whether already processed or missing
        if (!updatedCmd) {
            const { data: existing, error: existErr } = await admin
                .from("commands")
                .select("id, status, executed_at")
                .eq("id", commandId)
                .eq("device_id", device.id)
                .maybeSingle();

            if (existErr) {
                console.error("Command acknowledgement lookup failed:", existErr);
                return NextResponse.json(
                    { error: "Unable to load this command." },
                    { status: 500 },
                );
            }

            if (!existing) {
                return NextResponse.json(
                    { error: "Command not found for this SmartGuard device." },
                    { status: 404 },
                );
            }

            const existingStatus = String(existing.status).trim().toUpperCase();
            if (existingStatus === "ACKNOWLEDGED" || existingStatus === "REJECTED") {
                removeCommandFromBus(device.id, commandId);
                return NextResponse.json({
                    success: true,
                    alreadyProcessed: true,
                    status: existingStatus,
                    executedAt: existing.executed_at ?? null,
                });
            }

            return NextResponse.json(
                {
                    error: `Command cannot be acknowledged from status ${existingStatus}.`,
                },
                { status: 409 },
            );
        }

        // Remove acknowledged command from RAM bus immediately
        removeCommandFromBus(device.id, commandId);

        if (
            devUpdRes.error &&
            (devUpdRes.error.code === "42703" ||
                String(devUpdRes.error.message).includes("column"))
        ) {
            await admin
                .from("devices")
                .update(legacyDevicePatch)
                .eq("id", device.id);
        }

        const cmdName = String(updatedCmd.command).toUpperCase();
        let resolvedLogIntervalS = logIntervalS;
        if (
            resolvedLogIntervalS === undefined &&
            status === "ACKNOWLEDGED" &&
            cmdName === "SET_LOG_INTERVAL" &&
            updatedCmd.value != null
        ) {
            const parsed = Number(updatedCmd.value);
            if (Number.isFinite(parsed) && parsed >= 180 && parsed <= 300) {
                resolvedLogIntervalS = Math.round(parsed);
                void admin
                    .from("devices")
                    .update({ log_interval_s: resolvedLogIntervalS })
                    .eq("id", device.id)
                    .then(() => undefined, () => undefined);
            }
        }

        // Sync in-memory auth cache immediately with the acknowledged state
        patchCachedDevice(device.id, {
            ...(typeof body.relayOn === "boolean" ? { relay_on: body.relayOn } : {}),
            ...(typeof body.buzzerOn === "boolean" ? { buzzer_on: body.buzzerOn } : {}),
            ...(ledState ? { led_state: ledState } : {}),
            ...(ledBrightness !== undefined ? { led_brightness: ledBrightness } : {}),
            ...(typeof body.sensorsPowered === "boolean"
                ? { sensors_powered: body.sensorsPowered }
                : {}),
            ...(operatingMode ? { operating_mode: operatingMode } : {}),
            ...(typeof body.isSleeping === "boolean" ? { is_sleeping: body.isSleeping } : {}),
            ...(resolvedLogIntervalS !== undefined
                ? { log_interval_s: resolvedLogIntervalS }
                : {}),
            ...(safetyState ? { safety_state: safetyState } : {}),
            ...(body.tripReason !== undefined
                ? { trip_reason: tripReason }
                : clearTripReasonOnAck
                  ? { trip_reason: null }
                  : {}),
            last_seen: now,
        });

        publishLiveDevicePatch(device.id, {
            ...(typeof body.relayOn === "boolean" ? { relay_on: body.relayOn } : {}),
            ...(typeof body.buzzerOn === "boolean" ? { buzzer_on: body.buzzerOn } : {}),
            ...(ledState ? { led_state: ledState } : {}),
            ...(ledBrightness !== undefined ? { led_brightness: ledBrightness } : {}),
            ...(typeof body.sensorsPowered === "boolean"
                ? { sensors_powered: body.sensorsPowered }
                : {}),
            ...(operatingMode ? { operating_mode: operatingMode } : {}),
            ...(modeChanged ? { mode_changed_at: now } : {}),
            ...(typeof resolvedIsSleeping === "boolean"
                ? { is_sleeping: resolvedIsSleeping }
                : {}),
            ...(sleepStateChanged ? { sleep_state_changed_at: now } : {}),
            ...(resolvedLogIntervalS !== undefined
                ? { log_interval_s: resolvedLogIntervalS }
                : {}),
            ...(safetyState ? { safety_state: safetyState } : {}),
            ...(body.tripReason !== undefined
                ? { trip_reason: tripReason }
                : clearTripReasonOnAck
                  ? { trip_reason: null }
                  : {}),
            last_seen: now,
            updated_at: now,
        });

        // Update sleep_logs and sync offline DB asynchronously so ESP-01 receives
        // HTTP 200 OK immediately (~200 ms total origin time!)
        void (async () => {
            if (resolvedLogIntervalS !== undefined) {
                await cacheDeviceAuthSnapshot({
                    id: device.id,
                    device_code: device.device_code,
                    log_interval_s: resolvedLogIntervalS,
                });
            }

            if (status === "ACKNOWLEDGED" && cmdName === "SLEEP_CMD") {
                const clientRecordId = `slp_${randomUUID()}`;
                try {
                    const { data: staleOpen } = await admin
                        .from("sleep_logs")
                        .select("id, started_at")
                        .eq("device_id", device.id)
                        .eq("status", "SLEEPING");

                    if (Array.isArray(staleOpen) && staleOpen.length > 0) {
                        const nowMs = new Date(now).getTime();
                        for (const row of staleOpen) {
                            const dur = Math.max(
                                1,
                                Math.round(
                                    (nowMs - new Date(row.started_at).getTime()) /
                                        1000,
                                ),
                            );
                            await admin
                                .from("sleep_logs")
                                .update({
                                    woke_at: now,
                                    duration_s: dur,
                                    wake_source: "HARDWARE",
                                    status: "COMPLETED",
                                })
                                .eq("id", row.id);
                        }
                    }
                    await closeOpenSleepLogOffline(
                        device.id,
                        now,
                        "HARDWARE",
                        true,
                    );

                    const { error: slpErr } = await admin
                        .from("sleep_logs")
                        .insert({
                            device_id: device.id,
                            started_at: now,
                            trigger_source: "WEB",
                            status: "SLEEPING",
                            sync_source: "ONLINE",
                            client_record_id: clientRecordId,
                        });

                    await saveSleepLogOffline({
                        client_record_id: clientRecordId,
                        device_id: device.id,
                        device_code: device.device_code,
                        started_at: now,
                        woke_at: null,
                        duration_s: null,
                        trigger_source: "WEB",
                        wake_source: null,
                        status: "SLEEPING",
                        sync_source: slpErr ? "OFFLINE_LOCAL" : "ONLINE",
                        synced: !slpErr,
                    });
                } catch (err) {
                    if (isConnectivityError(err)) {
                        await saveSleepLogOffline({
                            client_record_id: clientRecordId,
                            device_id: device.id,
                            device_code: device.device_code,
                            started_at: now,
                            woke_at: null,
                            duration_s: null,
                            trigger_source: "WEB",
                            wake_source: null,
                            status: "SLEEPING",
                            sync_source: "OFFLINE_LOCAL",
                            synced: false,
                        });
                    }
                }
            } else if (
                status === "ACKNOWLEDGED" &&
                (cmdName === "WAKE_CMD" ||
                    cmdName === "SET_MODE_AUTO" ||
                    cmdName === "SET_MODE_MAINTENANCE")
            ) {
                try {
                    const { data: openLogs } = await admin
                        .from("sleep_logs")
                        .select("id, started_at")
                        .eq("device_id", device.id)
                        .eq("status", "SLEEPING")
                        .order("started_at", { ascending: false });

                    if (Array.isArray(openLogs) && openLogs.length > 0) {
                        await admin
                            .from("devices")
                            .update({
                                is_sleeping: false,
                                sleep_state_changed_at: now,
                                updated_at: now,
                            })
                            .eq("id", device.id);

                        const nowMs = new Date(now).getTime();
                        for (const openLog of openLogs) {
                            const durationS = Math.max(
                                1,
                                Math.round(
                                    (nowMs -
                                        new Date(openLog.started_at).getTime()) /
                                        1000,
                                ),
                            );
                            await admin
                                .from("sleep_logs")
                                .update({
                                    woke_at: now,
                                    duration_s: durationS,
                                    wake_source: "WEB_INTERRUPT",
                                    status: "COMPLETED",
                                })
                                .eq("id", openLog.id);
                        }
                    }

                    await closeOpenSleepLogOffline(
                        device.id,
                        now,
                        "WEB_INTERRUPT",
                        true,
                    );
                } catch {
                    await closeOpenSleepLogOffline(
                        device.id,
                        now,
                        "WEB_INTERRUPT",
                        false,
                    );
                }
            } else if (
                status === "ACKNOWLEDGED" &&
                cmdName === "RESET_TRIP" &&
                body.relayOn === false
            ) {
                // Backward-compatible auto-ON if controller firmware has not been re-flashed yet
                try {
                    const { data: pendingTurnOn } = await admin
                        .from("commands")
                        .select("id")
                        .eq("device_id", device.id)
                        .eq("command", "TURN_ON")
                        .eq("status", "PENDING")
                        .limit(1);

                    if (!Array.isArray(pendingTurnOn) || pendingTurnOn.length === 0) {
                        const actorId =
                            updatedCmd.requested_by ?? updatedCmd.user_id ?? null;
                        if (actorId) {
                            const { data: createdOn } = await admin
                                .from("commands")
                                .insert({
                                    user_id: actorId,
                                    requested_by: actorId,
                                    device_id: device.id,
                                    command: "TURN_ON",
                                    value: null,
                                    status: "PENDING",
                                    rejection_reason: null,
                                    executed_at: null,
                                })
                                .select("id")
                                .single();

                            if (createdOn?.id) {
                                enqueueCommandInBus(device.id, {
                                    id: String(createdOn.id),
                                    type: "TURN_ON",
                                    value: null,
                                });
                            }
                        }
                    }
                } catch {
                    // Non-fatal; user can still tap Relay ON manually
                }
            }

            await syncOfflineDatabaseToSupabase();
        })().catch(() => undefined);

        // Return tiny 17-byte JSON with explicit Content-Length so ESP-01 skips chunked framing
        return new NextResponse('{"success":true}\n', {
            status: 200,
            headers: {
                "Content-Type": "application/json",
                "Content-Length": "17",
            },
        });
    } catch (error) {
        console.error("Unexpected hardware acknowledgement error:", error);
        return NextResponse.json(
            { error: "SmartGuard command acknowledgement service failed." },
            { status: 500 },
        );
    }
}

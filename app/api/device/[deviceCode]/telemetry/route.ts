import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";

import {
    peekPendingCommandFromBus,
    setPendingCommandFromDb,
} from "@/lib/command-bus";
import { authenticateDeviceRequest, patchCachedDevice } from "@/lib/device-auth";
import {
    cacheDeviceAuthSnapshot,
    isConnectivityError,
    saveAlertOffline,
    saveTelemetryOffline,
    syncOfflineDatabaseToSupabase,
} from "@/lib/offline-db";
import {
    evaluateRecommendations,
    type OperatingMode,
} from "@/lib/recommendations";

export const runtime = "nodejs";

type RouteContext = {
    params: Promise<{
        deviceCode: string;
    }>;
};

type RawTelemetrySample = {
    ts?: unknown;
    ageSeconds?: unknown;
    voltageV?: unknown;
    voltage_v?: unknown;
    currentA?: unknown;
    current_a?: unknown;
    tempC?: unknown;
    temp_c?: unknown;
    powerW?: unknown;
    power_w?: unknown;
    energyWh?: unknown;
    energy_wh?: unknown;
    relayOn?: unknown;
    relay_on?: unknown;
    buzzerOn?: unknown;
    buzzer_on?: unknown;
    ledState?: unknown;
    led_state?: unknown;
    ledBrightness?: unknown;
    led_brightness?: unknown;
    sensorsPowered?: unknown;
    sensors_powered?: unknown;
    operatingMode?: unknown;
    operating_mode?: unknown;
    safetyState?: unknown;
    safety_state?: unknown;
    tripReason?: unknown;
    trip_reason?: unknown;
    uptimeS?: unknown;
    uptime_s?: unknown;
    isScheduledLog?: unknown;
    is_scheduled_log?: unknown;
    syncSource?: unknown;
    sync_source?: unknown;
    clientRecordId?: unknown;
    client_record_id?: unknown;
};

type TelemetryRequestBody = RawTelemetrySample & {
    batch?: unknown;
};

function toFiniteNumberOrNull(v: unknown): number | null {
    if (typeof v === "number" && Number.isFinite(v)) return v;
    if (typeof v === "string" && v.trim() !== "") {
        const n = Number(v);
        return Number.isFinite(n) ? n : null;
    }
    return null;
}

function toBoolean(v: unknown, fallback: boolean): boolean {
    if (typeof v === "boolean") return v;
    if (v === 1 || v === "1" || v === "true") return true;
    if (v === 0 || v === "0" || v === "false") return false;
    return fallback;
}

function normalizeMode(v: unknown): OperatingMode {
    const s = typeof v === "string" ? v.trim().toUpperCase() : "";
    if (s === "MAINTENANCE" || s === "SLEEP" || s === "AUTO") return s;
    return "AUTO";
}

function normalizeSafety(v: unknown): "NORMAL" | "WARNING" | "TRIPPED" | "OFFLINE" {
    const s = typeof v === "string" ? v.trim().toUpperCase() : "";
    if (s === "WARNING" || s === "TRIPPED" || s === "OFFLINE") return s;
    return "NORMAL";
}

function resolveTimestamp(sample: RawTelemetrySample): string {
    if (typeof sample.ts === "string" && sample.ts.trim()) {
        const parsed = new Date(sample.ts);
        if (!Number.isNaN(parsed.getTime())) {
            return parsed.toISOString();
        }
    }
    const age = toFiniteNumberOrNull(sample.ageSeconds);
    if (age !== null && age >= 0 && age < 60 * 60 * 24 * 365) {
        return new Date(Date.now() - Math.round(age * 1000)).toISOString();
    }
    return new Date().toISOString();
}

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

        let body: TelemetryRequestBody;
        try {
            body = (await request.json()) as TelemetryRequestBody;
        } catch {
            return NextResponse.json(
                { error: "Invalid telemetry JSON payload." },
                { status: 400 },
            );
        }

        const rawSamples: RawTelemetrySample[] = Array.isArray(body.batch)
            ? (body.batch as RawTelemetrySample[]).slice(0, 100)
            : [body];

        if (rawSamples.length === 0) {
            return NextResponse.json(
                { error: "No telemetry samples provided." },
                { status: 400 },
            );
        }

        const { admin, device, offline } = auth;
        const ratedCurrentA = toFiniteNumberOrNull(device.rated_current) ?? 10;

        const normalizedRows = rawSamples.map((sample) => {
            const voltageV = toFiniteNumberOrNull(sample.voltageV ?? sample.voltage_v);
            const currentA = toFiniteNumberOrNull(sample.currentA ?? sample.current_a);
            const tempC = toFiniteNumberOrNull(sample.tempC ?? sample.temp_c);
            const explicitPower = toFiniteNumberOrNull(sample.powerW ?? sample.power_w);
            const powerW =
                explicitPower !== null
                    ? explicitPower
                    : voltageV !== null && currentA !== null
                        ? Number((voltageV * currentA).toFixed(2))
                        : null;
            const energyWh = toFiniteNumberOrNull(sample.energyWh ?? sample.energy_wh);
            const relayOn = toBoolean(sample.relayOn ?? sample.relay_on, device.relay_on);
            const buzzerOn = toBoolean(
                sample.buzzerOn ?? sample.buzzer_on,
                device.buzzer_on ?? false,
            );
            const ledState =
                typeof (sample.ledState ?? sample.led_state) === "string"
                    ? String(sample.ledState ?? sample.led_state)
                          .trim()
                          .toUpperCase()
                          .slice(0, 24)
                    : (device.led_state ?? "GREEN");
            const ledBrightness = Math.max(
                0,
                Math.min(
                    100,
                    Math.round(
                        toFiniteNumberOrNull(
                            sample.ledBrightness ?? sample.led_brightness,
                        ) ??
                            device.led_brightness ??
                            100,
                    ),
                ),
            );
            const operatingMode = normalizeMode(
                sample.operatingMode ?? sample.operating_mode ?? device.operating_mode,
            );
            const safetyState = normalizeSafety(
                sample.safetyState ?? sample.safety_state ?? "NORMAL",
            );
            const tripReason =
                typeof (sample.tripReason ?? sample.trip_reason) === "string"
                    ? String(sample.tripReason ?? sample.trip_reason).trim().slice(0, 300)
                    : null;
            const uptimeS = toFiniteNumberOrNull(sample.uptimeS ?? sample.uptime_s);
            const isScheduledLog = toBoolean(
                sample.isScheduledLog ?? sample.is_scheduled_log,
                false,
            );
            const syncSource =
                typeof (sample.syncSource ?? sample.sync_source) === "string"
                    ? String(sample.syncSource ?? sample.sync_source)
                          .trim()
                          .toUpperCase()
                          .slice(0, 32)
                    : Array.isArray(body.batch)
                        ? "ESP_LITTLEFS_SYNC"
                        : "ONLINE";
            const clientRecordId =
                typeof (sample.clientRecordId ?? sample.client_record_id) === "string" &&
                String(sample.clientRecordId ?? sample.client_record_id).trim()
                    ? String(sample.clientRecordId ?? sample.client_record_id).trim()
                    : `tel_${randomUUID()}`;
            const ts = resolveTimestamp(sample);
            const sensorsPowered = toBoolean(
                sample.sensorsPowered ?? sample.sensors_powered,
                operatingMode !== "SLEEP",
            );

            return {
                ts,
                voltage_v: voltageV,
                current_a: currentA,
                temp_c: tempC,
                power_w: powerW,
                energy_wh: energyWh,
                relay_on: relayOn,
                buzzer_on: buzzerOn,
                led_state: ledState,
                led_brightness: ledBrightness,
                sensors_powered: sensorsPowered,
                operating_mode: operatingMode,
                safety_state: safetyState,
                trip_reason: tripReason,
                uptime_s: uptimeS !== null ? Math.round(uptimeS) : null,
                is_scheduled_log: isScheduledLog,
                sync_source: syncSource,
                client_record_id: clientRecordId,
            };
        });

        const latest = normalizedRows[normalizedRows.length - 1];
        const sensorRows = normalizedRows.filter(
            (row) =>
                row.voltage_v !== null ||
                row.current_a !== null ||
                row.temp_c !== null ||
                row.power_w !== null,
        );
        const isModeOnlyHeartbeat = sensorRows.length === 0;
        const modeChanged =
            latest.operating_mode !== (device.operating_mode ?? "AUTO");
        const sleepChanged =
            (latest.operating_mode === "SLEEP") !== Boolean(device.is_sleeping);

        const evaluation = evaluateRecommendations({
            voltageV: latest.voltage_v,
            currentA: latest.current_a,
            powerW: latest.power_w,
            tempC: latest.temp_c,
            relayOn: latest.relay_on,
            ratedCurrentA,
            operatingMode: latest.operating_mode,
            isSleeping: latest.operating_mode === "SLEEP",
            safetyState: latest.safety_state,
        });

        // Keep latest device snapshot fresh in local offline DB asynchronously
        void cacheDeviceAuthSnapshot({
            id: device.id,
            device_code: device.device_code,
            name: device.name,
            relay_on: latest.relay_on,
            buzzer_on: latest.buzzer_on,
            led_state: latest.led_state,
            led_brightness: latest.led_brightness,
            sensors_powered: latest.sensors_powered,
            operating_mode: latest.operating_mode,
            mode_changed_at: modeChanged ? latest.ts : undefined,
            is_sleeping: latest.operating_mode === "SLEEP",
            sleep_state_changed_at: sleepChanged ? latest.ts : undefined,
            safety_state: latest.safety_state,
            trip_reason: latest.trip_reason,
            last_seen: latest.ts,
        }).catch(() => undefined);

        // OFFLINE PATH: save everything locally with synced = false
        if (offline || !admin) {
            for (const row of sensorRows) {
                await saveTelemetryOffline({
                    device_id: device.id,
                    device_code: device.device_code,
                    ts: row.ts,
                    voltage_v: row.voltage_v,
                    current_a: row.current_a,
                    temp_c: row.temp_c,
                    power_w: row.power_w,
                    energy_wh: row.energy_wh,
                    relay_on: row.relay_on,
                    buzzer_on: row.buzzer_on,
                    led_state: row.led_state,
                    operating_mode: row.operating_mode,
                    safety_state: row.safety_state,
                    uptime_s: row.uptime_s,
                    is_scheduled_log: row.is_scheduled_log,
                    sync_source: "OFFLINE_LOCAL",
                    client_record_id: row.client_record_id,
                    synced: false,
                });
            }

            if (!isModeOnlyHeartbeat && latest.operating_mode === "AUTO") {
                for (const candidate of evaluation.alertCandidates) {
                    await saveAlertOffline({
                        device_id: device.id,
                        ts: latest.ts,
                        severity: candidate.severity,
                        alert_type: candidate.alert_type,
                        message: candidate.message,
                        synced: false,
                    });
                }
            }

            return NextResponse.json(
                {
                    success: true,
                    storedOffline: true,
                    ingested: sensorRows.length,
                    modeUpdated: isModeOnlyHeartbeat,
                    recommendations: evaluation.recommendations,
                },
                { status: 202 },
            );
        }

        // ONLINE PATH: parallelize telemetry insert + device update + pending command check
        // so ESP-01 gets a compact HTTP 200 OK (~40-100 B) in ONE single Supabase RTT!
        try {
            const nowIso = new Date().toISOString();
            const deviceUpdatePayload: Record<string, unknown> = {
                last_seen: nowIso,
                relay_on: latest.relay_on,
                buzzer_on: latest.buzzer_on,
                led_state: latest.led_state,
                led_brightness: latest.led_brightness,
                sensors_powered: latest.sensors_powered,
                operating_mode: latest.operating_mode,
                is_sleeping: latest.operating_mode === "SLEEP",
                safety_state: latest.safety_state,
                trip_reason: latest.trip_reason,
                updated_at: nowIso,
            };
            if (modeChanged) {
                deviceUpdatePayload.mode_changed_at = nowIso;
            }
            if (sleepChanged) {
                deviceUpdatePayload.sleep_state_changed_at = nowIso;
            }

            const insertTelemetryPromise =
                sensorRows.length > 0
                    ? admin.from("telemetry").insert(
                          sensorRows.map((row) => ({
                              device_id: device.id,
                              ts: row.ts,
                              voltage_v: row.voltage_v,
                              current_a: row.current_a,
                              temp_c: row.temp_c,
                              power_w: row.power_w,
                              energy_wh: row.energy_wh,
                              relay_on: row.relay_on,
                              buzzer_on: row.buzzer_on,
                              led_state: row.led_state,
                              operating_mode: row.operating_mode,
                              safety_state: row.safety_state,
                              uptime_s: row.uptime_s,
                              is_scheduled_log: row.is_scheduled_log,
                              sync_source: row.sync_source,
                              client_record_id: row.client_record_id,
                          })),
                      )
                    : Promise.resolve({ error: null });

            const updateDevicePromise = admin
                .from("devices")
                .update(deviceUpdatePayload)
                .eq("id", device.id);

            // Piggyback oldest PENDING command right on the telemetry HTTP 200 reply!
            const pendingCmdPromise = admin
                .from("commands")
                .select("id, command, value, delivered_at, delivery_count")
                .eq("device_id", device.id)
                .eq("status", "PENDING")
                .order("created_at", { ascending: true })
                .limit(1)
                .maybeSingle();

            const [insRes, devExtended, pendingRes] = await Promise.all([
                insertTelemetryPromise,
                updateDevicePromise,
                pendingCmdPromise,
            ]);

            let insertError = insRes.error;
            if (insertError && isConnectivityError(insertError)) {
                throw insertError;
            }
            if (
                sensorRows.length > 0 &&
                insertError &&
                (insertError.code === "42703" ||
                    String(insertError.message).includes("column"))
            ) {
                const legacyInsert = sensorRows.map((row) => ({
                    device_id: device.id,
                    ts: row.ts,
                    voltage_v: row.voltage_v,
                    current_a: row.current_a,
                    temp_c: row.temp_c,
                    power_w: row.power_w,
                    energy_wh: row.energy_wh,
                    relay_on: row.relay_on,
                    safety_state: row.safety_state,
                    uptime_s: row.uptime_s,
                }));
                const legacyRes = await admin.from("telemetry").insert(legacyInsert);
                insertError = legacyRes.error;
            }
            if (insertError && insertError.code !== "23505") {
                throw insertError;
            }

            if (
                devExtended.error &&
                (devExtended.error.code === "42703" ||
                    String(devExtended.error.message).includes("column"))
            ) {
                await admin
                    .from("devices")
                    .update({
                        last_seen: nowIso,
                        relay_on: latest.relay_on,
                        safety_state: latest.safety_state,
                        trip_reason: latest.trip_reason,
                        updated_at: nowIso,
                    })
                    .eq("id", device.id);
            }

            // Keep in-memory auth cache synced with live hardware state
            patchCachedDevice(device.id, {
                relay_on: latest.relay_on,
                buzzer_on: latest.buzzer_on,
                led_state: latest.led_state,
                led_brightness: latest.led_brightness,
                sensors_powered: latest.sensors_powered,
                operating_mode: latest.operating_mode,
                is_sleeping: latest.operating_mode === "SLEEP",
                safety_state: latest.safety_state,
                trip_reason: latest.trip_reason,
                last_seen: nowIso,
            });

            const pendingCmd =
                !pendingRes.error && pendingRes.data
                    ? (pendingRes.data as {
                          id: string;
                          command: string;
                          value?: string | null;
                          delivered_at?: string | null;
                          delivery_count?: number | null;
                      })
                    : null;

            const busPeek = peekPendingCommandFromBus(device.id);
            const resolvedCmd = pendingCmd
                ? {
                      id: pendingCmd.id,
                      type: pendingCmd.command,
                      value: pendingCmd.value ?? null,
                  }
                : busPeek.command;

            if (pendingCmd) {
                setPendingCommandFromDb(device.id, {
                    id: pendingCmd.id,
                    type: pendingCmd.command,
                    value: pendingCmd.value ?? null,
                });
            } else if (!busPeek.command) {
                setPendingCommandFromDb(device.id, null);
            }

            // Non-blocking background housekeeping (orphan sleep close, alerts, delivery count, local DB)
            void (async () => {
                if (resolvedCmd) {
                    const deliveryCount =
                        pendingCmd && typeof pendingCmd.delivery_count === "number"
                            ? pendingCmd.delivery_count + 1
                            : 1;
                    await admin
                        .from("commands")
                        .update({
                            delivered_at: pendingCmd?.delivered_at ?? nowIso,
                            delivery_count: deliveryCount,
                            updated_at: nowIso,
                        })
                        .eq("id", resolvedCmd.id)
                        .eq("status", "PENDING");
                }

                if (latest.operating_mode !== "SLEEP") {
                    const { data: openSleepRows } = await admin
                        .from("sleep_logs")
                        .select("id, started_at")
                        .eq("device_id", device.id)
                        .eq("status", "SLEEPING");

                    if (Array.isArray(openSleepRows) && openSleepRows.length > 0) {
                        const nowMs = new Date(nowIso).getTime();
                        for (const row of openSleepRows) {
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
                                    woke_at: nowIso,
                                    duration_s: dur,
                                    wake_source: "HARDWARE",
                                    status: "COMPLETED",
                                })
                                .eq("id", row.id);
                        }
                    }
                }

                if (
                    !isModeOnlyHeartbeat &&
                    latest.operating_mode === "AUTO" &&
                    evaluation.alertCandidates.length > 0
                ) {
                    const oneMinAgo = new Date(Date.now() - 60_000).toISOString();
                    const { data: recentAlerts } = await admin
                        .from("alerts")
                        .select("alert_type")
                        .eq("device_id", device.id)
                        .gte("ts", oneMinAgo);

                    const recentTypes = new Set(
                        (recentAlerts ?? []).map((a) => String(a.alert_type)),
                    );

                    const toInsert = evaluation.alertCandidates
                        .filter((c) => !recentTypes.has(c.alert_type))
                        .map((c) => ({
                            device_id: device.id,
                            ts: latest.ts,
                            severity: c.severity,
                            alert_type: c.alert_type,
                            message: c.message,
                        }));

                    if (toInsert.length > 0) {
                        await admin.from("alerts").insert(toInsert);
                    }
                }

                for (const row of sensorRows) {
                    await saveTelemetryOffline({
                        device_id: device.id,
                        device_code: device.device_code,
                        ts: row.ts,
                        voltage_v: row.voltage_v,
                        current_a: row.current_a,
                        temp_c: row.temp_c,
                        power_w: row.power_w,
                        energy_wh: row.energy_wh,
                        relay_on: row.relay_on,
                        buzzer_on: row.buzzer_on,
                        led_state: row.led_state,
                        operating_mode: row.operating_mode,
                        safety_state: row.safety_state,
                        uptime_s: row.uptime_s,
                        is_scheduled_log: row.is_scheduled_log,
                        sync_source: row.sync_source,
                        client_record_id: row.client_record_id,
                        synced: true,
                    });
                }
                await syncOfflineDatabaseToSupabase();
            })().catch(() => undefined);

            // Compact ~30-100 B response (eliminates ~1,200 B of unused prose over 9600 baud!)
            const compactBody = resolvedCmd
                ? {
                      success: true,
                      command: resolvedCmd,
                  }
                : { success: true, command: null };

            const compactText = JSON.stringify(compactBody) + "\n";

            return new NextResponse(compactText, {
                status: 200,
                headers: {
                    "Content-Type": "application/json",
                    "Content-Length": String(Buffer.byteLength(compactText)),
                },
            });
        } catch (dbErr) {
            if (isConnectivityError(dbErr)) {
                for (const row of sensorRows) {
                    await saveTelemetryOffline({
                        device_id: device.id,
                        device_code: device.device_code,
                        ts: row.ts,
                        voltage_v: row.voltage_v,
                        current_a: row.current_a,
                        temp_c: row.temp_c,
                        power_w: row.power_w,
                        energy_wh: row.energy_wh,
                        relay_on: row.relay_on,
                        buzzer_on: row.buzzer_on,
                        led_state: row.led_state,
                        operating_mode: row.operating_mode,
                        safety_state: row.safety_state,
                        uptime_s: row.uptime_s,
                        is_scheduled_log: row.is_scheduled_log,
                        sync_source: "OFFLINE_LOCAL",
                        client_record_id: row.client_record_id,
                        synced: false,
                    });
                }

                return NextResponse.json(
                    {
                        success: true,
                        storedOffline: true,
                        ingested: sensorRows.length,
                        modeUpdated: isModeOnlyHeartbeat,
                        message:
                            "Online database unreachable; saved to local offline database for automatic sync.",
                    },
                    { status: 202 },
                );
            }

            console.error("Device telemetry ingest error:", dbErr);
            return NextResponse.json(
                { error: "Failed to ingest device telemetry." },
                { status: 500 },
            );
        }
    } catch (error) {
        console.error("Unexpected device telemetry error:", error);
        return NextResponse.json(
            { error: "SmartGuard telemetry service failed." },
            { status: 500 },
        );
    }
}

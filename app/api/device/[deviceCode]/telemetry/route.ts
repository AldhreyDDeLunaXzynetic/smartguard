import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";

import {
    peekPendingCommandFromBus,
    setPendingCommandFromDb,
} from "@/lib/command-bus";
import { authenticateDeviceRequest, patchCachedDevice } from "@/lib/device-auth";
import {
    getLiveDeviceSnapshot,
    publishLiveTelemetry,
    type LiveDeviceStatePatch,
    type LiveTelemetryPoint,
} from "@/lib/live-telemetry-store";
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
            const hasSensorFields =
                sample.voltageV !== undefined ||
                sample.voltage_v !== undefined ||
                sample.currentA !== undefined ||
                sample.current_a !== undefined ||
                sample.tempC !== undefined ||
                sample.temp_c !== undefined ||
                sample.powerW !== undefined ||
                sample.power_w !== undefined;
            const relayOn = toBoolean(sample.relayOn ?? sample.relay_on, device.relay_on);
            const safetyState = normalizeSafety(
                sample.safetyState ?? sample.safety_state ?? "NORMAL",
            );
            const rawVoltageV = toFiniteNumberOrNull(sample.voltageV ?? sample.voltage_v);
            const rawCurrentA = toFiniteNumberOrNull(sample.currentA ?? sample.current_a);
            const rawTempC = toFiniteNumberOrNull(sample.tempC ?? sample.temp_c);
            const nonNegativeVoltageV =
                rawVoltageV !== null && rawVoltageV < 0 ? null : rawVoltageV;
            const nonNegativeCurrentA =
                rawCurrentA !== null && rawCurrentA < 0 ? null : rawCurrentA;

            // Preserve the exact pre-cutoff fault readings on the initial TRIPPED-cause snapshot
            const isTripCauseSample =
                safetyState === "TRIPPED" &&
                !relayOn &&
                ((nonNegativeVoltageV !== null && nonNegativeVoltageV >= 35) ||
                    (nonNegativeCurrentA !== null && nonNegativeCurrentA >= 0.05) ||
                    (rawTempC !== null && rawTempC >= 35));

            // Negative AC channel sentinels (-1) indicate disconnected/unpowered sensor hardware.
            // When the relay is OFF / tripped, output voltage is cut (< 150 V residual is ghost voltage -> 0 V).
            const voltageV =
                nonNegativeVoltageV !== null &&
                !relayOn &&
                !isTripCauseSample &&
                nonNegativeVoltageV < 150
                    ? 0
                    : nonNegativeVoltageV;
            // With relay OFF (non-cause) or 0 V AC mains (< 35 V), real load current cannot flow — clamp spikes to 0.
            const currentA =
                nonNegativeCurrentA !== null &&
                !isTripCauseSample &&
                (!relayOn ||
                    (voltageV !== null && voltageV < 35) ||
                    (voltageV === null && nonNegativeCurrentA < 0.25))
                    ? 0
                    : nonNegativeCurrentA;
            // DS18B20 returns -127 C (DEVICE_DISCONNECTED_C) when unplugged/unresponsive.
            const tempC = rawTempC !== null && rawTempC <= -55 ? null : rawTempC;
            const rawPower = toFiniteNumberOrNull(sample.powerW ?? sample.power_w);
            const explicitPower = rawPower !== null && rawPower < 0 ? null : rawPower;
            const powerW =
                voltageV === null || currentA === null
                    ? null
                    : !isTripCauseSample && (!relayOn || (voltageV < 35 && currentA === 0))
                        ? 0
                        : explicitPower !== null
                            ? explicitPower
                            : Number((voltageV * currentA).toFixed(2));
            const energyWh = toFiniteNumberOrNull(sample.energyWh ?? sample.energy_wh);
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
                hasSensorFields,
            };
        });

        const latest = normalizedRows[normalizedRows.length - 1];
        const sensorRows = normalizedRows.filter(
            (row) =>
                row.hasSensorFields ||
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
        const shouldAdvanceLastSeen =
            latest.operating_mode !== "SLEEP" ||
            latest.is_scheduled_log ||
            sleepChanged;
        const resolvedLastSeen = shouldAdvanceLastSeen
            ? latest.ts
            : (device.last_seen ?? latest.ts);

        const hasLatestCauseValues =
            latest.safety_state === "TRIPPED" &&
            !latest.relay_on &&
            ((latest.voltage_v !== null && latest.voltage_v >= 35) ||
                (latest.current_a !== null && latest.current_a >= 0.05) ||
                (latest.temp_c !== null && latest.temp_c >= 35));

        const evaluation = evaluateRecommendations({
            voltageV: latest.voltage_v,
            currentA: latest.current_a,
            powerW: latest.power_w,
            tempC: latest.temp_c,
            relayOn: hasLatestCauseValues ? true : latest.relay_on,
            ratedCurrentA,
            operatingMode: latest.operating_mode,
            isSleeping: latest.operating_mode === "SLEEP",
            safetyState: latest.safety_state,
        });

        const newlyTripped =
            latest.safety_state === "TRIPPED" &&
            String(device.safety_state ?? "").toUpperCase() !== "TRIPPED";

        const priorLiveCauseRow = (() => {
            if (latest.safety_state !== "TRIPPED" || hasLatestCauseValues) return null;
            const snap = getLiveDeviceSnapshot(device.id);
            const rows = snap?.telemetryRows ?? [];
            for (let i = rows.length - 1; i >= 0; i--) {
                const r = rows[i];
                if (
                    (r.voltage_v !== null && r.voltage_v >= 35) ||
                    (r.current_a !== null && r.current_a >= 0.05)
                ) {
                    return r;
                }
            }
            return null;
        })();

        const causeSummary = (() => {
            const src = hasLatestCauseValues ? latest : priorLiveCauseRow;
            if (!src) return null;
            const parts: string[] = [];
            if (src.voltage_v !== null) parts.push(`${src.voltage_v.toFixed(1)} V`);
            if (src.current_a !== null) parts.push(`${src.current_a.toFixed(3)} A`);
            if (src.power_w !== null) parts.push(`${src.power_w.toFixed(1)} W`);
            if (src.temp_c !== null) parts.push(`${src.temp_c.toFixed(1)} °C`);
            return parts.length > 0 ? parts.join(" · ") : null;
        })();

        const resolvedTripReason =
            latest.safety_state === "TRIPPED"
                ? latest.trip_reason ||
                  evaluation.alertCandidates.find((c) => c.severity === "CRITICAL")
                      ?.message ||
                  (causeSummary
                      ? `Protection trip triggered at ${causeSummary}.`
                      : null) ||
                  device.trip_reason ||
                  "Automatic protection trip triggered (relay disconnected)."
                : (latest.trip_reason ?? null);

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
            trip_reason: resolvedTripReason,
            last_seen: resolvedLastSeen,
        }).catch(() => undefined);

        // OFFLINE PATH: display live immediately + save locally with synced = false
        if (offline || !admin) {
            const offlineLiveRows: LiveTelemetryPoint[] = sensorRows.map((row) => ({
                id: row.client_record_id,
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
                led_brightness: row.led_brightness,
                sensors_powered: row.sensors_powered,
                operating_mode: row.operating_mode,
                safety_state: row.safety_state,
                trip_reason: resolvedTripReason,
                uptime_s: row.uptime_s,
                is_scheduled_log: row.is_scheduled_log,
                sync_source: "OFFLINE_LOCAL",
                client_record_id: row.client_record_id,
            }));
            publishLiveTelemetry(device.id, offlineLiveRows, {
                operating_mode: latest.operating_mode,
                ...(modeChanged ? { mode_changed_at: latest.ts } : {}),
                is_sleeping: latest.operating_mode === "SLEEP",
                ...(sleepChanged ? { sleep_state_changed_at: latest.ts } : {}),
                relay_on: latest.relay_on,
                buzzer_on: latest.buzzer_on,
                led_state: latest.led_state,
                led_brightness: latest.led_brightness,
                sensors_powered: latest.sensors_powered,
                safety_state: latest.safety_state,
                trip_reason: resolvedTripReason,
                last_seen: resolvedLastSeen,
            });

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

        // ONLINE PATH (DISPLAY-FIRST WRITE-BEHIND):
        // 1. Push incoming values to live memory/SSE store IMMEDIATELY (< 1 ms) so the
        //    Dashboard & 30s health monitor update with zero database lag.
        // 2. Reply HTTP 200 OK to ESP-01 immediately from RAM command bus (~2 ms total).
        // 3. Persist to Supabase Postgres asynchronously in the background!
        const nowIso = new Date().toISOString();
        const onlineLastSeen = shouldAdvanceLastSeen
            ? nowIso
            : (device.last_seen ?? nowIso);
        const deviceUpdatePayload: Record<string, unknown> = {
            last_seen: onlineLastSeen,
            relay_on: latest.relay_on,
            buzzer_on: latest.buzzer_on,
            led_state: latest.led_state,
            led_brightness: latest.led_brightness,
            sensors_powered: latest.sensors_powered,
            operating_mode: latest.operating_mode,
            is_sleeping: latest.operating_mode === "SLEEP",
            safety_state: latest.safety_state,
            trip_reason: resolvedTripReason,
            updated_at: nowIso,
        };
        if (modeChanged) {
            deviceUpdatePayload.mode_changed_at = nowIso;
        }
        if (sleepChanged) {
            deviceUpdatePayload.sleep_state_changed_at = nowIso;
        }

        const liveRows: LiveTelemetryPoint[] = sensorRows.map((row) => ({
            id: row.client_record_id,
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
            led_brightness: row.led_brightness,
            sensors_powered: row.sensors_powered,
            operating_mode: row.operating_mode,
            safety_state: row.safety_state,
            trip_reason: resolvedTripReason,
            uptime_s: row.uptime_s,
            is_scheduled_log: row.is_scheduled_log,
            sync_source: row.sync_source,
            client_record_id: row.client_record_id,
        }));

        const liveDevicePatch: LiveDeviceStatePatch = {
            relay_on: latest.relay_on,
            buzzer_on: latest.buzzer_on,
            led_state: latest.led_state,
            led_brightness: latest.led_brightness,
            sensors_powered: latest.sensors_powered,
            operating_mode: latest.operating_mode,
            ...(modeChanged ? { mode_changed_at: nowIso } : {}),
            is_sleeping: latest.operating_mode === "SLEEP",
            ...(sleepChanged ? { sleep_state_changed_at: nowIso } : {}),
            safety_state: latest.safety_state,
            trip_reason: resolvedTripReason,
            last_seen: onlineLastSeen,
            updated_at: nowIso,
        };

        // Display immediately on connected Dashboards & keep auth cache synced
        publishLiveTelemetry(device.id, liveRows, liveDevicePatch);
        patchCachedDevice(device.id, {
            relay_on: latest.relay_on,
            buzzer_on: latest.buzzer_on,
            led_state: latest.led_state,
            led_brightness: latest.led_brightness,
            sensors_powered: latest.sensors_powered,
            operating_mode: latest.operating_mode,
            is_sleeping: latest.operating_mode === "SLEEP",
            safety_state: latest.safety_state,
            trip_reason: resolvedTripReason,
            last_seen: onlineLastSeen,
        });

        const busPeek = peekPendingCommandFromBus(device.id);
        const resolvedCmd = busPeek.command;

        // Background write-behind persistence to Supabase Postgres & local failover DB
        void (async () => {
            try {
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

                const pendingCmdPromise = !busPeek.fresh
                    ? admin
                          .from("commands")
                          .select("id, command, value, delivered_at, delivery_count")
                          .eq("device_id", device.id)
                          .eq("status", "PENDING")
                          .order("created_at", { ascending: true })
                          .limit(1)
                          .maybeSingle()
                    : Promise.resolve({ error: null, data: null });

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
                            last_seen: onlineLastSeen,
                            relay_on: latest.relay_on,
                            safety_state: latest.safety_state,
                            trip_reason: resolvedTripReason,
                            updated_at: nowIso,
                        })
                        .eq("id", device.id);
                }

                if (!busPeek.fresh && !pendingRes.error) {
                    const dbCmd = pendingRes.data as {
                        id: string;
                        command: string;
                        value?: string | null;
                        delivered_at?: string | null;
                        delivery_count?: number | null;
                    } | null;
                    if (dbCmd) {
                        setPendingCommandFromDb(device.id, {
                            id: dbCmd.id,
                            type: dbCmd.command,
                            value: dbCmd.value ?? null,
                        });
                    } else if (!busPeek.command) {
                        setPendingCommandFromDb(device.id, null);
                    }
                }

                if (resolvedCmd) {
                    await admin
                        .from("commands")
                        .update({
                            delivered_at: nowIso,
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
                    (latest.operating_mode === "AUTO" || newlyTripped)
                ) {
                    const candidateAlerts = [...evaluation.alertCandidates];
                    if (
                        newlyTripped &&
                        !candidateAlerts.some((c) => c.severity === "CRITICAL")
                    ) {
                        candidateAlerts.push({
                            severity: "CRITICAL",
                            alert_type: "SAFETY_TRIP",
                            message:
                                resolvedTripReason ??
                                "Automatic protection trip triggered (relay disconnected).",
                        });
                    }
                    if (candidateAlerts.length > 0) {
                        const oneMinAgo = new Date(Date.now() - 60_000).toISOString();
                        const { data: recentAlerts } = await admin
                            .from("alerts")
                            .select("alert_type")
                            .eq("device_id", device.id)
                            .gte("ts", oneMinAgo);

                        const recentTypes = new Set(
                            (recentAlerts ?? []).map((a) => String(a.alert_type)),
                        );

                        const toInsert = candidateAlerts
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
            } catch (dbErr) {
                console.error(
                    "Background telemetry Supabase write failed; queuing offline:",
                    dbErr,
                );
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
                    }).catch(() => undefined);
                }
            }
        })();

        // Compact ~30-100 B response returned IMMEDIATELY (~2 ms) without waiting on Supabase!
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
    } catch (error) {
        console.error("Unexpected device telemetry error:", error);
        return NextResponse.json(
            { error: "SmartGuard telemetry service failed." },
            { status: 500 },
        );
    }
}

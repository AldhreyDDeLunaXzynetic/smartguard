export const ACTIVE_NO_READING_WINDOW_MS = 30_000;
export const SLEEP_NO_READING_WINDOW_MS = 240_000;

export type SensorTelemetryLike = {
    ts: string;
    voltage_v?: number | string | null;
    voltage?: number | string | null;
    current_a?: number | string | null;
    current?: number | string | null;
    power_w?: number | string | null;
    power?: number | string | null;
    temp_c?: number | string | null;
    temperature_c?: number | string | null;
    temperature?: number | string | null;
    operating_mode?: string | null;
    safety_state?: string | null;
    is_scheduled_log?: boolean | null;
    [key: string]: unknown;
};

export type SensorSnapshotLike = {
    ts?: string | null;
    voltage_v?: number | null;
    current_a?: number | null;
    power_w?: number | null;
    temp_c?: number | null;
    voltage_connected?: boolean;
    current_connected?: boolean;
    power_connected?: boolean;
    temp_connected?: boolean;
};

export type SensorMetricHealth = {
    value: number | null;
    noResponse: boolean;
};

export type DeviceSensorHealthResult = {
    dbTimedOut: boolean;
    voltage: SensorMetricHealth;
    current: SensorMetricHealth;
    power: SensorMetricHealth;
    temperature: SensorMetricHealth;
};

export function toFiniteNumOrNull(value: unknown): number | null {
    if (typeof value === "number" && Number.isFinite(value)) {
        return value;
    }
    if (typeof value === "string" && value.trim() !== "") {
        const parsed = Number(value);
        if (Number.isFinite(parsed)) {
            return parsed;
        }
    }
    return null;
}

function isTripCauseTelemetryRow(row: SensorTelemetryLike | null): boolean {
    if (!row || row.relay_on !== false) return false;
    if (String(row.safety_state ?? "").trim().toUpperCase() !== "TRIPPED") {
        return false;
    }
    const rawV =
        toFiniteNumOrNull(row.voltage_v) ?? toFiniteNumOrNull(row.voltage);
    return rawV !== null && rawV >= 150;
}

export function normalizeVoltageReading(row: SensorTelemetryLike | null): number | null {
    if (!row) return null;
    for (const key of ["voltage_v", "voltage"]) {
        const num = toFiniteNumOrNull(row[key]);
        if (num !== null) {
            if (num < 0) return null;
            // Relay OFF / tripped cuts the output line; < 150 V residual is ghost voltage, not live mains.
            if (row.relay_on === false && num < 150) {
                return 0;
            }
            return num;
        }
    }
    return null;
}

export function normalizeCurrentReading(row: SensorTelemetryLike | null): number | null {
    if (!row) return null;
    const rowVoltage = normalizeVoltageReading(row);
    const keepTripCause = isTripCauseTelemetryRow(row);
    for (const key of ["current_a", "current"]) {
        const num = toFiniteNumOrNull(row[key]);
        if (num !== null) {
            if (num < 0) return null;
            if (row.relay_on === false && !keepTripCause) {
                return 0;
            }
            // With 0 V AC mains (< 35 V), real load current cannot flow — clamp floating/Hall spikes to 0.
            if (rowVoltage !== null && rowVoltage < 35) {
                return 0;
            }
            if (rowVoltage === null && num < 0.25) {
                return 0;
            }
            return num;
        }
    }
    return null;
}

export function normalizePowerReading(row: SensorTelemetryLike | null): number | null {
    if (!row) return null;
    const rowVoltage = normalizeVoltageReading(row);
    const rowCurrent = normalizeCurrentReading(row);
    const keepTripCause = isTripCauseTelemetryRow(row);
    for (const key of ["power_w", "power"]) {
        const num = toFiniteNumOrNull(row[key]);
        if (num !== null) {
            if (num < 0) return null;
            if (row.relay_on === false && !keepTripCause) {
                return 0;
            }
            if (rowVoltage !== null && rowVoltage < 35 && (rowCurrent === null || rowCurrent === 0)) {
                return 0;
            }
            return num;
        }
    }
    return null;
}

export function normalizeTempReading(row: SensorTelemetryLike | null): number | null {
    if (!row) return null;
    for (const key of ["temp_c", "temperature_c", "temperature"]) {
        const num = toFiniteNumOrNull(row[key]);
        if (num !== null) {
            return num <= -55 ? null : num;
        }
    }
    return null;
}

function evaluateSingleMetric({
    rowsNewestFirst,
    nowMs,
    mountedAtMs,
    isSleeping,
    dbTimedOut,
    snapshotVal,
    snapshotDisconnected,
    useSnapshot,
    extract,
    requirePositiveInActive,
    preferPositiveFallback = requirePositiveInActive,
}: {
    rowsNewestFirst: Array<{ tsMs: number; row: SensorTelemetryLike }>;
    nowMs: number;
    mountedAtMs: number;
    isSleeping: boolean;
    dbTimedOut: boolean;
    snapshotVal: number | null;
    snapshotDisconnected: boolean;
    useSnapshot: boolean;
    extract: (row: SensorTelemetryLike | null) => number | null;
    requirePositiveInActive: boolean;
    preferPositiveFallback?: boolean;
}): SensorMetricHealth {
    const latestEntry = rowsNewestFirst[0] ?? null;
    const latestRowVal = latestEntry ? extract(latestEntry.row) : null;

    let newestPositive: { tsMs: number; val: number } | null = null;
    let newestNonNullEntry: { tsMs: number; val: number } | null = null;
    let consecutiveLeadingNulls = 0;
    let seenNonNull = false;
    let oldestRowMs = 0;

    for (let i = 0; i < rowsNewestFirst.length; i++) {
        const entry = rowsNewestFirst[i];
        if (entry.tsMs > 0) {
            oldestRowMs = oldestRowMs === 0 ? entry.tsMs : Math.min(oldestRowMs, entry.tsMs);
        }
        const val = extract(entry.row);
        if (val !== null) {
            seenNonNull = true;
            if (newestNonNullEntry === null) {
                newestNonNullEntry = { tsMs: entry.tsMs, val };
            }
            if (val > 0 && newestPositive === null) {
                newestPositive = { tsMs: entry.tsMs, val };
            }
        } else if (!seenNonNull) {
            consecutiveLeadingNulls++;
        }
    }

    const recentNonNullFresh =
        newestNonNullEntry !== null &&
        (nowMs <= 0 || nowMs - newestNonNullEntry.tsMs < 15_000);
    const recentPositiveFresh =
        newestPositive !== null &&
        (nowMs <= 0 || nowMs - newestPositive.tsMs < 15_000);
    const newestNonNull = newestNonNullEntry?.val ?? null;

    const effectiveSnapVal =
        useSnapshot && !snapshotDisconnected
            ? snapshotVal === 0 &&
              preferPositiveFallback &&
              recentPositiveFresh &&
              newestPositive !== null
                ? newestPositive.val
                : snapshotVal
            : null;

    const displayValue = useSnapshot
        ? (effectiveSnapVal ??
              (preferPositiveFallback && recentPositiveFresh ? newestPositive?.val : null) ??
              newestNonNull)
        : ((preferPositiveFallback && recentPositiveFresh ? newestPositive?.val : null) ??
              newestNonNull);

    if (dbTimedOut) {
        return { value: displayValue, noResponse: true };
    }

    // Ignore a transient 1-shot READ_SENSORS null/disconnect glitch if live telemetry
    // reported a valid reading within the last 15 seconds.
    if (useSnapshot && (snapshotVal === null || snapshotDisconnected)) {
        if (!recentNonNullFresh) {
            return { value: displayValue, noResponse: true };
        }
    }

    // Require 3+ consecutive null rows (~10s) or stale >15s non-null reading before
    // flagging No response so a single 1-Wire/UART collision row does not flash an error.
    if (latestEntry !== null && latestRowVal === null) {
        if (consecutiveLeadingNulls >= 3 || !recentNonNullFresh) {
            return { value: displayValue, noResponse: true };
        }
    }

    // In AUTO mode (excluded in SLEEP & MAINTENANCE diagnostics),
    // flag No response if a sensor has had no positive reading for the past 30 seconds.
    if (!isSleeping && requirePositiveInActive && nowMs > 0) {
        if (useSnapshot && snapshotVal !== null && snapshotVal > 0) {
            return { value: displayValue, noResponse: false };
        }
        if (newestPositive) {
            if (nowMs - newestPositive.tsMs >= ACTIVE_NO_READING_WINDOW_MS) {
                return { value: displayValue, noResponse: true };
            }
        } else if (
            (oldestRowMs > 0 && nowMs - oldestRowMs >= ACTIVE_NO_READING_WINDOW_MS) ||
            (mountedAtMs > 0 && nowMs - mountedAtMs >= ACTIVE_NO_READING_WINDOW_MS)
        ) {
            return { value: displayValue, noResponse: true };
        }
    }

    return { value: displayValue, noResponse: false };
}

export function evaluateDeviceSensorHealth({
    rows,
    nowMs,
    mountedAtMs,
    isSleeping,
    isMaintenance = false,
    relayOn,
    snapshot = null,
}: {
    rows: SensorTelemetryLike[];
    nowMs: number;
    mountedAtMs: number;
    isSleeping: boolean;
    isMaintenance?: boolean;
    relayOn?: boolean | null;
    snapshot?: SensorSnapshotLike | null;
}): DeviceSensorHealthResult {
    const rowsNewestFirst = rows
        .map((row) => {
            const parsed = Date.parse(row.ts);
            return {
                tsMs: Number.isFinite(parsed) ? parsed : 0,
                row,
            };
        })
        .sort((a, b) => b.tsMs - a.tsMs);

    const latestTelemetryMs = rowsNewestFirst[0]?.tsMs ?? 0;
    const snapshotMs = snapshot?.ts ? Date.parse(snapshot.ts) : 0;
    const validSnapshotMs = Number.isFinite(snapshotMs) ? snapshotMs : 0;
    const useSnapshot = snapshot !== null && validSnapshotMs > latestTelemetryMs;
    const latestEventMs = Math.max(latestTelemetryMs, validSnapshotMs);

    const timeoutMs = isSleeping ? SLEEP_NO_READING_WINDOW_MS : ACTIVE_NO_READING_WINDOW_MS;
    const dbTimedOut =
        nowMs > 0 &&
        (latestEventMs > 0
            ? nowMs - latestEventMs >= timeoutMs
            : mountedAtMs > 0 && nowMs - mountedAtMs >= timeoutMs);

    const latestRowRelay =
        typeof rowsNewestFirst[0]?.row?.relay_on === "boolean"
            ? rowsNewestFirst[0].row.relay_on
            : null;
    const effectiveRelayOn =
        typeof relayOn === "boolean"
            ? relayOn
            : latestRowRelay !== null
              ? latestRowRelay
              : true;

    const rawSnapV =
        typeof snapshot?.voltage_v === "number" &&
        Number.isFinite(snapshot.voltage_v) &&
        snapshot.voltage_v >= 0
            ? snapshot.voltage_v
            : null;
    const snapV =
        rawSnapV !== null && !effectiveRelayOn && rawSnapV < 150
            ? 0
            : rawSnapV;
    const rawSnapI =
        typeof snapshot?.current_a === "number" &&
        Number.isFinite(snapshot.current_a) &&
        snapshot.current_a >= 0
            ? snapshot.current_a
            : null;
    const snapI =
        rawSnapI !== null &&
        (!effectiveRelayOn ||
            (snapV !== null && snapV < 35) ||
            (snapV === null && rawSnapI < 0.25))
            ? 0
            : rawSnapI;
    const rawSnapP =
        typeof snapshot?.power_w === "number" &&
        Number.isFinite(snapshot.power_w) &&
        snapshot.power_w >= 0
            ? snapshot.power_w
            : null;
    const snapP =
        rawSnapP !== null &&
        (!effectiveRelayOn || (snapV !== null && snapV < 35 && (snapI === null || snapI === 0)))
            ? 0
            : rawSnapP;
    const snapT =
        typeof snapshot?.temp_c === "number" &&
        Number.isFinite(snapshot.temp_c) &&
        snapshot.temp_c > -55
            ? snapshot.temp_c
            : null;

    const voltage = evaluateSingleMetric({
        rowsNewestFirst,
        nowMs,
        mountedAtMs,
        isSleeping,
        dbTimedOut,
        snapshotVal: snapV,
        snapshotDisconnected: snapshot?.voltage_connected === false,
        useSnapshot,
        extract: normalizeVoltageReading,
        requirePositiveInActive: effectiveRelayOn && !isMaintenance,
        preferPositiveFallback: effectiveRelayOn,
    });

    // Zero current / power when the relay is ON is a valid no-load (or sub-threshold) reading,
    // not a disconnected sensor; only flag No response on telemetry timeout or -1 sentinel.
    const current = evaluateSingleMetric({
        rowsNewestFirst,
        nowMs,
        mountedAtMs,
        isSleeping,
        dbTimedOut,
        snapshotVal: snapI,
        snapshotDisconnected: snapshot?.current_connected === false,
        useSnapshot,
        extract: normalizeCurrentReading,
        requirePositiveInActive: false,
    });

    const rawPower = evaluateSingleMetric({
        rowsNewestFirst,
        nowMs,
        mountedAtMs,
        isSleeping,
        dbTimedOut,
        snapshotVal: snapP,
        snapshotDisconnected: snapshot?.power_connected === false,
        useSnapshot,
        extract: normalizePowerReading,
        requirePositiveInActive: false,
    });

    const power: SensorMetricHealth = {
        value: rawPower.value,
        noResponse: rawPower.noResponse || voltage.noResponse || current.noResponse,
    };

    const temperature = evaluateSingleMetric({
        rowsNewestFirst,
        nowMs,
        mountedAtMs,
        isSleeping,
        dbTimedOut,
        snapshotVal: snapT,
        snapshotDisconnected: snapshot?.temp_connected === false,
        useSnapshot,
        extract: normalizeTempReading,
        requirePositiveInActive: false,
    });

    return {
        dbTimedOut,
        voltage,
        current,
        power,
        temperature,
    };
}

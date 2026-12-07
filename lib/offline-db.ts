import "server-only";

import { randomUUID } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";

import { createAdminClient } from "@/lib/supabase/admin";

/*
 * ============================================================
 * SMARTGUARD LOCAL OFFLINE DATABASE + AUTOMATIC CLOUD SYNC
 *
 * Persistent file-backed local database (atomic JSON store)
 * located at <workspace>/data/smartguard-offline-db.json.
 *
 * - Stores up to 50,000 telemetry rows (~104 days at 3-min logs),
 *   5,000 sleep logs, and 5,000 alerts offline.
 * - Automatically saves records locally whenever the internet
 *   or Supabase online database is unreachable.
 * - Automatically syncs all unsynced records back to Supabase
 *   once connectivity is restored, deduplicated via client_record_id.
 * ============================================================
 */

const DATA_DIR = path.join(process.cwd(), "data");
const DB_FILE = path.join(DATA_DIR, "smartguard-offline-db.json");
const MAX_TELEMETRY_ROWS = 50_000;
const MAX_SYNCED_TELEMETRY_CACHE = 250;
const MAX_SLEEP_LOG_ROWS = 5_000;
const MAX_SYNCED_SLEEP_CACHE = 120;
const MAX_ALERT_ROWS = 5_000;
const MAX_SYNCED_ALERT_CACHE = 120;

export type OfflineTelemetryRecord = {
    client_record_id: string;
    device_id: string;
    device_code?: string;
    ts: string;
    voltage_v: number | null;
    current_a: number | null;
    temp_c: number | null;
    power_w: number | null;
    energy_wh: number | null;
    relay_on: boolean;
    buzzer_on: boolean;
    led_state: string;
    operating_mode: string;
    safety_state: string;
    uptime_s: number | null;
    is_scheduled_log: boolean;
    sync_source: string;
    synced: boolean;
    synced_at: string | null;
};

export type OfflineSleepLogRecord = {
    client_record_id: string;
    device_id: string;
    device_code?: string;
    started_at: string;
    woke_at: string | null;
    duration_s: number | null;
    trigger_source: "WEB" | "BUTTON" | "HARDWARE" | "SYSTEM";
    wake_source: "WEB_INTERRUPT" | "BUTTON_INTERRUPT" | "HARDWARE" | "UNKNOWN" | null;
    status: "SLEEPING" | "COMPLETED";
    sync_source: string;
    synced: boolean;
    synced_at: string | null;
};

export type OfflineAlertRecord = {
    client_record_id: string;
    device_id: string;
    ts: string;
    severity: "INFO" | "WARNING" | "CRITICAL";
    alert_type: string;
    message: string;
    synced: boolean;
    synced_at: string | null;
};

export type OfflineTestingSessionRecord = {
    id: string;
    client_record_id: string;
    device_id: string;
    user_id: string | null;
    started_at: string;
    ended_at: string | null;
    duration_minutes: number | null;
    log_interval_min: number;
    notes: string | null;
    status: "ACTIVE" | "COMPLETED";
    synced: boolean;
    synced_at: string | null;
};

export type OfflineDeviceSnapshot = {
    id: string;
    device_code: string;
    name: string;
    relay_on: boolean;
    buzzer_on: boolean;
    led_state: string;
    led_brightness: number;
    sensors_powered: boolean;
    operating_mode: "AUTO" | "MAINTENANCE" | "SLEEP";
    mode_changed_at: string;
    is_sleeping: boolean;
    sleep_state_changed_at: string;
    safety_state: string;
    trip_reason: string | null;
    last_seen: string | null;
    remote_on_allowed: boolean;
    log_interval_s: number;
    token_hash?: string;
    updated_at: string;
};

export type OfflineDbMeta = {
    online_reachable: boolean;
    simulated_offline: boolean;
    last_sync_attempt_at: string | null;
    last_sync_success_at: string | null;
    last_error: string | null;
    total_synced_count: number;
};

type OfflineDbSchema = {
    version: number;
    telemetry: OfflineTelemetryRecord[];
    sleep_logs: OfflineSleepLogRecord[];
    alerts: OfflineAlertRecord[];
    testing_sessions: OfflineTestingSessionRecord[];
    device_snapshots: Record<string, OfflineDeviceSnapshot>;
    meta: OfflineDbMeta;
};

function createEmptyDb(): OfflineDbSchema {
    return {
        version: 1,
        telemetry: [],
        sleep_logs: [],
        alerts: [],
        testing_sessions: [],
        device_snapshots: {},
        meta: {
            online_reachable: true,
            simulated_offline: false,
            last_sync_attempt_at: null,
            last_sync_success_at: null,
            last_error: null,
            total_synced_count: 0,
        },
    };
}

let writeQueue: Promise<unknown> = Promise.resolve();
let memoryDb: OfflineDbSchema | null = null;
let loadPromise: Promise<OfflineDbSchema> | null = null;
let cachedFileSizeBytes = 0;
let debouncedFlushTimer: ReturnType<typeof setTimeout> | null = null;

function withLock<T>(fn: () => Promise<T>): Promise<T> {
    const next = writeQueue.then(fn, fn);
    writeQueue = next.catch(() => {});
    return next;
}

function pruneSyncedCaches(db: OfflineDbSchema) {
    const unsyncedTel = db.telemetry.filter((r) => !r.synced);
    const syncedTel = db.telemetry.filter((r) => r.synced);
    if (syncedTel.length > MAX_SYNCED_TELEMETRY_CACHE) {
        db.telemetry = [
            ...syncedTel.slice(-MAX_SYNCED_TELEMETRY_CACHE),
            ...unsyncedTel,
        ].slice(-MAX_TELEMETRY_ROWS);
    }

    const unsyncedSlp = db.sleep_logs.filter((r) => !r.synced);
    const syncedSlp = db.sleep_logs.filter((r) => r.synced);
    if (syncedSlp.length > MAX_SYNCED_SLEEP_CACHE) {
        db.sleep_logs = [
            ...syncedSlp.slice(-MAX_SYNCED_SLEEP_CACHE),
            ...unsyncedSlp,
        ].slice(-MAX_SLEEP_LOG_ROWS);
    }

    const unsyncedAlt = db.alerts.filter((r) => !r.synced);
    const syncedAlt = db.alerts.filter((r) => r.synced);
    if (syncedAlt.length > MAX_SYNCED_ALERT_CACHE) {
        db.alerts = [
            ...syncedAlt.slice(-MAX_SYNCED_ALERT_CACHE),
            ...unsyncedAlt,
        ].slice(-MAX_ALERT_ROWS);
    }
}

async function readDbUnsafe(): Promise<OfflineDbSchema> {
    if (memoryDb) {
        return memoryDb;
    }
    if (!loadPromise) {
        loadPromise = (async () => {
            try {
                const raw = await fs.readFile(DB_FILE, "utf8");
                cachedFileSizeBytes = Buffer.byteLength(raw, "utf8");
                const parsed = JSON.parse(raw) as Partial<OfflineDbSchema>;
                const empty = createEmptyDb();
                const loaded: OfflineDbSchema = {
                    version: parsed.version ?? 1,
                    telemetry: Array.isArray(parsed.telemetry) ? parsed.telemetry : [],
                    sleep_logs: Array.isArray(parsed.sleep_logs) ? parsed.sleep_logs : [],
                    alerts: Array.isArray(parsed.alerts) ? parsed.alerts : [],
                    testing_sessions: Array.isArray(parsed.testing_sessions)
                        ? parsed.testing_sessions
                        : [],
                    device_snapshots:
                        parsed.device_snapshots &&
                        typeof parsed.device_snapshots === "object"
                            ? parsed.device_snapshots
                            : {},
                    meta: {
                        ...empty.meta,
                        ...(parsed.meta ?? {}),
                    },
                };
                pruneSyncedCaches(loaded);
                memoryDb = loaded;
                return loaded;
            } catch {
                const fresh = createEmptyDb();
                memoryDb = fresh;
                return fresh;
            } finally {
                loadPromise = null;
            }
        })();
    }
    return loadPromise;
}

async function flushDbToDisk(db: OfflineDbSchema): Promise<void> {
    pruneSyncedCaches(db);
    await fs.mkdir(DATA_DIR, { recursive: true });
    const serialized = JSON.stringify(db);
    cachedFileSizeBytes = Buffer.byteLength(serialized, "utf8");
    const tmpFile = `${DB_FILE}.${process.pid}.${Date.now()}.tmp`;
    try {
        await fs.writeFile(tmpFile, serialized, "utf8");
        try {
            await fs.rename(tmpFile, DB_FILE);
        } catch {
            // Windows/OneDrive file lock fallback: write directly and remove temp
            await fs.writeFile(DB_FILE, serialized, "utf8");
        }
    } finally {
        await fs.unlink(tmpFile).catch(() => undefined);
    }
}

async function writeDbUnsafe(
    db: OfflineDbSchema,
    immediate = true,
): Promise<void> {
    memoryDb = db;
    pruneSyncedCaches(db);
    if (!immediate) {
        if (!debouncedFlushTimer) {
            debouncedFlushTimer = setTimeout(() => {
                debouncedFlushTimer = null;
                void withLock(async () => {
                    if (memoryDb) {
                        await flushDbToDisk(memoryDb);
                    }
                }).catch(() => undefined);
            }, 900);
        }
        return;
    }
    if (debouncedFlushTimer) {
        clearTimeout(debouncedFlushTimer);
        debouncedFlushTimer = null;
    }
    await flushDbToDisk(db);
}

export function isConnectivityError(err: unknown): boolean {
    if (!err) return false;
    const msg =
        err instanceof Error
            ? `${err.name} ${err.message}`
            : typeof err === "object" && "message" in err
                ? String((err as { message?: unknown }).message)
                : String(err);

    const lower = msg.toLowerCase();
    return (
        lower.includes("fetch failed") ||
        lower.includes("enotfound") ||
        lower.includes("econnrefused") ||
        lower.includes("etimedout") ||
        lower.includes("econnreset") ||
        lower.includes("network") ||
        lower.includes("socket") ||
        lower.includes("timeout") ||
        lower.includes("502") ||
        lower.includes("503") ||
        lower.includes("504") ||
        lower.includes("connection")
    );
}

export async function isSimulatedOfflineEnabled(): Promise<boolean> {
    const db = await readDbUnsafe();
    return Boolean(db.meta.simulated_offline);
}

export async function setSimulatedOfflineMode(enabled: boolean): Promise<OfflineDbMeta> {
    return withLock(async () => {
        const db = await readDbUnsafe();
        db.meta.simulated_offline = enabled;
        if (enabled) {
            db.meta.online_reachable = false;
            db.meta.last_error = "Offline test mode enabled — saving to local database.";
        }
        await writeDbUnsafe(db);
        return db.meta;
    });
}

export async function cacheDeviceAuthSnapshot(
    snapshot: Partial<OfflineDeviceSnapshot> & { id: string; device_code: string },
): Promise<void> {
    return withLock(async () => {
        const db = await readDbUnsafe();
        const existing = db.device_snapshots[snapshot.id];
        const now = new Date().toISOString();

        db.device_snapshots[snapshot.id] = {
            id: snapshot.id,
            device_code: snapshot.device_code.toUpperCase(),
            name: snapshot.name ?? existing?.name ?? snapshot.device_code,
            relay_on: snapshot.relay_on ?? existing?.relay_on ?? false,
            buzzer_on: snapshot.buzzer_on ?? existing?.buzzer_on ?? false,
            led_state: snapshot.led_state ?? existing?.led_state ?? "GREEN",
            led_brightness: snapshot.led_brightness ?? existing?.led_brightness ?? 100,
            sensors_powered: snapshot.sensors_powered ?? existing?.sensors_powered ?? true,
            operating_mode: snapshot.operating_mode ?? existing?.operating_mode ?? "AUTO",
            mode_changed_at: snapshot.mode_changed_at ?? existing?.mode_changed_at ?? now,
            is_sleeping: snapshot.is_sleeping ?? existing?.is_sleeping ?? false,
            sleep_state_changed_at:
                snapshot.sleep_state_changed_at ?? existing?.sleep_state_changed_at ?? now,
            safety_state: snapshot.safety_state ?? existing?.safety_state ?? "NORMAL",
            trip_reason:
                snapshot.trip_reason !== undefined
                    ? snapshot.trip_reason
                    : (existing?.trip_reason ?? null),
            last_seen: snapshot.last_seen ?? existing?.last_seen ?? now,
            remote_on_allowed:
                snapshot.remote_on_allowed ?? existing?.remote_on_allowed ?? false,
            log_interval_s: snapshot.log_interval_s ?? existing?.log_interval_s ?? 180,
            token_hash: snapshot.token_hash ?? existing?.token_hash,
            updated_at: now,
        };

        await writeDbUnsafe(db, false);
    });
}

export async function authenticateDeviceOffline(
    deviceCode: string,
    tokenHash: string,
): Promise<OfflineDeviceSnapshot | null> {
    const db = await readDbUnsafe();
    const normalized = deviceCode.trim().toUpperCase();
    for (const snap of Object.values(db.device_snapshots)) {
        if (
            snap.device_code.toUpperCase() === normalized &&
            snap.token_hash === tokenHash
        ) {
            return snap;
        }
    }
    return null;
}

export async function saveTelemetryOffline(
    record: Omit<OfflineTelemetryRecord, "client_record_id" | "synced" | "synced_at"> & {
        client_record_id?: string;
        synced?: boolean;
    },
): Promise<OfflineTelemetryRecord> {
    return withLock(async () => {
        const db = await readDbUnsafe();
        const clientRecordId = record.client_record_id || `tel_${randomUUID()}`;
        const existingIdx = db.telemetry.findIndex(
            (r) => r.client_record_id === clientRecordId,
        );

        const fullRecord: OfflineTelemetryRecord = {
            ...record,
            client_record_id: clientRecordId,
            synced: Boolean(record.synced),
            synced_at: record.synced ? new Date().toISOString() : null,
        };

        if (existingIdx >= 0) {
            db.telemetry[existingIdx] = fullRecord;
        } else {
            db.telemetry.push(fullRecord);
            if (db.telemetry.length > MAX_TELEMETRY_ROWS) {
                // Prune oldest already-synced rows first to preserve unsynced records
                const unsynced = db.telemetry.filter((r) => !r.synced);
                const synced = db.telemetry
                    .filter((r) => r.synced)
                    .slice(-(MAX_TELEMETRY_ROWS - unsynced.length));
                db.telemetry = [...synced, ...unsynced].slice(-MAX_TELEMETRY_ROWS);
            }
        }

        if (!fullRecord.synced) {
            db.meta.online_reachable = false;
        }

        await writeDbUnsafe(db, !fullRecord.synced);
        return fullRecord;
    });
}

export async function saveSleepLogOffline(
    record: Omit<OfflineSleepLogRecord, "client_record_id" | "synced" | "synced_at"> & {
        client_record_id?: string;
        synced?: boolean;
    },
): Promise<OfflineSleepLogRecord> {
    return withLock(async () => {
        const db = await readDbUnsafe();
        const clientRecordId = record.client_record_id || `slp_${randomUUID()}`;
        const existingIdx = db.sleep_logs.findIndex(
            (r) => r.client_record_id === clientRecordId,
        );

        const fullRecord: OfflineSleepLogRecord = {
            ...record,
            client_record_id: clientRecordId,
            synced: Boolean(record.synced),
            synced_at: record.synced ? new Date().toISOString() : null,
        };

        if (existingIdx >= 0) {
            db.sleep_logs[existingIdx] = fullRecord;
        } else {
            db.sleep_logs.push(fullRecord);
            if (db.sleep_logs.length > MAX_SLEEP_LOG_ROWS) {
                db.sleep_logs = db.sleep_logs.slice(-MAX_SLEEP_LOG_ROWS);
            }
        }

        await writeDbUnsafe(db, !fullRecord.synced);
        return fullRecord;
    });
}

export async function closeOpenSleepLogOffline(
    deviceId: string,
    wokeAtIso: string,
    wakeSource: OfflineSleepLogRecord["wake_source"],
    alreadySynced = false,
): Promise<OfflineSleepLogRecord | null> {
    return withLock(async () => {
        const db = await readDbUnsafe();
        for (let i = db.sleep_logs.length - 1; i >= 0; i--) {
            const log = db.sleep_logs[i];
            if (log.device_id === deviceId && log.status === "SLEEPING") {
                const startMs = new Date(log.started_at).getTime();
                const wakeMs = new Date(wokeAtIso).getTime();
                const durationS =
                    Number.isFinite(startMs) && Number.isFinite(wakeMs)
                        ? Math.max(1, Math.round((wakeMs - startMs) / 1000))
                        : null;

                log.woke_at = wokeAtIso;
                log.duration_s = durationS;
                log.wake_source = wakeSource ?? "WEB_INTERRUPT";
                log.status = "COMPLETED";
                log.synced = alreadySynced;
                log.synced_at = alreadySynced ? new Date().toISOString() : null;
                await writeDbUnsafe(db);
                return log;
            }
        }
        return null;
    });
}

export async function saveAlertOffline(
    record: Omit<OfflineAlertRecord, "client_record_id" | "synced" | "synced_at"> & {
        client_record_id?: string;
        synced?: boolean;
    },
): Promise<OfflineAlertRecord> {
    return withLock(async () => {
        const db = await readDbUnsafe();
        const fullRecord: OfflineAlertRecord = {
            ...record,
            client_record_id: record.client_record_id || `alt_${randomUUID()}`,
            synced: Boolean(record.synced),
            synced_at: record.synced ? new Date().toISOString() : null,
        };
        db.alerts.push(fullRecord);
        if (db.alerts.length > MAX_ALERT_ROWS) {
            db.alerts = db.alerts.slice(-MAX_ALERT_ROWS);
        }
        await writeDbUnsafe(db);
        return fullRecord;
    });
}

export async function getOfflineTestingSessions(deviceIds: string[]) {
    const db = await readDbUnsafe();
    const idSet = new Set(deviceIds);
    return db.testing_sessions
        .filter((s) => idSet.has(s.device_id))
        .sort(
            (a, b) =>
                new Date(b.started_at).getTime() - new Date(a.started_at).getTime(),
        );
}

export async function upsertTestingSessionOffline(
    record: Omit<OfflineTestingSessionRecord, "id" | "client_record_id" | "synced" | "synced_at"> & {
        id?: string;
        client_record_id?: string;
        synced?: boolean;
    },
): Promise<OfflineTestingSessionRecord> {
    return withLock(async () => {
        const db = await readDbUnsafe();
        const clientRecordId = record.client_record_id || `tst_${randomUUID()}`;
        const id = record.id || clientRecordId;
        const idx = db.testing_sessions.findIndex(
            (s) => s.id === id || s.client_record_id === clientRecordId,
        );

        const full: OfflineTestingSessionRecord = {
            ...record,
            id,
            client_record_id: clientRecordId,
            synced: Boolean(record.synced),
            synced_at: record.synced ? new Date().toISOString() : null,
        };

        if (idx >= 0) {
            db.testing_sessions[idx] = full;
        } else {
            db.testing_sessions.push(full);
        }

        await writeDbUnsafe(db);
        return full;
    });
}

export async function deleteTestingSessionOffline(sessionId: string): Promise<void> {
    return withLock(async () => {
        const db = await readDbUnsafe();
        db.testing_sessions = db.testing_sessions.filter(
            (s) => s.id !== sessionId && s.client_record_id !== sessionId,
        );
        await writeDbUnsafe(db, false);
    });
}

export async function getOfflineRecordsForDevice(deviceId: string) {
    const db = await readDbUnsafe();
    return {
        snapshot: db.device_snapshots[deviceId] ?? null,
        telemetry: db.telemetry
            .filter((r) => r.device_id === deviceId)
            .sort((a, b) => new Date(b.ts).getTime() - new Date(a.ts).getTime())
            .slice(0, 200),
        sleepLogs: db.sleep_logs
            .filter((r) => r.device_id === deviceId)
            .sort(
                (a, b) =>
                    new Date(b.started_at).getTime() - new Date(a.started_at).getTime(),
            )
            .slice(0, 100),
        alerts: db.alerts
            .filter((r) => r.device_id === deviceId)
            .sort((a, b) => new Date(b.ts).getTime() - new Date(a.ts).getTime())
            .slice(0, 50),
    };
}

export async function getOfflineDbStatus() {
    const db = await readDbUnsafe();
    if (cachedFileSizeBytes === 0) {
        try {
            const stat = await fs.stat(DB_FILE);
            cachedFileSizeBytes = stat.size;
        } catch {
            cachedFileSizeBytes = 0;
        }
    }
    const fileSizeBytes = cachedFileSizeBytes;

    const pendingTelemetry = db.telemetry.filter((r) => !r.synced).length;
    const pendingSleepLogs = db.sleep_logs.filter((r) => !r.synced).length;
    const pendingAlerts = db.alerts.filter((r) => !r.synced).length;
    const pendingTestingSessions = db.testing_sessions.filter((r) => !r.synced).length;

    return {
        storageEngine: "Local JSON-WAL Offline Database (data/smartguard-offline-db.json)",
        fileSizeBytes,
        capacityTelemetryRows: MAX_TELEMETRY_ROWS,
        totalLocalTelemetry: db.telemetry.length,
        totalLocalSleepLogs: db.sleep_logs.length,
        totalLocalAlerts: db.alerts.length,
        totalLocalTestingSessions: db.testing_sessions.length,
        pendingTelemetry,
        pendingSleepLogs,
        pendingAlerts,
        pendingTestingSessions,
        pendingTotal:
            pendingTelemetry +
            pendingSleepLogs +
            pendingAlerts +
            pendingTestingSessions,
        meta: db.meta,
    };
}

/*
 * ============================================================
 * AUTOMATIC OFFLINE -> ONLINE SUPABASE SYNC ENGINE
 * ============================================================
 */

export async function syncOfflineDatabaseToSupabase(): Promise<{
    online: boolean;
    syncedTelemetry: number;
    syncedSleepLogs: number;
    syncedAlerts: number;
    syncedTestingSessions: number;
    pendingRemaining: number;
    error: string | null;
}> {
    return withLock(async () => {
        const db = await readDbUnsafe();
        const attemptIso = new Date().toISOString();
        db.meta.last_sync_attempt_at = attemptIso;

        const countPending = () =>
            db.telemetry.filter((r) => !r.synced).length +
            db.sleep_logs.filter((r) => !r.synced).length +
            db.alerts.filter((r) => !r.synced).length +
            db.testing_sessions.filter((r) => !r.synced).length;

        if (db.meta.simulated_offline) {
            db.meta.online_reachable = false;
            db.meta.last_error = "Offline test mode is enabled.";
            await writeDbUnsafe(db);
            return {
                online: false,
                syncedTelemetry: 0,
                syncedSleepLogs: 0,
                syncedAlerts: 0,
                syncedTestingSessions: 0,
                pendingRemaining: countPending(),
                error: db.meta.last_error,
            };
        }

        let admin;
        try {
            admin = createAdminClient();
        } catch (err) {
            db.meta.online_reachable = false;
            db.meta.last_error =
                err instanceof Error ? err.message : "Supabase admin client unavailable.";
            await writeDbUnsafe(db);
            return {
                online: false,
                syncedTelemetry: 0,
                syncedSleepLogs: 0,
                syncedAlerts: 0,
                syncedTestingSessions: 0,
                pendingRemaining: countPending(),
                error: db.meta.last_error,
            };
        }

        // Quick online health probe — abort immediately on ANY Supabase error (connectivity or auth/key)
        try {
            const { error: probeError } = await admin
                .from("devices")
                .select("id")
                .limit(1);

            if (probeError) {
                throw probeError;
            }
        } catch (err) {
            db.meta.online_reachable = false;
            db.meta.last_error =
                err instanceof Error
                    ? err.message
                    : typeof err === "object" && err !== null && "message" in err
                      ? String((err as { message?: unknown }).message)
                      : "Online Supabase database unreachable.";
            await writeDbUnsafe(db);
            return {
                online: false,
                syncedTelemetry: 0,
                syncedSleepLogs: 0,
                syncedAlerts: 0,
                syncedTestingSessions: 0,
                pendingRemaining: countPending(),
                error: db.meta.last_error,
            };
        }

        let syncedTelemetry = 0;
        let syncedSleepLogs = 0;
        let syncedAlerts = 0;
        let syncedTestingSessions = 0;
        let syncError: string | null = null;

        // 1. Sync pending telemetry in batches of 50
        const unsyncedTelemetry = db.telemetry.filter((r) => !r.synced);
        for (let i = 0; i < unsyncedTelemetry.length; i += 50) {
            const batch = unsyncedTelemetry.slice(i, i + 50);
            const extendedPayload = batch.map((r) => ({
                device_id: r.device_id,
                ts: r.ts,
                voltage_v: r.voltage_v,
                current_a: r.current_a,
                temp_c: r.temp_c,
                power_w: r.power_w,
                energy_wh: r.energy_wh,
                relay_on: r.relay_on,
                buzzer_on: r.buzzer_on,
                led_state: r.led_state,
                operating_mode: r.operating_mode,
                safety_state: r.safety_state,
                uptime_s: r.uptime_s,
                is_scheduled_log: r.is_scheduled_log,
                sync_source: r.sync_source === "ONLINE" ? "OFFLINE_SYNC" : r.sync_source,
                client_record_id: r.client_record_id,
            }));

            let insertErr = null as { message?: string; code?: string } | null;
            const res = await admin.from("telemetry").insert(extendedPayload);
            insertErr = res.error;

            // Graceful fallback if v3 columns haven't been migrated in Supabase yet
            if (
                insertErr &&
                (insertErr.code === "42703" ||
                    String(insertErr.message).includes("column"))
            ) {
                const legacyPayload = batch.map((r) => ({
                    device_id: r.device_id,
                    ts: r.ts,
                    voltage_v: r.voltage_v,
                    current_a: r.current_a,
                    temp_c: r.temp_c,
                    power_w: r.power_w,
                    energy_wh: r.energy_wh,
                    relay_on: r.relay_on,
                    safety_state: r.safety_state,
                    uptime_s: r.uptime_s,
                }));
                const legacyRes = await admin.from("telemetry").insert(legacyPayload);
                insertErr = legacyRes.error;
            }

            // Duplicate unique client_record_id means already synced previously -> safe!
            if (insertErr && insertErr.code === "23505") {
                insertErr = null;
            }

            if (insertErr) {
                syncError = insertErr.message ?? "Telemetry sync error";
                if (isConnectivityError(insertErr)) {
                    db.meta.online_reachable = false;
                    break;
                }
            } else {
                const nowIso = new Date().toISOString();
                for (const item of batch) {
                    item.synced = true;
                    item.synced_at = nowIso;
                }
                syncedTelemetry += batch.length;
            }
        }

        // 2. Sync pending sleep logs
        const unsyncedSleep = db.sleep_logs.filter((r) => !r.synced);
        for (const log of unsyncedSleep) {
            const payload = {
                device_id: log.device_id,
                started_at: log.started_at,
                woke_at: log.woke_at,
                duration_s: log.duration_s,
                trigger_source: log.trigger_source,
                wake_source: log.wake_source,
                status: log.status,
                sync_source: "OFFLINE_SYNC",
                client_record_id: log.client_record_id,
            };

            const { error: sleepErr } = await admin
                .from("sleep_logs")
                .upsert(payload, { onConflict: "client_record_id" });

            if (sleepErr) {
                // Fallback if upsert conflict target not yet created
                if (sleepErr.code === "42P10") {
                    const { error: insErr } = await admin
                        .from("sleep_logs")
                        .insert(payload);
                    if (!insErr || insErr.code === "23505") {
                        log.synced = true;
                        log.synced_at = new Date().toISOString();
                        syncedSleepLogs += 1;
                        continue;
                    }
                }
                syncError = sleepErr.message;
                if (isConnectivityError(sleepErr)) {
                    db.meta.online_reachable = false;
                    break;
                }
            } else {
                log.synced = true;
                log.synced_at = new Date().toISOString();
                syncedSleepLogs += 1;
            }
        }

        // 3. Sync pending alerts
        const unsyncedAlerts = db.alerts.filter((r) => !r.synced);
        for (const alert of unsyncedAlerts) {
            const { error: alertErr } = await admin.from("alerts").insert({
                device_id: alert.device_id,
                ts: alert.ts,
                severity: alert.severity,
                alert_type: alert.alert_type,
                message: alert.message,
                client_record_id: alert.client_record_id,
            });

            if (!alertErr || alertErr.code === "23505") {
                alert.synced = true;
                alert.synced_at = new Date().toISOString();
                syncedAlerts += 1;
            } else if (
                alertErr.code === "42703" ||
                String(alertErr.message).includes("column")
            ) {
                const { error: legacyErr } = await admin.from("alerts").insert({
                    device_id: alert.device_id,
                    ts: alert.ts,
                    severity: alert.severity,
                    alert_type: alert.alert_type,
                    message: alert.message,
                });
                if (!legacyErr) {
                    alert.synced = true;
                    alert.synced_at = new Date().toISOString();
                    syncedAlerts += 1;
                }
            } else {
                syncError = alertErr.message;
                if (isConnectivityError(alertErr)) {
                    db.meta.online_reachable = false;
                    break;
                }
            }
        }

        // 4. Sync pending testing sessions
        const unsyncedSessions = db.testing_sessions.filter((r) => !r.synced);
        for (const sess of unsyncedSessions) {
            const payload = {
                device_id: sess.device_id,
                user_id: sess.user_id,
                started_at: sess.started_at,
                ended_at: sess.ended_at,
                duration_minutes: sess.duration_minutes,
                log_interval_min: sess.log_interval_min,
                notes: sess.notes,
                status: sess.status,
                client_record_id: sess.client_record_id,
            };

            const { error: sessErr } = await admin
                .from("testing_sessions")
                .upsert(payload, { onConflict: "client_record_id" });

            if (sessErr) {
                if (sessErr.code === "42P10") {
                    const { error: insErr } = await admin
                        .from("testing_sessions")
                        .insert(payload);
                    if (!insErr || insErr.code === "23505") {
                        sess.synced = true;
                        sess.synced_at = new Date().toISOString();
                        syncedTestingSessions += 1;
                        continue;
                    }
                }
                syncError = sessErr.message;
                if (isConnectivityError(sessErr)) {
                    db.meta.online_reachable = false;
                    break;
                }
            } else {
                sess.synced = true;
                sess.synced_at = new Date().toISOString();
                syncedTestingSessions += 1;
            }
        }

        const totalJustSynced =
            syncedTelemetry +
            syncedSleepLogs +
            syncedAlerts +
            syncedTestingSessions;
        const pendingRemaining = countPending();

        if (!syncError) {
            db.meta.online_reachable = true;
            db.meta.last_sync_success_at = new Date().toISOString();
            db.meta.last_error = null;
        } else {
            db.meta.last_error = syncError;
        }

        db.meta.total_synced_count += totalJustSynced;
        await writeDbUnsafe(db);

        return {
            online: db.meta.online_reachable,
            syncedTelemetry,
            syncedSleepLogs,
            syncedAlerts,
            syncedTestingSessions,
            pendingRemaining,
            error: syncError,
        };
    });
}

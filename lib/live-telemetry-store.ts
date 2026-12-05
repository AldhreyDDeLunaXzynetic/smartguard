import "server-only";

export type LiveTelemetryPoint = {
    id?: string | number;
    device_id: string;
    ts: string;
    voltage_v: number | null;
    current_a: number | null;
    temp_c: number | null;
    power_w: number | null;
    energy_wh: number | null;
    relay_on: boolean;
    buzzer_on?: boolean;
    led_state?: string;
    led_brightness?: number;
    sensors_powered?: boolean;
    operating_mode?: string;
    safety_state: string;
    trip_reason?: string | null;
    uptime_s: number | null;
    is_scheduled_log?: boolean;
    sync_source?: string;
    client_record_id?: string;
};

export type LiveDeviceStatePatch = {
    operating_mode?: string;
    mode_changed_at?: string | null;
    is_sleeping?: boolean;
    sleep_state_changed_at?: string | null;
    relay_on?: boolean;
    buzzer_on?: boolean;
    led_state?: string;
    led_brightness?: number;
    sensors_powered?: boolean;
    log_interval_s?: number;
    safety_state?: string;
    trip_reason?: string | null;
    last_seen?: string | null;
    updated_at?: string | null;
};

export type LiveStreamEvent =
    | {
          type: "init";
          deviceId: string;
          telemetryRows: LiveTelemetryPoint[];
          deviceState: LiveDeviceStatePatch | null;
          receivedAtMs: number;
      }
    | {
          type: "telemetry";
          deviceId: string;
          telemetryRows: LiveTelemetryPoint[];
          deviceState: LiveDeviceStatePatch | null;
          receivedAtMs: number;
      }
    | {
          type: "device";
          deviceId: string;
          deviceState: LiveDeviceStatePatch;
          receivedAtMs: number;
      };

type DeviceLiveEntry = {
    telemetry: LiveTelemetryPoint[];
    deviceState: LiveDeviceStatePatch | null;
    updatedAtMs: number;
};

type LiveListener = (event: LiveStreamEvent) => void;

const MAX_LIVE_ROWS_PER_DEVICE = 60;

// Persist across Next.js route module evaluations in the same Node process
const globalForLiveStore = globalThis as unknown as {
    __sgLiveDeviceMap?: Map<string, DeviceLiveEntry>;
    __sgLiveListenersMap?: Map<string, Set<LiveListener>>;
};

const liveByDevice =
    globalForLiveStore.__sgLiveDeviceMap ??
    (globalForLiveStore.__sgLiveDeviceMap = new Map<string, DeviceLiveEntry>());

const listenersByDevice =
    globalForLiveStore.__sgLiveListenersMap ??
    (globalForLiveStore.__sgLiveListenersMap = new Map<string, Set<LiveListener>>());

function parseTsMs(value: string | undefined | null): number {
    if (!value) return 0;
    const ms = Date.parse(value);
    return Number.isFinite(ms) ? ms : 0;
}

function rowKey(row: LiveTelemetryPoint): string {
    if (row.client_record_id) return row.client_record_id;
    if (row.id !== undefined && row.id !== null) return String(row.id);
    return row.ts;
}

function mergeRows(
    existing: LiveTelemetryPoint[],
    incoming: LiveTelemetryPoint[],
): LiveTelemetryPoint[] {
    const map = new Map<string, LiveTelemetryPoint>();
    for (const item of existing) {
        map.set(rowKey(item), item);
    }
    for (const item of incoming) {
        map.set(rowKey(item), item);
    }
    return Array.from(map.values())
        .sort((a, b) => parseTsMs(a.ts) - parseTsMs(b.ts))
        .slice(-MAX_LIVE_ROWS_PER_DEVICE);
}

function notifyListeners(deviceId: string, event: LiveStreamEvent) {
    const listeners = listenersByDevice.get(deviceId);
    if (!listeners || listeners.size === 0) return;
    for (const listener of listeners) {
        try {
            listener(event);
        } catch {
            // Ignore closed/failed stream listeners
        }
    }
}

export function publishLiveTelemetry(
    deviceId: string,
    rows: LiveTelemetryPoint[],
    devicePatch?: LiveDeviceStatePatch | null,
) {
    const nowMs = Date.now();
    const prev = liveByDevice.get(deviceId);
    const mergedTelemetry =
        rows.length > 0
            ? mergeRows(prev?.telemetry ?? [], rows)
            : (prev?.telemetry ?? []);

    const nextDeviceState: LiveDeviceStatePatch | null = devicePatch
        ? {
              ...(prev?.deviceState ?? {}),
              ...devicePatch,
          }
        : (prev?.deviceState ?? null);

    liveByDevice.set(deviceId, {
        telemetry: mergedTelemetry,
        deviceState: nextDeviceState,
        updatedAtMs: nowMs,
    });

    notifyListeners(deviceId, {
        type: "telemetry",
        deviceId,
        telemetryRows: rows,
        deviceState: nextDeviceState,
        receivedAtMs: nowMs,
    });
}

export function publishLiveDevicePatch(
    deviceId: string,
    devicePatch: LiveDeviceStatePatch,
) {
    const nowMs = Date.now();
    const prev = liveByDevice.get(deviceId);
    const nextDeviceState: LiveDeviceStatePatch = {
        ...(prev?.deviceState ?? {}),
        ...devicePatch,
    };

    liveByDevice.set(deviceId, {
        telemetry: prev?.telemetry ?? [],
        deviceState: nextDeviceState,
        updatedAtMs: nowMs,
    });

    notifyListeners(deviceId, {
        type: "device",
        deviceId,
        deviceState: nextDeviceState,
        receivedAtMs: nowMs,
    });
}

export function getLiveDeviceSnapshot(deviceId: string): {
    telemetryRows: LiveTelemetryPoint[];
    deviceState: LiveDeviceStatePatch | null;
    updatedAtMs: number;
} | null {
    const entry = liveByDevice.get(deviceId);
    if (!entry) return null;
    return {
        telemetryRows: [...entry.telemetry],
        deviceState: entry.deviceState ? { ...entry.deviceState } : null,
        updatedAtMs: entry.updatedAtMs,
    };
}

export function subscribeLiveDevice(
    deviceId: string,
    listener: LiveListener,
): () => void {
    let set = listenersByDevice.get(deviceId);
    if (!set) {
        set = new Set<LiveListener>();
        listenersByDevice.set(deviceId, set);
    }
    set.add(listener);

    return () => {
        const current = listenersByDevice.get(deviceId);
        if (!current) return;
        current.delete(listener);
        if (current.size === 0) {
            listenersByDevice.delete(deviceId);
        }
    };
}

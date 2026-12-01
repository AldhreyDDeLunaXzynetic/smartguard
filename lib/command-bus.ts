import "server-only";

export type BusCommand = {
    id: string;
    type: string;
    value: string | null;
};

type DeviceQueueEntry = {
    queue: BusCommand[];
    syncedAt: number;
};

type WaiterEntry = {
    resolve: (cmd: BusCommand | null) => void;
    timer: ReturnType<typeof setTimeout>;
};

const BUS_FRESH_MS = 10_000;

const queuesByDevice = new Map<string, DeviceQueueEntry>();
const waitersByDevice = new Map<string, Set<WaiterEntry>>();

export function peekPendingCommandFromBus(deviceId: string): {
    fresh: boolean;
    command: BusCommand | null;
} {
    const entry = queuesByDevice.get(deviceId);
    if (!entry) {
        return { fresh: false, command: null };
    }
    if (Date.now() - entry.syncedAt > BUS_FRESH_MS) {
        return { fresh: false, command: entry.queue[0] ?? null };
    }
    return {
        fresh: true,
        command: entry.queue[0] ?? null,
    };
}

export function setPendingCommandFromDb(
    deviceId: string,
    cmd: BusCommand | null,
) {
    const now = Date.now();
    if (!cmd) {
        queuesByDevice.set(deviceId, { queue: [], syncedAt: now });
        return;
    }

    const existing = queuesByDevice.get(deviceId)?.queue ?? [];
    const merged = [cmd, ...existing.filter((item) => item.id !== cmd.id)];
    queuesByDevice.set(deviceId, { queue: merged, syncedAt: now });
}

export function enqueueCommandInBus(deviceId: string, cmd: BusCommand) {
    const now = Date.now();
    const existing = queuesByDevice.get(deviceId)?.queue ?? [];
    if (!existing.some((item) => item.id === cmd.id)) {
        queuesByDevice.set(deviceId, {
            queue: [...existing, cmd],
            syncedAt: now,
        });
    } else {
        queuesByDevice.set(deviceId, { queue: existing, syncedAt: now });
    }

    const head = queuesByDevice.get(deviceId)?.queue[0] ?? cmd;
    const waiters = waitersByDevice.get(deviceId);
    if (waiters && waiters.size > 0) {
        waitersByDevice.delete(deviceId);
        for (const waiter of waiters) {
            clearTimeout(waiter.timer);
            waiter.resolve(head);
        }
    }
}

export function supersedeModeCommandsInBus(
    deviceId: string,
    newCommandType: string,
    modeGroup: readonly string[],
) {
    const entry = queuesByDevice.get(deviceId);
    if (!entry) return;
    const modeSet = new Set(modeGroup);
    entry.queue = entry.queue.filter(
        (item) => !modeSet.has(item.type) || item.type === newCommandType,
    );
    entry.syncedAt = Date.now();
}

export function removeCommandFromBus(deviceId: string, commandId?: string) {
    const entry = queuesByDevice.get(deviceId);
    if (!entry) {
        if (!commandId) {
            queuesByDevice.set(deviceId, { queue: [], syncedAt: Date.now() });
        }
        return;
    }

    if (!commandId) {
        entry.queue = [];
    } else {
        entry.queue = entry.queue.filter((item) => item.id !== commandId);
    }
    entry.syncedAt = Date.now();
}

export function waitForCommandOnBus(
    deviceId: string,
    timeoutMs: number,
    signal?: AbortSignal,
): Promise<BusCommand | null> {
    const clampedMs = Math.max(0, Math.min(30_000, Math.round(timeoutMs)));
    const head = queuesByDevice.get(deviceId)?.queue[0] ?? null;
    if (head) {
        return Promise.resolve(head);
    }
    if (clampedMs <= 0 || signal?.aborted) {
        return Promise.resolve(null);
    }

    return new Promise((resolve) => {
        let waiters = waitersByDevice.get(deviceId);
        if (!waiters) {
            waiters = new Set();
            waitersByDevice.set(deviceId, waiters);
        }

        const finish = (cmd: BusCommand | null) => {
            if (signal) {
                signal.removeEventListener("abort", onAbort);
            }
            resolve(cmd);
        };

        const waiter: WaiterEntry = {
            resolve: finish,
            timer: setTimeout(() => {
                waiters?.delete(waiter);
                if (waiters && waiters.size === 0) {
                    waitersByDevice.delete(deviceId);
                }
                finish(null);
            }, clampedMs),
        };

        const onAbort = () => {
            clearTimeout(waiter.timer);
            waiters?.delete(waiter);
            if (waiters && waiters.size === 0) {
                waitersByDevice.delete(deviceId);
            }
            finish(null);
        };

        if (signal) {
            signal.addEventListener("abort", onAbort, { once: true });
        }

        waiters.add(waiter);
    });
}

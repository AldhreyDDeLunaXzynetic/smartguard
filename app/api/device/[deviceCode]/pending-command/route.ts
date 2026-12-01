import { NextResponse } from "next/server";

import {
    type BusCommand,
    peekPendingCommandFromBus,
    setPendingCommandFromDb,
    waitForCommandOnBus,
} from "@/lib/command-bus";
import { authenticateDeviceRequest } from "@/lib/device-auth";

export const runtime = "nodejs";

type RouteContext = {
    params: Promise<{
        deviceCode: string;
    }>;
};

type PendingCommandRow = {
    id: string;
    device_id: string;
    command: string;
    value?: string | null;
    status: string;
    created_at: string;
    delivered_at?: string | null;
    delivery_count?: number | null;
};

export async function GET(request: Request, context: RouteContext) {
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

        if (offline || !admin) {
            return NextResponse.json({
                command: null,
                offline: true,
            });
        }

        const url = new URL(request.url);
        const rawWait = Number(url.searchParams.get("wait") ?? 0);
        const waitMs = Number.isFinite(rawWait)
            ? Math.max(0, Math.min(30_000, Math.round(rawWait)))
            : 0;

        async function lookupOldestPendingFromDb(): Promise<{
            busCmd: BusCommand | null;
            rawRow: PendingCommandRow | null;
            hasV3Cols: boolean;
            error: unknown;
        }> {
            let pending: PendingCommandRow | null = null;
            let hasV3Cols = true;

            const extRes = await admin!
                .from("commands")
                .select(
                    `
                    id,
                    device_id,
                    command,
                    value,
                    status,
                    created_at,
                    delivered_at,
                    delivery_count
                    `,
                )
                .eq("device_id", device.id)
                .eq("status", "PENDING")
                .order("created_at", { ascending: true })
                .limit(1)
                .maybeSingle();

            let pendingError = extRes.error;
            if (
                pendingError &&
                (pendingError.code === "42703" ||
                    String(pendingError.message).includes("column"))
            ) {
                hasV3Cols = false;
                const legRes = await admin!
                    .from("commands")
                    .select("id, device_id, command, status, created_at")
                    .eq("device_id", device.id)
                    .eq("status", "PENDING")
                    .order("created_at", { ascending: true })
                    .limit(1)
                    .maybeSingle();
                pendingError = legRes.error;
                pending = (legRes.data as PendingCommandRow | null) ?? null;
            } else {
                pending = (extRes.data as PendingCommandRow | null) ?? null;
            }

            if (pendingError) {
                return { busCmd: null, rawRow: null, hasV3Cols, error: pendingError };
            }

            const busCmd: BusCommand | null = pending
                ? {
                      id: pending.id,
                      type: pending.command,
                      value: pending.value ?? null,
                  }
                : null;
            setPendingCommandFromDb(device.id, busCmd);
            return { busCmd, rawRow: pending, hasV3Cols, error: null };
        }

        const markDeliveredAsync = (
            cmdId: string,
            prevDeliveredAt?: string | null,
            prevDeliveryCount?: number | null,
        ) => {
            const now = new Date().toISOString();
            const deliveryCount =
                typeof prevDeliveryCount === "number" ? prevDeliveryCount + 1 : 1;

            void admin
                .from("commands")
                .update({
                    delivered_at: prevDeliveredAt ?? now,
                    delivery_count: deliveryCount,
                    updated_at: now,
                })
                .eq("id", cmdId)
                .eq("status", "PENDING")
                .then(() => undefined, () => undefined);
        };

        const replyWithCommand = (
            cmd: BusCommand | null,
            rawRow?: PendingCommandRow | null,
            hasV3Cols = true,
        ) => {
            const responseHeaders: Record<string, string> = {
                "Content-Type": "application/json",
            };
            // On sleep-grade long polls (>=5s), prepend header & newline padding so
            // ATmega328P crystal startup (~65 ms from SLEEP_MODE_PWR_DOWN on D10 PCINT2)
            // completes and UART framing realigns before the JSON object arrives.
            let bodyPad = "";
            if (waitMs >= 5_000) {
                responseHeaders["X-SG-Wake-Pad"] = "~".repeat(160);
                bodyPad = "\n".repeat(16);
            }

            if (!cmd) {
                const jsonBody = `${bodyPad}{"command":null}\n`;
                responseHeaders["Content-Length"] = String(Buffer.byteLength(jsonBody));
                return new NextResponse(jsonBody, {
                    status: 200,
                    headers: responseHeaders,
                });
            }

            if (hasV3Cols) {
                markDeliveredAsync(
                    cmd.id,
                    rawRow?.delivered_at,
                    rawRow?.delivery_count,
                );
            }

            const jsonBody = `${bodyPad}${JSON.stringify({ command: cmd })}\n`;
            responseHeaders["Content-Length"] = String(Buffer.byteLength(jsonBody));
            return new NextResponse(jsonBody, {
                status: 200,
                headers: responseHeaders,
            });
        };

        // 1. Sub-millisecond fast path if command is already in RAM bus
        const peek = peekPendingCommandFromBus(device.id);
        if (peek.command) {
            return replyWithCommand(peek.command);
        }

        // 2. If RAM bus is fresh & empty and we are doing a fast wait=0 poll, return immediately!
        if (peek.fresh && waitMs === 0) {
            return replyWithCommand(null);
        }

        // 3. Long-poll / DB check (zero-latency wake when POST /api/commands queues!)
        if (waitMs > 0) {
            const ac = new AbortController();
            const onAbort = () => ac.abort();
            request.signal.addEventListener("abort", onAbort, { once: true });

            try {
                const waitPromise = waitForCommandOnBus(
                    device.id,
                    waitMs,
                    ac.signal,
                );

                if (peek.fresh) {
                    const busCmd = await waitPromise;
                    return replyWithCommand(busCmd);
                }

                // First-poll cold sync: check Supabase concurrently with live bus waiter
                const dbPromise = lookupOldestPendingFromDb();
                const first = await Promise.race([
                    waitPromise.then((c) => ({ src: "bus" as const, cmd: c })),
                    dbPromise.then((res) => ({ src: "db" as const, res })),
                ]);

                if (first.src === "bus") {
                    if (first.cmd) {
                        return replyWithCommand(first.cmd);
                    }
                    return replyWithCommand(null);
                }

                if (first.res.error) {
                    ac.abort();
                    console.error(
                        "Device pending-command lookup failed:",
                        first.res.error,
                    );
                    return NextResponse.json(
                        { error: "Unable to check pending commands." },
                        { status: 500 },
                    );
                }

                if (first.res.busCmd) {
                    ac.abort();
                    return replyWithCommand(
                        first.res.busCmd,
                        first.res.rawRow,
                        first.res.hasV3Cols,
                    );
                }

                // DB was empty; stay attached to the bus until a command arrives or waitMs elapses
                const finalCmd = await waitPromise;
                return replyWithCommand(finalCmd);
            } finally {
                ac.abort();
                request.signal.removeEventListener("abort", onAbort);
            }
        }

        // 4. Plain wait=0 check when cache expired
        const dbRes = await lookupOldestPendingFromDb();
        if (dbRes.error) {
            console.error("Device pending-command lookup failed:", dbRes.error);
            return NextResponse.json(
                { error: "Unable to check pending commands." },
                { status: 500 },
            );
        }

        return replyWithCommand(dbRes.busCmd, dbRes.rawRow, dbRes.hasV3Cols);
    } catch (error) {
        console.error("Unexpected pending-command error:", error);
        return NextResponse.json(
            { error: "SmartGuard device command service failed." },
            { status: 500 },
        );
    }
}

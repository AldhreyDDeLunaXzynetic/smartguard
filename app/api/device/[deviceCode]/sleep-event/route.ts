import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";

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

type SleepEventBody = {
    event?: unknown;
    triggerSource?: unknown;
    wakeSource?: unknown;
    relayOn?: unknown;
    relay_on?: unknown;
    durationS?: unknown;
    ts?: unknown;
    ageSeconds?: unknown;
    syncSource?: unknown;
    clientRecordId?: unknown;
};

function normalizeTrigger(v: unknown): "WEB" | "BUTTON" | "HARDWARE" | "SYSTEM" {
    const s = typeof v === "string" ? v.trim().toUpperCase() : "";
    if (s === "BUTTON" || s === "HARDWARE" || s === "SYSTEM") return s;
    if (s === "USB" || s === "SERIAL" || s === "HW") return "HARDWARE";
    return "WEB";
}

function normalizeWakeSource(
    v: unknown,
): "WEB_INTERRUPT" | "BUTTON_INTERRUPT" | "HARDWARE" | "UNKNOWN" {
    const s = typeof v === "string" ? v.trim().toUpperCase() : "";
    if (
        s === "WEB_INTERRUPT" ||
        s === "BUTTON_INTERRUPT" ||
        s === "HARDWARE" ||
        s === "UNKNOWN"
    ) {
        return s;
    }
    return "WEB_INTERRUPT";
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

        let body: SleepEventBody;
        try {
            body = (await request.json()) as SleepEventBody;
        } catch {
            return NextResponse.json(
                { error: "Invalid sleep event payload." },
                { status: 400 },
            );
        }

        const eventType =
            typeof body.event === "string"
                ? body.event.trim().toUpperCase()
                : "";

        if (eventType !== "SLEEP_START" && eventType !== "WAKE") {
            return NextResponse.json(
                { error: "event must be SLEEP_START or WAKE." },
                { status: 400 },
            );
        }

        const ageSeconds =
            typeof body.ageSeconds === "number" &&
            Number.isFinite(body.ageSeconds) &&
            body.ageSeconds >= 0 &&
            body.ageSeconds < 60 * 60 * 24 * 365
                ? Math.round(body.ageSeconds)
                : null;

        const nowIso =
            typeof body.ts === "string" && !Number.isNaN(new Date(body.ts).getTime())
                ? new Date(body.ts).toISOString()
                : ageSeconds !== null
                    ? new Date(Date.now() - ageSeconds * 1000).toISOString()
                    : new Date().toISOString();

        const syncSource =
            typeof body.syncSource === "string" && body.syncSource.trim()
                ? body.syncSource.trim().toUpperCase().slice(0, 32)
                : ageSeconds !== null
                    ? "ESP_LITTLEFS_SYNC"
                    : "ONLINE";

        const triggerSource = normalizeTrigger(body.triggerSource);
        const wakeSource = normalizeWakeSource(body.wakeSource);
        const clientRecordId =
            typeof body.clientRecordId === "string" && body.clientRecordId.trim()
                ? body.clientRecordId.trim()
                : `slp_${randomUUID()}`;

        const { admin, device, offline } = auth;
        const rawRelayOn = body.relayOn ?? body.relay_on;
        const resolvedRelayOn =
            typeof rawRelayOn === "boolean"
                ? rawRelayOn
                : rawRelayOn === 1 || rawRelayOn === "1" || rawRelayOn === "true"
                    ? true
                    : rawRelayOn === 0 || rawRelayOn === "0" || rawRelayOn === "false"
                        ? false
                        : device.relay_on;

        // Update local device snapshot & live SSE stream immediately
        if (eventType === "SLEEP_START") {
            publishLiveDevicePatch(device.id, {
                operating_mode: "SLEEP",
                mode_changed_at: nowIso,
                is_sleeping: true,
                sleep_state_changed_at: nowIso,
                relay_on: resolvedRelayOn,
                sensors_powered: false,
                buzzer_on: false,
                led_state: "OFF",
                last_seen: nowIso,
                updated_at: nowIso,
            });
            await cacheDeviceAuthSnapshot({
                id: device.id,
                device_code: device.device_code,
                name: device.name,
                operating_mode: "SLEEP",
                mode_changed_at: nowIso,
                is_sleeping: true,
                sleep_state_changed_at: nowIso,
                relay_on: resolvedRelayOn,
                sensors_powered: false,
                buzzer_on: false,
                led_state: "OFF",
                last_seen: nowIso,
            });
        } else {
            publishLiveDevicePatch(device.id, {
                operating_mode: "AUTO",
                mode_changed_at: nowIso,
                is_sleeping: false,
                sleep_state_changed_at: nowIso,
                relay_on: resolvedRelayOn,
                sensors_powered: true,
                led_state: "GREEN",
                last_seen: nowIso,
                updated_at: nowIso,
            });
            await cacheDeviceAuthSnapshot({
                id: device.id,
                device_code: device.device_code,
                name: device.name,
                operating_mode: "AUTO",
                mode_changed_at: nowIso,
                is_sleeping: false,
                sleep_state_changed_at: nowIso,
                relay_on: resolvedRelayOn,
                sensors_powered: true,
                led_state: "GREEN",
                last_seen: nowIso,
            });
        }

        const handleOfflineSave = async () => {
            if (eventType === "SLEEP_START") {
                const record = await saveSleepLogOffline({
                    client_record_id: clientRecordId,
                    device_id: device.id,
                    device_code: device.device_code,
                    started_at: nowIso,
                    woke_at: null,
                    duration_s: null,
                    trigger_source: triggerSource,
                    wake_source: null,
                    status: "SLEEPING",
                    sync_source: "OFFLINE_LOCAL",
                    synced: false,
                });
                return NextResponse.json(
                    { success: true, storedOffline: true, sleepLog: record },
                    { status: 202 },
                );
            } else {
                const closed = await closeOpenSleepLogOffline(
                    device.id,
                    nowIso,
                    wakeSource,
                );
                if (!closed) {
                    const durationS =
                        typeof body.durationS === "number" &&
                        Number.isFinite(body.durationS)
                            ? Math.max(1, Math.round(body.durationS))
                            : 1;
                    const startedAt = new Date(
                        new Date(nowIso).getTime() - durationS * 1000,
                    ).toISOString();
                    const created = await saveSleepLogOffline({
                        client_record_id: clientRecordId,
                        device_id: device.id,
                        device_code: device.device_code,
                        started_at: startedAt,
                        woke_at: nowIso,
                        duration_s: durationS,
                        trigger_source: triggerSource,
                        wake_source: wakeSource,
                        status: "COMPLETED",
                        sync_source: "OFFLINE_LOCAL",
                        synced: false,
                    });
                    return NextResponse.json(
                        { success: true, storedOffline: true, sleepLog: created },
                        { status: 202 },
                    );
                }
                return NextResponse.json(
                    { success: true, storedOffline: true, sleepLog: closed },
                    { status: 202 },
                );
            }
        };

        if (offline || !admin) {
            return await handleOfflineSave();
        }

        try {
            if (eventType === "SLEEP_START") {
                // Close any previously orphaned SLEEPING rows so only ONE active sleep can ever exist,
                // while deduplicating a SLEEP_START immediately following SLEEP_CMD command-ack.
                const { data: staleOpen } = await admin
                    .from("sleep_logs")
                    .select("id, started_at, trigger_source")
                    .eq("device_id", device.id)
                    .eq("status", "SLEEPING");

                const nowMs = new Date(nowIso).getTime();
                const recentMatching = (staleOpen ?? []).find(
                    (row) =>
                        String(row.trigger_source ?? "").toUpperCase() ===
                            triggerSource &&
                        Math.abs(nowMs - new Date(row.started_at).getTime()) <=
                            20_000,
                );

                if (Array.isArray(staleOpen) && staleOpen.length > 0) {
                    for (const row of staleOpen) {
                        if (recentMatching && row.id === recentMatching.id) {
                            continue;
                        }
                        const dur = Math.max(
                            1,
                            Math.round((nowMs - new Date(row.started_at).getTime()) / 1000),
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
                if (!recentMatching) {
                    await closeOpenSleepLogOffline(device.id, nowIso, "HARDWARE", true);

                    const { error: insErr } = await admin
                        .from("sleep_logs")
                        .insert({
                            device_id: device.id,
                            started_at: nowIso,
                            trigger_source: triggerSource,
                            status: "SLEEPING",
                            sync_source: syncSource,
                            client_record_id: clientRecordId,
                        });

                    if (insErr) {
                        if (isConnectivityError(insErr)) throw insErr;
                        // Table not yet created -> save locally so sleep logs still work!
                        return await handleOfflineSave();
                    }
                }

                await admin
                    .from("devices")
                    .update({
                        operating_mode: "SLEEP",
                        mode_changed_at: nowIso,
                        is_sleeping: true,
                        ...(recentMatching ? {} : { sleep_state_changed_at: nowIso }),
                        relay_on: resolvedRelayOn,
                        sensors_powered: false,
                        buzzer_on: false,
                        led_state: "OFF",
                        last_seen: nowIso,
                        updated_at: nowIso,
                    })
                    .eq("id", device.id);

                patchCachedDevice(device.id, {
                    operating_mode: "SLEEP",
                    is_sleeping: true,
                    relay_on: resolvedRelayOn,
                    sensors_powered: false,
                    buzzer_on: false,
                    led_state: "OFF",
                    last_seen: nowIso,
                });

                if (!recentMatching) {
                    void (async () => {
                        await saveSleepLogOffline({
                            client_record_id: clientRecordId,
                            device_id: device.id,
                            device_code: device.device_code,
                            started_at: nowIso,
                            woke_at: null,
                            duration_s: null,
                            trigger_source: triggerSource,
                            wake_source: null,
                            status: "SLEEPING",
                            sync_source: "ONLINE",
                            synced: true,
                        });
                        await syncOfflineDatabaseToSupabase();
                    })().catch(() => undefined);
                }

                return new NextResponse('{"success":true}\n', {
                    status: 200,
                    headers: {
                        "Content-Type": "application/json",
                        "Content-Length": "17",
                    },
                });
            } else {
                // Close ALL open SLEEPING sessions in Supabase (prevents orphaned rows)
                const { data: openSessions, error: findErr } = await admin
                    .from("sleep_logs")
                    .select("id, started_at, client_record_id")
                    .eq("device_id", device.id)
                    .eq("status", "SLEEPING")
                    .order("started_at", { ascending: false });

                if (findErr) {
                    if (isConnectivityError(findErr)) throw findErr;
                    return await handleOfflineSave();
                }

                if (Array.isArray(openSessions) && openSessions.length > 0) {
                    const wakeMs = new Date(nowIso).getTime();
                    for (let idx = 0; idx < openSessions.length; idx++) {
                        const sess = openSessions[idx];
                        const startMs = new Date(sess.started_at).getTime();
                        const durationS =
                            idx === 0 &&
                            typeof body.durationS === "number" &&
                            Number.isFinite(body.durationS) &&
                            body.durationS > 0
                                ? Math.round(body.durationS)
                                : Math.max(1, Math.round((wakeMs - startMs) / 1000));

                        const { error: updErr } = await admin
                            .from("sleep_logs")
                            .update({
                                woke_at: nowIso,
                                duration_s: durationS,
                                wake_source: idx === 0 ? wakeSource : "HARDWARE",
                                status: "COMPLETED",
                            })
                            .eq("id", sess.id);

                        if (updErr && isConnectivityError(updErr)) throw updErr;
                    }
                } else {
                    const durationS =
                        typeof body.durationS === "number" &&
                        Number.isFinite(body.durationS) &&
                        body.durationS > 0
                            ? Math.round(body.durationS)
                            : 1;
                    const startedAt = new Date(
                        new Date(nowIso).getTime() - durationS * 1000,
                    ).toISOString();

                    const { error: createErr } = await admin
                        .from("sleep_logs")
                        .insert({
                            device_id: device.id,
                            started_at: startedAt,
                            woke_at: nowIso,
                            duration_s: durationS,
                            trigger_source: triggerSource,
                            wake_source: wakeSource,
                            status: "COMPLETED",
                            sync_source: syncSource,
                            client_record_id: clientRecordId,
                        });

                    if (createErr && isConnectivityError(createErr)) throw createErr;
                }

                await admin
                    .from("devices")
                    .update({
                        operating_mode: "AUTO",
                        mode_changed_at: nowIso,
                        is_sleeping: false,
                        sleep_state_changed_at: nowIso,
                        relay_on: resolvedRelayOn,
                        sensors_powered: true,
                        led_state: "GREEN",
                        last_seen: nowIso,
                        updated_at: nowIso,
                    })
                    .eq("id", device.id);

                patchCachedDevice(device.id, {
                    operating_mode: "AUTO",
                    is_sleeping: false,
                    relay_on: resolvedRelayOn,
                    sensors_powered: true,
                    led_state: "GREEN",
                    last_seen: nowIso,
                });

                void (async () => {
                    await closeOpenSleepLogOffline(device.id, nowIso, wakeSource, true);
                    await syncOfflineDatabaseToSupabase();
                })().catch(() => undefined);

                return new NextResponse('{"success":true}\n', {
                    status: 200,
                    headers: {
                        "Content-Type": "application/json",
                        "Content-Length": "17",
                    },
                });
            }
        } catch (err) {
            if (isConnectivityError(err)) {
                return await handleOfflineSave();
            }
            console.error("Sleep event handler error:", err);
            return NextResponse.json(
                { error: "Unable to record sleep event." },
                { status: 500 },
            );
        }
    } catch (error) {
        console.error("Unexpected sleep-event error:", error);
        return NextResponse.json(
            { error: "SmartGuard sleep-event service failed." },
            { status: 500 },
        );
    }
}

import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";

import {
    deleteTestingSessionOffline,
    getOfflineDbStatus,
    getOfflineTestingSessions,
    isConnectivityError,
    isSimulatedOfflineEnabled,
    syncOfflineDatabaseToSupabase,
    upsertTestingSessionOffline,
} from "@/lib/offline-db";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export const runtime = "nodejs";

type TestingSessionRow = {
    id: string;
    device_id: string;
    user_id?: string | null;
    started_at: string;
    ended_at: string | null;
    duration_minutes: number | null;
    log_interval_min: number;
    notes: string | null;
    status: "ACTIVE" | "COMPLETED" | string;
    client_record_id?: string | null;
};

/*
 * Exact CpE 414 Page 5 Testing & Data Rubric Calculator (Max 20 points)
 */
function calculateRubricScore(totalHours: number, maxIntervalMin: number): {
    score: number;
    tierLabel: string;
    notes: string;
} {
    const isThreeMin = maxIntervalMin <= 3;

    if (totalHours >= 36) {
        return isThreeMin
            ? { score: 20, tierLabel: ">= 36 hours (3 mins)", notes: "Full points" }
            : { score: 18, tierLabel: ">= 36 hours (4-5 mins)", notes: "Minor deduction for longer log gap" };
    }
    if (totalHours >= 27) {
        return isThreeMin
            ? { score: 16, tierLabel: "27-35 hours (3 mins)", notes: "Slightly shorter testing time" }
            : { score: 14, tierLabel: "27-35 hours (4-5 mins)", notes: "Shorter testing + longer log gap" };
    }
    if (totalHours >= 18) {
        return isThreeMin
            ? { score: 12, tierLabel: "18-26 hours (3 mins)", notes: "Moderate testing duration" }
            : { score: 10, tierLabel: "18-26 hours (4-5 mins)", notes: "Moderate testing + longer gap" };
    }
    if (totalHours >= 9) {
        return isThreeMin
            ? { score: 8, tierLabel: "9-17 hours (3 mins)", notes: "Low testing duration" }
            : { score: 6, tierLabel: "9-17 hours (4-5 mins)", notes: "Low testing + long gap" };
    }
    if (totalHours >= 4) {
        return isThreeMin
            ? { score: 4, tierLabel: "4-8 hours (3 mins)", notes: "Very short testing" }
            : { score: 2, tierLabel: "4-8 hours (4-5 mins)", notes: "Very short + long gap" };
    }

    return {
        score: 0,
        tierLabel: "Under 4 hours",
        notes: "Insufficient or not performed",
    };
}

export async function GET() {
    try {
        const supabase = await createClient();
        const {
            data: { user },
            error: userError,
        } = await supabase.auth.getUser();

        if (userError || !user) {
            return NextResponse.json({ error: "Authentication required." }, { status: 401 });
        }

        const admin = createAdminClient();
        const { data: assignments } = await admin
            .from("user_devices")
            .select("device_id")
            .eq("user_id", user.id);

        const deviceIds = (assignments ?? []).map((a) => String(a.device_id));
        if (deviceIds.length === 0) {
            return NextResponse.json({
                success: true,
                sessions: [],
                summary: {
                    totalMinutes: 0,
                    totalHours: 0,
                    targetHours: 36,
                    progressPct: 0,
                    dominantIntervalMin: 3,
                    rubric: calculateRubricScore(0, 3),
                },
            });
        }

        const offlineSessions = await getOfflineTestingSessions(deviceIds);
        const simulatedOffline = await isSimulatedOfflineEnabled();
        let onlineSessions: TestingSessionRow[] = [];

        if (!simulatedOffline) {
            try {
                const status = await getOfflineDbStatus();
                if (status.pendingTestingSessions > 0) {
                    await syncOfflineDatabaseToSupabase();
                }

                const { data, error } = await admin
                    .from("testing_sessions")
                    .select("*")
                    .in("device_id", deviceIds)
                    .order("started_at", { ascending: false })
                    .limit(100);

                if (!error && Array.isArray(data)) {
                    onlineSessions = data as TestingSessionRow[];
                }
            } catch {
                // Gracefully fall back to local offline testing sessions
            }
        }

        const seenClientIds = new Set(
            onlineSessions
                .map((s) => s.client_record_id)
                .filter((id): id is string => typeof id === "string"),
        );

        const merged: TestingSessionRow[] = [
            ...offlineSessions.filter((s) => !seenClientIds.has(s.client_record_id)),
            ...onlineSessions,
        ].sort(
            (a, b) =>
                new Date(b.started_at).getTime() - new Date(a.started_at).getTime(),
        );

        const nowMs = Date.now();
        let totalMinutes = 0;
        let maxIntervalMin = 3;

        for (const s of merged) {
            if (typeof s.log_interval_min === "number" && s.log_interval_min > maxIntervalMin) {
                maxIntervalMin = s.log_interval_min;
            }
            if (s.status === "COMPLETED" && typeof s.duration_minutes === "number") {
                totalMinutes += Math.max(0, s.duration_minutes);
            } else if (s.status === "ACTIVE") {
                const elapsedMin = Math.max(
                    0,
                    Math.floor((nowMs - new Date(s.started_at).getTime()) / 60_000),
                );
                totalMinutes += elapsedMin;
            }
        }

        const totalHours = Number((totalMinutes / 60).toFixed(2));
        const progressPct = Math.min(100, Number(((totalHours / 36) * 100).toFixed(1)));
        const rubric = calculateRubricScore(totalHours, maxIntervalMin);

        return NextResponse.json({
            success: true,
            sessions: merged,
            summary: {
                totalMinutes,
                totalHours,
                targetHours: 36,
                progressPct,
                dominantIntervalMin: maxIntervalMin,
                rubric,
            },
        });
    } catch (error) {
        console.error("GET /api/testing-sessions failed:", error);
        return NextResponse.json(
            { error: "Unable to load testing sessions." },
            { status: 500 },
        );
    }
}

export async function POST(request: Request) {
    try {
        const supabase = await createClient();
        const {
            data: { user },
            error: userError,
        } = await supabase.auth.getUser();

        if (userError || !user) {
            return NextResponse.json({ error: "Authentication required." }, { status: 401 });
        }

        let body: {
            action?: unknown;
            deviceId?: unknown;
            sessionId?: unknown;
            startedAt?: unknown;
            endedAt?: unknown;
            logIntervalMin?: unknown;
            notes?: unknown;
        };

        try {
            body = await request.json();
        } catch {
            return NextResponse.json({ error: "Invalid request payload." }, { status: 400 });
        }

        const action = typeof body.action === "string" ? body.action.trim().toLowerCase() : "";
        const admin = createAdminClient();
        const simulatedOffline = await isSimulatedOfflineEnabled();

        if (action === "delete") {
            const sessionId = typeof body.sessionId === "string" ? body.sessionId.trim() : "";
            if (!sessionId) {
                return NextResponse.json({ error: "sessionId is required." }, { status: 400 });
            }

            const { data: assignments } = await admin
                .from("user_devices")
                .select("device_id")
                .eq("user_id", user.id);
            const allowedDeviceIds = (assignments ?? []).map((a) => String(a.device_id));
            if (allowedDeviceIds.length === 0) {
                return NextResponse.json({ error: "Device access denied." }, { status: 403 });
            }

            const offlineList = await getOfflineTestingSessions(allowedDeviceIds);
            const localMatch = offlineList.find(
                (s) => s.id === sessionId || s.client_record_id === sessionId,
            );
            if (localMatch) {
                await deleteTestingSessionOffline(sessionId);
            }

            if (!simulatedOffline) {
                try {
                    await admin
                        .from("testing_sessions")
                        .delete()
                        .eq("id", sessionId)
                        .in("device_id", allowedDeviceIds);
                } catch {
                    // Ignore if offline or local-only ID
                }
            }
            return NextResponse.json({ success: true });
        }

        if (action === "stop") {
            const sessionId = typeof body.sessionId === "string" ? body.sessionId.trim() : "";
            const notes =
                typeof body.notes === "string" && body.notes.trim()
                    ? body.notes.trim().slice(0, 300)
                    : null;
            if (!sessionId) {
                return NextResponse.json({ error: "sessionId is required." }, { status: 400 });
            }

            const { data: assignments } = await admin
                .from("user_devices")
                .select("device_id")
                .eq("user_id", user.id);
            const allowedDeviceIds = (assignments ?? []).map((a) => String(a.device_id));
            if (allowedDeviceIds.length === 0) {
                return NextResponse.json({ error: "Device access denied." }, { status: 403 });
            }

            const nowIso = new Date().toISOString();
            let startedAtIso = nowIso;
            let deviceId = typeof body.deviceId === "string" ? body.deviceId : "";
            let logIntervalMin = 3;

            if (!simulatedOffline) {
                try {
                    const { data: existing } = await admin
                        .from("testing_sessions")
                        .select("*")
                        .eq("id", sessionId)
                        .in("device_id", allowedDeviceIds)
                        .maybeSingle();

                    if (existing) {
                        startedAtIso = existing.started_at;
                        deviceId = existing.device_id;
                        logIntervalMin = existing.log_interval_min ?? 3;
                        const durMin = Math.max(
                            1,
                            Math.round(
                                (new Date(nowIso).getTime() - new Date(startedAtIso).getTime()) /
                                    60_000,
                            ),
                        );

                        const { data: updated } = await admin
                            .from("testing_sessions")
                            .update({
                                ended_at: nowIso,
                                duration_minutes: durMin,
                                status: "COMPLETED",
                                notes: notes ?? existing.notes,
                            })
                            .eq("id", sessionId)
                            .in("device_id", allowedDeviceIds)
                            .select("*")
                            .single();

                        await upsertTestingSessionOffline({
                            id: sessionId,
                            client_record_id: existing.client_record_id ?? sessionId,
                            device_id: deviceId,
                            user_id: user.id,
                            started_at: startedAtIso,
                            ended_at: nowIso,
                            duration_minutes: durMin,
                            log_interval_min: logIntervalMin,
                            notes: notes ?? existing.notes ?? null,
                            status: "COMPLETED",
                            synced: true,
                        });

                        return NextResponse.json({ success: true, session: updated });
                    }
                } catch {
                    // Fall through to offline stop
                }
            }

            // Offline session stop
            const offlineList = await getOfflineTestingSessions(allowedDeviceIds);
            const match = offlineList.find(
                (s) => s.id === sessionId || s.client_record_id === sessionId,
            );

            if (!match) {
                return NextResponse.json({ error: "Active session not found." }, { status: 404 });
            }

            const durMin = Math.max(
                1,
                Math.round(
                    (new Date(nowIso).getTime() - new Date(match.started_at).getTime()) / 60_000,
                ),
            );
            const saved = await upsertTestingSessionOffline({
                id: match.id,
                client_record_id: match.client_record_id,
                device_id: match.device_id,
                user_id: match.user_id,
                started_at: match.started_at,
                ended_at: nowIso,
                duration_minutes: durMin,
                log_interval_min: match.log_interval_min,
                notes: notes ?? match.notes,
                status: "COMPLETED",
                synced: false,
            });
            return NextResponse.json({ success: true, session: saved });
        }

        // Start live session OR record manual session
        const deviceId = typeof body.deviceId === "string" ? body.deviceId.trim() : "";
        if (!deviceId) {
            return NextResponse.json({ error: "deviceId is required." }, { status: 400 });
        }

        const { data: access } = await admin
            .from("user_devices")
            .select("access_role")
            .eq("user_id", user.id)
            .eq("device_id", deviceId)
            .maybeSingle();

        if (!access) {
            return NextResponse.json({ error: "Device access denied." }, { status: 403 });
        }

        const rawInterval = Number(body.logIntervalMin ?? 3);
        const logIntervalMin = Math.max(3, Math.min(5, Math.round(rawInterval || 3)));
        const notes =
            typeof body.notes === "string" && body.notes.trim()
                ? body.notes.trim().slice(0, 300)
                : null;
        const clientRecordId = `tst_${randomUUID()}`;

        let startedAtIso = new Date().toISOString();
        let endedAtIso: string | null = null;
        let durationMinutes: number | null = null;
        let status: "ACTIVE" | "COMPLETED" = "ACTIVE";

        if (action === "manual") {
            const start = new Date(String(body.startedAt ?? ""));
            const end = new Date(String(body.endedAt ?? ""));
            if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
                return NextResponse.json(
                    { error: "Valid start and end timestamps are required." },
                    { status: 400 },
                );
            }
            if (end.getTime() <= start.getTime()) {
                return NextResponse.json(
                    { error: "End time must be after start time." },
                    { status: 400 },
                );
            }
            startedAtIso = start.toISOString();
            endedAtIso = end.toISOString();
            durationMinutes = Math.max(
                1,
                Math.round((end.getTime() - start.getTime()) / 60_000),
            );
            status = "COMPLETED";
        }

        if (!simulatedOffline) {
            try {
                const { data: created, error: createErr } = await admin
                    .from("testing_sessions")
                    .insert({
                        device_id: deviceId,
                        user_id: user.id,
                        started_at: startedAtIso,
                        ended_at: endedAtIso,
                        duration_minutes: durationMinutes,
                        log_interval_min: logIntervalMin,
                        notes,
                        status,
                        client_record_id: clientRecordId,
                    })
                    .select("*")
                    .single();

                if (!createErr && created) {
                    await upsertTestingSessionOffline({
                        id: created.id,
                        client_record_id: clientRecordId,
                        device_id: deviceId,
                        user_id: user.id,
                        started_at: startedAtIso,
                        ended_at: endedAtIso,
                        duration_minutes: durationMinutes,
                        log_interval_min: logIntervalMin,
                        notes,
                        status,
                        synced: true,
                    });
                    return NextResponse.json({ success: true, session: created }, { status: 201 });
                }

                if (createErr && !isConnectivityError(createErr)) {
                    // Table not yet migrated in Supabase -> store locally seamlessly!
                }
            } catch {
                // Fall back to local offline store seamlessly
            }
        }

        const offlineSaved = await upsertTestingSessionOffline({
            client_record_id: clientRecordId,
            device_id: deviceId,
            user_id: user.id,
            started_at: startedAtIso,
            ended_at: endedAtIso,
            duration_minutes: durationMinutes,
            log_interval_min: logIntervalMin,
            notes,
            status,
            synced: false,
        });

        return NextResponse.json(
            { success: true, storedOffline: true, session: offlineSaved },
            { status: 201 },
        );
    } catch (error) {
        console.error("POST /api/testing-sessions failed:", error);
        return NextResponse.json(
            { error: "Unable to save testing session." },
            { status: 500 },
        );
    }
}

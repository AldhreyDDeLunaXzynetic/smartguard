import { NextResponse } from "next/server";

import {
    getOfflineDbStatus,
    getOfflineRecordsForDevice,
    isConnectivityError,
    isSimulatedOfflineEnabled,
    syncOfflineDatabaseToSupabase,
} from "@/lib/offline-db";
import { getLiveDeviceSnapshot } from "@/lib/live-telemetry-store";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export const runtime = "nodejs";

type RouteContext = {
    params: Promise<{
        deviceId: string;
    }>;
};

export async function GET(request: Request, context: RouteContext) {
    try {
        const { deviceId } = await context.params;
        const lite = new URL(request.url).searchParams.get("lite") === "1";

        const supabase = await createClient();
        const {
            data: { user },
            error: userError,
        } = await supabase.auth.getUser();

        if (userError || !user) {
            return NextResponse.json(
                { error: "Authentication required." },
                { status: 401 },
            );
        }

        const [offlineBundle, simulatedOffline, preStatus] = await Promise.all([
            getOfflineRecordsForDevice(deviceId),
            isSimulatedOfflineEnabled(),
            getOfflineDbStatus(),
        ]);

        let accessRole: string | null = null;
        let accessRoleVerified = false;
        let onlineDevice: Record<string, unknown> | null = null;
        let onlineSleepLogs: Record<string, unknown>[] = [];
        let onlineLogs: Record<string, unknown>[] = [];
        let onlineScheduledLogs: Record<string, unknown>[] = [];
        let latestSensorCheck: Record<string, unknown> | null = null;
        let recentCommands: Record<string, unknown>[] = [];
        let onlineReachable = !simulatedOffline;

        if (!simulatedOffline) {
            try {
                const admin = createAdminClient();

                // Background-trigger auto-sync instead of blocking UI load
                if (preStatus.pendingTotal > 0) {
                    void syncOfflineDatabaseToSupabase().catch(() => undefined);
                }

                // Verify access & fetch device, commands, (and optional logs) in ONE parallel RTT!
                const [assignRes, devRes, sleepRes, telRes, schedRes, cmdRes] =
                    await Promise.all([
                        admin
                            .from("user_devices")
                            .select("access_role")
                            .eq("user_id", user.id)
                            .eq("device_id", deviceId)
                            .maybeSingle(),
                        admin
                            .from("devices")
                            .select("*")
                            .eq("id", deviceId)
                            .maybeSingle(),
                        lite
                            ? Promise.resolve({ error: null, data: null })
                            : admin
                                  .from("sleep_logs")
                                  .select("*")
                                  .eq("device_id", deviceId)
                                  .order("started_at", { ascending: false })
                                  .limit(30),
                        lite
                            ? Promise.resolve({ error: null, data: null })
                            : admin
                                  .from("telemetry")
                                  .select("*")
                                  .eq("device_id", deviceId)
                                  .order("ts", { ascending: false })
                                  .limit(40),
                        lite
                            ? Promise.resolve({ error: null, data: null })
                            : admin
                                  .from("telemetry")
                                  .select("*")
                                  .eq("device_id", deviceId)
                                  .or("is_scheduled_log.eq.true,operating_mode.eq.SLEEP")
                                  .order("ts", { ascending: false })
                                  .limit(25),
                        admin
                            .from("commands")
                            .select("*")
                            .eq("device_id", deviceId)
                            .order("created_at", { ascending: false })
                            .limit(15),
                    ]);

                if (assignRes.error) {
                    onlineReachable = false;
                    if (isConnectivityError(assignRes.error)) {
                        throw assignRes.error;
                    }
                    console.error(
                        "Operations admin access lookup failed (falling back to user RLS client):",
                        assignRes.error,
                    );
                    const userAssignRes = await supabase
                        .from("user_devices")
                        .select("access_role")
                        .eq("user_id", user.id)
                        .eq("device_id", deviceId)
                        .maybeSingle();

                    if (!userAssignRes.error) {
                        if (!userAssignRes.data) {
                            return NextResponse.json(
                                { error: "You do not have access to this device." },
                                { status: 403 },
                            );
                        }
                        accessRole = userAssignRes.data.access_role ?? "viewer";
                        accessRoleVerified = true;
                    }
                } else if (!assignRes.data) {
                    return NextResponse.json(
                        { error: "You do not have access to this device." },
                        { status: 403 },
                    );
                } else {
                    accessRole = assignRes.data.access_role ?? "viewer";
                    accessRoleVerified = true;
                }

                if (devRes.error) {
                    onlineReachable = false;
                    if (isConnectivityError(devRes.error)) {
                        throw devRes.error;
                    }
                    const userDevRes = await supabase
                        .from("devices")
                        .select("*")
                        .eq("id", deviceId)
                        .maybeSingle();
                    onlineDevice =
                        (userDevRes.data as Record<string, unknown> | null) ?? null;
                } else {
                    onlineDevice = (devRes.data as Record<string, unknown> | null) ?? null;
                }

                if (!sleepRes.error && Array.isArray(sleepRes.data)) {
                    onlineSleepLogs = sleepRes.data as Record<string, unknown>[];
                } else if (!lite && sleepRes.error && !isConnectivityError(sleepRes.error)) {
                    const userSleep = await supabase
                        .from("sleep_logs")
                        .select("*")
                        .eq("device_id", deviceId)
                        .order("started_at", { ascending: false })
                        .limit(30);
                    if (!userSleep.error && Array.isArray(userSleep.data)) {
                        onlineSleepLogs = userSleep.data as Record<string, unknown>[];
                    }
                }

                if (!telRes.error && Array.isArray(telRes.data)) {
                    onlineLogs = telRes.data as Record<string, unknown>[];
                } else if (!lite && telRes.error && !isConnectivityError(telRes.error)) {
                    const userTel = await supabase
                        .from("telemetry")
                        .select("*")
                        .eq("device_id", deviceId)
                        .order("ts", { ascending: false })
                        .limit(40);
                    if (!userTel.error && Array.isArray(userTel.data)) {
                        onlineLogs = userTel.data as Record<string, unknown>[];
                    }
                }

                if (!schedRes.error && Array.isArray(schedRes.data)) {
                    onlineScheduledLogs = schedRes.data as Record<string, unknown>[];
                } else if (!lite && schedRes.error && !isConnectivityError(schedRes.error)) {
                    const userSched = await supabase
                        .from("telemetry")
                        .select("*")
                        .eq("device_id", deviceId)
                        .or("is_scheduled_log.eq.true,operating_mode.eq.SLEEP")
                        .order("ts", { ascending: false })
                        .limit(25);
                    if (!userSched.error && Array.isArray(userSched.data)) {
                        onlineScheduledLogs = userSched.data as Record<string, unknown>[];
                    }
                }

                if (!cmdRes.error && Array.isArray(cmdRes.data)) {
                    recentCommands = cmdRes.data as Record<string, unknown>[];
                } else if (cmdRes.error && !isConnectivityError(cmdRes.error)) {
                    const userCmd = await supabase
                        .from("commands")
                        .select("*")
                        .eq("device_id", deviceId)
                        .order("created_at", { ascending: false })
                        .limit(15);
                    if (!userCmd.error && Array.isArray(userCmd.data)) {
                        recentCommands = userCmd.data as Record<string, unknown>[];
                    }
                }

                latestSensorCheck =
                    recentCommands.find(
                        (c) =>
                            c.command === "READ_SENSORS" &&
                            c.status === "ACKNOWLEDGED",
                    ) ?? null;
            } catch (err) {
                onlineReachable = false;
                if (!isConnectivityError(err)) {
                    console.warn("Operations endpoint partial warning:", err);
                }
            }
        }

        // Merge online + scheduled + unsynced local offline telemetry logs
        const mergeTelemetryLists = (onlineRows: Record<string, unknown>[], filterScheduled: boolean) => {
            const seenClientIds = new Set(
                onlineRows
                    .map((r) => r.client_record_id)
                    .filter((id): id is string => typeof id === "string"),
            );
            const seenKeys = new Set<string>();
            const merged = [
                ...offlineBundle.telemetry
                    .filter(
                        (r) =>
                            !r.synced &&
                            !seenClientIds.has(r.client_record_id) &&
                            (!filterScheduled ||
                                Boolean(r.is_scheduled_log) ||
                                String(r.operating_mode ?? "").toUpperCase() === "SLEEP"),
                    )
                    .map((r): Record<string, unknown> => ({
                        ...r,
                        id: r.client_record_id,
                        _offlinePending: true,
                    })),
                ...onlineRows.map((r): Record<string, unknown> => ({
                    ...r,
                    _offlinePending: false,
                })),
            ].sort(
                (a, b) =>
                    new Date(String(b.ts ?? 0)).getTime() -
                    new Date(String(a.ts ?? 0)).getTime(),
            );

            return merged
                .filter((row) => {
                    const key = String(row.id ?? row.client_record_id ?? row.ts ?? "");
                    if (!key || seenKeys.has(key)) return false;
                    seenKeys.add(key);
                    return true;
                })
                .slice(0, filterScheduled ? 30 : 60);
        };

        const liveSnap = getLiveDeviceSnapshot(deviceId);
        const liveRows = (liveSnap?.telemetryRows ?? []) as unknown as Array<
            Record<string, unknown>
        >;
        const liveSchedRows = liveRows.filter(
            (r) =>
                Boolean(r.is_scheduled_log) ||
                String(r.operating_mode ?? "").toUpperCase() === "SLEEP",
        );

        const mergedLogs: Array<Record<string, unknown>> | undefined = lite
            ? undefined
            : mergeTelemetryLists([...liveRows, ...onlineLogs, ...onlineScheduledLogs], false);

        const mergedScheduledLogs: Array<Record<string, unknown>> | undefined = lite
            ? undefined
            : mergeTelemetryLists([...liveSchedRows, ...onlineScheduledLogs], true);

        // Merge online + unsynced local offline sleep logs
        const mergedSleepLogs: Array<Record<string, unknown>> | undefined = lite
            ? undefined
            : (() => {
                  const seenSleepIds = new Set(
                      onlineSleepLogs
                          .map((r) => r.client_record_id)
                          .filter((id): id is string => typeof id === "string"),
                  );
                  return [
                      ...offlineBundle.sleepLogs
                          .filter((r) => !r.synced && !seenSleepIds.has(r.client_record_id))
                          .map((r): Record<string, unknown> => ({
                              ...r,
                              id: r.client_record_id,
                              _offlinePending: true,
                          })),
                      ...onlineSleepLogs.map((r): Record<string, unknown> => ({
                          ...r,
                          _offlinePending: false,
                      })),
                  ]
                      .sort(
                          (a, b) =>
                              new Date(String(b.started_at ?? 0)).getTime() -
                              new Date(String(a.started_at ?? 0)).getTime(),
                      )
                      .slice(0, 40);
              })();

        const snap = offlineBundle.snapshot;
        const dbLastSeenMs = Date.parse(String(onlineDevice?.last_seen ?? snap?.last_seen ?? 0));
        const liveLastSeenMs = Date.parse(String(liveSnap?.deviceState?.last_seen ?? 0));
        const liveIsNewer =
            Boolean(liveSnap?.deviceState) &&
            (!Number.isFinite(dbLastSeenMs) ||
                (Number.isFinite(liveLastSeenMs) && liveLastSeenMs >= dbLastSeenMs) ||
                (liveSnap?.updatedAtMs ?? 0) > dbLastSeenMs);
        const liveDev = liveIsNewer ? liveSnap?.deviceState : null;

        const deviceState = {
            operating_mode:
                (liveDev?.operating_mode as string) ??
                (onlineDevice?.operating_mode as string) ??
                snap?.operating_mode ??
                "AUTO",
            mode_changed_at:
                (liveDev?.mode_changed_at as string) ??
                (onlineDevice?.mode_changed_at as string) ??
                snap?.mode_changed_at ??
                null,
            is_sleeping: Boolean(
                liveDev?.is_sleeping ??
                    onlineDevice?.is_sleeping ??
                    snap?.is_sleeping ??
                    false,
            ),
            sleep_state_changed_at:
                (liveDev?.sleep_state_changed_at as string) ??
                (onlineDevice?.sleep_state_changed_at as string) ??
                snap?.sleep_state_changed_at ??
                null,
            relay_on: Boolean(
                liveDev?.relay_on ?? onlineDevice?.relay_on ?? snap?.relay_on ?? false,
            ),
            buzzer_on: Boolean(
                liveDev?.buzzer_on ?? onlineDevice?.buzzer_on ?? snap?.buzzer_on ?? false,
            ),
            led_state:
                (liveDev?.led_state as string) ??
                (onlineDevice?.led_state as string) ??
                snap?.led_state ??
                ((liveDev?.safety_state ?? onlineDevice?.safety_state) === "TRIPPED"
                    ? "RED"
                    : "GREEN"),
            led_brightness: Number(
                liveDev?.led_brightness ??
                    onlineDevice?.led_brightness ??
                    snap?.led_brightness ??
                    100,
            ),
            sensors_powered: Boolean(
                liveDev?.sensors_powered ??
                    onlineDevice?.sensors_powered ??
                    snap?.sensors_powered ??
                    !(liveDev?.is_sleeping ?? onlineDevice?.is_sleeping ?? false),
            ),
            log_interval_s: Number(
                liveDev?.log_interval_s ??
                    onlineDevice?.log_interval_s ??
                    snap?.log_interval_s ??
                    180,
            ),
            safety_state:
                (liveDev?.safety_state as string) ??
                (onlineDevice?.safety_state as string) ??
                snap?.safety_state ??
                "OFFLINE",
            trip_reason:
                liveDev && liveDev.trip_reason !== undefined
                    ? liveDev.trip_reason
                    : ((onlineDevice?.trip_reason as string | null) ??
                      snap?.trip_reason ??
                      null),
            last_seen:
                (liveDev?.last_seen as string | null) ??
                (onlineDevice?.last_seen as string | null) ??
                snap?.last_seen ??
                null,
        };

        const syncStatus = await getOfflineDbStatus();

        return NextResponse.json({
            success: true,
            accessRole,
            accessRoleVerified,
            onlineReachable,
            deviceState,
            telemetryLogs: mergedLogs,
            scheduledTelemetryLogs: mergedScheduledLogs,
            sleepLogs: mergedSleepLogs,
            latestSensorCheck,
            recentCommands,
            syncStatus,
        });
    } catch (error) {
        console.error("GET /api/devices/[deviceId]/operations failed:", error);
        return NextResponse.json(
            { error: "Unable to load device operations state." },
            { status: 500 },
        );
    }
}

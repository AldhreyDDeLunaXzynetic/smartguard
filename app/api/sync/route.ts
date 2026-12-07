import { NextResponse } from "next/server";

import {
    getOfflineDbStatus,
    saveTelemetryOffline,
    setSimulatedOfflineMode,
    syncOfflineDatabaseToSupabase,
} from "@/lib/offline-db";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export const runtime = "nodejs";

export async function GET() {
    try {
        const supabase = await createClient();
        const {
            data: { user },
        } = await supabase.auth.getUser();

        if (!user) {
            return NextResponse.json(
                { error: "Authentication required." },
                { status: 401 },
            );
        }

        const status = await getOfflineDbStatus();
        return NextResponse.json({
            success: true,
            status,
        });
    } catch (error) {
        console.error("GET /api/sync failed:", error);
        return NextResponse.json(
            { error: "Unable to read offline database sync status." },
            { status: 500 },
        );
    }
}

export async function POST(request: Request) {
    try {
        const supabase = await createClient();
        const {
            data: { user },
        } = await supabase.auth.getUser();

        if (!user) {
            return NextResponse.json(
                { error: "Authentication required." },
                { status: 401 },
            );
        }

        let body: {
            action?: unknown;
            enabled?: unknown;
            deviceId?: unknown;
        } = {};

        try {
            body = await request.json();
        } catch {
            body = {};
        }

        const action =
            typeof body.action === "string"
                ? body.action.trim().toLowerCase()
                : "sync";

        const verifyOwnerAccess = async (deviceId?: string): Promise<{ ok: boolean; status: number; error?: string }> => {
            try {
                const admin = createAdminClient();
                const query = deviceId
                    ? admin
                          .from("user_devices")
                          .select("access_role")
                          .eq("user_id", user.id)
                          .eq("device_id", deviceId)
                          .eq("access_role", "owner")
                          .limit(1)
                    : admin
                          .from("user_devices")
                          .select("access_role")
                          .eq("user_id", user.id)
                          .eq("access_role", "owner")
                          .limit(1);

                const { data, error } = await query;
                if (!error) {
                    return data && data.length > 0
                        ? { ok: true, status: 200 }
                        : {
                              ok: false,
                              status: 403,
                              error: "Only a device Owner can manage offline failover mode or offline samples.",
                          };
                }
            } catch {
                // Fall through to user RLS client
            }

            const userQuery = deviceId
                ? supabase
                      .from("user_devices")
                      .select("access_role")
                      .eq("user_id", user.id)
                      .eq("device_id", deviceId)
                      .eq("access_role", "owner")
                      .limit(1)
                : supabase
                      .from("user_devices")
                      .select("access_role")
                      .eq("user_id", user.id)
                      .eq("access_role", "owner")
                      .limit(1);

            const { data: userData, error: userErr } = await userQuery;
            if (userErr) {
                return {
                    ok: false,
                    status: 500,
                    error: "Unable to verify device Owner permissions.",
                };
            }
            return userData && userData.length > 0
                ? { ok: true, status: 200 }
                : {
                      ok: false,
                      status: 403,
                      error: "Only a device Owner can manage offline failover mode or offline samples.",
                  };
        };

        if (action === "toggle-offline") {
            const targetDeviceId =
                typeof body.deviceId === "string" && body.deviceId.trim()
                    ? body.deviceId.trim()
                    : undefined;
            const perm = await verifyOwnerAccess(targetDeviceId);
            if (!perm.ok) {
                return NextResponse.json(
                    { error: perm.error },
                    { status: perm.status },
                );
            }

            const enabled = Boolean(body.enabled);
            await setSimulatedOfflineMode(enabled);
            let syncResult = null;
            if (!enabled) {
                syncResult = await syncOfflineDatabaseToSupabase();
            }
            const status = await getOfflineDbStatus();
            return NextResponse.json({
                success: true,
                simulatedOffline: enabled,
                syncResult,
                status,
            });
        }

        if (action === "record-offline-sample" && typeof body.deviceId === "string") {
            const perm = await verifyOwnerAccess(body.deviceId.trim());
            if (!perm.ok) {
                return NextResponse.json(
                    { error: perm.error },
                    { status: perm.status },
                );
            }

            const sample = await saveTelemetryOffline({
                device_id: body.deviceId,
                ts: new Date().toISOString(),
                voltage_v: Number((228.5 + (Math.random() - 0.5) * 3).toFixed(2)),
                current_a: Number((1.45 + (Math.random() - 0.5) * 0.25).toFixed(3)),
                temp_c: Number((31.2 + (Math.random() - 0.5) * 1.4).toFixed(2)),
                power_w: Number((331.3 + (Math.random() - 0.5) * 35).toFixed(2)),
                energy_wh: 412.8,
                relay_on: true,
                buzzer_on: false,
                led_state: "GREEN",
                operating_mode: "AUTO",
                safety_state: "NORMAL",
                uptime_s: 7200,
                is_scheduled_log: true,
                sync_source: "OFFLINE_LOCAL",
                synced: false,
            });

            const status = await getOfflineDbStatus();
            return NextResponse.json({
                success: true,
                sample,
                status,
            });
        }

        // Default action: sync offline records -> online Supabase database
        const syncResult = await syncOfflineDatabaseToSupabase();
        const status = await getOfflineDbStatus();

        return NextResponse.json({
            success: true,
            syncResult,
            status,
        });
    } catch (error) {
        console.error("POST /api/sync failed:", error);
        return NextResponse.json(
            { error: "Offline database sync failed." },
            { status: 500 },
        );
    }
}

import {
    getLiveDeviceSnapshot,
    subscribeLiveDevice,
} from "@/lib/live-telemetry-store";
import { isConnectivityError } from "@/lib/offline-db";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RouteContext = {
    params: Promise<{
        deviceId: string;
    }>;
};

export async function GET(request: Request, context: RouteContext) {
    const { deviceId } = await context.params;
    const supabase = await createClient();
    const {
        data: { user },
        error: userError,
    } = await supabase.auth.getUser();

    if (userError || !user) {
        return new Response(JSON.stringify({ error: "Authentication required." }), {
            status: 401,
            headers: { "Content-Type": "application/json" },
        });
    }

    let hasAccess = false;
    try {
        const admin = createAdminClient();
        const { data: membership, error: memberErr } = await admin
            .from("user_devices")
            .select("access_role")
            .eq("user_id", user.id)
            .eq("device_id", deviceId)
            .maybeSingle();

        if (!memberErr) {
            hasAccess = Boolean(membership);
        } else {
            // Fall back to the user's RLS-enforced client before deciding access
            const { data: userMembership, error: userMemberErr } = await supabase
                .from("user_devices")
                .select("access_role")
                .eq("user_id", user.id)
                .eq("device_id", deviceId)
                .maybeSingle();

            if (userMemberErr) {
                if (isConnectivityError(userMemberErr) && isConnectivityError(memberErr)) {
                    return new Response(
                        JSON.stringify({ error: "Service temporarily offline." }),
                        {
                            status: 503,
                            headers: { "Content-Type": "application/json" },
                        },
                    );
                }
                console.error("SSE stream membership lookup failed:", {
                    adminError: memberErr,
                    userError: userMemberErr,
                });
                return new Response(
                    JSON.stringify({ error: "Unable to verify device access." }),
                    {
                        status: 500,
                        headers: { "Content-Type": "application/json" },
                    },
                );
            }
            hasAccess = Boolean(userMembership);
        }
    } catch (err) {
        if (isConnectivityError(err)) {
            return new Response(
                JSON.stringify({ error: "Service temporarily offline." }),
                {
                    status: 503,
                    headers: { "Content-Type": "application/json" },
                },
            );
        }
        console.error("SSE stream access verification failed:", err);
        return new Response(
            JSON.stringify({ error: "Unable to verify device access." }),
            {
                status: 500,
                headers: { "Content-Type": "application/json" },
            },
        );
    }

    if (!hasAccess) {
        return new Response(JSON.stringify({ error: "Access denied." }), {
            status: 403,
            headers: { "Content-Type": "application/json" },
        });
    }

    const encoder = new TextEncoder();

    const stream = new ReadableStream<Uint8Array>({
        start(controller) {
            let closed = false;

            const sendChunk = (text: string) => {
                if (closed) return;
                try {
                    controller.enqueue(encoder.encode(text));
                } catch {
                    closed = true;
                }
            };

            const initial = getLiveDeviceSnapshot(deviceId);
            if (initial) {
                sendChunk(
                    `data: ${JSON.stringify({
                        type: "init",
                        deviceId,
                        telemetryRows: initial.telemetryRows,
                        deviceState: initial.deviceState,
                        receivedAtMs: initial.updatedAtMs,
                    })}\n\n`,
                );
            } else {
                sendChunk(": connected\n\n");
            }

            const unsubscribe = subscribeLiveDevice(deviceId, (event) => {
                sendChunk(`data: ${JSON.stringify(event)}\n\n`);
            });

            const pingTimer = setInterval(() => {
                sendChunk(": ping\n\n");
            }, 15_000);

            const cleanup = () => {
                if (closed) return;
                closed = true;
                clearInterval(pingTimer);
                unsubscribe();
                try {
                    controller.close();
                } catch {
                    // Already closed
                }
            };

            request.signal.addEventListener("abort", cleanup, { once: true });
        },
    });

    return new Response(stream, {
        status: 200,
        headers: {
            "Content-Type": "text/event-stream; charset=utf-8",
            "Cache-Control": "no-cache, no-transform",
            Connection: "keep-alive",
            "X-Accel-Buffering": "no",
        },
    });
}

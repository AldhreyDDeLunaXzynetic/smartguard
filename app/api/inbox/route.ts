import {
    NextResponse,
} from "next/server";

import {
    createAdminClient,
} from "@/lib/supabase/admin";

import {
    createClient as createServerClient,
} from "@/lib/supabase/server";

export const runtime =
    "nodejs";

export type InboxRequestItem = {
    id: string;
    deviceId: string;
    deviceName: string;
    deviceCode: string;
    deviceLocation: string | null;
    applianceType: string | null;
    imageMode: string;
    imageKey: string | null;
    customImagePath: string | null;
    invitedEmail: string;
    invitedBy: {
        id: string;
        fullName: string;
        email: string;
    };
    requestedRole: "owner" | "viewer";
    status: string;
    createdAt: string;
    expiresAt: string | null;
};

export type InboxSystemMessage = {
    id: string;
    messageType: string;
    title: string;
    body: string;
    relatedDeviceId: string | null;
    relatedDeviceName: string | null;
    relatedInvitationId: string | null;
    metadata: Record<string, unknown>;
    readAt: string | null;
    createdAt: string;
};

/*
 * ============================================================
 * GET /api/inbox
 *
 * Loads:
 * 1. Requests: Pending device invitations for current user.
 * 2. System: Informational system events for current user.
 * 3. Unread counts for navigation badges.
 *
 * Electrical safety alerts NEVER appear here.
 * ============================================================
 */

export async function GET(request: Request) {
    try {
        const { searchParams } = new URL(request.url);
        const countOnly = searchParams.get("countOnly") === "true";

        const supabase = await createServerClient();

        const {
            data: {
                user,
            },
            error: authError,
        } = await supabase.auth.getUser();

        if (authError || !user) {
            return NextResponse.json(
                {
                    error: "Authentication required.",
                },
                {
                    status: 401,
                },
            );
        }

        const userEmail = user.email?.trim().toLowerCase();
        if (!userEmail) {
            return NextResponse.json(
                {
                    error: "User has no verified email.",
                },
                {
                    status: 400,
                },
            );
        }

        const admin = createAdminClient();

        // High-speed count-only mode for shell navigation badges
        if (countOnly) {
            const [invitesCountRes, messagesCountRes] = await Promise.all([
                admin
                    .from("device_invitations")
                    .select("id", { count: "exact", head: true })
                    .or(`recipient_user_id.eq.${user.id},invited_email.ilike.${userEmail}`)
                    .eq("status", "pending"),
                admin
                    .from("inbox_messages")
                    .select("id", { count: "exact", head: true })
                    .eq("user_id", user.id)
                    .is("read_at", null),
            ]);

            const requestsCount = invitesCountRes.count ?? 0;
            const systemCount = messagesCountRes.count ?? 0;

            return NextResponse.json({
                unreadCounts: {
                    total: requestsCount + systemCount,
                    requests: requestsCount,
                    system: systemCount,
                },
            });
        }

        // 1. Fetch pending invitations for this user's email or user id
        const {
            data: rawInvitations,
            error: invitationsError,
        } = await admin
            .from("device_invitations")
            .select(`
                id,
                device_id,
                invited_email,
                recipient_user_id,
                invited_by,
                requested_role,
                status,
                created_at,
                expires_at
            `)
            .or(`recipient_user_id.eq.${user.id},invited_email.ilike.${userEmail}`)
            .eq("status", "pending")
            .order("created_at", { ascending: false });

        if (invitationsError) {
            console.error("SmartGuard inbox invitations query error:", invitationsError);
        }

        const pendingInvites = rawInvitations ?? [];

        // Collect device IDs and inviter IDs
        const deviceIds = Array.from(new Set(pendingInvites.map((i) => i.device_id)));
        const inviterIds = Array.from(new Set(pendingInvites.map((i) => i.invited_by)));

        // Load devices
        type DeviceRecord = {
            id: string;
            name: string;
            device_code: string;
            location?: string | null;
            appliance_type?: string | null;
            image_mode?: string;
            image_key?: string | null;
            custom_image_path?: string | null;
        };
        const deviceMap = new Map<string, DeviceRecord>();
        if (deviceIds.length > 0) {
            const { data: devices } = await admin
                .from("devices")
                .select("id, name, device_code, location, appliance_type, image_mode, image_key, custom_image_path")
                .in("id", deviceIds);

            if (devices) {
                for (const d of devices) {
                    deviceMap.set(d.id, d as DeviceRecord);
                }
            }
        }

        // Load inviter profiles
        const inviterMap = new Map<string, { fullName: string; email: string }>();
        if (inviterIds.length > 0) {
            const { data: profiles } = await admin
                .from("profiles")
                .select("id, full_name, email")
                .in("id", inviterIds);

            if (profiles) {
                for (const p of profiles) {
                    inviterMap.set(p.id, {
                        fullName: p.full_name || "SmartGuard User",
                        email: p.email || "",
                    });
                }
            }

            // Fill missing with auth list only if someone was not in profiles
            const missingInviterIds = inviterIds.filter((id) => !inviterMap.has(id));
            if (missingInviterIds.length > 0) {
                try {
                    const { data: authList } = await admin.auth.admin.listUsers();
                    if (authList?.users) {
                        for (const u of authList.users) {
                            if (!inviterMap.has(u.id)) {
                                inviterMap.set(u.id, {
                                    fullName: (u.user_metadata?.full_name as string) || "SmartGuard User",
                                    email: u.email || "",
                                });
                            }
                        }
                    }
                } catch (e) {
                    console.warn("Could not list auth users for inbox:", e);
                }
            }
        }

        // Format Requests
        const requests: InboxRequestItem[] = pendingInvites.map((inv) => {
            const dev = deviceMap.get(inv.device_id);
            const inviter = inviterMap.get(inv.invited_by) || {
                fullName: "A SmartGuard Owner",
                email: "",
            };

            return {
                id: inv.id,
                deviceId: inv.device_id,
                deviceName: dev?.name || "SmartGuard Device",
                deviceCode: dev?.device_code || "",
                deviceLocation: dev?.location ?? null,
                applianceType: dev?.appliance_type ?? null,
                imageMode: dev?.image_mode ?? "auto",
                imageKey: dev?.image_key ?? null,
                customImagePath: dev?.custom_image_path ?? null,
                invitedEmail: inv.invited_email,
                invitedBy: {
                    id: inv.invited_by,
                    fullName: inviter.fullName,
                    email: inviter.email,
                },
                requestedRole: inv.requested_role as "owner" | "viewer",
                status: inv.status,
                createdAt: inv.created_at,
                expiresAt: inv.expires_at,
            };
        });

        // 2. Fetch System messages
        const {
            data: rawMessages,
            error: messagesError,
        } = await admin
            .from("inbox_messages")
            .select(`
                id,
                message_type,
                title,
                body,
                related_device_id,
                related_invitation_id,
                metadata,
                read_at,
                created_at
            `)
            .eq("recipient_user_id", user.id)
            .order("created_at", { ascending: false })
            .limit(100);

        if (messagesError) {
            console.error("SmartGuard inbox system messages query error:", messagesError);
        }

        const systemMessagesList = rawMessages ?? [];

        // Collect related device IDs from system messages
        const msgDeviceIds = Array.from(
            new Set(
                systemMessagesList
                    .map((m) => m.related_device_id)
                    .filter((id): id is string => typeof id === "string"),
            ),
        );

        if (msgDeviceIds.length > 0) {
            const missingIds = msgDeviceIds.filter((id) => !deviceMap.has(id));
            if (missingIds.length > 0) {
                const { data: moreDevices } = await admin
                    .from("devices")
                    .select("id, name, device_code")
                    .in("id", missingIds);

                if (moreDevices) {
                    for (const d of moreDevices) {
                        deviceMap.set(d.id, d);
                    }
                }
            }
        }

        const systemMessages: InboxSystemMessage[] = systemMessagesList.map((m) => {
            const dev = m.related_device_id ? deviceMap.get(m.related_device_id) : null;
            return {
                id: m.id,
                messageType: m.message_type,
                title: m.title,
                body: m.body,
                relatedDeviceId: m.related_device_id,
                relatedDeviceName: dev?.name || null,
                relatedInvitationId: m.related_invitation_id,
                metadata: m.metadata || {},
                readAt: m.read_at,
                createdAt: m.created_at,
            };
        });

        const unreadSystemCount = systemMessages.filter((m) => !m.readAt).length;
        const requestsCount = requests.length;

        return NextResponse.json(
            {
                requests,
                systemMessages,
                unreadCounts: {
                    requests: requestsCount,
                    system: unreadSystemCount,
                    total: requestsCount + unreadSystemCount,
                },
            },
            {
                status: 200,
            },
        );
    } catch (err) {
        console.error("Unexpected error in inbox GET:", err);
        return NextResponse.json(
            {
                error: "Internal server error.",
            },
            {
                status: 500,
            },
        );
    }
}

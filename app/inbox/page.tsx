import {
    redirect,
} from "next/navigation";

import {
    createClient,
} from "@/lib/supabase/server";

import {
    createAdminClient,
} from "@/lib/supabase/admin";

import InboxClient from "@/components/inbox/inbox-client";

import type {
    InboxRequestItem,
    InboxSystemMessage,
} from "@/app/api/inbox/route";

export default async function InboxPage() {
    const supabase = await createClient();

    const {
        data: {
            user,
        },
        error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
        redirect("/login");
    }

    const userEmail = user.email?.trim().toLowerCase() || "";
    const admin = createAdminClient();

    // 1. Fetch pending invitations
    const { data: rawInvitations } = await admin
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

    const pendingInvites = rawInvitations ?? [];

    const deviceIds = Array.from(new Set(pendingInvites.map((i) => i.device_id)));
    const inviterIds = Array.from(new Set(pendingInvites.map((i) => i.invited_by)));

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
            console.warn("Could not list auth users for initial inbox load:", e);
        }
    }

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
    const { data: rawMessages } = await admin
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

    const systemMessagesList = rawMessages ?? [];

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

    return (
        <InboxClient
            initialRequests={requests}
            initialSystemMessages={systemMessages}
        />
    );
}

import {
    redirect,
} from "next/navigation";

import {
    createClient,
    getServerUser,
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
        user,
        error: authError,
    } = await getServerUser(supabase);

    if (authError || !user) {
        redirect("/login");
    }

    const userEmail = user.email?.trim().toLowerCase() || "";
    const admin = createAdminClient();

    const invitationFilter = userEmail
        ? `recipient_user_id.eq.${user.id},invited_email.ilike.${userEmail}`
        : `recipient_user_id.eq.${user.id}`;

    // 1. Fetch pending invitations and system messages in parallel
    const [{ data: rawInvitations }, { data: rawMessages }] = await Promise.all([
        admin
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
            .or(invitationFilter)
            .eq("status", "pending")
            .order("created_at", { ascending: false }),
        admin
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
            .limit(100),
    ]);

    const pendingInvites = rawInvitations ?? [];
    const systemMessagesList = rawMessages ?? [];

    const allDeviceIds = Array.from(
        new Set([
            ...pendingInvites.map((i) => i.device_id),
            ...systemMessagesList
                .map((m) => m.related_device_id)
                .filter((id): id is string => typeof id === "string"),
        ]),
    );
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
    const inviterMap = new Map<string, { fullName: string; email: string }>();

    const [devicesResult, profilesResult, lookedUpUsers] = await Promise.all([
        allDeviceIds.length > 0
            ? admin
                  .from("devices")
                  .select(
                      "id, name, device_code, location, appliance_type, image_mode, image_key, custom_image_path",
                  )
                  .in("id", allDeviceIds)
            : Promise.resolve({ data: null }),
        inviterIds.length > 0
            ? admin
                  .from("profiles")
                  .select("id, full_name")
                  .in("id", inviterIds)
            : Promise.resolve({ data: null }),
        inviterIds.length > 0
            ? Promise.all(
                  inviterIds.map((id) =>
                      admin.auth.admin
                          .getUserById(id)
                          .catch(() => ({ data: { user: null } })),
                  ),
              )
            : Promise.resolve([]),
    ]);

    if (devicesResult.data) {
        for (const d of devicesResult.data) {
            deviceMap.set(d.id, d as DeviceRecord);
        }
    }

    const profileNameById = new Map<string, string>();
    if (profilesResult.data) {
        for (const p of profilesResult.data) {
            if (p.full_name) {
                profileNameById.set(p.id, p.full_name);
            }
        }
    }

    for (let i = 0; i < inviterIds.length; i++) {
        const id = inviterIds[i];
        const u = lookedUpUsers[i]?.data?.user;
        const fullName =
            profileNameById.get(id) ||
            (u?.user_metadata?.full_name as string) ||
            "SmartGuard User";
        const email = u?.email || "";
        if (profileNameById.has(id) || u) {
            inviterMap.set(id, { fullName, email });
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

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

export type DeviceMember = {
    userId: string;
    fullName: string;
    email: string;
    avatarPath: string | null;
    avatarUrl: string | null;
    accessRole: "owner" | "viewer";
    isPrimaryOwner: boolean;
    joinedAt: string;
    isCurrentUser: boolean;
};

/*
 * ============================================================
 * GET /api/devices/[deviceId]/members
 *
 * List all members and pending invitations for a device.
 * ============================================================
 */

export async function GET(
    _request: Request,
    context: {
        params: Promise<{
            deviceId: string;
        }>;
    },
) {
    try {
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

        const { deviceId } = await context.params;

        if (!deviceId || typeof deviceId !== "string") {
            return NextResponse.json(
                {
                    error: "Device ID is required.",
                },
                {
                    status: 400,
                },
            );
        }

        const admin = createAdminClient();

        // Verify caller access
        const {
            data: callerAssignment,
            error: callerAssignmentError,
        } = await admin
            .from("user_devices")
            .select("access_role, is_primary_owner")
            .eq("user_id", user.id)
            .eq("device_id", deviceId)
            .maybeSingle();

        if (callerAssignmentError) {
            console.error("Members caller assignment lookup failed:", callerAssignmentError);
            return NextResponse.json(
                {
                    error: "Unable to verify device access permissions.",
                },
                {
                    status: 500,
                },
            );
        }

        if (!callerAssignment) {
            return NextResponse.json(
                {
                    error: "You do not have access to this device.",
                },
                {
                    status: 403,
                },
            );
        }

        // Fetch all assigned users
        const {
            data: userDevices,
            error: userDevicesError,
        } = await admin
            .from("user_devices")
            .select(`
                user_id,
                access_role,
                is_primary_owner,
                created_at
            `)
            .eq("device_id", deviceId)
            .order("created_at", { ascending: true });

        if (userDevicesError) {
            console.error("Error loading user_devices:", userDevicesError);
            return NextResponse.json(
                {
                    error: "Failed to load device members.",
                },
                {
                    status: 500,
                },
            );
        }

        const userIds = (userDevices ?? []).map((ud) => ud.user_id);

        // Fetch profiles (public.profiles has id, full_name, avatar_path — no email column)
        // and look up exact auth users per userId so pagination never misses members.
        const [{ data: profiles }, authLookups] = await Promise.all([
            userIds.length > 0
                ? admin
                      .from("profiles")
                      .select("id, full_name, avatar_path")
                      .in("id", userIds)
                : Promise.resolve({ data: [] }),
            Promise.all(
                userIds.map((id) =>
                    admin.auth.admin
                        .getUserById(id)
                        .catch(() => ({ data: { user: null } })),
                ),
            ),
        ]);

        const profileMap = new Map(
            (profiles ?? []).map((p) => [p.id, p]),
        );

        const authUsersMap = new Map<string, { email?: string; fullName?: string }>();
        for (const res of authLookups) {
            const u = res?.data?.user;
            if (u) {
                authUsersMap.set(u.id, {
                    email: u.email,
                    fullName: (u.user_metadata?.full_name as string) || undefined,
                });
            }
        }

        // Generate signed URLs for avatars where applicable
        const members: DeviceMember[] = await Promise.all(
            (userDevices ?? []).map(async (ud) => {
                const profile = profileMap.get(ud.user_id);
                const authUser = authUsersMap.get(ud.user_id);

                const fullName =
                    profile?.full_name ||
                    authUser?.fullName ||
                    (ud.user_id === user.id ? "You" : "SmartGuard Member");

                const email = authUser?.email || "";

                let avatarUrl: string | null = null;
                if (profile?.avatar_path) {
                    const { data: signed } = await admin.storage
                        .from("avatars")
                        .createSignedUrl(profile.avatar_path, 60 * 60 * 24);
                    avatarUrl = signed?.signedUrl ?? null;
                }

                return {
                    userId: ud.user_id,
                    fullName,
                    email,
                    avatarPath: profile?.avatar_path ?? null,
                    avatarUrl,
                    accessRole: ud.access_role as "owner" | "viewer",
                    isPrimaryOwner: ud.is_primary_owner,
                    joinedAt: ud.created_at,
                    isCurrentUser: ud.user_id === user.id,
                };
            }),
        );

        // Sort so Primary Owner is first, then other Owners, then Viewers
        members.sort((a, b) => {
            if (a.isPrimaryOwner) return -1;
            if (b.isPrimaryOwner) return 1;
            if (a.accessRole === "owner" && b.accessRole === "viewer") return -1;
            if (a.accessRole === "viewer" && b.accessRole === "owner") return 1;
            return new Date(a.joinedAt).getTime() - new Date(b.joinedAt).getTime();
        });

        // If caller is Owner, also load pending invitations
        let pendingInvitations: Array<{
            id: string;
            invitedEmail: string;
            requestedRole: string;
            createdAt: string;
            expiresAt: string | null;
        }> = [];

        if (callerAssignment.access_role === "owner") {
            const { data: invites } = await admin
                .from("device_invitations")
                .select("id, invited_email, requested_role, created_at, expires_at")
                .eq("device_id", deviceId)
                .eq("status", "pending")
                .order("created_at", { ascending: false });

            if (invites) {
                pendingInvitations = invites.map((inv) => ({
                    id: inv.id,
                    invitedEmail: inv.invited_email,
                    requestedRole: inv.requested_role,
                    createdAt: inv.created_at,
                    expiresAt: inv.expires_at,
                }));
            }
        }

        return NextResponse.json(
            {
                members,
                pendingInvitations,
                callerRole: callerAssignment.access_role,
                isPrimaryOwner: callerAssignment.is_primary_owner,
            },
            {
                status: 200,
            },
        );
    } catch (err) {
        console.error("Unexpected error in members GET:", err);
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

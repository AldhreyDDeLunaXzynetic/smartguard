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

type InvitationBody = {
    email?: unknown;
    requestedRole?: unknown;
};

/*
 * ============================================================
 * SMARTGUARD DEVICE INVITATIONS API
 *
 * POST /api/devices/[deviceId]/invitations — Invite user (Owner only)
 * GET  /api/devices/[deviceId]/invitations — List invitations (Owner only)
 * ============================================================
 */

export async function POST(
    request: Request,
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

        let body: InvitationBody;
        try {
            body = await request.json();
        } catch {
            return NextResponse.json(
                {
                    error: "Invalid request payload.",
                },
                {
                    status: 400,
                },
            );
        }

        if (
            typeof body.email !== "string" ||
            typeof body.requestedRole !== "string"
        ) {
            return NextResponse.json(
                {
                    error: "Email and requested role are required.",
                },
                {
                    status: 400,
                },
            );
        }

        const invitedEmail = body.email.trim().toLowerCase();
        const requestedRole = body.requestedRole.trim().toLowerCase();

        // Email validation
        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        if (!emailRegex.test(invitedEmail)) {
            return NextResponse.json(
                {
                    error: "Please enter a valid email address.",
                },
                {
                    status: 400,
                },
            );
        }

        // Role validation
        if (requestedRole !== "owner" && requestedRole !== "viewer") {
            return NextResponse.json(
                {
                    error: "Requested role must be either 'owner' or 'viewer'.",
                },
                {
                    status: 400,
                },
            );
        }

        // Prevent self-invitation
        const callerEmail = user.email?.trim().toLowerCase();
        if (callerEmail && callerEmail === invitedEmail) {
            return NextResponse.json(
                {
                    error: "You cannot invite yourself to this device.",
                },
                {
                    status: 400,
                },
            );
        }

        const admin = createAdminClient();

        // Verify caller is an Owner of this device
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
            console.error("Invitation caller assignment lookup error:", callerAssignmentError);
            return NextResponse.json(
                {
                    error: "Unable to verify device access permissions.",
                },
                {
                    status: 500,
                },
            );
        }

        if (!callerAssignment || callerAssignment.access_role !== "owner") {
            return NextResponse.json(
                {
                    error: "Only device Owners can send invitations.",
                },
                {
                    status: 403,
                },
            );
        }

        // Check if device exists
        const {
            data: device,
            error: deviceError,
        } = await admin
            .from("devices")
            .select("id, name, device_code")
            .eq("id", deviceId)
            .maybeSingle();

        if (deviceError || !device) {
            return NextResponse.json(
                {
                    error: "Device not found.",
                },
                {
                    status: 404,
                },
            );
        }

        // Check if the invited email already belongs to a registered user (paginated auth lookup;
        // public.profiles does not have an email column)
        let recipientUserId: string | null = null;
        const perPage = 1000;
        for (let page = 1; page <= 10; page += 1) {
            const { data: authPage, error: listErr } =
                await admin.auth.admin.listUsers({ page, perPage });
            if (listErr || !authPage?.users) {
                break;
            }
            const matchedUser = authPage.users.find(
                (u) => u.email?.trim().toLowerCase() === invitedEmail,
            );
            if (matchedUser) {
                recipientUserId = matchedUser.id;
                break;
            }
            if (authPage.users.length < perPage) {
                break;
            }
        }

        // Check if recipient already has access (user_devices composite PK has no `id` column)
        if (recipientUserId) {
            const { data: existingAccess, error: existingAccessError } = await admin
                .from("user_devices")
                .select("user_id, access_role, is_primary_owner")
                .eq("user_id", recipientUserId)
                .eq("device_id", deviceId)
                .maybeSingle();

            if (existingAccessError) {
                console.error(
                    "Invitation existing access lookup failed:",
                    existingAccessError,
                );
                return NextResponse.json(
                    {
                        error: "Unable to verify existing device membership.",
                    },
                    {
                        status: 500,
                    },
                );
            }

            if (existingAccess) {
                return NextResponse.json(
                    {
                        error: `This user already has access to ${device.name} as a ${existingAccess.access_role}.`,
                    },
                    {
                        status: 400,
                    },
                );
            }
        }

        // Check if there is already an active pending invitation
        const { data: existingInvite } = await admin
            .from("device_invitations")
            .select("id, status")
            .eq("device_id", deviceId)
            .eq("invited_email", invitedEmail)
            .eq("status", "pending")
            .maybeSingle();

        if (existingInvite) {
            return NextResponse.json(
                {
                    error: "An active invitation has already been sent to this email address.",
                },
                {
                    status: 400,
                },
            );
        }

        // Set expiration 7 days in the future
        const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();

        // Create invitation
        const {
            data: newInvitation,
            error: inviteInsertError,
        } = await admin
            .from("device_invitations")
            .insert({
                device_id: deviceId,
                invited_email: invitedEmail,
                recipient_user_id: recipientUserId,
                invited_by: user.id,
                requested_role: requestedRole,
                status: "pending",
                expires_at: expiresAt,
            })
            .select()
            .single();

        if (inviteInsertError) {
            console.error("SmartGuard device invitation insert error:", inviteInsertError);
            return NextResponse.json(
                {
                    error: "Could not create invitation. Please try again.",
                },
                {
                    status: 500,
                },
            );
        }

        return NextResponse.json(
            {
                success: true,
                message: `Invitation sent to ${invitedEmail} as ${requestedRole === "owner" ? "Owner" : "Viewer"}.`,
                invitation: newInvitation,
            },
            {
                status: 201,
            },
        );
    } catch (err) {
        console.error("Unexpected error in device invitations POST:", err);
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

        // Check user access
        const {
            data: assignment,
            error: assignmentError,
        } = await admin
            .from("user_devices")
            .select("access_role, is_primary_owner")
            .eq("user_id", user.id)
            .eq("device_id", deviceId)
            .maybeSingle();

        if (assignmentError) {
            console.error("Invitations GET assignment lookup failed:", assignmentError);
            return NextResponse.json(
                {
                    error: "Unable to verify device access permissions.",
                },
                {
                    status: 500,
                },
            );
        }

        if (!assignment) {
            return NextResponse.json(
                {
                    error: "You do not have access to this device.",
                },
                {
                    status: 403,
                },
            );
        }

        // Viewers can't manage invitations
        if (assignment.access_role !== "owner") {
            return NextResponse.json(
                {
                    error: "Only device Owners can view pending invitations.",
                },
                {
                    status: 403,
                },
            );
        }

        const {
            data: invitations,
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
                responded_at,
                expires_at
            `)
            .eq("device_id", deviceId)
            .order("created_at", { ascending: false });

        if (invitationsError) {
            console.error("SmartGuard device invitations query error:", invitationsError);
            return NextResponse.json(
                {
                    error: "Failed to load invitations.",
                },
                {
                    status: 500,
                },
            );
        }

        return NextResponse.json(
            {
                invitations: invitations ?? [],
            },
            {
                status: 200,
            },
        );
    } catch (err) {
        console.error("Unexpected error in device invitations GET:", err);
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

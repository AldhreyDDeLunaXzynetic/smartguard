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

/*
 * ============================================================
 * ACCEPT DEVICE INVITATION
 *
 * POST /api/invitations/[invitationId]/accept
 * ============================================================
 */

export async function POST(
    _request: Request,
    context: {
        params: Promise<{
            invitationId: string;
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

        const { invitationId } = await context.params;

        if (!invitationId || typeof invitationId !== "string") {
            return NextResponse.json(
                {
                    error: "Invitation ID is required.",
                },
                {
                    status: 400,
                },
            );
        }

        const admin = createAdminClient();

        // 1. Fetch invitation
        const {
            data: invitation,
            error: invitationError,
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
                expires_at
            `)
            .eq("id", invitationId)
            .maybeSingle();

        if (invitationError || !invitation) {
            return NextResponse.json(
                {
                    error: "Invitation not found.",
                },
                {
                    status: 404,
                },
            );
        }

        if (invitation.status !== "pending") {
            return NextResponse.json(
                {
                    error: `This invitation has already been ${invitation.status}.`,
                },
                {
                    status: 400,
                },
            );
        }

        // 2. Expiration check
        if (
            invitation.expires_at &&
            new Date(invitation.expires_at).getTime() < Date.now()
        ) {
            await admin
                .from("device_invitations")
                .update({
                    status: "expired",
                    responded_at: new Date().toISOString(),
                })
                .eq("id", invitationId);

            return NextResponse.json(
                {
                    error: "This invitation has expired.",
                },
                {
                    status: 400,
                },
            );
        }

        // 3. Strict verified email check
        const callerEmail = user.email?.trim().toLowerCase();
        const invitedEmail = invitation.invited_email.trim().toLowerCase();

        if (!callerEmail || callerEmail !== invitedEmail) {
            return NextResponse.json(
                {
                    error: `This invitation was sent to ${invitedEmail}. You are currently signed in as ${callerEmail ?? "an unknown user"}.`,
                },
                {
                    status: 403,
                },
            );
        }

        // 4. Insert/upsert into user_devices
        // Invariant: is_primary_owner is ALWAYS false for accepted invitations
        const now = new Date().toISOString();

        const { error: accessInsertError } = await admin
            .from("user_devices")
            .upsert(
                {
                    user_id: user.id,
                    device_id: invitation.device_id,
                    access_role: invitation.requested_role,
                    is_primary_owner: false,
                    granted_by: invitation.invited_by,
                    created_at: now,
                },
                {
                    onConflict: "user_id,device_id",
                },
            );

        if (accessInsertError) {
            console.error("Failed to grant device access after invite accept:", accessInsertError);

            if (accessInsertError.message?.includes("user_devices_one_owner_per_device")) {
                return NextResponse.json(
                    {
                        error:
                            "This device already has an owner. Run the database migration script in Supabase SQL editor to allow multiple shared Owners, or invite this member as a Viewer.",
                    },
                    {
                        status: 409,
                    },
                );
            }

            return NextResponse.json(
                {
                    error: "Failed to grant device access.",
                },
                {
                    status: 500,
                },
            );
        }

        // 5. Mark invitation accepted
        const { error: inviteUpdateError } = await admin
            .from("device_invitations")
            .update({
                status: "accepted",
                recipient_user_id: user.id,
                responded_at: now,
            })
            .eq("id", invitationId)
            .eq("status", "pending");

        if (inviteUpdateError) {
            console.error("Failed to update invitation status to accepted:", inviteUpdateError);
            return NextResponse.json(
                {
                    error: "Failed to process invitation acceptance.",
                },
                {
                    status: 500,
                },
            );
        }

        // 6. Look up device and recipient name for notification to inviter
        const [{ data: device }, { data: profile }] = await Promise.all([
            admin
                .from("devices")
                .select("name")
                .eq("id", invitation.device_id)
                .maybeSingle(),
            admin
                .from("profiles")
                .select("full_name")
                .eq("id", user.id)
                .maybeSingle(),
        ]);

        const deviceName = device?.name || "SmartGuard Device";
        const responderName =
            profile?.full_name ||
            (user.user_metadata?.full_name as string) ||
            callerEmail;

        const roleDisplay = invitation.requested_role === "owner" ? "Owner" : "Viewer";

        // 7. Send system notification to the inviter
        await admin
            .from("inbox_messages")
            .insert({
                recipient_user_id: invitation.invited_by,
                message_type: "system",
                title: "Device Invitation Accepted",
                body: `${responderName} accepted your invitation to access ${deviceName} as ${roleDisplay}.`,
                related_device_id: invitation.device_id,
                related_invitation_id: invitationId,
                metadata: {
                    action: "invitation_accepted",
                    accepted_by_user_id: user.id,
                    role: invitation.requested_role,
                },
            });

        return NextResponse.json(
            {
                success: true,
                message: `You now have access to ${deviceName} as ${roleDisplay}.`,
                deviceId: invitation.device_id,
            },
            {
                status: 200,
            },
        );
    } catch (err) {
        console.error("Unexpected error in invitation accept:", err);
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

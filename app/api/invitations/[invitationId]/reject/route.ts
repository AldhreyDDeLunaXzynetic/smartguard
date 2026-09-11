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
 * REJECT DEVICE INVITATION
 *
 * POST /api/invitations/[invitationId]/reject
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
                status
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

        // 2. Strict email match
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

        // 3. Mark as rejected
        const now = new Date().toISOString();

        const { error: inviteUpdateError } = await admin
            .from("device_invitations")
            .update({
                status: "rejected",
                recipient_user_id: user.id,
                responded_at: now,
            })
            .eq("id", invitationId)
            .eq("status", "pending");

        if (inviteUpdateError) {
            console.error("Failed to update invitation status to rejected:", inviteUpdateError);
            return NextResponse.json(
                {
                    error: "Failed to decline invitation.",
                },
                {
                    status: 500,
                },
            );
        }

        // 4. Look up device and recipient name for notification to inviter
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

        // 5. Send system notification to the inviter
        await admin
            .from("inbox_messages")
            .insert({
                recipient_user_id: invitation.invited_by,
                message_type: "system",
                title: "Device Invitation Declined",
                body: `${responderName} declined your invitation to access ${deviceName}.`,
                related_device_id: invitation.device_id,
                related_invitation_id: invitationId,
                metadata: {
                    action: "invitation_rejected",
                    rejected_by_user_id: user.id,
                },
            });

        return NextResponse.json(
            {
                success: true,
                message: `Invitation to ${deviceName} was declined.`,
            },
            {
                status: 200,
            },
        );
    } catch (err) {
        console.error("Unexpected error in invitation reject:", err);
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

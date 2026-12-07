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
 * CANCEL DEVICE INVITATION
 *
 * POST /api/devices/[deviceId]/invitations/[invitationId]/cancel
 *
 * OWNER ONLY
 * ============================================================
 */

export async function POST(
    _request: Request,
    context: {
        params: Promise<{
            deviceId: string;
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

        const { deviceId, invitationId } = await context.params;

        if (!deviceId || !invitationId) {
            return NextResponse.json(
                {
                    error: "Device ID and Invitation ID are required.",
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
            console.error("Cancel invite caller lookup failed:", callerAssignmentError);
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
                    error: "Only device Owners can cancel invitations.",
                },
                {
                    status: 403,
                },
            );
        }

        // Verify invitation exists and is pending
        const {
            data: invitation,
            error: inviteError,
        } = await admin
            .from("device_invitations")
            .select("id, status, invited_email")
            .eq("id", invitationId)
            .eq("device_id", deviceId)
            .maybeSingle();

        if (inviteError) {
            console.error("Cancel invite lookup failed:", inviteError);
            return NextResponse.json(
                {
                    error: "Unable to load invitation.",
                },
                {
                    status: 500,
                },
            );
        }

        if (!invitation) {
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
                    error: `Cannot cancel an invitation with status '${invitation.status}'.`,
                },
                {
                    status: 400,
                },
            );
        }

        // Update status to cancelled
        const { error: updateError } = await admin
            .from("device_invitations")
            .update({
                status: "cancelled",
                responded_at: new Date().toISOString(),
            })
            .eq("id", invitationId);

        if (updateError) {
            console.error("Failed to cancel invitation:", updateError);
            return NextResponse.json(
                {
                    error: "Failed to cancel invitation.",
                },
                {
                    status: 500,
                },
            );
        }

        return NextResponse.json(
            {
                success: true,
                message: `Invitation to ${invitation.invited_email} has been cancelled.`,
            },
            {
                status: 200,
            },
        );
    } catch (err) {
        console.error("Unexpected error in cancel invitation:", err);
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

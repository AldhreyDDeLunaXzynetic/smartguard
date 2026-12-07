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

type UpdateMemberBody = {
    role?: unknown;
};

/*
 * ============================================================
 * SMARTGUARD DEVICE MEMBER MANAGEMENT
 *
 * PATCH  /api/devices/[deviceId]/members/[memberUserId] — Change member role (Owner only)
 * DELETE /api/devices/[deviceId]/members/[memberUserId] — Remove member or leave device
 * ============================================================
 */

export async function PATCH(
    request: Request,
    context: {
        params: Promise<{
            deviceId: string;
            memberUserId: string;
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

        const { deviceId, memberUserId } = await context.params;

        if (!deviceId || !memberUserId) {
            return NextResponse.json(
                {
                    error: "Device ID and Member User ID are required.",
                },
                {
                    status: 400,
                },
            );
        }

        let body: UpdateMemberBody;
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

        if (typeof body.role !== "string") {
            return NextResponse.json(
                {
                    error: "Role is required.",
                },
                {
                    status: 400,
                },
            );
        }

        const newRole = body.role.trim().toLowerCase();
        if (newRole !== "owner" && newRole !== "viewer") {
            return NextResponse.json(
                {
                    error: "Role must be 'owner' or 'viewer'.",
                },
                {
                    status: 400,
                },
            );
        }

        const admin = createAdminClient();

        // 1. Verify caller is an Owner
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
            console.error("Member PATCH caller lookup failed:", callerAssignmentError);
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
                    error: "Only device Owners can change member roles.",
                },
                {
                    status: 403,
                },
            );
        }

        // 2. Look up target member
        const {
            data: targetAssignment,
            error: targetAssignmentError,
        } = await admin
            .from("user_devices")
            .select("access_role, is_primary_owner")
            .eq("user_id", memberUserId)
            .eq("device_id", deviceId)
            .maybeSingle();

        if (targetAssignmentError) {
            console.error("Member PATCH target lookup failed:", targetAssignmentError);
            return NextResponse.json(
                {
                    error: "Unable to load device member.",
                },
                {
                    status: 500,
                },
            );
        }

        if (!targetAssignment) {
            return NextResponse.json(
                {
                    error: "Member not found on this device.",
                },
                {
                    status: 404,
                },
            );
        }

        // 3. Primary Owner cannot be demoted or changed
        if (targetAssignment.is_primary_owner) {
            return NextResponse.json(
                {
                    error: "The Primary Owner's role cannot be modified. Primary ownership must be formally transferred.",
                },
                {
                    status: 403,
                },
            );
        }

        // 4. Update target's role
        const { error: updateError } = await admin
            .from("user_devices")
            .update({
                access_role: newRole,
            })
            .eq("user_id", memberUserId)
            .eq("device_id", deviceId);

        if (updateError) {
            console.error("Failed to update member role:", updateError);
            return NextResponse.json(
                {
                    error: "Failed to update member role.",
                },
                {
                    status: 500,
                },
            );
        }

        // 5. Look up device name for notification
        const { data: device } = await admin
            .from("devices")
            .select("name")
            .eq("id", deviceId)
            .maybeSingle();

        const deviceName = device?.name || "SmartGuard Device";

        // 6. Send system notification to target user
        await admin
            .from("inbox_messages")
            .insert({
                recipient_user_id: memberUserId,
                message_type: "system",
                title: "Access Role Updated",
                body: `Your access permissions for ${deviceName} were changed to ${newRole === "owner" ? "Owner" : "Viewer"}.`,
                related_device_id: deviceId,
                metadata: {
                    action: "role_change",
                    new_role: newRole,
                    updated_by: user.id,
                },
            });

        return NextResponse.json(
            {
                success: true,
                message: `Member role updated to ${newRole === "owner" ? "Owner" : "Viewer"}.`,
            },
            {
                status: 200,
            },
        );
    } catch (err) {
        console.error("Unexpected error in PATCH member:", err);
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

export async function DELETE(
    _request: Request,
    context: {
        params: Promise<{
            deviceId: string;
            memberUserId: string;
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

        const { deviceId, memberUserId } = await context.params;

        if (!deviceId || !memberUserId) {
            return NextResponse.json(
                {
                    error: "Device ID and Member User ID are required.",
                },
                {
                    status: 400,
                },
            );
        }

        const admin = createAdminClient();

        // 1. Verify caller assignment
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
            console.error("Member DELETE caller lookup failed:", callerAssignmentError);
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

        const isSelfLeaving = user.id === memberUserId;

        // If not self leaving, caller must be Owner
        if (!isSelfLeaving && callerAssignment.access_role !== "owner") {
            return NextResponse.json(
                {
                    error: "Only device Owners can remove members.",
                },
                {
                    status: 403,
                },
            );
        }

        // 2. Look up target member
        const {
            data: targetAssignment,
            error: targetAssignmentError,
        } = await admin
            .from("user_devices")
            .select("access_role, is_primary_owner")
            .eq("user_id", memberUserId)
            .eq("device_id", deviceId)
            .maybeSingle();

        if (targetAssignmentError) {
            console.error("Member DELETE target lookup failed:", targetAssignmentError);
            return NextResponse.json(
                {
                    error: "Unable to load device member.",
                },
                {
                    status: 500,
                },
            );
        }

        if (!targetAssignment) {
            return NextResponse.json(
                {
                    error: "Member not found on this device.",
                },
                {
                    status: 404,
                },
            );
        }

        // 3. Primary Owner CAN NEVER be removed
        if (targetAssignment.is_primary_owner) {
            return NextResponse.json(
                {
                    error: "The Primary Owner cannot be removed from the device.",
                },
                {
                    status: 403,
                },
            );
        }

        // 4. Delete user_devices row
        const { error: deleteError } = await admin
            .from("user_devices")
            .delete()
            .eq("user_id", memberUserId)
            .eq("device_id", deviceId);

        if (deleteError) {
            console.error("Failed to remove member:", deleteError);
            return NextResponse.json(
                {
                    error: "Failed to remove member from device.",
                },
                {
                    status: 500,
                },
            );
        }

        // 5. Look up device name
        const { data: device } = await admin
            .from("devices")
            .select("name")
            .eq("id", deviceId)
            .maybeSingle();

        const deviceName = device?.name || "SmartGuard Device";

        // 6. Send notification if removed by another user
        if (!isSelfLeaving) {
            await admin
                .from("inbox_messages")
                .insert({
                    recipient_user_id: memberUserId,
                    message_type: "system",
                    title: "Removed from Device",
                    body: `You were removed from ${deviceName}. You no longer have access to this device.`,
                    related_device_id: deviceId,
                    metadata: {
                        action: "member_removed",
                        removed_by: user.id,
                    },
                });
        }

        return NextResponse.json(
            {
                success: true,
                message: isSelfLeaving
                    ? `You have left ${deviceName}.`
                    : `Member removed from ${deviceName}.`,
            },
            {
                status: 200,
            },
        );
    } catch (err) {
        console.error("Unexpected error in DELETE member:", err);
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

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

type TransferBody = {
    newPrimaryUserId?: unknown;
};

/*
 * ============================================================
 * TRANSFER PRIMARY OWNERSHIP
 *
 * POST /api/devices/[deviceId]/transfer-primary
 *
 * PRIMARY OWNER ONLY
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

        let body: TransferBody;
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
            typeof body.newPrimaryUserId !== "string" ||
            !body.newPrimaryUserId.trim()
        ) {
            return NextResponse.json(
                {
                    error: "Target user ID is required.",
                },
                {
                    status: 400,
                },
            );
        }

        const newPrimaryUserId = body.newPrimaryUserId.trim();

        if (newPrimaryUserId === user.id) {
            return NextResponse.json(
                {
                    error: "You are already the Primary Owner.",
                },
                {
                    status: 400,
                },
            );
        }

        const admin = createAdminClient();

        // 1. Verify caller is the PRIMARY OWNER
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
            console.error("Transfer primary caller lookup failed:", callerAssignmentError);
            return NextResponse.json(
                {
                    error: "Unable to verify device access permissions.",
                },
                {
                    status: 500,
                },
            );
        }

        if (
            !callerAssignment ||
            !callerAssignment.is_primary_owner
        ) {
            return NextResponse.json(
                {
                    error: "Only the current Primary Owner can transfer primary ownership of this device.",
                },
                {
                    status: 403,
                },
            );
        }

        // 2. Look up target member on this device
        const {
            data: targetAssignment,
            error: targetAssignmentError,
        } = await admin
            .from("user_devices")
            .select("access_role, is_primary_owner")
            .eq("user_id", newPrimaryUserId)
            .eq("device_id", deviceId)
            .maybeSingle();

        if (targetAssignmentError) {
            console.error("Transfer primary target lookup failed:", targetAssignmentError);
            return NextResponse.json(
                {
                    error: "Unable to verify target device member.",
                },
                {
                    status: 500,
                },
            );
        }

        if (!targetAssignment) {
            return NextResponse.json(
                {
                    error: "The recipient user must already be an assigned member of this device.",
                },
                {
                    status: 400,
                },
            );
        }

        // 3. Fetch device and user details for notifications
        const { data: device } = await admin
            .from("devices")
            .select("name")
            .eq("id", deviceId)
            .maybeSingle();

        const deviceName = device?.name || "SmartGuard Device";

        // 4. Update caller to regular Owner (is_primary_owner = false)
        const { error: demoteCallerError } = await admin
            .from("user_devices")
            .update({
                is_primary_owner: false,
                access_role: "owner",
            })
            .eq("user_id", user.id)
            .eq("device_id", deviceId);

        if (demoteCallerError) {
            console.error("Failed to update previous primary owner:", demoteCallerError);
            return NextResponse.json(
                {
                    error: "Failed to initiate primary ownership transfer.",
                },
                {
                    status: 500,
                },
            );
        }

        // 5. Update target to Primary Owner
        const { error: promoteTargetError } = await admin
            .from("user_devices")
            .update({
                is_primary_owner: true,
                access_role: "owner",
            })
            .eq("user_id", newPrimaryUserId)
            .eq("device_id", deviceId);

        if (promoteTargetError) {
            console.error("Failed to promote new primary owner, rolling back:", promoteTargetError);
            // Rollback
            await admin
                .from("user_devices")
                .update({
                    is_primary_owner: true,
                    access_role: "owner",
                })
                .eq("user_id", user.id)
                .eq("device_id", deviceId);

            return NextResponse.json(
                {
                    error: "Failed to complete primary ownership transfer.",
                },
                {
                    status: 500,
                },
            );
        }

        // 6. Send inbox notifications
        await admin
            .from("inbox_messages")
            .insert([
                {
                    recipient_user_id: newPrimaryUserId,
                    message_type: "system",
                    title: "Primary Ownership Granted",
                    body: `You are now the Primary Owner of ${deviceName}.`,
                    related_device_id: deviceId,
                    metadata: {
                        action: "primary_ownership_received",
                        transferred_by: user.id,
                    },
                },
                {
                    recipient_user_id: user.id,
                    message_type: "system",
                    title: "Primary Ownership Transferred",
                    body: `Primary ownership of ${deviceName} has been transferred. You remain a Shared Owner.`,
                    related_device_id: deviceId,
                    metadata: {
                        action: "primary_ownership_transferred",
                        transferred_to: newPrimaryUserId,
                    },
                },
            ]);

        return NextResponse.json(
            {
                success: true,
                message: `Primary ownership of ${deviceName} was successfully transferred.`,
            },
            {
                status: 200,
            },
        );
    } catch (err) {
        console.error("Unexpected error in transfer-primary:", err);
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

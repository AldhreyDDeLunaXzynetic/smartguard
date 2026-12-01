import {
    NextResponse,
} from "next/server";

import {
    createClient as createAdminClient,
} from "@supabase/supabase-js";

import {
    createClient as createServerClient,
} from "@/lib/supabase/server";

import {
    APPLIANCE_OPTIONS,
    detectApplianceImage,
} from "@/lib/appliance-images";


type UpdateBody = {
    name?: unknown;
    location?: unknown;
    imageMode?: unknown;
    imageKey?: unknown;
};


/*
 * ============================================================
 * SMARTGUARD DEVICE SETTINGS
 *
 * PATCH /api/devices/[deviceId]
 *
 * OWNER ONLY
 * ============================================================
 */

export async function PATCH(
    request: Request,

    context: {
        params:
        Promise<{
            deviceId: string;
        }>;
    },
) {

    /*
     * ========================================================
     * 1. AUTHENTICATE
     * ========================================================
     */

    const supabase =
        await createServerClient();


    const {
        data: {
            user,
        },
        error:
        authError,
    } =
        await supabase
            .auth
            .getUser();


    if (
        authError ||
        !user
    ) {

        return NextResponse.json(
            {
                error:
                    "Authentication required.",
            },
            {
                status: 401,
            },
        );

    }


    /*
     * ========================================================
     * 2. DEVICE UUID
     * ========================================================
     */

    const {
        deviceId,
    } =
        await context.params;


    if (
        !deviceId ||
        typeof deviceId !==
        "string"
    ) {

        return NextResponse.json(
            {
                error:
                    "Device ID is required.",
            },
            {
                status: 400,
            },
        );

    }


    /*
     * ========================================================
     * 3. SERVER CONFIGURATION
     * ========================================================
     */

    const supabaseUrl =
        process.env
            .NEXT_PUBLIC_SUPABASE_URL;


    const serviceRoleKey =
        process.env
            .SUPABASE_SERVICE_ROLE_KEY;


    if (
        !supabaseUrl ||
        !serviceRoleKey
    ) {

        console.error(
            "SmartGuard device settings configuration missing.",
            {
                hasSupabaseUrl:
                    Boolean(
                        supabaseUrl,
                    ),

                hasServiceRoleKey:
                    Boolean(
                        serviceRoleKey,
                    ),
            },
        );


        return NextResponse.json(
            {
                error:
                    "Device management is temporarily unavailable.",
            },
            {
                status: 500,
            },
        );

    }


    /*
     * ========================================================
     * 4. ADMIN CLIENT
     * ========================================================
     */

    const admin =
        createAdminClient(
            supabaseUrl,
            serviceRoleKey,
            {
                auth: {

                    persistSession:
                        false,

                    autoRefreshToken:
                        false,

                    detectSessionInUrl:
                        false,

                },
            },
        );


    /*
     * ========================================================
     * 5. VERIFY USER ACCESS
     * ========================================================
     */

    const {
        data:
        assignment,
        error:
        assignmentError,
    } =
        await admin
            .from(
                "user_devices",
            )
            .select(
                `
                user_id,
                device_id,
                access_role,
                is_primary_owner
                `,
            )
            .eq(
                "user_id",
                user.id,
            )
            .eq(
                "device_id",
                deviceId,
            )
            .maybeSingle();


    if (assignmentError) {

        console.error(
            "SmartGuard device assignment lookup failed:",
            {
                message:
                    assignmentError.message,

                code:
                    assignmentError.code,

                details:
                    assignmentError.details,

                hint:
                    assignmentError.hint,

                userId:
                    user.id,

                deviceId,
            },
        );


        return NextResponse.json(
            {
                error:
                    "Unable to verify device permissions.",
            },
            {
                status: 500,
            },
        );

    }


    if (!assignment) {

        return NextResponse.json(
            {
                error:
                    "You do not have access to this device.",
            },
            {
                status: 403,
            },
        );

    }


    /*
     * ========================================================
     * 6. OWNER REQUIRED
     * ========================================================
     */

    if (
        assignment.access_role !==
        "owner"
    ) {

        return NextResponse.json(
            {
                error:
                    "Viewer access is read-only. Only an Owner can edit this device.",
            },
            {
                status: 403,
            },
        );

    }


    /*
     * ========================================================
     * 7. READ REQUEST
     * ========================================================
     */

    let body:
        UpdateBody |
        null =
        null;


    try {

        body =
            await request
                .json();

    } catch {

        return NextResponse.json(
            {
                error:
                    "Invalid device update request.",
            },
            {
                status: 400,
            },
        );

    }


    /*
     * ========================================================
     * 8. DEVICE NAME
     * ========================================================
     */

    const name =
        typeof body
            ?.name ===
            "string"
            ? body
                .name
                .trim()
            : "";


    if (
        name.length <
        2
    ) {

        return NextResponse.json(
            {
                error:
                    "Device name must contain at least 2 characters.",
            },
            {
                status: 400,
            },
        );

    }


    if (
        name.length >
        80
    ) {

        return NextResponse.json(
            {
                error:
                    "Device name cannot exceed 80 characters.",
            },
            {
                status: 400,
            },
        );

    }


    /*
     * ========================================================
     * 9. LOCATION
     * ========================================================
     */

    const location =
        typeof body
            ?.location ===
            "string"
            ? body
                .location
                .trim()
            : "";


    if (
        location.length >
        120
    ) {

        return NextResponse.json(
            {
                error:
                    "Location cannot exceed 120 characters.",
            },
            {
                status: 400,
            },
        );

    }


    /*
     * ========================================================
     * 10. CONFIRM DEVICE EXISTS
     * ========================================================
     */

    const {
        data:
        existingDevice,
        error:
        deviceLookupError,
    } =
        await admin
            .from(
                "devices",
            )
            .select(
                `
                id,
                name,
                pairing_id,
                image_mode,
                image_key,
                custom_image_path
                `,
            )
            .eq(
                "id",
                deviceId,
            )
            .maybeSingle();


    if (deviceLookupError) {

        console.error(
            "SmartGuard device existence lookup failed:",
            {
                message:
                    deviceLookupError.message,

                code:
                    deviceLookupError.code,

                details:
                    deviceLookupError.details,

                hint:
                    deviceLookupError.hint,

                deviceId,
            },
        );


        return NextResponse.json(
            {
                error:
                    "Unable to verify this SmartGuard device.",
            },
            {
                status: 500,
            },
        );

    }


    if (!existingDevice) {

        return NextResponse.json(
            {
                error:
                    "SmartGuard device not found.",
            },
            {
                status: 404,
            },
        );

    }


    /*
     * ========================================================
     * 11. IMAGE MODE & KEY
     * ========================================================
     */

    const rawImageMode =
        typeof body
            ?.imageMode ===
            "string"
            ? body
                .imageMode
                .trim()
                .toLowerCase()
            : undefined;


    let imageMode:
        "auto" |
        "builtin" |
        "custom";

    let imageKey:
        string;


    if (
        rawImageMode ===
        "custom"
    ) {

        if (
            !existingDevice.custom_image_path
        ) {

            return NextResponse.json(
                {
                    error:
                        "Upload a custom photo first before selecting custom photo mode.",
                },
                {
                    status: 400,
                },
            );

        }


        imageMode =
            "custom";

        const requestedKey =
            typeof body
                ?.imageKey ===
                "string"
                ? body
                    .imageKey
                    .trim()
                : "";

        const validBuiltinKey =
            APPLIANCE_OPTIONS.some(
                (
                    option,
                ) =>
                    option.key ===
                    requestedKey,
            );


        imageKey =
            validBuiltinKey
                ? requestedKey
                : (existingDevice.image_key ??
                    detectApplianceImage(
                        name,
                    ));

    } else if (
        rawImageMode ===
        "builtin"
    ) {

        const requestedKey =
            typeof body
                ?.imageKey ===
                "string"
                ? body
                    .imageKey
                    .trim()
                : "";


        const validImage =
            APPLIANCE_OPTIONS.some(
                (
                    option,
                ) =>
                    option.key ===
                    requestedKey,
            );


        if (!validImage) {

            return NextResponse.json(
                {
                    error:
                        "Select a valid SmartGuard appliance type.",
                },
                {
                    status: 400,
                },
            );

        }


        imageMode =
            "builtin";

        imageKey =
            requestedKey;

    } else if (
        rawImageMode ===
        "auto"
    ) {

        imageMode =
            "auto";

        imageKey =
            detectApplianceImage(
                name,
            );

    } else {

        imageMode =
            existingDevice.image_mode ===
                "builtin" ||
            existingDevice.image_mode ===
                "custom"
                ? existingDevice.image_mode
                : "auto";


        if (
            imageMode ===
            "builtin" &&
            existingDevice.image_key
        ) {

            imageKey =
                existingDevice.image_key;

        } else {

            imageKey =
                detectApplianceImage(
                    name,
                );

        }

    }


    /*
     * ========================================================
     * 12. UPDATE DEVICE
     * ========================================================
     */

    const {
        data:
        updatedDevice,
        error:
        updateError,
    } =
        await admin
            .from(
                "devices",
            )
            .update({

                name,

                location:
                    location.length >
                        0
                        ? location
                        : null,

                appliance_type:
                    imageKey,

                image_mode:
                    imageMode,

                image_key:
                    imageKey,

                updated_at:
                    new Date()
                        .toISOString(),

            })
            .eq(
                "id",
                deviceId,
            )
            .select(
                `
                id,
                pairing_id,
                device_code,
                name,
                location,
                appliance_type,
                image_mode,
                image_key,
                custom_image_path,
                safety_state,
                relay_on,
                last_seen
                `,
            )
            .maybeSingle();


    /*
     * ========================================================
     * 13. UPDATE FAILURE
     * ========================================================
     */

    if (updateError) {

        console.error(
            "SmartGuard device update failed:",
            {
                message:
                    updateError.message,

                code:
                    updateError.code,

                details:
                    updateError.details,

                hint:
                    updateError.hint,

                deviceId,

                pairingId:
                    existingDevice
                        .pairing_id,
            },
        );


        return NextResponse.json(
            {
                error:
                    process.env.NODE_ENV ===
                        "development"
                        ? `Unable to save device settings. ${updateError.code ?? ""} ${updateError.message ?? ""}`.trim()
                        : "Unable to save device settings.",
            },
            {
                status: 500,
            },
        );

    }


    if (!updatedDevice) {

        console.error(
            "SmartGuard device update returned no row.",
            {
                deviceId,
            },
        );


        return NextResponse.json(
            {
                error:
                    "SmartGuard could not confirm the saved device settings.",
            },
            {
                status: 500,
            },
        );

    }


    /*
     * ========================================================
     * 14. SUCCESS
     * ========================================================
     */

    return NextResponse.json(
        {
            success:
                true,

            message:
                "Device settings saved.",

            device:
                updatedDevice,
        },
        {
            status: 200,
        },
    );

}


/*
 * ============================================================
 * DELETE /api/devices/[deviceId]
 *
 * - Primary Owner (or sole remaining Owner):
 *     Removes ownership from this device and releases it for clean
 *     re-adoption by another user (re-activates is_pairable +
 *     device_pairing_secrets), while preserving hardware API
 *     credentials, historical telemetry readings, and any existing
 *     non-owner Viewer read access.
 * - Co-Owner (non-primary) or Viewer:
 *     Removes only the caller's own assignment (leaves device).
 * ============================================================
 */

export async function DELETE(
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
            data: { user },
            error: authError,
        } = await supabase.auth.getUser();

        if (authError || !user) {
            return NextResponse.json(
                { error: "Authentication required." },
                { status: 401 },
            );
        }

        const { deviceId } = await context.params;
        if (!deviceId || typeof deviceId !== "string") {
            return NextResponse.json(
                { error: "Device ID is required." },
                { status: 400 },
            );
        }

        const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
        const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
        if (!supabaseUrl || !serviceRoleKey) {
            return NextResponse.json(
                { error: "Device management is temporarily unavailable." },
                { status: 500 },
            );
        }

        const admin = createAdminClient(supabaseUrl, serviceRoleKey, {
            auth: {
                persistSession: false,
                autoRefreshToken: false,
                detectSessionInUrl: false,
            },
        });

        const [assignRes, allMembersRes, deviceRes] = await Promise.all([
            admin
                .from("user_devices")
                .select("user_id, device_id, access_role, is_primary_owner")
                .eq("user_id", user.id)
                .eq("device_id", deviceId)
                .maybeSingle(),
            admin
                .from("user_devices")
                .select("user_id, access_role, is_primary_owner")
                .eq("device_id", deviceId),
            admin
                .from("devices")
                .select("id, name, pairing_id, device_code")
                .eq("id", deviceId)
                .maybeSingle(),
        ]);

        if (assignRes.error || allMembersRes.error || deviceRes.error) {
            console.error("SmartGuard device delete lookup failed:", {
                assignErr: assignRes.error,
                membersErr: allMembersRes.error,
                deviceErr: deviceRes.error,
                deviceId,
                userId: user.id,
            });
            return NextResponse.json(
                { error: "Unable to verify device permissions." },
                { status: 500 },
            );
        }

        const caller = assignRes.data;
        if (!caller) {
            return NextResponse.json(
                { error: "You do not have access to this device." },
                { status: 403 },
            );
        }

        const device = deviceRes.data;
        if (!device) {
            return NextResponse.json(
                { error: "SmartGuard device not found." },
                { status: 404 },
            );
        }

        const allMembers = allMembersRes.data ?? [];
        const owners = allMembers.filter((m) => m.access_role === "owner");
        const viewers = allMembers.filter((m) => m.access_role !== "owner");
        const isCallerOwner = caller.access_role === "owner";
        const isReleasingDevice =
            Boolean(caller.is_primary_owner) ||
            (isCallerOwner && owners.length <= 1);

        // Non-primary co-owner or viewer: remove only caller's own membership
        if (!isReleasingDevice) {
            const { error: leaveError } = await admin
                .from("user_devices")
                .delete()
                .eq("device_id", deviceId)
                .eq("user_id", user.id);

            if (leaveError) {
                console.error("SmartGuard device leave failed:", leaveError);
                return NextResponse.json(
                    { error: "Unable to remove this device from your account." },
                    { status: 500 },
                );
            }

            return NextResponse.json(
                {
                    success: true,
                    mode: "left",
                    releasedForAdoption: false,
                    message: `${device.name} was removed from your account.`,
                },
                { status: 200 },
            );
        }

        // Primary Owner (or sole Owner): release ownership so another user can adopt/register it
        // while preserving telemetry history, hardware credentials, and non-owner Viewer access.
        const nowIso = new Date().toISOString();

        const { error: removeOwnersError } = await admin
            .from("user_devices")
            .delete()
            .eq("device_id", deviceId)
            .eq("access_role", "owner");

        if (removeOwnersError) {
            console.error("SmartGuard owner release failed:", removeOwnersError);
            return NextResponse.json(
                { error: "Unable to release device ownership." },
                { status: 500 },
            );
        }

        const [cancelInvRes, resetDevRes, resetSecretRes] = await Promise.all([
            admin
                .from("device_invitations")
                .update({
                    status: "cancelled",
                    responded_at: nowIso,
                })
                .eq("device_id", deviceId)
                .eq("status", "pending")
                .eq("requested_role", "owner"),
            admin
                .from("devices")
                .update({
                    is_pairable: true,
                    claimed_at: null,
                    updated_at: nowIso,
                })
                .eq("id", deviceId),
            admin
                .from("device_pairing_secrets")
                .update({
                    is_active: true,
                    claimed_at: null,
                })
                .eq("device_id", deviceId),
        ]);

        if (resetDevRes.error || resetSecretRes.error) {
            console.error("SmartGuard device re-adoption reset failed:", {
                cancelInvErr: cancelInvRes.error,
                resetDevErr: resetDevRes.error,
                resetSecretErr: resetSecretRes.error,
                deviceId,
            });
            return NextResponse.json(
                { error: "Ownership removed, but failed to re-enable device pairing." },
                { status: 500 },
            );
        }

        // Notify removed co-owners and retained viewers asynchronously (best effort)
        const inboxRows: Array<Record<string, unknown>> = [];
        for (const coOwner of owners) {
            if (coOwner.user_id === user.id) continue;
            inboxRows.push({
                recipient_user_id: coOwner.user_id,
                message_type: "system",
                title: "Device Released for Adoption",
                body: `The Primary Owner removed ${device.name} and released it for re-pairing. It can now be registered by a new owner.`,
                related_device_id: deviceId,
                metadata: { action: "device_released", released_by: user.id },
            });
        }
        for (const viewer of viewers) {
            if (viewer.user_id === user.id) continue;
            inboxRows.push({
                recipient_user_id: viewer.user_id,
                message_type: "system",
                title: "Device Owner Changed / Released",
                body: `${device.name} was released for a new owner to adopt. Your read-only Viewer access to its readings remains active.`,
                related_device_id: deviceId,
                metadata: { action: "device_released_viewer_retained", released_by: user.id },
            });
        }
        if (inboxRows.length > 0) {
            await admin.from("inbox_messages").insert(inboxRows);
        }

        const pairingHint = device.pairing_id
            ? ` Another user can now register it using Device ID ${device.pairing_id} and its Pairing Code to become the new Primary Owner.`
            : " Another user can now pair it to become the new Primary Owner.";

        return NextResponse.json(
            {
                success: true,
                mode: "released",
                releasedForAdoption: true,
                pairingId: device.pairing_id,
                retainedViewerCount: viewers.length,
                message: `${device.name} was deleted from your account and released for adoption.${pairingHint}`,
            },
            { status: 200 },
        );
    } catch (err) {
        console.error("Unexpected error in DELETE /api/devices/[deviceId]:", err);
        return NextResponse.json(
            { error: "Internal server error." },
            { status: 500 },
        );
    }
}

/*
 * ============================================================
 * PATCH / DELETE ONLY
 * ============================================================
 */

export async function GET() {

    return NextResponse.json(
        {
            error:
                "Method not allowed.",
        },
        {
            status: 405,

            headers: {
                Allow:
                    "PATCH, DELETE",
            },
        },
    );

}

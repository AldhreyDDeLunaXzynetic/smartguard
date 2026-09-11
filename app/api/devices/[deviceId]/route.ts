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
 * PATCH ONLY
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
                    "PATCH",
            },
        },
    );

}

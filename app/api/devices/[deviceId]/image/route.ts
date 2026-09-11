import crypto from "node:crypto";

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
    detectApplianceImage,
} from "@/lib/appliance-images";


export const runtime =
    "nodejs";


const BUCKET =
    "device-images";


const MAX_FILE_SIZE =
    4 * 1024 * 1024;


const ALLOWED_TYPES =
    new Set([
        "image/jpeg",
        "image/png",
        "image/webp",
    ]);


function extensionForMime(
    mimeType: string,
) {

    switch (
    mimeType
    ) {

        case "image/jpeg":

            return "jpg";


        case "image/png":

            return "png";


        case "image/webp":

            return "webp";


        default:

            return null;

    }

}


function createAdmin() {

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

        return null;

    }


    return createAdminClient(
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

}


/*
 * ============================================================
 * POST
 *
 * Upload / replace a custom appliance photo.
 * OWNER ONLY.
 * ============================================================
 */

export async function POST(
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


    const {
        deviceId,
    } =
        await context.params;


    if (!deviceId) {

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
     * 2. ADMIN CLIENT
     * ========================================================
     */

    const admin =
        createAdmin();


    if (!admin) {

        return NextResponse.json(
            {
                error:
                    "Device image storage is temporarily unavailable.",
            },
            {
                status: 500,
            },
        );

    }


    /*
     * ========================================================
     * 3. OWNER CHECK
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


    if (
        assignmentError
    ) {

        console.error(
            "SmartGuard image permission lookup:",
            assignmentError,
        );


        return NextResponse.json(
            {
                error:
                    "Unable to verify image permissions.",
            },
            {
                status: 500,
            },
        );

    }


    if (
        !assignment ||
        assignment.access_role !==
        "owner"
    ) {

        return NextResponse.json(
            {
                error:
                    "Only a device Owner can change the appliance image.",
            },
            {
                status: 403,
            },
        );

    }


    /*
     * ========================================================
     * 4. DEVICE
     * ========================================================
     */

    const {
        data:
        device,
        error:
        deviceError,
    } =
        await admin
            .from(
                "devices",
            )
            .select(
                `
                id,
                name,
                custom_image_path
                `,
            )
            .eq(
                "id",
                deviceId,
            )
            .maybeSingle();


    if (
        deviceError
    ) {

        console.error(
            "SmartGuard image device lookup:",
            deviceError,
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


    if (!device) {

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
     * 5. FORM DATA
     * ========================================================
     */

    let formData:
        FormData;


    try {

        formData =
            await request
                .formData();

    } catch {

        return NextResponse.json(
            {
                error:
                    "Invalid image upload.",
            },
            {
                status: 400,
            },
        );

    }


    const value =
        formData.get(
            "file",
        );


    if (
        !value ||
        !(value instanceof File)
    ) {

        return NextResponse.json(
            {
                error:
                    "Choose an image to upload.",
            },
            {
                status: 400,
            },
        );

    }


    /*
     * ========================================================
     * 6. VALIDATE FILE
     * ========================================================
     */

    if (
        !ALLOWED_TYPES.has(
            value.type,
        )
    ) {

        return NextResponse.json(
            {
                error:
                    "Use a JPG, PNG, or WebP image.",
            },
            {
                status: 400,
            },
        );

    }


    if (
        value.size >
        MAX_FILE_SIZE
    ) {

        return NextResponse.json(
            {
                error:
                    "The image must be 4 MB or smaller.",
            },
            {
                status: 400,
            },
        );

    }


    const extension =
        extensionForMime(
            value.type,
        );


    if (!extension) {

        return NextResponse.json(
            {
                error:
                    "Unsupported image type.",
            },
            {
                status: 400,
            },
        );

    }


    /*
     * ========================================================
     * 7. CREATE STORAGE PATH
     * ========================================================
     */

    const objectPath =
        `${deviceId}/${crypto.randomUUID()}.${extension}`;


    const bytes =
        Buffer.from(
            await value
                .arrayBuffer(),
        );


    /*
     * ========================================================
     * 8. UPLOAD
     * ========================================================
     */

    const {
        error:
        uploadError,
    } =
        await admin
            .storage
            .from(
                BUCKET,
            )
            .upload(
                objectPath,
                bytes,
                {
                    contentType:
                        value.type,

                    cacheControl:
                        "3600",

                    upsert:
                        false,
                },
            );


    if (
        uploadError
    ) {

        console.error(
            "SmartGuard custom image upload:",
            uploadError,
        );


        return NextResponse.json(
            {
                error:
                    "Unable to upload the appliance image.",
            },
            {
                status: 500,
            },
        );

    }


    /*
     * ========================================================
     * 9. UPDATE DEVICE
     * ========================================================
     */

    const applianceType =
        detectApplianceImage(
            device.name,
        );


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

                image_mode:
                    "custom",

                custom_image_path:
                    objectPath,

                appliance_type:
                    applianceType,

                image_key:
                    applianceType,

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
            .single();


    if (
        updateError
    ) {

        console.error(
            "SmartGuard custom image database update:",
            updateError,
        );


        await admin
            .storage
            .from(
                BUCKET,
            )
            .remove([
                objectPath,
            ]);


        return NextResponse.json(
            {
                error:
                    "The image was uploaded but SmartGuard could not attach it to the device.",
            },
            {
                status: 500,
            },
        );

    }


    /*
     * ========================================================
     * 10. DELETE PREVIOUS CUSTOM IMAGE
     * ========================================================
     */

    if (
        device.custom_image_path &&
        device.custom_image_path !==
        objectPath
    ) {

        const {
            error:
            oldDeleteError,
        } =
            await admin
                .storage
                .from(
                    BUCKET,
                )
                .remove([
                    device.custom_image_path,
                ]);


        if (
            oldDeleteError
        ) {

            console.warn(
                "Unable to delete previous SmartGuard image:",
                oldDeleteError,
            );

        }

    }


    /*
     * ========================================================
     * 11. CREATE TEMPORARY PRIVATE URL
     * ========================================================
     */

    const {
        data:
        signedData,
        error:
        signedError,
    } =
        await admin
            .storage
            .from(
                BUCKET,
            )
            .createSignedUrl(
                objectPath,
                60 * 60,
            );


    if (
        signedError
    ) {

        console.warn(
            "SmartGuard custom image signed URL:",
            signedError,
        );

    }


    return NextResponse.json(
        {
            success:
                true,

            message:
                "Custom appliance image uploaded.",

            customImagePath:
                objectPath,

            customImageUrl:
                signedData
                    ?.signedUrl ??
                null,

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
 * DELETE
 *
 * Remove the custom image and return to automatic image mode.
 * OWNER ONLY.
 * ============================================================
 */

export async function DELETE(
    request: Request,

    context: {
        params:
        Promise<{
            deviceId: string;
        }>;
    },
) {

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


    const {
        deviceId,
    } =
        await context.params;


    const admin =
        createAdmin();


    if (!admin) {

        return NextResponse.json(
            {
                error:
                    "Device image storage is temporarily unavailable.",
            },
            {
                status: 500,
            },
        );

    }


    const {
        data:
        assignment,
    } =
        await admin
            .from(
                "user_devices",
            )
            .select(
                "access_role",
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


    if (
        !assignment ||
        assignment.access_role !==
        "owner"
    ) {

        return NextResponse.json(
            {
                error:
                    "Only a device Owner can remove the appliance image.",
            },
            {
                status: 403,
            },
        );

    }


    const {
        data:
        device,
        error:
        deviceError,
    } =
        await admin
            .from(
                "devices",
            )
            .select(
                `
                id,
                name,
                custom_image_path
                `,
            )
            .eq(
                "id",
                deviceId,
            )
            .maybeSingle();


    if (
        deviceError ||
        !device
    ) {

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


    if (
        device.custom_image_path
    ) {

        const {
            error:
            deleteError,
        } =
            await admin
                .storage
                .from(
                    BUCKET,
                )
                .remove([
                    device.custom_image_path,
                ]);


        if (
            deleteError
        ) {

            console.error(
                "SmartGuard custom image deletion:",
                deleteError,
            );


            return NextResponse.json(
                {
                    error:
                        "Unable to remove the custom appliance image.",
                },
                {
                    status: 500,
                },
            );

        }

    }


    const detectedKey =
        detectApplianceImage(
            device.name,
        );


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

                image_mode:
                    "auto",

                custom_image_path:
                    null,

                appliance_type:
                    detectedKey,

                image_key:
                    detectedKey,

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
            .single();


    if (
        updateError
    ) {

        console.error(
            "SmartGuard custom image reset:",
            updateError,
        );


        return NextResponse.json(
            {
                error:
                    "The image was removed but SmartGuard could not reset the device image mode.",
            },
            {
                status: 500,
            },
        );

    }


    return NextResponse.json(
        {
            success:
                true,

            message:
                "Custom image removed. Automatic appliance image restored.",

            device:
                updatedDevice,
        },
        {
            status: 200,
        },
    );

}

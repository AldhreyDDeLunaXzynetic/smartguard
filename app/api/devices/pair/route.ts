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


type PairRequestBody = {
    deviceId?: unknown;
    pairingCode?: unknown;
};


/*
 * ============================================================
 * SMARTGUARD DEVICE PAIRING
 *
 * POST /api/devices/pair
 *
 * Customer:
 *
 * Device ID:
 * 482731
 *
 * Pairing Code:
 * SG-K7P4-82MX
 *
 * First successful pairing:
 *
 * role = owner
 * primary owner = true
 * ============================================================
 */

export async function POST(
    request: Request,
) {

    /*
     * ========================================================
     * 1. AUTHENTICATE USER
     * ========================================================
     */

    const supabase =
        await createServerClient();


    const {
        data: {
            user,
        },
        error:
        userError,
    } =
        await supabase
            .auth
            .getUser();


    if (
        userError ||
        !user
    ) {

        return NextResponse.json(
            {
                error:
                    "You must be signed in to pair a SmartGuard device.",
            },
            {
                status: 401,
            },
        );

    }


    /*
     * ========================================================
     * 2. READ REQUEST BODY
     * ========================================================
     */

    let body:
        PairRequestBody |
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
                    "Invalid pairing request.",
            },
            {
                status: 400,
            },
        );

    }


    /*
     * ========================================================
     * 3. NORMALIZE INPUT
     * ========================================================
     */

    const deviceId =
        typeof body
            ?.deviceId ===
            "string"
            ? body
                .deviceId
                .trim()
            : "";


    const pairingCode =
        typeof body
            ?.pairingCode ===
            "string"
            ? body
                .pairingCode
                .trim()
                .toUpperCase()
            : "";


    /*
     * ========================================================
     * 4. VALIDATE DEVICE ID
     * ========================================================
     */

    if (
        !/^\d{6}$/.test(
            deviceId,
        )
    ) {

        return NextResponse.json(
            {
                error:
                    "Device ID must contain exactly 6 numbers.",
            },
            {
                status: 400,
            },
        );

    }


    /*
     * ========================================================
     * 5. VALIDATE PAIRING CODE
     * ========================================================
     */

    if (
        !/^SG-[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(
            pairingCode,
        )
    ) {

        return NextResponse.json(
            {
                error:
                    "Enter the pairing code supplied with your SmartGuard device.",
            },
            {
                status: 400,
            },
        );

    }


    /*
     * ========================================================
     * 6. LOAD PRIVATE SERVER CONFIGURATION
     * ========================================================
     */

    const supabaseUrl =
        process.env
            .NEXT_PUBLIC_SUPABASE_URL;


    const serviceRoleKey =
        process.env
            .SUPABASE_SERVICE_ROLE_KEY;


    const pepper =
        process.env
            .DEVICE_PAIRING_PEPPER;


    if (
        !supabaseUrl ||
        !serviceRoleKey ||
        !pepper
    ) {

        console.error(
            "SmartGuard pairing configuration missing.",
            {
                hasSupabaseUrl:
                    Boolean(
                        supabaseUrl,
                    ),

                hasServiceRoleKey:
                    Boolean(
                        serviceRoleKey,
                    ),

                hasPairingPepper:
                    Boolean(
                        pepper,
                    ),
            },
        );


        return NextResponse.json(
            {
                error:
                    "Device pairing is temporarily unavailable.",
            },
            {
                status: 500,
            },
        );

    }


    /*
     * ========================================================
     * 7. ADMIN CLIENT
     *
     * SERVER ONLY.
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
     * 8. SELF-HEAL USER PROFILE
     *
     * This handles older accounts created before
     * the automatic auth-user trigger existed.
     *
     * IMPORTANT:
     *
     * We only create a profile for the CURRENT
     * authenticated user.
     * ========================================================
     */

    const {
        data:
        existingProfile,
        error:
        existingProfileError,
    } =
        await admin
            .from(
                "profiles",
            )
            .select(
                "id",
            )
            .eq(
                "id",
                user.id,
            )
            .maybeSingle();


    if (existingProfileError) {

        console.error(
            "SmartGuard admin profile lookup failed:",
            {
                message:
                    existingProfileError.message,

                code:
                    existingProfileError.code,

                details:
                    existingProfileError.details,

                hint:
                    existingProfileError.hint,

                userId:
                    user.id,
            },
        );


        return NextResponse.json(
            {
                error:
                    "Unable to initialize your SmartGuard profile.",
            },
            {
                status: 500,
            },
        );

    }


    if (!existingProfile) {

        const metadataName =
            typeof user
                .user_metadata
                ?.full_name ===
                "string"
                ? user
                    .user_metadata
                    .full_name
                    .trim()
                : "";


        const emailName =
            user
                .email
                ?.split(
                    "@",
                )[0]
                ?.trim() ??
            "";


        const fullName =
            metadataName ||
            emailName ||
            "SmartGuard User";


        const {
            error:
            createProfileError,
        } =
            await admin
                .from(
                    "profiles",
                )
                .insert({
                    id:
                        user.id,

                    full_name:
                        fullName,
                });


        if (createProfileError) {

            /*
             * Another request may have created
             * the row at the same time.
             */

            if (
                createProfileError.code !==
                "23505"
            ) {

                console.error(
                    "SmartGuard profile auto-creation failed:",
                    {
                        message:
                            createProfileError.message,

                        code:
                            createProfileError.code,

                        details:
                            createProfileError.details,

                        hint:
                            createProfileError.hint,

                        userId:
                            user.id,
                    },
                );


                return NextResponse.json(
                    {
                        error:
                            "Unable to initialize your SmartGuard profile.",
                    },
                    {
                        status: 500,
                    },
                );

            }

        }

    }


    /*
     * ========================================================
     * 9. FIND DEVICE BY CUSTOMER-FACING DEVICE ID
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
                pairing_id,
                device_code,
                name,
                location,
                is_pairable,
                claimed_at
                `,
            )
            .eq(
                "pairing_id",
                deviceId,
            )
            .maybeSingle();


    if (deviceError) {

        console.error(
            "SmartGuard device lookup failed:",
            {
                message:
                    deviceError.message,

                code:
                    deviceError.code,

                details:
                    deviceError.details,

                hint:
                    deviceError.hint,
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


    /*
     * Deliberately do not reveal whether
     * the Device ID specifically exists.
     */

    if (!device) {

        return NextResponse.json(
            {
                error:
                    "The Device ID or pairing code is incorrect.",
            },
            {
                status: 400,
            },
        );

    }


    /*
     * ========================================================
     * 10. LOAD PAIRING SECRET
     * ========================================================
     */

    const {
        data:
        secret,
        error:
        secretError,
    } =
        await admin
            .from(
                "device_pairing_secrets",
            )
            .select(
                `
                pairing_hash,
                is_active,
                claimed_at
                `,
            )
            .eq(
                "device_id",
                device.id,
            )
            .maybeSingle();


    if (secretError) {

        console.error(
            "SmartGuard pairing secret lookup failed:",
            {
                message:
                    secretError.message,

                code:
                    secretError.code,

                details:
                    secretError.details,

                hint:
                    secretError.hint,

                deviceId:
                    device.id,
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


    if (!secret) {

        return NextResponse.json(
            {
                error:
                    "This SmartGuard device is not available for pairing.",
            },
            {
                status: 409,
            },
        );

    }


    /*
     * ========================================================
     * 11. DEVICE MUST STILL BE UNCLAIMED
     * ========================================================
     */

    if (
        secret.is_active !==
        true ||
        secret.claimed_at
    ) {

        return NextResponse.json(
            {
                error:
                    "This SmartGuard device has already been claimed. Ask an owner to share it with you.",
            },
            {
                status: 409,
            },
        );

    }


    /*
     * ========================================================
     * 12. RECREATE PAIRING HASH
     * ========================================================
     */

    const submittedHash =
        crypto
            .createHmac(
                "sha256",
                pepper,
            )
            .update(
                `${device.id}:${pairingCode}`,
            )
            .digest(
                "hex",
            );


    const storedHash =
        typeof secret
            .pairing_hash ===
            "string"
            ? secret
                .pairing_hash
                .trim()
                .toLowerCase()
            : "";


    if (
        !/^[a-f0-9]{64}$/.test(
            storedHash,
        )
    ) {

        console.error(
            "SmartGuard pairing hash is malformed.",
            {
                deviceId:
                    device.id,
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


    /*
     * ========================================================
     * 13. CONSTANT-TIME HASH COMPARISON
     * ========================================================
     */

    const storedBuffer =
        Buffer.from(
            storedHash,
            "hex",
        );


    const submittedBuffer =
        Buffer.from(
            submittedHash,
            "hex",
        );


    let validPairingCode =
        false;


    if (
        storedBuffer.length ===
        submittedBuffer.length
    ) {

        validPairingCode =
            crypto
                .timingSafeEqual(
                    storedBuffer,
                    submittedBuffer,
                );

    }


    if (!validPairingCode) {

        return NextResponse.json(
            {
                error:
                    "The Device ID or pairing code is incorrect.",
            },
            {
                status: 400,
            },
        );

    }


    /*
     * ========================================================
     * 14. ATOMIC CLAIM
     *
     * RPC NAME MUST MATCH SQL:
     *
     * finalize_smartguard_device_claim
     * ========================================================
     */

    const {
        data:
        claimedDeviceId,
        error:
        claimError,
    } =
        await admin
            .rpc(
                "finalize_smartguard_device_claim",
                {
                    p_device_id:
                        device.id,

                    p_user_id:
                        user.id,
                },
            );


    if (claimError) {

        const message =
            claimError
                .message ??
            "";


        console.error(
            "SmartGuard device claim failed:",
            {
                message:
                    claimError.message,

                code:
                    claimError.code,

                details:
                    claimError.details,

                hint:
                    claimError.hint,

                userId:
                    user.id,

                deviceId:
                    device.id,
            },
        );


        if (
            message.includes(
                "PROFILE_NOT_READY",
            )
        ) {

            return NextResponse.json(
                {
                    error:
                        "Your SmartGuard account profile could not be initialized.",
                },
                {
                    status: 409,
                },
            );

        }


        if (
            message.includes(
                "DEVICE_ALREADY_CLAIMED",
            )
        ) {

            return NextResponse.json(
                {
                    error:
                        "This SmartGuard device has already been claimed. Ask an owner to share it with you.",
                },
                {
                    status: 409,
                },
            );

        }


        if (
            message.includes(
                "PAIRING_NOT_AVAILABLE",
            )
        ) {

            return NextResponse.json(
                {
                    error:
                        "This SmartGuard device is not available for pairing.",
                },
                {
                    status: 409,
                },
            );

        }


        return NextResponse.json(
            {
                error:
                    "Unable to pair this SmartGuard device.",
            },
            {
                status: 500,
            },
        );

    }


    /*
     * ========================================================
     * 15. SUCCESS
     * ========================================================
     */

    return NextResponse.json(
        {
            success:
                true,

            message:
                "SmartGuard paired successfully. You are now the Primary Owner.",

            device: {

                id:
                    claimedDeviceId,

                pairingId:
                    device.pairing_id,

                deviceCode:
                    device.device_code,

                name:
                    device.name,

                location:
                    device.location,

                role:
                    "owner",

                primaryOwner:
                    true,

            },
        },
        {
            status: 200,
        },
    );

}


/*
 * ============================================================
 * PAIRING IS POST ONLY
 * ============================================================
 */

export async function GET() {

    return NextResponse.json(
        {
            error:
                "Method not allowed. SmartGuard device pairing requires POST.",
        },
        {
            status: 405,

            headers: {
                Allow:
                    "POST",
            },
        },
    );

}
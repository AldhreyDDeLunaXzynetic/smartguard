import {
    createHmac,
    timingSafeEqual,
} from "node:crypto";

import { NextResponse } from "next/server";

import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export const runtime = "nodejs";

type PairRequestBody = {
    deviceCode?: unknown;
    pairingCode?: unknown;
};

/*
 * Bare-minimum development rate limiter.
 *
 * Before production we will replace this with
 * persistent/server-side rate limiting.
 */
const pairingAttempts = new Map<
    string,
    {
        count: number;
        resetAt: number;
    }
>();

const RATE_LIMIT_WINDOW =
    10 * 60 * 1000;

const RATE_LIMIT_MAX_ATTEMPTS =
    6;

function checkRateLimit(
    key: string,
) {
    const now = Date.now();

    const existing =
        pairingAttempts.get(key);

    if (
        !existing ||
        existing.resetAt <= now
    ) {
        pairingAttempts.set(key, {
            count: 1,
            resetAt:
                now +
                RATE_LIMIT_WINDOW,
        });

        return true;
    }

    if (
        existing.count >=
        RATE_LIMIT_MAX_ATTEMPTS
    ) {
        return false;
    }

    existing.count += 1;

    pairingAttempts.set(
        key,
        existing,
    );

    return true;
}

function normalizeDeviceCode(
    value: string,
) {
    return value
        .trim()
        .toUpperCase();
}

function normalizePairingCode(
    value: string,
) {
    return value
        .replace(/\s/g, "")
        .trim();
}

function createPairingHash(
    deviceId: string,
    pairingCode: string,
) {
    const pepper =
        process.env
            .DEVICE_PAIRING_PEPPER;

    if (!pepper) {
        throw new Error(
            "DEVICE_PAIRING_PEPPER is not configured.",
        );
    }

    return createHmac(
        "sha256",
        pepper,
    )
        .update(
            `${deviceId}:${pairingCode}`,
        )
        .digest("hex");
}

function hashesMatch(
    expectedHash: string,
    storedHash: string,
) {
    try {
        const expected =
            Buffer.from(
                expectedHash,
                "hex",
            );

        const stored =
            Buffer.from(
                storedHash,
                "hex",
            );

        if (
            expected.length !==
            stored.length
        ) {
            return false;
        }

        return timingSafeEqual(
            expected,
            stored,
        );
    } catch {
        return false;
    }
}

export async function POST(
    request: Request,
) {
    try {
        /*
         * Authenticate the browser user using
         * the normal Supabase session cookies.
         */
        const supabase =
            await createClient();

        const {
            data: { user },
            error: userError,
        } =
            await supabase.auth.getUser();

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
         * Basic rate limiting.
         */
        const forwardedFor =
            request.headers.get(
                "x-forwarded-for",
            );

        const ip =
            request.headers.get(
                "cf-connecting-ip",
            ) ||
            forwardedFor
                ?.split(",")[0]
                ?.trim() ||
            "local";

        const rateLimitKey =
            `${user.id}:${ip}`;

        if (
            !checkRateLimit(
                rateLimitKey,
            )
        ) {
            return NextResponse.json(
                {
                    error:
                        "Too many pairing attempts. Please wait a few minutes and try again.",
                },
                {
                    status: 429,
                },
            );
        }

        let body: PairRequestBody;

        try {
            body =
                (await request.json()) as PairRequestBody;
        } catch {
            return NextResponse.json(
                {
                    error:
                        "Invalid request.",
                },
                {
                    status: 400,
                },
            );
        }

        if (
            typeof body.deviceCode !==
            "string" ||
            typeof body.pairingCode !==
            "string"
        ) {
            return NextResponse.json(
                {
                    error:
                        "Device ID and pairing code are required.",
                },
                {
                    status: 400,
                },
            );
        }

        const deviceCode =
            normalizeDeviceCode(
                body.deviceCode,
            );

        const pairingCode =
            normalizePairingCode(
                body.pairingCode,
            );

        if (
            !deviceCode ||
            deviceCode.length > 64
        ) {
            return NextResponse.json(
                {
                    error:
                        "Enter a valid SmartGuard Device ID.",
                },
                {
                    status: 400,
                },
            );
        }

        /*
         * Current SmartGuard prototype pairing
         * codes use six numeric digits.
         */
        if (
            !/^\d{6}$/.test(
                pairingCode,
            )
        ) {
            return NextResponse.json(
                {
                    error:
                        "Enter the 6-digit pairing code printed with the device.",
                },
                {
                    status: 400,
                },
            );
        }

        /*
         * Everything below uses the service-role
         * client and therefore stays server-side.
         */
        const admin =
            createAdminClient();

        /*
         * Device codes are unique
         * case-insensitively.
         */
        const {
            data: device,
            error: deviceError,
        } =
            await admin
                .from("devices")
                .select(
                    "id, device_code, name",
                )
                .ilike(
                    "device_code",
                    deviceCode,
                )
                .maybeSingle();

        if (
            deviceError ||
            !device
        ) {
            /*
             * Keep this generic so the endpoint
             * does not reveal which IDs exist.
             */
            return NextResponse.json(
                {
                    error:
                        "Invalid Device ID or pairing code.",
                },
                {
                    status: 400,
                },
            );
        }

        const {
            data: secret,
            error: secretError,
        } =
            await admin
                .from(
                    "device_pairing_secrets",
                )
                .select(
                    "pairing_hash, is_active",
                )
                .eq(
                    "device_id",
                    device.id,
                )
                .maybeSingle();

        if (
            secretError ||
            !secret ||
            !secret.is_active
        ) {
            return NextResponse.json(
                {
                    error:
                        "This SmartGuard device cannot currently be paired.",
                },
                {
                    status: 409,
                },
            );
        }

        const expectedHash =
            createPairingHash(
                device.id,
                pairingCode,
            );

        if (
            !hashesMatch(
                expectedHash,
                secret.pairing_hash,
            )
        ) {
            return NextResponse.json(
                {
                    error:
                        "Invalid Device ID or pairing code.",
                },
                {
                    status: 400,
                },
            );
        }

        /*
         * Pairing code is correct.
         *
         * Claim device atomically using the
         * database function we created.
         */
        const {
            data: claimResult,
            error: claimError,
        } =
            await admin.rpc(
                "claim_device_after_pairing_verification",
                {
                    p_user_id:
                        user.id,
                    p_device_id:
                        device.id,
                },
            );

        if (claimError) {
            console.error(
                "SmartGuard device claim failed:",
                claimError,
            );

            return NextResponse.json(
                {
                    error:
                        "SmartGuard could not complete device pairing.",
                },
                {
                    status: 500,
                },
            );
        }

        if (
            claimResult ===
            "already_owned"
        ) {
            return NextResponse.json(
                {
                    error:
                        "This SmartGuard device is already registered to another owner.",
                },
                {
                    status: 409,
                },
            );
        }

        if (
            claimResult ===
            "device_not_found"
        ) {
            return NextResponse.json(
                {
                    error:
                        "SmartGuard could not find this device.",
                },
                {
                    status: 404,
                },
            );
        }

        if (
            claimResult ===
            "already_paired"
        ) {
            return NextResponse.json(
                {
                    success: true,
                    alreadyPaired: true,
                    device: {
                        id:
                            device.id,
                        deviceCode:
                            device.device_code,
                        name:
                            device.name,
                    },
                },
            );
        }

        if (
            claimResult !==
            "paired"
        ) {
            return NextResponse.json(
                {
                    error:
                        "SmartGuard could not complete device pairing.",
                },
                {
                    status: 500,
                },
            );
        }

        /*
         * Successful pairing.
         */
        pairingAttempts.delete(
            rateLimitKey,
        );

        return NextResponse.json(
            {
                success: true,
                device: {
                    id:
                        device.id,
                    deviceCode:
                        device.device_code,
                    name:
                        device.name,
                },
            },
            {
                status: 200,
            },
        );
    } catch (error) {
        console.error(
            "Unexpected SmartGuard pairing error:",
            error,
        );

        return NextResponse.json(
            {
                error:
                    "Something went wrong while pairing the device.",
            },
            {
                status: 500,
            },
        );
    }
}
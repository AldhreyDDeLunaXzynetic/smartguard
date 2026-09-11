import crypto from "node:crypto";

import nextEnv from "@next/env";

import {
    createClient,
} from "@supabase/supabase-js";


const {
    loadEnvConfig,
} = nextEnv;


/*
 * ============================================================
 * SMARTGUARD PAIRING DIAGNOSTIC
 *
 * Usage:
 *
 * node scripts/check-pairing.mjs 583204 SG-R7KM-4X2P
 *
 * This DOES NOT modify the database.
 * ============================================================
 */

loadEnvConfig(
    process.cwd(),
);


const [
    ,
    ,
    rawDeviceId,
    rawPairingCode,
] =
    process.argv;


const pairingId =
    rawDeviceId
        ?.trim();


const pairingCode =
    rawPairingCode
        ?.trim()
        .toUpperCase();


/*
 * ============================================================
 * INPUT VALIDATION
 * ============================================================
 */

if (
    !pairingId ||
    !/^\d{6}$/.test(
        pairingId,
    )
) {

    console.error(
        "Device ID must be exactly 6 numbers.",
    );


    console.error(
        "Example:",
    );


    console.error(
        "node scripts/check-pairing.mjs 583204 SG-R7KM-4X2P",
    );


    process.exit(
        1,
    );

}


if (
    !pairingCode ||
    !/^SG-[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(
        pairingCode,
    )
) {

    console.error(
        "Invalid SmartGuard pairing code format.",
    );


    console.error(
        "Expected format: SG-XXXX-XXXX",
    );


    process.exit(
        1,
    );

}


/*
 * ============================================================
 * ENVIRONMENT
 * ============================================================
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


if (!supabaseUrl) {

    console.error(
        "NEXT_PUBLIC_SUPABASE_URL is missing.",
    );


    process.exit(
        1,
    );

}


if (!serviceRoleKey) {

    console.error(
        "SUPABASE_SERVICE_ROLE_KEY is missing.",
    );


    process.exit(
        1,
    );

}


if (!pepper) {

    console.error(
        "DEVICE_PAIRING_PEPPER is missing.",
    );


    process.exit(
        1,
    );

}


/*
 * ============================================================
 * ADMIN CLIENT
 * ============================================================
 */

const admin =
    createClient(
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
 * ============================================================
 * FIND DEVICE
 * ============================================================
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
            is_pairable,
            claimed_at
            `,
        )
        .eq(
            "pairing_id",
            pairingId,
        )
        .maybeSingle();


if (deviceError) {

    console.error(
        "Device lookup failed:",
        deviceError.message,
    );


    process.exit(
        1,
    );

}


if (!device) {

    console.log("");
    console.log(
        "RESULT: DEVICE ID NOT FOUND",
    );

    console.log("");
    console.log(
        `No SmartGuard device exists with pairing ID ${pairingId}.`,
    );

    console.log("");


    process.exit(
        0,
    );

}


/*
 * ============================================================
 * LOAD PAIRING SECRET
 * ============================================================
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
        "Pairing secret lookup failed:",
        secretError.message,
    );


    process.exit(
        1,
    );

}


if (!secret) {

    console.log("");
    console.log(
        "RESULT: PAIRING SECRET NOT FOUND",
    );

    console.log("");


    process.exit(
        0,
    );

}


/*
 * ============================================================
 * RECOMPUTE HMAC
 *
 * Must match provision-device.mjs:
 *
 * UUID + ":" + Pairing Code
 * ============================================================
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


/*
 * ============================================================
 * CONSTANT-TIME COMPARISON
 * ============================================================
 */

let matches =
    false;


if (
    /^[a-f0-9]{64}$/.test(
        storedHash,
    )
) {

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


    if (
        storedBuffer.length ===
        submittedBuffer.length
    ) {

        matches =
            crypto
                .timingSafeEqual(
                    storedBuffer,
                    submittedBuffer,
                );

    }

}


/*
 * ============================================================
 * RESULT
 * ============================================================
 */

console.log("");

console.log(
    "==========================================",
);

console.log(
    " SmartGuard Pairing Diagnostic",
);

console.log(
    "==========================================",
);

console.log("");


console.log(
    `Device ID:       ${device.pairing_id}`,
);

console.log(
    `Internal ID:     ${device.device_code}`,
);

console.log(
    `Device Name:     ${device.name}`,
);

console.log(
    `Pairing Active:  ${secret.is_active}`,
);

console.log(
    `Claimed At:      ${secret.claimed_at ?? "Not claimed"}`,
);

console.log("");


if (matches) {

    console.log(
        "RESULT: PAIRING CODE MATCHES",
    );

    console.log("");

    console.log(
        "The Device ID, pairing code, and DEVICE_PAIRING_PEPPER are consistent.",
    );

    console.log(
        "If the website still rejects pairing, the issue is after credential verification.",
    );

} else {

    console.log(
        "RESULT: PAIRING CODE DOES NOT MATCH",
    );

    console.log("");

    console.log(
        "The stored pairing hash does not match the supplied pairing code.",
    );

    console.log("");

    console.log(
        "Possible causes:",
    );

    console.log(
        "1. This is not the original code generated for this device.",
    );

    console.log(
        "2. DEVICE_PAIRING_PEPPER changed after provisioning.",
    );

    console.log(
        "3. The device was provisioned using the older six-digit pairing-code system.",
    );

}


console.log("");

console.log(
    "==========================================",
);
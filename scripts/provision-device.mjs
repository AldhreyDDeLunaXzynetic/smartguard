import crypto from "node:crypto";

import nextEnv from "@next/env";
import { createClient } from "@supabase/supabase-js";

const { loadEnvConfig } = nextEnv;


/*
 * Load .env.local and other Next.js environment files.
 */
loadEnvConfig(process.cwd());


/*
 * Optional device name.
 *
 * Example:
 *
 * node scripts/provision-device.mjs "Rice Cooker"
 *
 * If no name is supplied:
 *
 * SmartGuard Device
 */
const nameParts =
    process.argv.slice(2);

const deviceName =
    nameParts.join(" ").trim() ||
    "SmartGuard Device";


/*
 * Required server-side environment variables.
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
        "NEXT_PUBLIC_SUPABASE_URL is missing from .env.local.",
    );

    process.exit(1);
}


if (!serviceRoleKey) {
    console.error(
        "SUPABASE_SERVICE_ROLE_KEY is missing from .env.local.",
    );

    process.exit(1);
}


if (!pepper) {
    console.error(
        "DEVICE_PAIRING_PEPPER is missing from .env.local.",
    );

    process.exit(1);
}


/*
 * Service-role Supabase client.
 *
 * NEVER expose this client or service-role key
 * to browser/client-side code.
 */
const admin =
    createClient(
        supabaseUrl,
        serviceRoleKey,
        {
            auth: {
                persistSession: false,
                autoRefreshToken: false,
                detectSessionInUrl: false,
            },
        },
    );


/*
 * Pairing code alphabet.
 *
 * Ambiguous characters removed:
 *
 * 0 O
 * 1 I L
 */
const PAIRING_ALPHABET =
    "ABCDEFGHJKMNPQRSTUVWXYZ23456789";


function randomCharacter() {
    const index =
        crypto.randomInt(
            0,
            PAIRING_ALPHABET.length,
        );

    return PAIRING_ALPHABET[index];
}


/*
 * Generate:
 *
 * SG-K7P4-82MX
 */
function generatePairingCode() {
    let first = "";
    let second = "";


    for (let i = 0; i < 4; i++) {
        first += randomCharacter();
    }


    for (let i = 0; i < 4; i++) {
        second += randomCharacter();
    }


    return `SG-${first}-${second}`;
}


/*
 * Generate customer-facing six-digit Device ID.
 *
 * Range:
 *
 * 100000 - 999999
 */
function generatePairingId() {
    return String(
        crypto.randomInt(
            100000,
            1000000,
        ),
    );
}


/*
 * Check whether a six-digit Device ID
 * already exists.
 */
async function pairingIdExists(
    pairingId,
) {
    const {
        data,
        error,
    } =
        await admin
            .from("devices")
            .select("id")
            .eq(
                "pairing_id",
                pairingId,
            )
            .maybeSingle();


    if (error) {
        throw new Error(
            `Device ID lookup failed: ${error.message}`,
        );
    }


    return Boolean(data);
}


/*
 * Generate a UNIQUE six-digit Device ID.
 *
 * Even though collisions are unlikely,
 * SmartGuard verifies the database first.
 */
async function generateUniquePairingId() {
    const MAX_ATTEMPTS = 100;


    for (
        let attempt = 1;
        attempt <= MAX_ATTEMPTS;
        attempt++
    ) {
        const candidate =
            generatePairingId();


        const exists =
            await pairingIdExists(
                candidate,
            );


        if (!exists) {
            return candidate;
        }
    }


    throw new Error(
        "Unable to generate a unique six-digit Device ID.",
    );
}


/*
 * Generate credentials.
 */
const pairingId =
    await generateUniquePairingId();

const pairingCode =
    generatePairingCode();


/*
 * Internal SmartGuard device identity.
 *
 * Customer:
 *
 * 482731
 *
 * Internal:
 *
 * SG-482731
 */
const deviceCode =
    `SG-${pairingId}`;


/*
 * Create the device.
 *
 * IMPORTANT:
 *
 * We create a NEW device.
 *
 * We DO NOT automatically reuse an existing
 * claimed device because doing that could
 * unintentionally reactivate its pairing code.
 */
const {
    data: device,
    error: createError,
} =
    await admin
        .from("devices")
        .insert({
            device_code:
                deviceCode,

            pairing_id:
                pairingId,

            name:
                deviceName,

            location:
                "Not set",

            safety_state:
                "OFFLINE",

            image_mode:
                "auto",
        })
        .select(
            `
            id,
            device_code,
            pairing_id,
            name,
            location
            `,
        )
        .single();


if (createError) {
    console.error(
        "Device creation failed:",
        createError,
    );

    process.exit(1);
}


/*
 * Hash:
 *
 * device UUID
 * +
 * normalized Pairing Code
 * +
 * private DEVICE_PAIRING_PEPPER
 *
 * Pairing Code itself is never stored.
 */
const normalizedPairingCode =
    pairingCode
        .trim()
        .toUpperCase();


const pairingHash =
    crypto
        .createHmac(
            "sha256",
            pepper,
        )
        .update(
            `${device.id}:${normalizedPairingCode}`,
        )
        .digest("hex");


/*
 * Create pairing credential.
 *
 * New factory-provisioned device:
 *
 * is_active = true
 * claimed_at = null
 */
const {
    error: secretError,
} =
    await admin
        .from(
            "device_pairing_secrets",
        )
        .insert({
            device_id:
                device.id,

            pairing_hash:
                pairingHash,

            is_active:
                true,

            claimed_at:
                null,

            updated_at:
                new Date()
                    .toISOString(),
        });


if (secretError) {
    /*
     * Avoid leaving a partially provisioned
     * device if pairing-secret creation fails.
     */
    await admin
        .from("devices")
        .delete()
        .eq(
            "id",
            device.id,
        );


    console.error(
        "Pairing secret creation failed:",
        secretError,
    );

    process.exit(1);
}


/*
 * Provisioning output.
 *
 * This is effectively the product pairing card
 * that would accompany the physical SmartGuard.
 */
console.log("");

console.log(
    "==========================================",
);

console.log(
    " SmartGuard provisioned successfully",
);

console.log(
    "==========================================",
);

console.log("");


console.log(
    "CUSTOMER PAIRING INFORMATION",
);

console.log(
    "------------------------------------------",
);

console.log(
    `Device ID:    ${device.pairing_id}`,
);

console.log(
    `Pairing Code: ${pairingCode}`,
);

console.log("");


console.log(
    "DEVICE INFORMATION",
);

console.log(
    "------------------------------------------",
);

console.log(
    `Device Name:  ${device.name}`,
);

console.log(
    `Device UUID:  ${device.id}`,
);

console.log(
    `Internal ID:  ${device.device_code}`,
);

console.log("");


console.log(
    "IMPORTANT:",
);

console.log(
    "Save or print the Device ID and Pairing Code.",
);

console.log(
    "The plain Pairing Code is NOT stored in Supabase.",
);

console.log(
    "The customer will need these credentials to claim the device.",
);

console.log("");

console.log(
    "The ESP hardware authentication token remains separate.",
);

console.log(
    "Do not use the Pairing Code as the hardware API token.",
);

console.log("");

console.log(
    "==========================================",
);
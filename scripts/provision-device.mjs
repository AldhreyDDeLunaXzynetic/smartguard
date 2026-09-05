import crypto from "node:crypto";

import nextEnv from "@next/env";
import { createClient } from "@supabase/supabase-js";

const { loadEnvConfig } = nextEnv;

/*
 * Load .env.local and other Next.js environment files.
 */
loadEnvConfig(process.cwd());

const [
    ,
    ,
    rawDeviceCode,
    rawPairingCode,
    ...nameParts
] = process.argv;

const deviceCode =
    rawDeviceCode
        ?.trim()
        .toUpperCase();

const pairingCode =
    rawPairingCode
        ?.trim();

const deviceName =
    nameParts.join(" ").trim() ||
    "SmartGuard Test Device";

/*
 * Validate Device ID.
 */
if (!deviceCode) {
    console.error(
        "Missing Device ID.",
    );

    console.error(
        'Example: node scripts/provision-device.mjs SG-002 482731 "SmartGuard Test Device"',
    );

    process.exit(1);
}

/*
 * SmartGuard prototype pairing codes
 * currently use six numeric digits.
 */
if (
    !/^\d{6}$/.test(
        pairingCode || "",
    )
) {
    console.error(
        "Pairing code must contain exactly 6 digits.",
    );

    process.exit(1);
}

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
 * This script runs only on the development/server side.
 * Never expose this key to browser code.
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
 * Check whether this Device ID already exists.
 */
let {
    data: device,
    error: findError,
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

if (findError) {
    console.error(
        "Device lookup failed:",
        findError,
    );

    process.exit(1);
}

/*
 * Create the device when it does not yet exist.
 */
if (!device) {
    const {
        data,
        error,
    } =
        await admin
            .from("devices")
            .insert({
                device_code:
                    deviceCode,

                name:
                    deviceName,

                safety_state:
                    "OFFLINE",
            })
            .select(
                "id, device_code, name",
            )
            .single();

    if (error) {
        console.error(
            "Device creation failed:",
            error,
        );

        process.exit(1);
    }

    device = data;
} else {
    console.log(
        `Existing device found: ${device.device_code}`,
    );
}

/*
 * Hash:
 *
 * device UUID
 * +
 * pairing code
 * +
 * private server pepper
 *
 * The plain pairing code is NOT stored in Supabase.
 */
const pairingHash =
    crypto
        .createHmac(
            "sha256",
            pepper,
        )
        .update(
            `${device.id}:${pairingCode}`,
        )
        .digest("hex");

/*
 * Create or replace this device's pairing secret.
 *
 * This also reactivates pairing for a development/test
 * device when the provisioning command is run again.
 */
const {
    error: secretError,
} =
    await admin
        .from(
            "device_pairing_secrets",
        )
        .upsert(
            {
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
            },
            {
                onConflict:
                    "device_id",
            },
        );

if (secretError) {
    console.error(
        "Pairing secret creation failed:",
        secretError,
    );

    process.exit(1);
}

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
    `Device ID:    ${device.device_code}`,
);

console.log(
    `Device Name:  ${device.name}`,
);

console.log(
    `Device UUID:  ${device.id}`,
);

console.log(
    `Pairing Code: ${pairingCode}`,
);

console.log("");

console.log(
    "The database stores only the pairing hash.",
);

console.log(
    "Keep the pairing code with the physical device.",
);

console.log("");
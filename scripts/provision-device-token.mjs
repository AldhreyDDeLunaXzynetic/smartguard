import crypto from "node:crypto";

import nextEnv from "@next/env";
import { createClient } from "@supabase/supabase-js";

const {
    loadEnvConfig,
} = nextEnv;

/*
 * Load .env.local.
 */
loadEnvConfig(
    process.cwd(),
);

/*
 * ============================================================
 * ARGUMENT
 *
 * Example:
 *
 * node scripts/provision-device-token.mjs SG-002
 * ============================================================
 */

const deviceCode =
    process.argv[2]
        ?.trim()
        .toUpperCase();

if (!deviceCode) {
    console.error("");
    console.error(
        "Missing SmartGuard Device ID.",
    );

    console.error("");
    console.error(
        "Example:",
    );

    console.error(
        "node scripts/provision-device-token.mjs SG-002",
    );

    console.error("");

    process.exit(1);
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

/*
 * ============================================================
 * ADMIN CLIENT
 *
 * This script is server/development-side only.
 *
 * Never expose the service-role key to:
 *
 * - browser
 * - ESP firmware
 * - GitHub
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
    data: device,
    error: deviceError,
} =
    await admin
        .from(
            "devices",
        )
        .select(
            `
            id,
            device_code,
            name
            `,
        )
        .ilike(
            "device_code",
            deviceCode,
        )
        .maybeSingle();

if (deviceError) {
    console.error(
        "Device lookup failed:",
        deviceError,
    );

    process.exit(1);
}

if (!device) {
    console.error("");
    console.error(
        `SmartGuard device ${deviceCode} does not exist.`,
    );

    console.error("");
    console.error(
        "Provision the device first using:",
    );

    console.error(
        `node scripts/provision-device.mjs ${deviceCode} 123456 "SmartGuard Device"`,
    );

    console.error("");

    process.exit(1);
}

/*
 * ============================================================
 * GENERATE DEVICE API TOKEN
 *
 * Example raw token:
 *
 * sgd_a9f3....
 *
 * Only the SHA-256 hash is stored in Supabase.
 * ============================================================
 */

const rawToken =
    `sgd_${crypto
        .randomBytes(32)
        .toString("hex")}`;

const tokenHash =
    crypto
        .createHash(
            "sha256",
        )
        .update(
            rawToken,
        )
        .digest(
            "hex",
        );

/*
 * ============================================================
 * STORE HASH
 *
 * Running this script again ROTATES the token.
 *
 * The previous raw token will stop working.
 * ============================================================
 */

const {
    error: credentialError,
} =
    await admin
        .from(
            "device_api_credentials",
        )
        .upsert(
            {
                device_id:
                    device.id,

                token_hash:
                    tokenHash,

                is_active:
                    true,

                last_used_at:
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

if (credentialError) {
    console.error("");
    console.error(
        "Device API credential creation failed:",
        credentialError,
    );

    console.error("");

    process.exit(1);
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
    " SmartGuard device API token created",
);

console.log(
    "==========================================",
);

console.log("");

console.log(
    `Device ID:   ${device.device_code}`,
);

console.log(
    `Device Name: ${device.name}`,
);

console.log(
    `Device UUID: ${device.id}`,
);

console.log("");

console.log(
    "DEVICE TOKEN:",
);

console.log("");

console.log(
    rawToken,
);

console.log("");

console.log(
    "IMPORTANT:",
);

console.log(
    "- Copy this token now.",
);

console.log(
    "- SmartGuard stores only its SHA-256 hash.",
);

console.log(
    "- The raw token cannot be recovered later.",
);

console.log(
    "- Do NOT put this token in browser code.",
);

console.log(
    "- Do NOT commit this token to GitHub.",
);

console.log(
    "- This token is intended for the ESP-01/device only.",
);

console.log("");
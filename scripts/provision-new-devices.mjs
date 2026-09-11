import crypto from "node:crypto";
import nextEnv from "@next/env";
import { createClient } from "@supabase/supabase-js";
import { detectApplianceImage } from "../lib/appliance-images.ts";

const { loadEnvConfig } = nextEnv;
loadEnvConfig(process.cwd());

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const pepper = process.env.DEVICE_PAIRING_PEPPER;

if (!supabaseUrl || !serviceRoleKey || !pepper) {
    console.error("Missing required environment variables.");
    process.exit(1);
}

const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
});

const PAIRING_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

function randomCharacter() {
    const index = crypto.randomInt(0, PAIRING_ALPHABET.length);
    return PAIRING_ALPHABET[index];
}

function generatePairingCode() {
    let first = "";
    let second = "";
    for (let i = 0; i < 4; i++) first += randomCharacter();
    for (let i = 0; i < 4; i++) second += randomCharacter();
    return `SG-${first}-${second}`;
}

function generatePairingId() {
    return String(crypto.randomInt(100000, 1000000));
}

async function generateUniquePairingId() {
    for (let i = 0; i < 100; i++) {
        const candidate = generatePairingId();
        const { data } = await admin.from("devices").select("id").eq("pairing_id", candidate).maybeSingle();
        if (!data) return candidate;
    }
    throw new Error("Unable to generate unique 6-digit pairing ID.");
}

async function main() {
    console.log("==========================================================");
    console.log("CLEANING LEGACY SEED DEVICES & PROVISIONING NEW DEVICES");
    console.log("==========================================================\n");

    // 1. Clean legacy devices
    const legacyCodes = ["SG-001", "SG-002", "SG-003", "SG-004", "SG-005"];
    const { data: legacyDevices } = await admin
        .from("devices")
        .select("id, device_code, name")
        .in("device_code", legacyCodes);

    if (legacyDevices && legacyDevices.length > 0) {
        const legacyIds = legacyDevices.map(d => d.id);
        console.log(`Found ${legacyDevices.length} legacy devices to remove:`, legacyDevices.map(d => `${d.name} (${d.device_code})`).join(", "));

        // Delete any pairing secrets for them
        await admin.from("device_pairing_secrets").delete().in("device_id", legacyIds);

        // Delete devices
        const { error: delErr } = await admin.from("devices").delete().in("id", legacyIds);
        if (delErr) {
            console.error("Failed to delete legacy devices:", delErr);
            process.exit(1);
        }
        console.log("[PASS] Successfully removed legacy seed devices from system.\n");
    } else {
        console.log("No legacy devices found to remove.\n");
    }

    // 2. Devices to provision
    const deviceNames = [
        "Air Conditioner",
        "Microwave",
        "Television",
        "Washing Machine",
        "Electric Fan",
    ];

    const provisionedList = [];

    for (const name of deviceNames) {
        const pairingId = await generateUniquePairingId();
        const pairingCode = generatePairingCode();
        const deviceCode = `SG-${pairingId}`;
        const applianceType = detectApplianceImage(name);

        const { data: dev, error: devErr } = await admin
            .from("devices")
            .insert({
                name,
                device_code: deviceCode,
                pairing_id: pairingId,
                location: "Not set",
                safety_state: "OFFLINE",
                image_mode: "auto",
                image_key: applianceType,
                appliance_type: applianceType,
                is_pairable: true,
                claimed_at: null,
            })
            .select("id, name, device_code, pairing_id, image_key")
            .single();

        if (devErr || !dev) {
            console.error(`Failed to insert device ${name}:`, devErr);
            process.exit(1);
        }

        const normalizedCode = pairingCode.trim().toUpperCase();
        const pairingHash = crypto
            .createHmac("sha256", pepper)
            .update(`${dev.id}:${normalizedCode}`)
            .digest("hex");

        const { error: secretErr } = await admin
            .from("device_pairing_secrets")
            .insert({
                device_id: dev.id,
                pairing_hash: pairingHash,
                is_active: true,
                claimed_at: null,
            });

        if (secretErr) {
            console.error(`Failed to insert pairing secret for ${name}:`, secretErr);
            process.exit(1);
        }

        provisionedList.push({
            name: dev.name,
            pairingId: dev.pairing_id,
            pairingCode,
            deviceCode: dev.device_code,
            id: dev.id,
            applianceType: dev.image_key,
        });
    }

    console.log("==========================================================");
    console.log("PROVISIONED DEVICE CREDENTIALS LIST");
    console.log("==========================================================\n");
    console.log(JSON.stringify(provisionedList, null, 2));
}

main().catch(console.error);

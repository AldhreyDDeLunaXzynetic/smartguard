/**
 * ============================================================
 * SMARTGUARD LIVE TELEMETRY SIMULATOR & GENERATOR
 * ============================================================
 *
 * Generates realistic electrical telemetry data for SmartGuard
 * devices so that the Live Monitoring page (/monitoring) and
 * Dashboard (/dashboard) display active real-time charts, metrics,
 * and online hardware states.
 *
 * Usage:
 *   node scripts/simulate-telemetry.mjs             # Seeds 60 historical samples, then streams live
 *   node scripts/simulate-telemetry.mjs --seed      # Only seed 60 historical samples and set devices online
 *   node scripts/simulate-telemetry.mjs --live      # Only stream live telemetry ticks
 *   node scripts/simulate-telemetry.mjs --device "Rice Cooker"  # Filter to a specific device
 *   node scripts/simulate-telemetry.mjs --reset     # Clear temporary telemetry
 *   node scripts/simulate-telemetry.mjs --interval 2000          # Customize tick rate in ms
 *
 * ============================================================
 */

import nextEnv from "@next/env";
import { createClient } from "@supabase/supabase-js";

const { loadEnvConfig } = nextEnv.default || nextEnv;
loadEnvConfig(process.cwd());

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !serviceRoleKey) {
    console.error("❌ Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in .env.local");
    process.exit(1);
}

const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
});

// Device electrical profiles (realistic 230V AC grid specs in Philippines)
const APPLIANCE_PROFILES = {
    "air-conditioner": {
        nameMatch: /air\s*con|ac/i,
        baseVoltage: 230.2,
        voltageJitter: 2.2,
        baseCurrent: 5.15,
        currentJitter: 0.35,
        powerFactor: 0.96,
        baseTemp: 33.5,
        tempJitter: 0.6,
        baseEnergyWh: 1420.0,
    },
    "rice-cooker": {
        nameMatch: /rice/i,
        baseVoltage: 230.5,
        voltageJitter: 1.8,
        baseCurrent: 3.12,
        currentJitter: 0.15,
        powerFactor: 0.99,
        baseTemp: 38.5,
        tempJitter: 0.8,
        baseEnergyWh: 560.0,
    },
    "microwave": {
        nameMatch: /micro/i,
        baseVoltage: 229.8,
        voltageJitter: 2.0,
        baseCurrent: 4.85,
        currentJitter: 0.25,
        powerFactor: 0.95,
        baseTemp: 34.2,
        tempJitter: 0.7,
        baseEnergyWh: 340.0,
    },
    "television": {
        nameMatch: /tv|television/i,
        baseVoltage: 231.0,
        voltageJitter: 1.2,
        baseCurrent: 0.58,
        currentJitter: 0.05,
        powerFactor: 0.93,
        baseTemp: 29.2,
        tempJitter: 0.4,
        baseEnergyWh: 210.0,
    },
    "washing-machine": {
        nameMatch: /wash/i,
        baseVoltage: 230.0,
        voltageJitter: 2.5,
        baseCurrent: 2.75,
        currentJitter: 0.45,
        powerFactor: 0.92,
        baseTemp: 31.0,
        tempJitter: 0.5,
        baseEnergyWh: 680.0,
    },
    "electric-fan": {
        nameMatch: /fan/i,
        baseVoltage: 230.8,
        voltageJitter: 1.4,
        baseCurrent: 0.31,
        currentJitter: 0.03,
        powerFactor: 0.91,
        baseTemp: 27.8,
        tempJitter: 0.3,
        baseEnergyWh: 115.0,
    },
    "marshmallow": {
        nameMatch: /marshmallow/i,
        baseVoltage: 230.4,
        voltageJitter: 1.5,
        baseCurrent: 1.42,
        currentJitter: 0.12,
        powerFactor: 0.96,
        baseTemp: 30.1,
        tempJitter: 0.4,
        baseEnergyWh: 195.0,
    },
    "testing": {
        nameMatch: /test/i,
        baseVoltage: 230.0,
        voltageJitter: 1.5,
        baseCurrent: 1.18,
        currentJitter: 0.10,
        powerFactor: 0.97,
        baseTemp: 28.5,
        tempJitter: 0.4,
        baseEnergyWh: 130.0,
    },
    "default": {
        baseVoltage: 230.0,
        voltageJitter: 1.8,
        baseCurrent: 1.65,
        currentJitter: 0.15,
        powerFactor: 0.95,
        baseTemp: 30.0,
        tempJitter: 0.5,
        baseEnergyWh: 250.0,
    },
};

function getProfileForDevice(device) {
    const name = device.name || "";
    for (const [key, profile] of Object.entries(APPLIANCE_PROFILES)) {
        if (key === "default") continue;
        if (profile.nameMatch && profile.nameMatch.test(name)) {
            return profile;
        }
    }
    return APPLIANCE_PROFILES.default;
}

// Generates a realistic telemetry reading with subtle random variations
function generateTelemetryReading(device, profile, timestamp, stepIndex = 0, state = {}) {
    // Sinusoidal drift + pseudo-random jitter
    const angle = (stepIndex * 0.15) % (Math.PI * 2);
    const wave = Math.sin(angle);

    const voltageNoise = (Math.random() - 0.5) * 2 * profile.voltageJitter;
    const voltage_v = Number((profile.baseVoltage + wave * 0.5 + voltageNoise).toFixed(2));

    const currentNoise = (Math.random() - 0.5) * 2 * profile.currentJitter;
    const current_a = Number(Math.max(0.05, profile.baseCurrent + wave * (profile.currentJitter * 0.5) + currentNoise).toFixed(4));

    // Power (W) = V * A * powerFactor
    const power_w = Number((voltage_v * current_a * profile.powerFactor).toFixed(2));

    const tempNoise = (Math.random() - 0.5) * 2 * profile.tempJitter;
    const temp_c = Number((profile.baseTemp + wave * 0.3 + tempNoise).toFixed(2));

    // Energy accumulates: previous energy + (power_w * hours)
    if (state.energyWh === undefined) {
        state.energyWh = profile.baseEnergyWh + (stepIndex * 0.05);
    } else {
        // Delta for ~2.5 seconds = 2.5 / 3600 hours
        const deltaHours = 2.5 / 3600;
        state.energyWh += (power_w * deltaHours);
    }
    const energy_wh = Number(state.energyWh.toFixed(3));

    // Uptime
    state.uptime_s = (state.uptime_s || 3600) + 3;

    return {
        device_id: device.id,
        ts: timestamp.toISOString(),
        voltage_v,
        current_a,
        power_w,
        temp_c,
        energy_wh,
        relay_on: true,
        safety_state: "NORMAL",
        uptime_s: state.uptime_s,
    };
}

// Parse command line arguments
function parseArgs() {
    const args = process.argv.slice(2);
    const options = {
        seed: false,
        live: false,
        both: false,
        reset: false,
        device: null,
        samples: 60,
        interval: 2500,
    };

    for (let i = 0; i < args.length; i++) {
        const arg = args[i];
        if (arg === "--seed") options.seed = true;
        else if (arg === "--live") options.live = true;
        else if (arg === "--reset") options.reset = true;
        else if (arg === "--device" && args[i + 1]) {
            options.device = args[++i];
        } else if (arg === "--samples" && args[i + 1]) {
            options.samples = parseInt(args[++i], 10) || 60;
        } else if (arg === "--interval" && args[i + 1]) {
            options.interval = parseInt(args[++i], 10) || 2500;
        } else if (arg === "--help" || arg === "-h") {
            console.log(`
SmartGuard Live Telemetry Simulator

Options:
  --seed              Seed historical telemetry samples (default: 60 per device)
  --live              Start live streaming telemetry ticks only
  --device <filter>   Filter by device name, code, or UUID
  --samples <num>     Number of historical samples to seed (default: 60)
  --interval <ms>     Live stream interval in milliseconds (default: 2500ms)
  --reset             Clear all telemetry records from database
  --help, -h          Show this help message

If neither --seed nor --live is specified, it runs BOTH:
1. Seeds 60 historical samples for instant beautiful charts.
2. Immediately continues streaming live telemetry in real-time.
`);
            process.exit(0);
        }
    }

    if (!options.seed && !options.live && !options.reset) {
        options.both = true;
    }

    return options;
}

async function getTargetDevices(deviceFilter) {
    let query = admin.from("devices").select("id, name, device_code, safety_state, relay_on, last_seen");

    if (deviceFilter) {
        // Match UUID, code, or name
        if (/^[0-9a-f]{8}-[0-9a-f]{4}/i.test(deviceFilter)) {
            query = query.eq("id", deviceFilter);
        } else if (/^SG-/i.test(deviceFilter)) {
            query = query.ilike("device_code", `%${deviceFilter}%`);
        } else {
            query = query.ilike("name", `%${deviceFilter}%`);
        }
    }

    const { data, error } = await query;
    if (error) {
        console.error("❌ Failed to fetch devices:", error.message);
        process.exit(1);
    }

    if (!data || data.length === 0) {
        console.error(`❌ No devices found${deviceFilter ? ` matching "${deviceFilter}"` : ""}.`);
        process.exit(1);
    }

    return data;
}

async function resetTelemetry(devices) {
    const ids = devices.map(d => d.id);
    console.log(`🧹 Clearing telemetry for ${devices.length} device(s)...`);
    const { error } = await admin.from("telemetry").delete().in("device_id", ids);
    if (error) {
        console.error("❌ Failed to reset telemetry:", error.message);
    } else {
        console.log("✅ Telemetry cleared successfully.");
    }

    const { error: devErr } = await admin.from("devices").update({
        last_seen: null,
        safety_state: "OFFLINE",
        relay_on: false,
    }).in("id", ids);

    if (devErr) {
        console.error("❌ Failed to reset device states:", devErr.message);
    } else {
        console.log("✅ Devices reset to OFFLINE status.");
    }
}

async function seedHistoricalTelemetry(devices, sampleCount = 60) {
    console.log(`\n🌱 Seeding ${sampleCount} historical telemetry samples for ${devices.length} device(s)...`);
    const now = Date.now();
    const intervalMs = 2500; // 2.5s between points
    const totalDurationMs = sampleCount * intervalMs;
    const startTime = now - totalDurationMs;

    const deviceStates = new Map();

    for (const device of devices) {
        const profile = getProfileForDevice(device);
        const state = { energyWh: profile.baseEnergyWh, uptime_s: 3600 };
        deviceStates.set(device.id, state);

        const rows = [];
        for (let i = 0; i < sampleCount; i++) {
            const timestamp = new Date(startTime + i * intervalMs);
            const row = generateTelemetryReading(device, profile, timestamp, i, state);
            rows.push(row);
        }

        // Insert in batches of 50
        const batchSize = 50;
        for (let b = 0; b < rows.length; b += batchSize) {
            const batch = rows.slice(b, b + batchSize);
            const { error } = await admin.from("telemetry").insert(batch);
            if (error) {
                console.error(`❌ Error inserting batch for ${device.name}:`, error.message);
                break;
            }
        }

        // Update device state to ONLINE
        await admin.from("devices").update({
            last_seen: new Date(now).toISOString(),
            relay_on: true,
            safety_state: "NORMAL",
        }).eq("id", device.id);

        console.log(`  ✓ ${device.name.padEnd(20)} (${device.device_code}) — Seeded ${sampleCount} samples [ONLINE]`);
    }

    console.log("✅ Historical seeding complete! Charts are ready for viewing.\n");
    return deviceStates;
}

async function startLiveStreaming(devices, intervalMs = 2500, existingStates = new Map()) {
    console.log("===============================================================");
    console.log("⚡ SMARTGUARD LIVE TELEMETRY STREAMING ACTIVE");
    console.log(`⏱  Interval: ${intervalMs}ms | Devices: ${devices.length}`);
    console.log("📡 Open http://localhost:3000/monitoring to watch live updates!");
    console.log("🛑 Press Ctrl+C at any time to stop streaming.");
    console.log("===============================================================\n");

    let tick = 0;

    const streamTick = async () => {
        tick++;
        const now = new Date();
        const telemetryRows = [];

        for (const device of devices) {
            const profile = getProfileForDevice(device);
            let state = existingStates.get(device.id);
            if (!state) {
                state = { energyWh: profile.baseEnergyWh, uptime_s: 3600 };
                existingStates.set(device.id, state);
            }

            const row = generateTelemetryReading(device, profile, now, tick, state);
            telemetryRows.push(row);
        }

        // 1. Insert into telemetry table (triggers Supabase Realtime WebSocket to browser)
        const { error: insErr } = await admin.from("telemetry").insert(telemetryRows);
        if (insErr) {
            console.error(`[Tick ${tick}] Insert error:`, insErr.message);
        }

        // 2. Refresh devices.last_seen so device stays ONLINE (< 30s threshold)
        const deviceIds = devices.map(d => d.id);
        const { error: devErr } = await admin.from("devices").update({
            last_seen: now.toISOString(),
            relay_on: true,
            safety_state: "NORMAL",
        }).in("id", deviceIds);

        if (devErr) {
            console.error(`[Tick ${tick}] Device update error:`, devErr.message);
        }

        // Formatted log output
        const timeStr = now.toLocaleTimeString();
        const summary = telemetryRows.map(r => {
            const dev = devices.find(d => d.id === r.device_id);
            return `${dev.name}: ${r.voltage_v}V | ${r.current_a}A | ${r.power_w}W | ${r.temp_c}°C`;
        }).join("  ||  ");

        console.log(`[${timeStr}] Tick #${String(tick).padStart(3, "0")} ➔ ${summary}`);
    };

    // Run first tick immediately
    await streamTick();

    // Loop
    const timer = setInterval(() => {
        streamTick().catch(err => console.error("Stream tick error:", err));
    }, intervalMs);

    // Graceful exit
    process.on("SIGINT", () => {
        console.log("\n\n⏹ Stopping telemetry stream...");
        clearInterval(timer);
        console.log("👋 Live stream stopped. Data remains in database for viewing.");
        process.exit(0);
    });
}

async function main() {
    const options = parseArgs();

    console.log("===============================================================");
    console.log("SMARTGUARD TELEMETRY SIMULATOR & SEEDER");
    console.log("===============================================================");

    const devices = await getTargetDevices(options.device);
    console.log(`Found ${devices.length} target device(s):`);
    devices.forEach((d, i) => {
        console.log(`  ${i + 1}. ${d.name} (${d.device_code}) [${d.id}]`);
    });

    if (options.reset) {
        await resetTelemetry(devices);
        return;
    }

    let states = new Map();

    if (options.seed || options.both) {
        states = await seedHistoricalTelemetry(devices, options.samples);
    }

    if (options.live || options.both) {
        await startLiveStreaming(devices, options.interval, states);
    }
}

main().catch(err => {
    console.error("Fatal error:", err);
    process.exit(1);
});

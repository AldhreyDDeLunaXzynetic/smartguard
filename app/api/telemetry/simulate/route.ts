import { NextResponse } from "next/server";
import { createClient as createAdminClient } from "@supabase/supabase-js";
import { createClient as createServerClient } from "@/lib/supabase/server";

const APPLIANCE_PROFILES: Record<string, {
    nameMatch?: RegExp;
    baseVoltage: number;
    voltageJitter: number;
    baseCurrent: number;
    currentJitter: number;
    powerFactor: number;
    baseTemp: number;
    tempJitter: number;
    baseEnergyWh: number;
}> = {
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

function getProfileForName(name: string) {
    for (const [key, profile] of Object.entries(APPLIANCE_PROFILES)) {
        if (key === "default") continue;
        if (profile.nameMatch && profile.nameMatch.test(name)) {
            return profile;
        }
    }
    return APPLIANCE_PROFILES.default;
}

function generateReading(deviceId: string, deviceName: string, timestamp: Date, index = 0) {
    const profile = getProfileForName(deviceName);
    const angle = (index * 0.15) % (Math.PI * 2);
    const wave = Math.sin(angle);

    const voltageNoise = (Math.random() - 0.5) * 2 * profile.voltageJitter;
    const voltage_v = Number((profile.baseVoltage + wave * 0.5 + voltageNoise).toFixed(2));

    const currentNoise = (Math.random() - 0.5) * 2 * profile.currentJitter;
    const current_a = Number(Math.max(0.05, profile.baseCurrent + wave * (profile.currentJitter * 0.5) + currentNoise).toFixed(4));

    const power_w = Number((voltage_v * current_a * profile.powerFactor).toFixed(2));

    const tempNoise = (Math.random() - 0.5) * 2 * profile.tempJitter;
    const temp_c = Number((profile.baseTemp + wave * 0.3 + tempNoise).toFixed(2));

    const energy_wh = Number((profile.baseEnergyWh + (index * 0.05)).toFixed(3));

    return {
        device_id: deviceId,
        ts: timestamp.toISOString(),
        voltage_v,
        current_a,
        power_w,
        temp_c,
        energy_wh,
        relay_on: true,
        safety_state: "NORMAL",
        uptime_s: 3600 + index * 3,
    };
}

function getAdminClient() {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!supabaseUrl || !serviceRoleKey) {
        throw new Error("Missing Supabase credentials");
    }
    return createAdminClient(supabaseUrl, serviceRoleKey, {
        auth: { persistSession: false, autoRefreshToken: false },
    });
}

export async function GET() {
    return NextResponse.json(
        { error: "Method not allowed. Use POST while authenticated in development." },
        { status: 405, headers: { Allow: "POST" } },
    );
}

export async function POST(request: Request) {
    return handleSimulate(request);
}

async function handleSimulate(request: Request) {
    try {
        if (process.env.NODE_ENV === "production") {
            return NextResponse.json(
                { error: "Telemetry simulator is disabled in production." },
                { status: 403 },
            );
        }

        const supabase = await createServerClient();
        const { data: { user }, error: authError } = await supabase.auth.getUser();

        if (authError || !user) {
            return NextResponse.json(
                { error: "Authentication required." },
                { status: 401 },
            );
        }

        const url = new URL(request.url);
        const action = url.searchParams.get("action") || "seed";
        const samples = Math.min(100, Math.max(1, parseInt(url.searchParams.get("samples") || "60", 10)));
        const targetDeviceId = url.searchParams.get("deviceId");

        const admin = getAdminClient();

        // Restrict simulator strictly to devices owned by the authenticated caller
        const { data: assignments, error: assignErr } = await admin
            .from("user_devices")
            .select("device_id")
            .eq("user_id", user.id)
            .eq("access_role", "owner");

        if (assignErr) {
            console.error("Simulator ownership lookup failed:", assignErr);
            return NextResponse.json(
                { error: "Unable to verify device ownership." },
                { status: 500 },
            );
        }

        const ownedIds = (assignments || []).map((a) => a.device_id);
        if (ownedIds.length === 0) {
            return NextResponse.json(
                { error: "Only a device Owner can run telemetry simulation." },
                { status: 403 },
            );
        }

        if (targetDeviceId && !ownedIds.includes(targetDeviceId)) {
            return NextResponse.json(
                { error: "You do not own the requested device." },
                { status: 403 },
            );
        }

        let deviceQuery = admin
            .from("devices")
            .select("id, name, device_code")
            .in("id", ownedIds);

        if (targetDeviceId) {
            deviceQuery = deviceQuery.eq("id", targetDeviceId);
        }

        const { data: devices, error: devErr } = await deviceQuery;
        if (devErr || !devices || devices.length === 0) {
            return NextResponse.json({ error: "No target devices found" }, { status: 404 });
        }

        const now = Date.now();
        const intervalMs = 2500;

        if (action === "reset") {
            const ids = devices.map(d => d.id);
            await admin.from("telemetry").delete().in("device_id", ids);
            await admin.from("devices").update({
                last_seen: null,
                safety_state: "OFFLINE",
                relay_on: false,
            }).in("id", ids);
            return NextResponse.json({ success: true, message: `Telemetry reset and ${devices.length} device(s) set to OFFLINE` });
        }

        if (action === "tick") {
            // Single fresh tick
            const rows = devices.map(d => generateReading(d.id, d.name, new Date(now), 0));
            await admin.from("telemetry").insert(rows);
            await admin.from("devices").update({
                last_seen: new Date(now).toISOString(),
                relay_on: true,
                safety_state: "NORMAL",
            }).in("id", devices.map(d => d.id));

            return NextResponse.json({
                success: true,
                action: "tick",
                devices: devices.map(d => d.name),
                data: rows,
            });
        }

        // Default: seed historical data
        let totalInserted = 0;
        for (const device of devices) {
            const rows = [];
            const startTime = now - (samples * intervalMs);
            for (let i = 0; i < samples; i++) {
                const timestamp = new Date(startTime + i * intervalMs);
                rows.push(generateReading(device.id, device.name, timestamp, i));
            }

            const { error: insErr } = await admin.from("telemetry").insert(rows);
            if (!insErr) {
                totalInserted += rows.length;
            }

            await admin.from("devices").update({
                last_seen: new Date(now).toISOString(),
                relay_on: true,
                safety_state: "NORMAL",
            }).eq("id", device.id);
        }

        return NextResponse.json({
            success: true,
            action: "seed",
            devicesSeeded: devices.map(d => ({ id: d.id, name: d.name, code: d.device_code })),
            totalTelemetryRows: totalInserted,
            samplesPerDevice: samples,
            message: `Successfully seeded ${totalInserted} telemetry samples across ${devices.length} device(s). Devices are now marked ONLINE.`,
        });
    } catch (err: unknown) {
        const error = err as Error;
        return NextResponse.json({ error: error.message || "Internal error" }, { status: 500 });
    }
}

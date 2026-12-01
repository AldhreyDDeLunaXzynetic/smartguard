import "server-only";

import { createHash } from "node:crypto";

import {
    authenticateDeviceOffline,
    cacheDeviceAuthSnapshot,
    isConnectivityError,
    isSimulatedOfflineEnabled,
} from "@/lib/offline-db";
import { createAdminClient } from "@/lib/supabase/admin";

export type AuthenticatedDevice = {
    id: string;
    device_code: string;
    name: string;
    relay_on: boolean;
    remote_on_allowed: boolean;
    safety_state: string;
    trip_reason: string | null;
    last_seen: string | null;
    rated_current?: number | string | null;
    operating_mode?: "AUTO" | "MAINTENANCE" | "SLEEP";
    is_sleeping?: boolean;
    buzzer_on?: boolean;
    led_state?: string;
    led_brightness?: number;
    sensors_powered?: boolean;
    log_interval_s?: number;
};

export type DeviceAuthResult = {
    admin: ReturnType<typeof createAdminClient> | null;
    device: AuthenticatedDevice;
    offline: boolean;
    tokenHash: string;
};

const AUTH_CACHE_TTL_MS = 300_000;
const HEARTBEAT_THROTTLE_MS = 4_000;
const deviceAuthCache = new Map<
    string,
    { device: AuthenticatedDevice; cachedAt: number }
>();
const lastHeartbeatWriteByDevice = new Map<string, number>();

export function patchCachedDevice(
    deviceId: string,
    patch: Partial<AuthenticatedDevice>,
) {
    for (const [key, entry] of deviceAuthCache.entries()) {
        if (entry.device.id === deviceId) {
            deviceAuthCache.set(key, {
                device: { ...entry.device, ...patch },
                cachedAt: entry.cachedAt,
            });
        }
    }
}

export async function authenticateDeviceRequest(
    request: Request,
    requestedDeviceCode: string,
): Promise<DeviceAuthResult | null> {
    const authorization = request.headers.get("authorization");

    if (
        !authorization ||
        !authorization.toLowerCase().startsWith("bearer ")
    ) {
        return null;
    }

    const token = authorization.slice(7).trim();

    if (token.length < 32 || token.length > 200) {
        return null;
    }

    const tokenHash = createHash("sha256").update(token).digest("hex");
    const normalizedCode = requestedDeviceCode.trim().toUpperCase();

    // If simulated offline mode is active, authenticate directly from local cache
    if (await isSimulatedOfflineEnabled()) {
        const offlineDevice = await authenticateDeviceOffline(
            normalizedCode,
            tokenHash,
        );
        if (!offlineDevice) {
            return null;
        }
        return {
            admin: null,
            device: offlineDevice,
            offline: true,
            tokenHash,
        };
    }

    // Fast path: reuse verified device credentials for 60 s to avoid extra
    // sequential Supabase round-trips on every ESP-01 poll/ACK/telemetry call!
    const cacheKey = `${normalizedCode}:${tokenHash}`;
    const cached = deviceAuthCache.get(cacheKey);
    if (cached && Date.now() - cached.cachedAt < AUTH_CACHE_TTL_MS) {
        const admin = createAdminClient();
        const nowMs = Date.now();
        const prevHb = lastHeartbeatWriteByDevice.get(cached.device.id) ?? 0;
        if (nowMs - prevHb >= HEARTBEAT_THROTTLE_MS) {
            lastHeartbeatWriteByDevice.set(cached.device.id, nowMs);
            const now = new Date(nowMs).toISOString();
            void admin
                .from("devices")
                .update({ last_seen: now, updated_at: now })
                .eq("id", cached.device.id)
                .then(() => undefined, () => undefined);
        }
        return {
            admin,
            device: cached.device,
            offline: false,
            tokenHash,
        };
    }

    try {
        const admin = createAdminClient();

        const { data: credential, error: credentialError } = await admin
            .from("device_api_credentials")
            .select("device_id, is_active")
            .eq("token_hash", tokenHash)
            .maybeSingle();

        if (credentialError) {
            throw credentialError;
        }

        if (!credential || !credential.is_active) {
            return null;
        }

        // Try selecting extended v3 columns; fall back gracefully to legacy columns if not yet migrated
        let device: Record<string, unknown> | null = null;
        const extendedRes = await admin
            .from("devices")
            .select(
                `
                id,
                device_code,
                name,
                relay_on,
                remote_on_allowed,
                rated_current,
                safety_state,
                trip_reason,
                last_seen,
                operating_mode,
                is_sleeping,
                buzzer_on,
                led_state,
                led_brightness,
                sensors_powered,
                log_interval_s
                `,
            )
            .eq("id", credential.device_id)
            .ilike("device_code", normalizedCode)
            .maybeSingle();

        if (extendedRes.error) {
            if (isConnectivityError(extendedRes.error)) {
                throw extendedRes.error;
            }
            const legacyRes = await admin
                .from("devices")
                .select(
                    `
                    id,
                    device_code,
                    name,
                    relay_on,
                    remote_on_allowed,
                    rated_current,
                    safety_state,
                    trip_reason,
                    last_seen
                    `,
                )
                .eq("id", credential.device_id)
                .ilike("device_code", normalizedCode)
                .maybeSingle();

            if (legacyRes.error) {
                throw legacyRes.error;
            }
            device = legacyRes.data as Record<string, unknown> | null;
        } else {
            device = extendedRes.data as Record<string, unknown> | null;
        }

        if (!device) {
            return null;
        }

        const authDevice = device as unknown as AuthenticatedDevice;
        const now = new Date().toISOString();
        deviceAuthCache.set(cacheKey, { device: authDevice, cachedAt: Date.now() });

        // Fire heartbeat & local credential cache in background so ESP-01 HTTP replies stay sub-second
        void Promise.all([
            admin
                .from("device_api_credentials")
                .update({
                    last_used_at: now,
                    updated_at: now,
                })
                .eq("device_id", authDevice.id),
            admin
                .from("devices")
                .update({
                    last_seen: now,
                    updated_at: now,
                })
                .eq("id", authDevice.id),
            cacheDeviceAuthSnapshot({
                id: authDevice.id,
                device_code: authDevice.device_code,
                name: authDevice.name,
                relay_on: authDevice.relay_on,
                remote_on_allowed: authDevice.remote_on_allowed,
                safety_state: authDevice.safety_state,
                trip_reason: authDevice.trip_reason,
                last_seen: now,
                operating_mode: authDevice.operating_mode ?? "AUTO",
                is_sleeping: authDevice.is_sleeping ?? false,
                buzzer_on: authDevice.buzzer_on ?? false,
                led_state: authDevice.led_state ?? "GREEN",
                led_brightness: authDevice.led_brightness ?? 100,
                sensors_powered: authDevice.sensors_powered ?? true,
                log_interval_s: authDevice.log_interval_s ?? 180,
                token_hash: tokenHash,
            }),
        ]).catch(() => undefined);

        return {
            admin,
            device: authDevice,
            offline: false,
            tokenHash,
        };
    } catch (err) {
        // Fall back to stale in-memory verified credential or local offline snapshot
        // on any transient Supabase error so valid hardware tokens never get false 401s.
        if (cached) {
            return {
                admin: createAdminClient(),
                device: cached.device,
                offline: false,
                tokenHash,
            };
        }
        const offlineDevice = await authenticateDeviceOffline(
            normalizedCode,
            tokenHash,
        );
        if (!offlineDevice) {
            return null;
        }
        return {
            admin: isConnectivityError(err) ? null : createAdminClient(),
            device: offlineDevice,
            offline: isConnectivityError(err),
            tokenHash,
        };
    }
}

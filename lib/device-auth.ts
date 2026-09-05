import "server-only";

import {
    createHash,
} from "node:crypto";

import {
    createAdminClient,
} from "@/lib/supabase/admin";

export type AuthenticatedDevice = {
    id:
    string;

    device_code:
    string;

    name:
    string;

    relay_on:
    boolean;

    remote_on_allowed:
    boolean;

    safety_state:
    string;

    trip_reason:
    string | null;

    last_seen:
    string | null;
};

export async function authenticateDeviceRequest(
    request:
        Request,
    requestedDeviceCode:
        string,
) {
    const authorization =
        request.headers.get(
            "authorization",
        );

    if (
        !authorization ||
        !authorization
            .toLowerCase()
            .startsWith(
                "bearer ",
            )
    ) {
        return null;
    }

    const token =
        authorization
            .slice(7)
            .trim();

    if (
        token.length <
        32 ||
        token.length >
        200
    ) {
        return null;
    }

    const tokenHash =
        createHash(
            "sha256",
        )
            .update(
                token,
            )
            .digest(
                "hex",
            );

    const admin =
        createAdminClient();

    /*
     * =========================================================
     * CREDENTIAL
     * =========================================================
     */

    const {
        data: credential,
        error: credentialError,
    } =
        await admin
            .from(
                "device_api_credentials",
            )
            .select(
                `
                device_id,
                is_active
                `,
            )
            .eq(
                "token_hash",
                tokenHash,
            )
            .maybeSingle();

    if (
        credentialError ||
        !credential ||
        !credential.is_active
    ) {
        return null;
    }

    /*
     * =========================================================
     * DEVICE
     * =========================================================
     */

    const normalizedCode =
        requestedDeviceCode
            .trim()
            .toUpperCase();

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
                name,
                relay_on,
                remote_on_allowed,
                safety_state,
                trip_reason,
                last_seen
                `,
            )
            .eq(
                "id",
                credential.device_id,
            )
            .ilike(
                "device_code",
                normalizedCode,
            )
            .maybeSingle();

    if (
        deviceError ||
        !device
    ) {
        return null;
    }

    /*
     * =========================================================
     * DEVICE NETWORK HEARTBEAT
     *
     * A successful authenticated device API request proves
     * that the ESP/network side is currently reachable.
     * =========================================================
     */

    const now =
        new Date()
            .toISOString();

    await Promise.all([
        admin
            .from(
                "device_api_credentials",
            )
            .update({
                last_used_at:
                    now,

                updated_at:
                    now,
            })
            .eq(
                "device_id",
                device.id,
            ),

        admin
            .from(
                "devices",
            )
            .update({
                last_seen:
                    now,

                updated_at:
                    now,
            })
            .eq(
                "id",
                device.id,
            ),
    ]);

    return {
        admin,

        device:
            device as AuthenticatedDevice,
    };
}
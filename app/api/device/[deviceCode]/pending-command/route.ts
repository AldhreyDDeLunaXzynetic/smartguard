import {
    NextResponse,
} from "next/server";

import {
    authenticateDeviceRequest,
} from "@/lib/device-auth";

export const runtime =
    "nodejs";

type RouteContext = {
    params:
    Promise<{
        deviceCode:
        string;
    }>;
};

export async function GET(
    request:
        Request,
    context:
        RouteContext,
) {
    try {
        const {
            deviceCode,
        } =
            await context.params;

        /*
         * =====================================================
         * DEVICE AUTHENTICATION
         * =====================================================
         */

        const auth =
            await authenticateDeviceRequest(
                request,
                deviceCode,
            );

        if (!auth) {
            return NextResponse.json(
                {
                    error:
                        "Unauthorized device.",
                },
                {
                    status:
                        401,
                },
            );
        }

        const {
            admin,
            device,
            offline,
        } =
            auth;

        if (offline || !admin) {
            return NextResponse.json({
                command: null,
                offline: true,
            });
        }

        /*
         * =====================================================
         * OLDEST PENDING COMMAND
         *
         * FIFO prevents newer commands jumping ahead of an
         * older request.
         * =====================================================
         */

        type PendingCommandRow = {
            id: string;
            device_id: string;
            command: string;
            value?: string | null;
            status: string;
            created_at: string;
            delivered_at?: string | null;
            delivery_count?: number | null;
        };

        let pending: PendingCommandRow | null = null;
        let hasV3Cols = true;

        const extRes = await admin
            .from("commands")
            .select(
                `
                id,
                device_id,
                command,
                value,
                status,
                created_at,
                delivered_at,
                delivery_count
                `,
            )
            .eq("device_id", device.id)
            .eq("status", "PENDING")
            .order("created_at", { ascending: true })
            .limit(1)
            .maybeSingle();

        let pendingError = extRes.error;
        if (
            pendingError &&
            (pendingError.code === "42703" ||
                String(pendingError.message).includes("column"))
        ) {
            hasV3Cols = false;
            const legRes = await admin
                .from("commands")
                .select("id, device_id, command, status, created_at")
                .eq("device_id", device.id)
                .eq("status", "PENDING")
                .order("created_at", { ascending: true })
                .limit(1)
                .maybeSingle();
            pendingError = legRes.error;
            pending = (legRes.data as PendingCommandRow | null) ?? null;
        } else {
            pending = (extRes.data as PendingCommandRow | null) ?? null;
        }

        if (
            pendingError
        ) {
            console.error(
                "Device pending-command lookup failed:",
                pendingError,
            );

            return NextResponse.json(
                {
                    error:
                        "Unable to check pending commands.",
                },
                {
                    status:
                        500,
                },
            );
        }

        /*
         * No work.
         */
        if (!pending) {
            return NextResponse.json({
                command:
                    null,
            });
        }

        /*
         * =====================================================
         * RECORD DELIVERY
         *
         * Status intentionally remains PENDING.
         *
         * If an HTTP reply is lost, the ESP can receive the
         * same command again. Firmware must deduplicate using
         * command.id.
         * =====================================================
         */

        const now =
            new Date()
                .toISOString();

        const deliveryCount =
            typeof pending.delivery_count ===
                "number"
                ? pending.delivery_count +
                1
                : 1;

        if (hasV3Cols) {
            // Record delivery asynchronously so ESP-01 receives the command immediately!
            void admin
                .from("commands")
                .update({
                    delivered_at: pending.delivered_at ?? now,
                    delivery_count: deliveryCount,
                    updated_at: now,
                })
                .eq("id", pending.id)
                .eq("status", "PENDING")
                .then(() => undefined, () => undefined);
        }

        /*
         * =====================================================
         * RESPONSE TO ESP-01
         * =====================================================
         */

        return new NextResponse(
            JSON.stringify({
                command: {
                    id: pending.id,
                    type: pending.command,
                    value: pending.value ?? null,
                },
            }) + "\n",
            {
                status: 200,
                headers: {
                    "Content-Type": "application/json",
                },
            },
        );
    } catch (
    error
    ) {
        console.error(
            "Unexpected pending-command error:",
            error,
        );

        return NextResponse.json(
            {
                error:
                    "SmartGuard device command service failed.",
            },
            {
                status:
                    500,
            },
        );
    }
}
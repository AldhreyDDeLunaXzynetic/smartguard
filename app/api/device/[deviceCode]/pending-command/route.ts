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

        const {
            data: pending,
            error: pendingError,
        } =
            await admin
                .from(
                    "commands",
                )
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
                .eq(
                    "device_id",
                    device.id,
                )
                .eq(
                    "status",
                    "PENDING",
                )
                .order(
                    "created_at",
                    {
                        ascending:
                            true,
                    },
                )
                .limit(
                    1,
                )
                .maybeSingle();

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

        await admin
            .from(
                "commands",
            )
            .update({
                delivered_at:
                    pending.delivered_at ??
                    now,

                delivery_count:
                    deliveryCount,

                updated_at:
                    now,
            })
            .eq(
                "id",
                pending.id,
            )
            .eq(
                "status",
                "PENDING",
            );

        /*
         * =====================================================
         * RESPONSE TO ESP-01
         * =====================================================
         */

        return NextResponse.json({
            command: {
                id:
                    pending.id,

                type:
                    pending.command,

                value:
                    pending.value ??
                    null,

                createdAt:
                    pending.created_at,
            },
        });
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
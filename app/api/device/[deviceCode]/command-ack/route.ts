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

type AckBody = {
    commandId?:
    unknown;

    status?:
    unknown;

    relayOn?:
    unknown;

    safetyState?:
    unknown;

    tripReason?:
    unknown;

    message?:
    unknown;
};

type AckStatus =
    | "ACKNOWLEDGED"
    | "REJECTED";

export async function POST(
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
        } =
            auth;

        /*
         * =====================================================
         * BODY
         * =====================================================
         */

        let body:
            AckBody;

        try {
            body =
                await request.json();
        } catch {
            return NextResponse.json(
                {
                    error:
                        "Invalid acknowledgement payload.",
                },
                {
                    status:
                        400,
                },
            );
        }

        if (
            typeof body.commandId !==
            "string" ||
            typeof body.status !==
            "string"
        ) {
            return NextResponse.json(
                {
                    error:
                        "commandId and status are required.",
                },
                {
                    status:
                        400,
                },
            );
        }

        const commandId =
            body.commandId.trim();

        const status =
            body.status
                .trim()
                .toUpperCase() as AckStatus;

        if (
            !commandId ||
            (
                status !==
                "ACKNOWLEDGED" &&
                status !==
                "REJECTED"
            )
        ) {
            return NextResponse.json(
                {
                    error:
                        "Invalid hardware acknowledgement.",
                },
                {
                    status:
                        400,
                },
            );
        }

        /*
         * =====================================================
         * OPTIONAL HARDWARE STATE
         * =====================================================
         */

        if (
            body.relayOn !==
            undefined &&
            typeof body.relayOn !==
            "boolean"
        ) {
            return NextResponse.json(
                {
                    error:
                        "relayOn must be a boolean.",
                },
                {
                    status:
                        400,
                },
            );
        }

        if (
            body.safetyState !==
            undefined &&
            typeof body.safetyState !==
            "string"
        ) {
            return NextResponse.json(
                {
                    error:
                        "safetyState must be a string.",
                },
                {
                    status:
                        400,
                },
            );
        }

        if (
            body.tripReason !==
            undefined &&
            body.tripReason !==
            null &&
            typeof body.tripReason !==
            "string"
        ) {
            return NextResponse.json(
                {
                    error:
                        "tripReason must be a string or null.",
                },
                {
                    status:
                        400,
                },
            );
        }

        if (
            body.message !==
            undefined &&
            typeof body.message !==
            "string"
        ) {
            return NextResponse.json(
                {
                    error:
                        "message must be a string.",
                },
                {
                    status:
                        400,
                },
            );
        }

        const safetyState =
            typeof body.safetyState ===
                "string"
                ? body.safetyState
                    .trim()
                    .toUpperCase()
                : undefined;

        const tripReason =
            body.tripReason ===
                null
                ? null
                : typeof body.tripReason ===
                    "string"
                    ? body.tripReason
                        .trim()
                        .slice(
                            0,
                            500,
                        )
                    : undefined;

        const hardwareMessage =
            typeof body.message ===
                "string"
                ? body.message
                    .trim()
                    .slice(
                        0,
                        500,
                    )
                : null;

        /*
         * =====================================================
         * COMMAND MUST BELONG TO AUTHENTICATED DEVICE
         * =====================================================
         */

        const {
            data: command,
            error: commandError,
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
                    status,
                    rejection_reason,
                    executed_at
                    `,
                )
                .eq(
                    "id",
                    commandId,
                )
                .eq(
                    "device_id",
                    device.id,
                )
                .maybeSingle();

        if (
            commandError
        ) {
            console.error(
                "Device command acknowledgement lookup failed:",
                commandError,
            );

            return NextResponse.json(
                {
                    error:
                        "Unable to load this command.",
                },
                {
                    status:
                        500,
                },
            );
        }

        if (!command) {
            return NextResponse.json(
                {
                    error:
                        "Command not found for this SmartGuard device.",
                },
                {
                    status:
                        404,
                },
            );
        }

        const existingStatus =
            String(
                command.status,
            )
                .trim()
                .toUpperCase();

        /*
         * =====================================================
         * IDEMPOTENT REPEAT ACK
         *
         * ESP may repeat an acknowledgement if its response
         * was lost.
         * =====================================================
         */

        if (
            existingStatus ===
            "ACKNOWLEDGED" ||
            existingStatus ===
            "REJECTED"
        ) {
            return NextResponse.json({
                success:
                    true,

                alreadyProcessed:
                    true,

                status:
                    existingStatus,

                executedAt:
                    command.executed_at ??
                    null,
            });
        }

        if (
            existingStatus !==
            "PENDING"
        ) {
            return NextResponse.json(
                {
                    error:
                        `Command cannot be acknowledged from status ${existingStatus}.`,
                },
                {
                    status:
                        409,
                },
            );
        }

        /*
         * =====================================================
         * REJECTION REASON
         * =====================================================
         */

        let rejectionReason:
            string | null =
            null;

        if (
            status ===
            "REJECTED"
        ) {
            rejectionReason =
                hardwareMessage ||
                tripReason ||
                "Rejected by the SmartGuard hardware controller.";
        }

        const now =
            new Date()
                .toISOString();

        /*
         * =====================================================
         * STORE HARDWARE RESULT
         * =====================================================
         */

        const ackPayload = {
            relayOn:
                typeof body.relayOn ===
                    "boolean"
                    ? body.relayOn
                    : null,

            safetyState:
                safetyState ??
                null,

            tripReason:
                tripReason ===
                    undefined
                    ? null
                    : tripReason,

            message:
                hardwareMessage,
        };

        const {
            error: updateError,
        } =
            await admin
                .from(
                    "commands",
                )
                .update({
                    status,

                    rejection_reason:
                        rejectionReason,

                    hardware_message:
                        hardwareMessage,

                    ack_payload:
                        ackPayload,

                    executed_at:
                        now,

                    updated_at:
                        now,
                })
                .eq(
                    "id",
                    command.id,
                )
                .eq(
                    "status",
                    "PENDING",
                );

        if (
            updateError
        ) {
            console.error(
                "Command acknowledgement update failed:",
                updateError,
            );

            return NextResponse.json(
                {
                    error:
                        "SmartGuard could not save the hardware acknowledgement.",
                },
                {
                    status:
                        500,
                },
            );
        }

        /*
         * =====================================================
         * UPDATE DEVICE USING HARDWARE-REPORTED STATE
         *
         * IMPORTANT:
         *
         * We do NOT infer relay state from TURN_ON/TURN_OFF.
         *
         * Only values explicitly reported by the physical
         * SmartGuard controller are written here.
         * =====================================================
         */

        const devicePatch:
            Record<
                string,
                unknown
            > = {
            last_seen:
                now,

            updated_at:
                now,
        };

        if (
            typeof body.relayOn ===
            "boolean"
        ) {
            devicePatch.relay_on =
                body.relayOn;
        }

        if (
            safetyState
        ) {
            devicePatch.safety_state =
                safetyState;
        }

        if (
            body.tripReason !==
            undefined
        ) {
            devicePatch.trip_reason =
                tripReason;
        }

        const {
            error: deviceUpdateError,
        } =
            await admin
                .from(
                    "devices",
                )
                .update(
                    devicePatch,
                )
                .eq(
                    "id",
                    device.id,
                );

        if (
            deviceUpdateError
        ) {
            /*
             * Command acknowledgement was already saved.
             *
             * Log this separately rather than pretending the
             * hardware acknowledgement failed completely.
             */
            console.error(
                "Device state update after command acknowledgement failed:",
                deviceUpdateError,
            );
        }

        return NextResponse.json({
            success:
                true,

            commandId:
                command.id,

            command:
                command.command,

            status,

            executedAt:
                now,

            deviceStateUpdated:
                !deviceUpdateError,
        });
    } catch (
    error
    ) {
        console.error(
            "Unexpected hardware acknowledgement error:",
            error,
        );

        return NextResponse.json(
            {
                error:
                    "SmartGuard command acknowledgement service failed.",
            },
            {
                status:
                    500,
            },
        );
    }
}
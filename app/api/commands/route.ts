import {
    NextResponse,
} from "next/server";

import {
    createAdminClient,
} from "@/lib/supabase/admin";

import {
    createClient,
} from "@/lib/supabase/server";

export const runtime =
    "nodejs";

type SmartGuardCommand =
    | "TURN_ON"
    | "TURN_OFF"
    | "RESET_TRIP";

type CommandBody = {
    deviceId?: unknown;
    command?: unknown;
};

const ALLOWED_COMMANDS:
    SmartGuardCommand[] = [
        "TURN_ON",
        "TURN_OFF",
        "RESET_TRIP",
    ];

const ONLINE_THRESHOLD_MS =
    30_000;

const RATE_LIMIT_WINDOW_MS =
    60_000;

const RATE_LIMIT_MAX =
    8;

/*
 * Development-only in-memory limiter.
 *
 * Replace with persistent/shared rate limiting
 * before production deployment.
 */
const commandAttempts =
    new Map<
        string,
        {
            count: number;
            resetAt: number;
        }
    >();

/*
 * ============================================================
 * POST /api/commands
 * ============================================================
 */

export async function POST(
    request: Request,
) {
    try {
        /*
         * =====================================================
         * 1. AUTHENTICATE USER
         * =====================================================
         */

        const supabase =
            await createClient();

        const {
            data: {
                user,
            },
            error:
            userError,
        } =
            await supabase.auth.getUser();

        if (
            userError ||
            !user
        ) {
            return NextResponse.json(
                {
                    error:
                        "You must be signed in.",
                },
                {
                    status: 401,
                },
            );
        }

        /*
         * =====================================================
         * 2. SAME-ORIGIN CHECK
         * =====================================================
         */

        const fetchSite =
            request.headers.get(
                "sec-fetch-site",
            );

        if (
            fetchSite &&
            fetchSite !==
            "same-origin" &&
            fetchSite !==
            "same-site"
        ) {
            return NextResponse.json(
                {
                    error:
                        "Invalid request origin.",
                },
                {
                    status: 403,
                },
            );
        }

        /*
         * =====================================================
         * 3. REQUEST BODY
         * =====================================================
         */

        let body:
            CommandBody;

        try {
            body =
                await request.json();
        } catch {
            return NextResponse.json(
                {
                    error:
                        "Invalid command request.",
                },
                {
                    status: 400,
                },
            );
        }

        if (
            typeof body.deviceId !==
            "string" ||
            typeof body.command !==
            "string"
        ) {
            return NextResponse.json(
                {
                    error:
                        "Device and command are required.",
                },
                {
                    status: 400,
                },
            );
        }

        const deviceId =
            body.deviceId
                .trim();

        const command =
            body.command
                .trim()
                .toUpperCase() as SmartGuardCommand;

        if (!deviceId) {
            return NextResponse.json(
                {
                    error:
                        "Invalid SmartGuard device.",
                },
                {
                    status: 400,
                },
            );
        }

        if (
            !ALLOWED_COMMANDS.includes(
                command,
            )
        ) {
            return NextResponse.json(
                {
                    error:
                        "Invalid SmartGuard command.",
                },
                {
                    status: 400,
                },
            );
        }

        /*
         * =====================================================
         * 4. RATE LIMIT
         * =====================================================
         */

        const rateKey =
            `${user.id}:${deviceId}`;

        if (
            !consumeRateLimit(
                rateKey,
            )
        ) {
            return NextResponse.json(
                {
                    error:
                        "Too many command requests. Wait a moment and try again.",
                },
                {
                    status: 429,
                },
            );
        }

        /*
         * =====================================================
         * 5. ADMIN CLIENT
         * =====================================================
         */

        const admin =
            createAdminClient();

        /*
         * =====================================================
         * 6. OWNER CHECK
         * =====================================================
         */

        const {
            data:
            assignment,

            error:
            assignmentError,
        } =
            await admin
                .from(
                    "user_devices",
                )
                .select(
                    "access_role",
                )
                .eq(
                    "user_id",
                    user.id,
                )
                .eq(
                    "device_id",
                    deviceId,
                )
                .maybeSingle();

        if (
            assignmentError
        ) {
            console.error(
                "Command ownership lookup failed:",
                assignmentError,
            );

            return NextResponse.json(
                {
                    error:
                        "SmartGuard could not verify device ownership.",
                },
                {
                    status: 500,
                },
            );
        }

        if (
            !assignment ||
            assignment.access_role !==
            "owner"
        ) {
            return NextResponse.json(
                {
                    error:
                        "Only the device owner can issue remote commands.",
                },
                {
                    status: 403,
                },
            );
        }

        /*
         * =====================================================
         * 7. LOAD DEVICE
         * =====================================================
         */

        const {
            data:
            device,

            error:
            deviceError,
        } =
            await admin
                .from(
                    "devices",
                )
                .select(
                    `
                    id,
                    device_code,
                    relay_on,
                    remote_on_allowed,
                    safety_state,
                    trip_reason,
                    last_seen
                    `,
                )
                .eq(
                    "id",
                    deviceId,
                )
                .maybeSingle();

        if (
            deviceError
        ) {
            console.error(
                "Command device lookup failed:",
                deviceError,
            );

            return NextResponse.json(
                {
                    error:
                        "SmartGuard could not load the target device.",
                },
                {
                    status: 500,
                },
            );
        }

        if (!device) {
            return NextResponse.json(
                {
                    error:
                        "SmartGuard device not found.",
                },
                {
                    status: 404,
                },
            );
        }

        /*
         * =====================================================
         * 8. SAFETY STATE
         * =====================================================
         */

        const safetyState =
            (
                device.safety_state ??
                "UNKNOWN"
            )
                .toString()
                .trim()
                .toUpperCase();

        const online =
            isFresh(
                device.last_seen,
            );

        /*
         * =====================================================
         * 9. TURN ON POLICY
         *
         * Hardware remains final authority.
         * =====================================================
         */

        if (
            command ===
            "TURN_ON"
        ) {
            if (
                !device.remote_on_allowed
            ) {
                return NextResponse.json(
                    {
                        error:
                            "Remote TURN ON is disabled for this SmartGuard device.",
                    },
                    {
                        status: 409,
                    },
                );
            }

            if (!online) {
                return NextResponse.json(
                    {
                        error:
                            "TURN ON is unavailable because SmartGuard cannot verify that the device is online.",
                    },
                    {
                        status: 409,
                    },
                );
            }

            if (
                safetyState !==
                "NORMAL"
            ) {
                return NextResponse.json(
                    {
                        error:
                            `TURN ON requires NORMAL safety state. Current state: ${safetyState}.`,
                    },
                    {
                        status: 409,
                    },
                );
            }
        }

        /*
         * =====================================================
         * 10. RESET TRIP POLICY
         * =====================================================
         */

        if (
            command ===
            "RESET_TRIP"
        ) {
            if (!online) {
                return NextResponse.json(
                    {
                        error:
                            "The SmartGuard device must be online before requesting a trip reset.",
                    },
                    {
                        status: 409,
                    },
                );
            }

            if (
                safetyState !==
                "TRIPPED" &&
                safetyState !==
                "FAULT"
            ) {
                return NextResponse.json(
                    {
                        error:
                            "Reset Trip is only available while the device reports TRIPPED or FAULT.",
                    },
                    {
                        status: 409,
                    },
                );
            }
        }

        /*
         * =====================================================
         * 11. DUPLICATE PENDING COMMAND
         * =====================================================
         */

        const {
            data:
            pending,

            error:
            pendingError,
        } =
            await admin
                .from(
                    "commands",
                )
                .select(
                    "id, command, status",
                )
                .eq(
                    "device_id",
                    deviceId,
                )
                .eq(
                    "command",
                    command,
                )
                .eq(
                    "status",
                    "PENDING",
                )
                .limit(
                    1,
                );

        if (
            pendingError
        ) {
            console.error(
                "Pending command lookup failed:",
                pendingError,
            );

            return NextResponse.json(
                {
                    error:
                        "SmartGuard could not check existing command requests.",
                },
                {
                    status: 500,
                },
            );
        }

        if (
            pending &&
            pending.length >
            0
        ) {
            return NextResponse.json(
                {
                    error:
                        `${commandLabel(
                            command,
                        )} already has a pending request for this device.`,
                },
                {
                    status: 409,
                },
            );
        }

        /*
         * =====================================================
         * 12. CREATE PENDING COMMAND
         *
         * IMPORTANT:
         *
         * user_id:
         *     Existing SmartGuard commands schema.
         *
         * requested_by:
         *     Newer explicit audit column.
         *
         * Both point to the authenticated requesting user.
         *
         * We DO NOT change devices.relay_on here.
         * =====================================================
         */

        const {
            data:
            created,

            error:
            createError,
        } =
            await admin
                .from(
                    "commands",
                )
                .insert({
                    /*
                     * Existing required column.
                     */
                    user_id:
                        user.id,

                    /*
                     * New explicit audit column.
                     */
                    requested_by:
                        user.id,

                    device_id:
                        deviceId,

                    command,

                    value:
                        null,

                    status:
                        "PENDING",

                    rejection_reason:
                        null,

                    executed_at:
                        null,
                })
                .select("*")
                .single();

        /*
         * =====================================================
         * DEBUG DATABASE ERROR
         *
         * Keep this detailed while we finish integration.
         * =====================================================
         */

        if (
            createError
        ) {
            console.error(
                "Command creation failed:",
                {
                    code:
                        createError.code,

                    message:
                        createError.message,

                    details:
                        createError.details,

                    hint:
                        createError.hint,
                },
            );

            return NextResponse.json(
                {
                    error:
                        createError.message ||
                        "SmartGuard could not queue this command.",

                    code:
                        createError.code ??
                        null,

                    details:
                        createError.details ??
                        null,

                    hint:
                        createError.hint ??
                        null,
                },
                {
                    status: 500,
                },
            );
        }

        /*
         * =====================================================
         * 13. SUCCESS
         * =====================================================
         */

        return NextResponse.json(
            {
                success:
                    true,

                message:
                    "Command queued and awaiting hardware acknowledgement.",

                command:
                    created,
            },
            {
                status: 201,
            },
        );
    } catch (
    error
    ) {
        console.error(
            "Unexpected SmartGuard command error:",
            error,
        );

        return NextResponse.json(
            {
                error:
                    error instanceof
                        Error
                        ? error.message
                        : "Something went wrong while creating the SmartGuard command.",
            },
            {
                status: 500,
            },
        );
    }
}

/*
 * ============================================================
 * HELPERS
 * ============================================================
 */

function isFresh(
    value:
        string | null,
) {
    if (!value) {
        return false;
    }

    const timestamp =
        new Date(
            value,
        ).getTime();

    if (
        !Number.isFinite(
            timestamp,
        )
    ) {
        return false;
    }

    return (
        Date.now() -
        timestamp <=
        ONLINE_THRESHOLD_MS
    );
}

function consumeRateLimit(
    key: string,
) {
    const now =
        Date.now();

    const existing =
        commandAttempts.get(
            key,
        );

    if (
        !existing ||
        existing.resetAt <=
        now
    ) {
        commandAttempts.set(
            key,
            {
                count: 1,

                resetAt:
                    now +
                    RATE_LIMIT_WINDOW_MS,
            },
        );

        return true;
    }

    if (
        existing.count >=
        RATE_LIMIT_MAX
    ) {
        return false;
    }

    commandAttempts.set(
        key,
        {
            ...existing,

            count:
                existing.count +
                1,
        },
    );

    return true;
}

function commandLabel(
    command:
        SmartGuardCommand,
) {
    if (
        command ===
        "TURN_ON"
    ) {
        return "Turn On";
    }

    if (
        command ===
        "TURN_OFF"
    ) {
        return "Turn Off";
    }

    return "Reset Trip";
}
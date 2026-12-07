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

type RouteContext = {
    params:
    Promise<{
        id:
        string;
    }>;
};

export async function POST(
    request:
        Request,
    context:
        RouteContext,
) {
    try {
        /*
         * =====================================================
         * AUTHENTICATED USER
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
                    status:
                        401,
                },
            );
        }

        /*
         * Basic same-origin browser protection.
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
                    status:
                        403,
                },
            );
        }

        const {
            id,
        } =
            await context.params;

        if (
            !id ||
            id.length >
            200
        ) {
            return NextResponse.json(
                {
                    error:
                        "Invalid alert.",
                },
                {
                    status:
                        400,
                },
            );
        }

        const admin =
            createAdminClient();

        /*
         * =====================================================
         * ALERT
         * =====================================================
         */

        const {
            data: alert,
            error:
            alertError,
        } =
            await admin
                .from(
                    "alerts",
                )
                .select(
                    `
                    id,
                    device_id,
                    acknowledged_at
                    `,
                )
                .eq(
                    "id",
                    id,
                )
                .maybeSingle();

        if (
            alertError
        ) {
            console.error(
                "Alert lookup error:",
                alertError,
            );

            return NextResponse.json(
                {
                    error:
                        "Unable to load this alert.",
                },
                {
                    status:
                        500,
                },
            );
        }

        if (
            !alert
        ) {
            return NextResponse.json(
                {
                    error:
                        "Alert not found.",
                },
                {
                    status:
                        404,
                },
            );
        }

        /*
         * =====================================================
         * OWNER CHECK
         *
         * A viewer may read an assigned device's alert but
         * cannot acknowledge it.
         * =====================================================
         */

        const {
            data: assignment,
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
                    alert.device_id,
                )
                .maybeSingle();

        if (
            assignmentError
        ) {
            console.error(
                "Alert ownership lookup error:",
                assignmentError,
            );

            return NextResponse.json(
                {
                    error:
                        "Unable to verify device ownership.",
                },
                {
                    status:
                        500,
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
                        "Only the device owner can acknowledge this alert.",
                },
                {
                    status:
                        403,
                },
            );
        }

        /*
         * =====================================================
         * ALREADY ACKNOWLEDGED
         * =====================================================
         */

        if (
            alert.acknowledged_at
        ) {
            return NextResponse.json({
                success:
                    true,

                alreadyAcknowledged:
                    true,

                acknowledgedAt:
                    alert.acknowledged_at,
            });
        }

        /*
         * =====================================================
         * ACKNOWLEDGE
         * =====================================================
         */

        const acknowledgedAt =
            new Date()
                .toISOString();

        const {
            error:
            updateError,
        } =
            await admin
                .from(
                    "alerts",
                )
                .update({
                    acknowledged_by:
                        user.id,

                    acknowledged_at:
                        acknowledgedAt,
                })
                .eq(
                    "id",
                    id,
                );

        if (
            updateError
        ) {
            console.error(
                "Alert acknowledgement error:",
                updateError,
            );

            return NextResponse.json(
                {
                    error:
                        "SmartGuard could not acknowledge this alert.",
                },
                {
                    status:
                        500,
                },
            );
        }

        return NextResponse.json({
            success:
                true,

            acknowledgedAt,
        });
    } catch (
    error
    ) {
        console.error(
            "Unexpected alert acknowledgement error:",
            error,
        );

        return NextResponse.json(
            {
                error:
                    "Something went wrong while acknowledging the alert.",
            },
            {
                status:
                    500,
            },
        );
    }
}
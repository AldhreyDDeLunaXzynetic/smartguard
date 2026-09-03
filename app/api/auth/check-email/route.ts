import {
    NextRequest,
    NextResponse,
} from "next/server";

import {
    createClient,
} from "@supabase/supabase-js";

export async function POST(
    request: NextRequest
) {
    try {
        const body =
            await request.json();

        const email =
            typeof body?.email === "string"
                ? body.email
                    .trim()
                    .toLowerCase()
                : "";

        if (!email) {
            return NextResponse.json(
                {
                    error:
                        "Email address is required.",
                },
                {
                    status: 400,
                }
            );
        }

        const supabaseUrl =
            process.env
                .NEXT_PUBLIC_SUPABASE_URL;

        const serviceRoleKey =
            process.env
                .SUPABASE_SERVICE_ROLE_KEY;

        if (
            !supabaseUrl ||
            !serviceRoleKey
        ) {
            console.error(
                "[SmartGuard] Missing Supabase server configuration."
            );

            return NextResponse.json(
                {
                    error:
                        "Server configuration error.",
                },
                {
                    status: 500,
                }
            );
        }

        /*
         * IMPORTANT:
         *
         * This client exists ONLY on the server.
         *
         * Never move this service-role client
         * into a Client Component.
         */
        const admin =
            createClient(
                supabaseUrl,
                serviceRoleKey,
                {
                    auth: {
                        autoRefreshToken:
                            false,

                        persistSession:
                            false,
                    },
                }
            );

        /*
         * Search Auth users.
         *
         * For a small SmartGuard installation this is fine.
         * If this grows significantly, we can improve the
         * lookup architecture later.
         */
        const {
            data,
            error,
        } =
            await admin.auth.admin
                .listUsers({
                    page: 1,
                    perPage: 1000,
                });

        if (error) {
            console.error(
                "[SmartGuard] Unable to check registered email:",
                error
            );

            return NextResponse.json(
                {
                    error:
                        "Unable to validate the email address.",
                },
                {
                    status: 500,
                }
            );
        }

        const existingUser =
            data.users.find(
                (user) =>
                    user.email
                        ?.trim()
                        .toLowerCase() ===
                    email
            );

        if (!existingUser) {
            return NextResponse.json({
                exists: false,
                confirmed: false,
            });
        }

        const confirmed =
            Boolean(
                existingUser.email_confirmed_at
            );

        return NextResponse.json({
            exists: true,
            confirmed,
        });
    } catch (error) {
        console.error(
            "[SmartGuard] Email lookup failed:",
            error
        );

        return NextResponse.json(
            {
                error:
                    "Unable to validate the email address.",
            },
            {
                status: 500,
            }
        );
    }
}
import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX_REQUESTS = 10;

const rateLimits = new Map<
    string,
    {
        count: number;
        resetAt: number;
    }
>();

function getClientIp(request: Request) {
    const cfIp =
        request.headers.get("cf-connecting-ip");

    if (cfIp) {
        return cfIp;
    }

    const forwarded =
        request.headers.get("x-forwarded-for");

    if (forwarded) {
        return (
            forwarded.split(",")[0]?.trim() ||
            "unknown"
        );
    }

    return "unknown";
}

function checkRateLimit(ip: string) {
    const now = Date.now();

    const current =
        rateLimits.get(ip);

    if (
        !current ||
        current.resetAt <= now
    ) {
        rateLimits.set(ip, {
            count: 1,
            resetAt:
                now +
                RATE_LIMIT_WINDOW_MS,
        });

        return true;
    }

    if (
        current.count >=
        RATE_LIMIT_MAX_REQUESTS
    ) {
        return false;
    }

    current.count += 1;

    rateLimits.set(
        ip,
        current,
    );

    return true;
}

function normalizeEmail(value: unknown) {
    if (
        typeof value !== "string"
    ) {
        return "";
    }

    return value
        .trim()
        .toLowerCase();
}

function looksLikeEmail(
    email: string,
) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(
        email,
    );
}

export async function POST(
    request: Request,
) {
    const headers = {
        "Cache-Control":
            "no-store, max-age=0",
    };

    try {
        const ip =
            getClientIp(request);

        if (!checkRateLimit(ip)) {
            return NextResponse.json(
                {
                    error:
                        "Too many account checks. Please wait a minute and try again.",
                },
                {
                    status: 429,
                    headers,
                },
            );
        }

        const body =
            await request.json();

        const email =
            normalizeEmail(
                body?.email,
            );

        if (
            !email ||
            !looksLikeEmail(email)
        ) {
            return NextResponse.json(
                {
                    error:
                        "Enter a valid email address.",
                },
                {
                    status: 400,
                    headers,
                },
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
                "SmartGuard check-email: Supabase server configuration is missing.",
            );

            return NextResponse.json(
                {
                    error:
                        "Account verification service is unavailable.",
                },
                {
                    status: 500,
                    headers,
                },
            );
        }

        /*
         * SERVICE ROLE CLIENT.
         *
         * This file executes only on the server.
         * Never move this key into client/browser code.
         */
        const admin =
            createClient(
                supabaseUrl,
                serviceRoleKey,
                {
                    auth: {
                        persistSession: false,
                        autoRefreshToken: false,
                        detectSessionInUrl: false,
                    },
                },
            );

        /*
         * Supabase Admin listUsers currently
         * provides pagination rather than an
         * email-filter parameter.
         *
         * Scan pages until we find the user or
         * reach the end.
         */
        const perPage = 1000;

        let page = 1;

        let matchedUser:
            | Awaited<
                ReturnType<
                    typeof admin.auth.admin.listUsers
                >
            >["data"]["users"][number]
            | null = null;

        while (page <= 10) {
            const {
                data,
                error,
            } =
                await admin.auth.admin.listUsers(
                    {
                        page,
                        perPage,
                    },
                );

            if (error) {
                console.error(
                    "SmartGuard check-email admin error:",
                    error,
                );

                return NextResponse.json(
                    {
                        error:
                            "Unable to verify account status.",
                    },
                    {
                        status: 500,
                        headers,
                    },
                );
            }

            matchedUser =
                data.users.find(
                    (user) =>
                        user.email
                            ?.trim()
                            .toLowerCase() ===
                        email,
                ) || null;

            if (matchedUser) {
                break;
            }

            if (
                data.users.length <
                perPage
            ) {
                break;
            }

            page += 1;
        }

        if (!matchedUser) {
            return NextResponse.json(
                {
                    exists: false,
                    verified: false,
                },
                {
                    status: 200,
                    headers,
                },
            );
        }

        const verified =
            Boolean(
                matchedUser
                    .email_confirmed_at ||
                matchedUser.confirmed_at,
            );

        return NextResponse.json(
            {
                exists: true,
                verified,
            },
            {
                status: 200,
                headers,
            },
        );
    } catch (error) {
        console.error(
            "SmartGuard check-email exception:",
            error,
        );

        return NextResponse.json(
            {
                error:
                    "Unable to verify account status.",
            },
            {
                status: 500,
                headers: {
                    "Cache-Control":
                        "no-store",
                },
            },
        );
    }
}
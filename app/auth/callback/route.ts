import { NextResponse } from "next/server";

import { createClient } from "@/lib/supabase/server";

const SITE_URL =
    process.env.NEXT_PUBLIC_SITE_URL ||
    "https://smartguard.xzynetic.engineer";

function getSafeNext(
    value: string | null,
) {
    if (!value) {
        return "/dashboard";
    }

    /*
     * Only allow internal application paths.
     * Prevent open redirects such as:
     *
     * //evil.com
     * https://evil.com
     */
    if (
        !value.startsWith("/") ||
        value.startsWith("//") ||
        value.startsWith("/\\")
    ) {
        return "/dashboard";
    }

    return value;
}

export async function GET(
    request: Request,
) {
    const requestUrl =
        new URL(request.url);

    const code =
        requestUrl.searchParams.get("code");

    const next =
        getSafeNext(
            requestUrl.searchParams.get("next"),
        );

    if (!code) {
        console.error(
            "SmartGuard callback: missing authorization code",
        );

        return NextResponse.redirect(
            `${SITE_URL}/login?confirmation=failed`,
        );
    }

    try {
        const supabase =
            await createClient();

        /*
         * PKCE flow:
         * Exchange the authorization code from the
         * confirmation/recovery email for a Supabase session.
         */
        const { error } =
            await supabase.auth.exchangeCodeForSession(
                code,
            );

        if (error) {
            console.error(
                "SmartGuard auth callback error:",
                error,
            );

            return NextResponse.redirect(
                `${SITE_URL}/login?confirmation=failed`,
            );
        }

        return NextResponse.redirect(
            `${SITE_URL}${next}`,
        );
    } catch (error) {
        console.error(
            "SmartGuard callback exception:",
            error,
        );

        return NextResponse.redirect(
            `${SITE_URL}/login?confirmation=failed`,
        );
    }
}
import {
    type EmailOtpType,
} from "@supabase/supabase-js";

import {
    NextRequest,
    NextResponse,
} from "next/server";

import { createClient } from "@/lib/supabase/server";

const SITE_URL =
    process.env
        .NEXT_PUBLIC_SITE_URL ||
    "https://smartguard.xzynetic.engineer";

function safeNext(
    value: string | null,
    fallback: string,
) {
    if (!value) {
        return fallback;
    }

    if (
        !value.startsWith("/") ||
        value.startsWith("//") ||
        value.startsWith("/\\")
    ) {
        return fallback;
    }

    return value;
}

export async function GET(
    request: NextRequest,
) {
    const {
        searchParams,
    } = new URL(
        request.url,
    );

    const tokenHash =
        searchParams.get(
            "token_hash",
        );

    const type =
        searchParams.get(
            "type",
        ) as EmailOtpType | null;

    /*
     * Recovery should always go
     * to update-password.
     *
     * Normal signup confirmation
     * can go directly to dashboard.
     */
    const fallback =
        type === "recovery"
            ? "/update-password"
            : "/dashboard";

    const next =
        safeNext(
            searchParams.get(
                "next",
            ),
            fallback,
        );

    if (
        !tokenHash ||
        !type
    ) {
        return NextResponse.redirect(
            `${SITE_URL}/login?confirmation=failed`,
        );
    }

    try {
        const supabase =
            await createClient();

        const { error } =
            await supabase.auth.verifyOtp(
                {
                    token_hash:
                        tokenHash,

                    type,
                },
            );

        if (error) {
            console.warn(
                "SmartGuard auth confirmation failed:",
                error.message,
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
            "SmartGuard auth confirm exception:",
            error,
        );

        return NextResponse.redirect(
            `${SITE_URL}/login?confirmation=failed`,
        );
    }
}
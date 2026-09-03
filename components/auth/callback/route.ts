import {
    NextRequest,
    NextResponse,
} from "next/server";

import {
    createClient,
} from "@/lib/supabase/server";

export async function GET(
    request: NextRequest
) {
    const url =
        new URL(
            request.url
        );

    const code =
        url.searchParams.get(
            "code"
        );

    const requestedNext =
        url.searchParams.get(
            "next"
        );

    /*
     * Prevent an external URL from being used
     * as a redirect target.
     */
    const next =
        requestedNext?.startsWith(
            "/"
        )
            ? requestedNext
            : "/dashboard";

    if (code) {
        const supabase =
            await createClient();

        const {
            error,
        } =
            await supabase.auth
                .exchangeCodeForSession(
                    code
                );

        if (!error) {
            return NextResponse.redirect(
                new URL(
                    next,
                    url.origin
                )
            );
        }

        console.warn(
            "[SmartGuard] Auth callback failed:",
            error
        );
    }

    return NextResponse.redirect(
        new URL(
            "/login?error=auth_callback",
            url.origin
        )
    );
}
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
    const requestUrl =
        new URL(request.url);

    const code =
        requestUrl.searchParams.get(
            "code"
        );

    const requestedNext =
        requestUrl.searchParams.get(
            "next"
        );

    const next =
        requestedNext?.startsWith("/")
            ? requestedNext
            : "/dashboard";

    if (!code) {
        return NextResponse.redirect(
            new URL(
                "/login?error=auth_callback",
                requestUrl.origin
            )
        );
    }

    const supabase =
        await createClient();

    const {
        error,
    } =
        await supabase.auth.exchangeCodeForSession(
            code
        );

    if (error) {
        console.warn(
            "[SmartGuard] Auth callback error:",
            error
        );

        return NextResponse.redirect(
            new URL(
                "/login?error=auth_callback",
                requestUrl.origin
            )
        );
    }

    return NextResponse.redirect(
        new URL(
            next,
            requestUrl.origin
        )
    );
}
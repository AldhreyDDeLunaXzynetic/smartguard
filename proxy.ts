import { createServerClient } from "@supabase/ssr";
import {
    NextResponse,
    type NextRequest,
} from "next/server";

export async function proxy(
    request: NextRequest,
) {
    let response =
        NextResponse.next({
            request,
        });

    const supabase =
        createServerClient(
            process.env
                .NEXT_PUBLIC_SUPABASE_URL!,
            process.env
                .NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
            {
                cookies: {
                    getAll() {
                        return request.cookies.getAll();
                    },

                    setAll(cookiesToSet) {
                        /*
                         * Update request cookies so the
                         * current request sees refreshed
                         * Supabase auth state.
                         */
                        cookiesToSet.forEach(
                            ({
                                name,
                                value,
                            }) => {
                                request.cookies.set(
                                    name,
                                    value,
                                );
                            },
                        );

                        /*
                         * Rebuild the normal response
                         * with the updated request.
                         */
                        response =
                            NextResponse.next({
                                request,
                            });

                        /*
                         * Return refreshed auth cookies
                         * to the browser.
                         */
                        cookiesToSet.forEach(
                            ({
                                name,
                                value,
                                options,
                            }) => {
                                response.cookies.set(
                                    name,
                                    value,
                                    options,
                                );
                            },
                        );
                    },
                },
            },
        );

    const {
        data: { user },
    } =
        await supabase.auth.getUser();

    const pathname =
        request.nextUrl.pathname;

    /* =========================================================
       PROTECTED SMARTGUARD ROUTES
       ========================================================= */

    const protectedRoutes = [
        "/dashboard",
        "/devices",
        "/inbox",
        "/alerts",
        "/history",
        "/audit",
        "/settings",
        "/monitoring",
        "/commands",
        "/profile",
    ];

    const isProtected =
        protectedRoutes.some(
            (route) =>
                pathname === route ||
                pathname.startsWith(
                    `${route}/`,
                ),
        );

    /* =========================================================
       AUTHENTICATION REQUIRED
       ========================================================= */

    if (
        !user &&
        isProtected
    ) {
        const url =
            request.nextUrl.clone();

        url.pathname = "/login";

        /*
         * Preserve Supabase cookies that may have
         * been refreshed during getUser().
         */
        const redirectResponse =
            NextResponse.redirect(url);

        response.cookies
            .getAll()
            .forEach(
                (cookie) => {
                    redirectResponse.cookies.set(
                        cookie,
                    );
                },
            );

        return redirectResponse;
    }

    /* =========================================================
       ALREADY LOGGED IN
       ========================================================= */

    if (
        user &&
        (pathname === "/login" || pathname === "/signup")
    ) {
        const url =
            request.nextUrl.clone();

        url.pathname =
            "/dashboard";

        const redirectResponse =
            NextResponse.redirect(url);

        response.cookies
            .getAll()
            .forEach(
                (cookie) => {
                    redirectResponse.cookies.set(
                        cookie,
                    );
                },
            );

        return redirectResponse;
    }

    /*
     * IMPORTANT:
     *
     * These routes are intentionally PUBLIC:
     *
     * /forgot-password
     * /update-password
     * /auth/*
     * /signup
     * /login
     *
     * Password recovery must be accessible
     * without an existing authenticated session.
     */

    return response;
}

export const config = {
    matcher: [
        "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
    ],
};
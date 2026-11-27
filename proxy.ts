import { createServerClient } from "@supabase/ssr";
import {
    NextResponse,
    type NextRequest,
} from "next/server";

export async function proxy(
    request: NextRequest,
) {
    const pathname = request.nextUrl.pathname;

    /* =========================================================
       FAST-PATH BYPASS FOR ASSETS & INTERNAL ENDPOINTS
       Avoid any middleware overhead for assets or internal APIs.
       ========================================================= */
    if (
        pathname.startsWith("/_next") ||
        pathname.startsWith("/api") ||
        pathname === "/sw.js" ||
        pathname === "/manifest.webmanifest" ||
        pathname === "/favicon.ico"
    ) {
        return NextResponse.next();
    }

    /* =========================================================
       ROUTE CLASSIFICATION
       ========================================================= */
    const protectedRoutes = [
        "/dashboard",
        "/devices",
        "/inbox",
        "/alerts",
        "/history",
        "/testing",
        "/audit",
        "/settings",
        "/monitoring",
        "/commands",
        "/profile",
    ];

    const isProtected = protectedRoutes.some(
        (route) =>
            pathname === route ||
            pathname.startsWith(`${route}/`),
    );

    const isAuthPage = pathname === "/login" || pathname === "/signup";

    // Public pages that don't need auth checks at all (e.g. "/", "/forgot-password", "/update-password")
    if (!isProtected && !isAuthPage) {
        return NextResponse.next();
    }

    /* =========================================================
       ZERO-NETWORK FAST-PATH FOR UNAUTHENTICATED USERS
       If the request has no Supabase auth cookies, we don't
       need to waste 500ms-1500ms making a network call to Supabase.
       ========================================================= */
    const allCookies = request.cookies.getAll();
    const hasAuthCookie = allCookies.some((cookie) =>
        cookie.name.startsWith("sb-") && cookie.name.includes("-auth-token"),
    );

    if (isProtected && !hasAuthCookie) {
        const url = request.nextUrl.clone();
        url.pathname = "/login";
        return NextResponse.redirect(url);
    }

    if (isAuthPage && !hasAuthCookie) {
        return NextResponse.next();
    }

    /* =========================================================
       AUTHENTICATED / COOKIE REFRESH PATH
       Only execute network auth validation when auth cookies exist.
       ========================================================= */
    let response = NextResponse.next({
        request,
    });

    const supabase = createServerClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
        {
            cookies: {
                getAll() {
                    return request.cookies.getAll();
                },

                setAll(cookiesToSet) {
                    cookiesToSet.forEach(({ name, value }) => {
                        request.cookies.set(name, value);
                    });

                    response = NextResponse.next({
                        request,
                    });

                    cookiesToSet.forEach(({ name, value, options }) => {
                        response.cookies.set(name, value, options);
                    });
                },
            },
        },
    );

    const {
        data: { user },
    } = await supabase.auth.getUser();

    // Authentication required but token expired / invalid
    if (!user && isProtected) {
        const url = request.nextUrl.clone();
        url.pathname = "/login";

        const redirectResponse = NextResponse.redirect(url);
        response.cookies.getAll().forEach((cookie) => {
            redirectResponse.cookies.set(cookie);
        });

        return redirectResponse;
    }

    // Already logged in visitor accessing login or signup
    if (user && isAuthPage) {
        const url = request.nextUrl.clone();
        url.pathname = "/dashboard";

        const redirectResponse = NextResponse.redirect(url);
        response.cookies.getAll().forEach((cookie) => {
            redirectResponse.cookies.set(cookie);
        });

        return redirectResponse;
    }

    return response;
}

export const config = {
    matcher: [
        "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
    ],
};

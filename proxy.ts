import { createServerClient } from "@supabase/ssr";
import {
    NextResponse,
    type NextRequest,
} from "next/server";

const PERSISTENT_COOKIE_MAX_AGE_S = 60 * 60 * 24 * 365; // 1 year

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
    const isHomePage = pathname === "/";
    const forceLanding = request.nextUrl.searchParams.get("landing") === "1";

    // Public pages that don't need auth checks at all (e.g. "/forgot-password", "/update-password")
    if (!isProtected && !isAuthPage && !isHomePage) {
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

    if ((isAuthPage || isHomePage) && !hasAuthCookie) {
        return NextResponse.next();
    }

    /* =========================================================
       AUTHENTICATED / PERSISTENT COOKIE REFRESH PATH
       Refreshes expiring access tokens with 1-year persistent cookies
       so returning users stay signed in automatically across restarts.
       ========================================================= */
    let response = NextResponse.next({
        request,
    });

    const isHttps =
        request.nextUrl.protocol === "https:" ||
        request.headers.get("x-forwarded-proto") === "https";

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
                        const isClearing = !value || options?.maxAge === 0;
                        response.cookies.set(name, value, {
                            ...options,
                            path: options?.path ?? "/",
                            sameSite: options?.sameSite ?? "lax",
                            secure: isHttps,
                            ...(isClearing ? {} : { maxAge: PERSISTENT_COOKIE_MAX_AGE_S }),
                        });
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

    // Already logged in visitor accessing "/", "/login", or "/signup" -> auto-enter dashboard
    if (user && (isAuthPage || (isHomePage && !forceLanding))) {
        const url = request.nextUrl.clone();
        url.pathname = "/dashboard";
        url.search = "";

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

import { createServerClient } from "@supabase/ssr";
import {
    NextResponse,
    type NextRequest,
} from "next/server";
import {
    PROXY_USER_HEADER,
    signProxyUser,
    type VerifiedProxyUser,
} from "@/lib/auth/proxy-user";

const PERSISTENT_COOKIE_MAX_AGE_S = 60 * 60 * 24 * 365; // 1 year
const PROXY_AUTH_CACHE_TTL_MS = 10_000; // 10s cache prevents redundant remote Auth RTTs during rapid navigation
const PROXY_AUTH_CACHE_MAX_ENTRIES = 500;

type CachedProxyAuthEntry = {
    user: VerifiedProxyUser;
    cacheUntil: number;
};

const verifiedAuthCache = new Map<string, CachedProxyAuthEntry>();

async function hashCookieFingerprint(raw: string): Promise<string> {
    if (globalThis.crypto?.subtle) {
        const digest = await globalThis.crypto.subtle.digest(
            "SHA-256",
            new TextEncoder().encode(raw),
        );
        return Buffer.from(digest).toString("base64url");
    }
    return raw;
}

function getAuthCookieFingerprintInput(
    cookies: Array<{ name: string; value: string }>,
): string {
    return cookies
        .filter(
            (cookie) =>
                cookie.name.startsWith("sb-") &&
                cookie.name.includes("-auth-token"),
        )
        .sort((a, b) => a.name.localeCompare(b.name))
        .map((cookie) => `${cookie.name}=${cookie.value}`)
        .join(";");
}

function extractJwtExpMs(cookieConcat: string): number | null {
    try {
        // Handle base64-encoded Supabase SSR JSON session cookie or plain JSON cookie
        const rawJson = cookieConcat.includes("base64-")
            ? Buffer.from(
                  cookieConcat.slice(cookieConcat.indexOf("base64-") + 7),
                  "base64",
              ).toString("utf8")
            : cookieConcat;
        const parsed = JSON.parse(rawJson) as {
            expires_at?: number;
            access_token?: string;
        };
        if (typeof parsed.expires_at === "number" && parsed.expires_at > 0) {
            return parsed.expires_at * 1000;
        }
        if (typeof parsed.access_token === "string") {
            const parts = parsed.access_token.split(".");
            if (parts.length === 3) {
                const payload = JSON.parse(
                    Buffer.from(parts[1], "base64url").toString("utf8"),
                ) as { exp?: number };
                if (typeof payload.exp === "number") {
                    return payload.exp * 1000;
                }
            }
        }
    } catch {
        // Chunked or opaque cookie format: ignore and rely on short cache TTL
    }
    return null;
}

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
    const forwardHeaders = new Headers(request.headers);
    forwardHeaders.delete(PROXY_USER_HEADER);

    let response = NextResponse.next({
        request: {
            headers: forwardHeaders,
        },
    });

    const nowMs = Date.now();
    const rawFingerprintInput = getAuthCookieFingerprintInput(allCookies);
    const jwtExpMs = rawFingerprintInput ? extractJwtExpMs(rawFingerprintInput) : null;
    const nearExpiry = jwtExpMs !== null && jwtExpMs - nowMs < 60_000;
    const cacheKey = rawFingerprintInput
        ? await hashCookieFingerprint(rawFingerprintInput)
        : null;

    let user: VerifiedProxyUser | null = null;
    const cachedEntry =
        cacheKey && !nearExpiry ? verifiedAuthCache.get(cacheKey) : undefined;

    if (cachedEntry && cachedEntry.cacheUntil > nowMs) {
        user = cachedEntry.user;
    } else {
        const isHttps =
            request.nextUrl.protocol === "https:" ||
            request.headers.get("x-forwarded-proto") === "https";

        let didRefreshCookies = false;

        const supabase = createServerClient(
            process.env.NEXT_PUBLIC_SUPABASE_URL!,
            process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
            {
                cookies: {
                    getAll() {
                        return request.cookies.getAll();
                    },

                    setAll(cookiesToSet) {
                        didRefreshCookies = true;
                        cookiesToSet.forEach(({ name, value }) => {
                            request.cookies.set(name, value);
                        });

                        response = NextResponse.next({
                            request: {
                                headers: forwardHeaders,
                            },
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
            data: { user: authUser },
        } = await supabase.auth.getUser();

        if (authUser) {
            user = {
                id: authUser.id,
                ...(typeof authUser.email === "string"
                    ? { email: authUser.email }
                    : {}),
                created_at: authUser.created_at,
                user_metadata:
                    (authUser.user_metadata as Record<string, unknown> | undefined) ??
                    {},
            };

            if (cacheKey && !didRefreshCookies && !nearExpiry) {
                if (verifiedAuthCache.size >= PROXY_AUTH_CACHE_MAX_ENTRIES) {
                    verifiedAuthCache.clear();
                }
                const maxSafeUntil = jwtExpMs
                    ? Math.min(nowMs + PROXY_AUTH_CACHE_TTL_MS, jwtExpMs - 30_000)
                    : nowMs + PROXY_AUTH_CACHE_TTL_MS;
                if (maxSafeUntil > nowMs) {
                    verifiedAuthCache.set(cacheKey, {
                        user,
                        cacheUntil: maxSafeUntil,
                    });
                }
            }
        } else if (cacheKey) {
            verifiedAuthCache.delete(cacheKey);
        }
    }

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

    if (user && isProtected) {
        const signed = await signProxyUser(user, nowMs);
        if (signed) {
            forwardHeaders.set(PROXY_USER_HEADER, signed);
            const verifiedResponse = NextResponse.next({
                request: {
                    headers: forwardHeaders,
                },
            });
            response.cookies.getAll().forEach((cookie) => {
                verifiedResponse.cookies.set(cookie);
            });
            return verifiedResponse;
        }
    }

    return response;
}

export const config = {
    matcher: [
        "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
    ],
};

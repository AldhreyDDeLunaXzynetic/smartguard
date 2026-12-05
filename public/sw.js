/**
 * ============================================================
 * SMARTGUARD SERVICE WORKER
 * High-Performance Progressive Caching & Instant Render
 * ============================================================
 *
 * Strategy:
 * - First load: Normal network fetch + background asset caching.
 * - Subsequent loads: Instant rendering from Cache Storage
 *   (Stale-While-Revalidate for pages, Cache-First for static assets).
 * - Realtime / API: Always network-only (bypasses cache).
 */

const CACHE_VERSION = "smartguard-cache-v4";
const STATIC_CACHE = `smartguard-static-${CACHE_VERSION}`;
const PAGES_CACHE = `smartguard-pages-${CACHE_VERSION}`;
const ASSETS_CACHE = `smartguard-assets-${CACHE_VERSION}`;

function isImmutableNextStaticAsset(url) {
    if (!url.pathname.startsWith("/_next/static/")) {
        return false;
    }
    // Never cache dev-mode chunks/CSS (?v=...) or unhashed dev chunk names like app/layout.js
    if (url.searchParams.has("v")) {
        return false;
    }
    if (url.pathname.startsWith("/_next/static/media/")) {
        return true;
    }
    return /[.-][a-f0-9]{8,}\.(js|css)$/i.test(url.pathname);
}

// Auth & protected route paths that MUST ALWAYS be fetched live from network
// so remembered sessions auto-redirect cleanly and never serve stale logged-out HTML.
const LIVE_NETWORK_ONLY_ROUTES = [
    "/",
    "/login",
    "/signup",
    "/dashboard",
    "/devices",
    "/alerts",
    "/history",
    "/testing",
    "/audit",
    "/settings",
    "/monitoring",
    "/commands",
    "/profile",
    "/inbox",
];

// Core assets to precache on install
const PRECACHE_ASSETS = [
    "/favicon.ico",
    "/manifest.webmanifest",
];

// Install: precache core assets and activate immediately
self.addEventListener("install", (event) => {
    event.waitUntil(
        caches.open(STATIC_CACHE).then((cache) => {
            return cache.addAll(PRECACHE_ASSETS).catch((err) => {
                console.warn("[SmartGuard SW] Precache warning:", err);
            });
        }).then(() => self.skipWaiting())
    );
});

// Activate: clean up outdated caches and claim existing clients
self.addEventListener("activate", (event) => {
    const currentCaches = [STATIC_CACHE, PAGES_CACHE, ASSETS_CACHE];
    event.waitUntil(
        caches.keys().then((cacheNames) => {
            return Promise.all(
                cacheNames.map((name) => {
                    if (!currentCaches.includes(name)) {
                        return caches.delete(name);
                    }
                })
            );
        }).then(() => self.clients.claim())
    );
});

// Fetch: intelligent caching strategies per resource type
self.addEventListener("fetch", (event) => {
    const { request } = event;
    const url = new URL(request.url);

    // Only handle GET requests
    if (request.method !== "GET") {
        return;
    }

    // 1. DYNAMIC & REALTIME BYPASS: Never cache API, Supabase, or WebSockets
    if (
        url.pathname.startsWith("/api/") ||
        url.hostname.includes("supabase.co") ||
        url.pathname.includes("/realtime/") ||
        url.pathname.includes("/auth/v1") ||
        url.pathname.includes("/rest/v1")
    ) {
        return;
    }

    // 2. STATIC ASSETS & NEXT.JS CHUNKS: Cache-First only for immutable content-hashed assets
    if (
        url.pathname.startsWith("/_next/static/")
    ) {
        if (!isImmutableNextStaticAsset(url)) {
            return;
        }
    }

    if (
        isImmutableNextStaticAsset(url) ||
        (!url.searchParams.has("v") && url.pathname.match(/\.(woff2?|ttf|otf|png|jpe?g|svg|webp|ico)$/i))
    ) {
        event.respondWith(
            caches.open(STATIC_CACHE).then(async (cache) => {
                const cached = await cache.match(request);
                if (cached) {
                    return cached;
                }

                try {
                    const response = await fetch(request);
                    if (response && response.status === 200) {
                        cache.put(request, response.clone());
                    }
                    return response;
                } catch {
                    return cached || new Response("", { status: 504, statusText: "Offline" });
                }
            })
        );
        return;
    }

    // 3. HTML PAGES / NAVIGATION
    if (
        request.mode === "navigate" ||
        (request.headers.get("accept") && request.headers.get("accept").includes("text/html"))
    ) {
        // Authenticated protected pages must ALWAYS be fetched live from network
        // to prevent cross-session leakage, stale telemetry, or stale auth redirects.
        const isLiveOnly = LIVE_NETWORK_ONLY_ROUTES.some((prefix) =>
            prefix === "/"
                ? url.pathname === "/"
                : url.pathname === prefix || url.pathname.startsWith(`${prefix}/`)
        );

        if (isLiveOnly) {
            return;
        }

        // Public pages (landing, marketing) use Stale-While-Revalidate for instant render
        event.respondWith(
            caches.open(PAGES_CACHE).then(async (cache) => {
                const cachedResponse = await cache.match(request);

                // Background network revalidation
                const fetchPromise = fetch(request)
                    .then((networkResponse) => {
                        if (networkResponse && networkResponse.status === 200) {
                            cache.put(request, networkResponse.clone());
                        }
                        return networkResponse;
                    })
                    .catch(() => cachedResponse);

                // Return cached version immediately if available, otherwise wait for network
                return cachedResponse || fetchPromise;
            })
        );
        return;
    }
});

"use client";

import { useEffect } from "react";

export default function ServiceWorkerRegister() {
    useEffect(() => {
        if (typeof window === "undefined" || !("serviceWorker" in navigator)) {
            return;
        }

        const registerSW = () => {
            navigator.serviceWorker
                .register("/sw.js", { scope: "/" })
                .then((registration) => {
                    void registration.update().catch(() => {});
                    // Check for background updates
                    registration.addEventListener("updatefound", () => {
                        const installingWorker = registration.installing;
                        if (installingWorker) {
                            installingWorker.addEventListener("statechange", () => {
                                if (
                                    installingWorker.state === "installed" &&
                                    navigator.serviceWorker.controller
                                ) {
                                    // New content available in background cache
                                }
                            });
                        }
                    });
                })
                .catch((err) => {
                    console.warn("[SmartGuard PWA] Service Worker registration failed:", err);
                });
        };

        // Register after window load to ensure zero impact on initial render performance
        if (document.readyState === "complete") {
            registerSW();
        } else {
            window.addEventListener("load", registerSW, { once: true });
        }
    }, []);

    return null;
}

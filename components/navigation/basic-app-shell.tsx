"use client";

/* eslint-disable @next/next/no-img-element */

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
    useCallback,
    useEffect,
    useMemo,
    useState,
} from "react";

import {
    BarChart3,
    Bell,
    ClipboardCheck,
    Command,
    Gauge,
    Inbox,
    LayoutDashboard,
    LogOut,
    Menu,
    Monitor,
    PlugZap,
    Settings,
    User,
    X,
} from "lucide-react";

import { createClient } from "@/lib/supabase/client";

type BasicAppShellProps = {
    children: React.ReactNode;
};

type SidebarAccount = {
    name: string;
    email: string;
    initials: string;
    avatarUrl: string | null;
};

const protectedRoutes = [
    "/dashboard",
    "/devices",
    "/inbox",
    "/monitoring",
    "/alerts",
    "/history",
    "/testing",
    "/commands",
    "/profile",
    "/settings",
];

const navigationItems = [
    {
        label: "Dashboard",
        href: "/dashboard",
        icon: LayoutDashboard,
    },
    {
        label: "Devices",
        href: "/devices",
        icon: PlugZap,
    },
    {
        label: "Inbox",
        href: "/inbox",
        icon: Inbox,
    },
    {
        label: "Live Monitoring",
        href: "/monitoring",
        icon: Monitor,
    },
    {
        label: "Alerts",
        href: "/alerts",
        icon: Bell,
    },
    {
        label: "History",
        href: "/history",
        icon: BarChart3,
    },
    {
        label: "Test Logs",
        href: "/testing",
        icon: ClipboardCheck,
    },
    {
        label: "Commands",
        href: "/commands",
        icon: Command,
    },
    {
        label: "Profile",
        href: "/profile",
        icon: User,
    },
    {
        label: "Settings",
        href: "/settings",
        icon: Settings,
    },
];

const AVATAR_BUCKET =
    "avatars";

const AVATAR_SIGNED_URL_SECONDS =
    60 * 60 * 24 * 7;

const DARK_THEME_CSS = `
html[data-smartguard-theme="dark"] {
    color-scheme: dark;
    background: #070908;
}

/* ============================================================
   DARK MODE DESIGN DIRECTION

   Base surfaces are neutral black / charcoal.
   Emerald is reserved for:
   - active navigation
   - status dots
   - icons
   - chart data
   - focused controls
   - selected / emphasized states

   This prevents the entire interface from looking green.
============================================================ */

/* ============================================================
   PROTECTED APPLICATION CANVAS
============================================================ */

html[data-smartguard-theme="dark"] [data-smartguard-protected-shell="true"] {
    background:
        radial-gradient(
            circle at 82% 5%,
            rgba(33, 226, 159, 0.035),
            transparent 28%
        ),
        radial-gradient(
            circle at 16% 92%,
            rgba(16, 185, 129, 0.020),
            transparent 32%
        ),
        #070908 !important;
    color: #f5f7f6 !important;
}

html[data-smartguard-theme="dark"] [data-smartguard-protected-shell="true"] main {
    background:
        linear-gradient(
            180deg,
            rgba(12, 15, 14, 0.38),
            rgba(7, 9, 8, 0.16)
        ) !important;
}

/* ============================================================
   PRIMARY GLASS SURFACES
============================================================ */

html[data-smartguard-theme="dark"] [data-smartguard-protected-shell="true"] .bg-white,
html[data-smartguard-theme="dark"] [data-smartguard-protected-shell="true"] [class~="bg-[#F7F9F8]"],
html[data-smartguard-theme="dark"] [data-smartguard-protected-shell="true"] [class~="bg-[#F9FBFA]"],
html[data-smartguard-theme="dark"] [data-smartguard-protected-shell="true"] [class~="bg-[#F7FBF9]"] {
    background:
        linear-gradient(
            180deg,
            rgba(18, 21, 20, 0.84),
            rgba(12, 15, 14, 0.80)
        ) !important;
    border-color: rgba(255, 255, 255, 0.075) !important;
    box-shadow:
        inset 0 1px 0 rgba(255, 255, 255, 0.025),
        0 16px 46px rgba(0, 0, 0, 0.18) !important;
    backdrop-filter: blur(18px);
    -webkit-backdrop-filter: blur(18px);
}

/* Do not give form controls card-like shadows. */
html[data-smartguard-theme="dark"] [data-smartguard-protected-shell="true"] input.bg-white,
html[data-smartguard-theme="dark"] [data-smartguard-protected-shell="true"] select.bg-white,
html[data-smartguard-theme="dark"] [data-smartguard-protected-shell="true"] button.bg-white,
html[data-smartguard-theme="dark"] [data-smartguard-protected-shell="true"] input[class~="bg-[#F7F9F8]"],
html[data-smartguard-theme="dark"] [data-smartguard-protected-shell="true"] select[class~="bg-[#F7F9F8]"] {
    box-shadow: none !important;
}

/* ============================================================
   SOFT / SECONDARY SURFACES
============================================================ */

html[data-smartguard-theme="dark"] [data-smartguard-protected-shell="true"] [class~="bg-[#F2F5F4]"] {
    background: rgba(255, 255, 255, 0.045) !important;
    border-color: rgba(255, 255, 255, 0.065) !important;
}

/*
 * Light-mode green-tint surfaces become neutral dark glass.
 * Their icons/text may remain emerald, so green is an accent,
 * not the whole card background.
 */
html[data-smartguard-theme="dark"] [data-smartguard-protected-shell="true"] [class~="bg-[#ECFDF7]"] {
    background: rgba(255, 255, 255, 0.045) !important;
    border-color: rgba(255, 255, 255, 0.065) !important;
}

html[data-smartguard-theme="dark"] [data-smartguard-protected-shell="true"] [class~="bg-[#CBD5D1]"] {
    background: rgba(255, 255, 255, 0.14) !important;
}

/* ============================================================
   WARNING / CRITICAL SURFACES
============================================================ */

html[data-smartguard-theme="dark"] [data-smartguard-protected-shell="true"] [class~="bg-[#FFF8E8]"] {
    background: rgba(78, 53, 18, 0.44) !important;
}

html[data-smartguard-theme="dark"] [data-smartguard-protected-shell="true"] [class~="bg-[#FFF1F1]"],
html[data-smartguard-theme="dark"] [data-smartguard-protected-shell="true"] [class~="bg-[#FFF6F6]"] {
    background: rgba(75, 27, 25, 0.44) !important;
}

/* ============================================================
   EMPHASIZED POWER MEASUREMENT CARD
============================================================ */

html[data-smartguard-theme="dark"] [data-smartguard-protected-shell="true"] [class~="bg-[#FBFFFD]"] {
    background:
        linear-gradient(
            180deg,
            rgba(19, 24, 22, 0.92),
            rgba(13, 17, 15, 0.90)
        ) !important;
    border-color: rgba(46, 226, 162, 0.18) !important;
    box-shadow:
        inset 0 -1px 0 rgba(46, 226, 162, 0.10),
        0 16px 44px rgba(0, 0, 0, 0.20) !important;
}

/* ============================================================
   BORDERS / DIVIDERS
============================================================ */

html[data-smartguard-theme="dark"] [data-smartguard-protected-shell="true"] [class~="border-[#D9E1DE]"],
html[data-smartguard-theme="dark"] [data-smartguard-protected-shell="true"] [class~="border-[#E6ECE9]"],
html[data-smartguard-theme="dark"] [data-smartguard-protected-shell="true"] [class~="border-[#E3E9E6]"],
html[data-smartguard-theme="dark"] [data-smartguard-protected-shell="true"] [class~="border-[#E0E7E4]"],
html[data-smartguard-theme="dark"] [data-smartguard-protected-shell="true"] [class~="border-[#EDF1EF]"],
html[data-smartguard-theme="dark"] [data-smartguard-protected-shell="true"] [class~="border-[#C7D2CE]"] {
    border-color: rgba(255, 255, 255, 0.075) !important;
}

html[data-smartguard-theme="dark"] [data-smartguard-protected-shell="true"] [class~="border-[#A7E4CF]"] {
    border-color: rgba(46, 226, 162, 0.18) !important;
}

html[data-smartguard-theme="dark"] [data-smartguard-protected-shell="true"] [class~="divide-[#E6ECE9]"],
html[data-smartguard-theme="dark"] [data-smartguard-protected-shell="true"] [class~="divide-[#EDF1EF]"] {
    border-color: rgba(255, 255, 255, 0.065) !important;
}

/* ============================================================
   TYPOGRAPHY
============================================================ */

html[data-smartguard-theme="dark"] [data-smartguard-protected-shell="true"] [class~="text-[#17211D]"] {
    color: rgba(255, 255, 255, 0.94) !important;
}

html[data-smartguard-theme="dark"] [data-smartguard-protected-shell="true"] [class~="text-[#33413C]"],
html[data-smartguard-theme="dark"] [data-smartguard-protected-shell="true"] [class~="text-[#43504B]"],
html[data-smartguard-theme="dark"] [data-smartguard-protected-shell="true"] [class~="text-[#53615C]"] {
    color: rgba(255, 255, 255, 0.72) !important;
}

html[data-smartguard-theme="dark"] [data-smartguard-protected-shell="true"] [class~="text-[#66736E]"] {
    color: rgba(255, 255, 255, 0.48) !important;
}

html[data-smartguard-theme="dark"] [data-smartguard-protected-shell="true"] [class~="text-[#82938C]"],
html[data-smartguard-theme="dark"] [data-smartguard-protected-shell="true"] [class~="text-[#8B9692]"],
html[data-smartguard-theme="dark"] [data-smartguard-protected-shell="true"] [class~="text-[#9AA5A0]"] {
    color: rgba(255, 255, 255, 0.34) !important;
}

/* Emerald remains an accent color. */
html[data-smartguard-theme="dark"] [data-smartguard-protected-shell="true"] [class~="text-[#007A58]"] {
    color: #56dfad !important;
}

/* ============================================================
   GREEN ACTIONS / ACTIVE STATES
============================================================ */

html[data-smartguard-theme="dark"] [data-smartguard-protected-shell="true"] [class~="bg-[#007A58]"] {
    background: #087a59 !important;
    box-shadow:
        0 0 0 1px rgba(71, 227, 170, 0.06),
        0 8px 22px rgba(0, 0, 0, 0.16);
}

html[data-smartguard-theme="dark"] [data-smartguard-protected-shell="true"] [class~="hover:bg-[#00664A]"]:hover {
    background: #096b51 !important;
}

/*
 * Only the ACTIVE navigation item gets a visible green surface.
 * Previously the substring selector also matched hover:bg classes,
 * which made every sidebar row look green.
 */
html[data-smartguard-theme="dark"] [data-smartguard-protected-shell="true"] nav a[class~="bg-[#ECFDF7]"] {
    color: #6fe7b8 !important;
    background:
        linear-gradient(
            90deg,
            rgba(20, 113, 80, 0.30),
            rgba(20, 113, 80, 0.12)
        ) !important;
    box-shadow:
        inset 2px 0 0 rgba(65, 231, 171, 0.70) !important;
}

/* ============================================================
   INPUTS / SELECTS / TEXTAREAS
============================================================ */

html[data-smartguard-theme="dark"] [data-smartguard-protected-shell="true"] input,
html[data-smartguard-theme="dark"] [data-smartguard-protected-shell="true"] select,
html[data-smartguard-theme="dark"] [data-smartguard-protected-shell="true"] textarea {
    background: rgba(11, 14, 13, 0.92) !important;
    border-color: rgba(255, 255, 255, 0.085) !important;
    color: rgba(255, 255, 255, 0.84) !important;
}

html[data-smartguard-theme="dark"] [data-smartguard-protected-shell="true"] input:focus,
html[data-smartguard-theme="dark"] [data-smartguard-protected-shell="true"] select:focus,
html[data-smartguard-theme="dark"] [data-smartguard-protected-shell="true"] textarea:focus {
    border-color: rgba(49, 219, 158, 0.42) !important;
}

html[data-smartguard-theme="dark"] [data-smartguard-protected-shell="true"] input:disabled,
html[data-smartguard-theme="dark"] [data-smartguard-protected-shell="true"] textarea:disabled {
    background: rgba(255, 255, 255, 0.035) !important;
    color: rgba(255, 255, 255, 0.38) !important;
}

html[data-smartguard-theme="dark"] [data-smartguard-protected-shell="true"] input::placeholder,
html[data-smartguard-theme="dark"] [data-smartguard-protected-shell="true"] textarea::placeholder {
    color: rgba(255, 255, 255, 0.28) !important;
}

html[data-smartguard-theme="dark"] [data-smartguard-protected-shell="true"] option {
    background: #0d100f;
    color: #f2f5f4;
}

/* ============================================================
   SIDEBAR / MOBILE NAV
============================================================ */

html[data-smartguard-theme="dark"] [data-smartguard-protected-shell="true"] aside {
    background:
        linear-gradient(
            180deg,
            rgba(12, 15, 14, 0.98),
            rgba(8, 10, 9, 0.98)
        ) !important;
    border-color: rgba(255, 255, 255, 0.07) !important;
    box-shadow: 14px 0 46px rgba(0, 0, 0, 0.20);
    backdrop-filter: blur(22px);
    -webkit-backdrop-filter: blur(22px);
}

html[data-smartguard-theme="dark"] [data-smartguard-protected-shell="true"] > header {
    background: rgba(12, 15, 14, 0.96) !important;
    border-color: rgba(255, 255, 255, 0.07) !important;
    backdrop-filter: blur(22px);
    -webkit-backdrop-filter: blur(22px);
}

/*
 * Inactive navigation stays charcoal/transparent.
 * Green appears only when active.
 */
html[data-smartguard-theme="dark"] [data-smartguard-protected-shell="true"] nav a:not([class~="bg-[#ECFDF7]"]) {
    color: rgba(255, 255, 255, 0.56) !important;
    background: transparent !important;
}

html[data-smartguard-theme="dark"] [data-smartguard-protected-shell="true"] nav a:not([class~="bg-[#ECFDF7]"]):hover {
    color: rgba(255, 255, 255, 0.88) !important;
    background: rgba(255, 255, 255, 0.045) !important;
}

/* ============================================================
   STATUS DOTS / ACCENT ICONS
============================================================ */

html[data-smartguard-theme="dark"] [data-smartguard-protected-shell="true"] [class~="bg-[#10B981]"] {
    box-shadow: 0 0 10px rgba(16, 185, 129, 0.34);
}

/* ============================================================
   DASHBOARD / CHART DARK MODE
============================================================ */

html[data-smartguard-theme="dark"] [data-smartguard-protected-shell="true"] .recharts-cartesian-grid line {
    stroke: rgba(255, 255, 255, 0.055) !important;
}

html[data-smartguard-theme="dark"] [data-smartguard-protected-shell="true"] .recharts-cartesian-axis-tick-value {
    fill: rgba(255, 255, 255, 0.34) !important;
}

html[data-smartguard-theme="dark"] [data-smartguard-protected-shell="true"] .recharts-area-curve {
    stroke: #29df9e !important;
    filter: drop-shadow(
        0 0 5px rgba(41, 223, 158, 0.22)
    );
}

html[data-smartguard-theme="dark"] [data-smartguard-protected-shell="true"] .recharts-area-area {
    fill: rgba(41, 223, 158, 0.13) !important;
}

/* ============================================================
   SCROLLBAR
============================================================ */

html[data-smartguard-theme="dark"] [data-smartguard-protected-shell="true"] * {
    scrollbar-color: rgba(255, 255, 255, 0.14) transparent;
}

html[data-smartguard-theme="dark"] [data-smartguard-protected-shell="true"] *::-webkit-scrollbar {
    width: 10px;
    height: 10px;
}

html[data-smartguard-theme="dark"] [data-smartguard-protected-shell="true"] *::-webkit-scrollbar-track {
    background: transparent;
}

html[data-smartguard-theme="dark"] [data-smartguard-protected-shell="true"] *::-webkit-scrollbar-thumb {
    background: rgba(255, 255, 255, 0.13);
    border: 3px solid transparent;
    border-radius: 999px;
    background-clip: padding-box;
}
`;

let memoryCachedAccount: SidebarAccount | null = null;

export default function BasicAppShell({
    children,
}: BasicAppShellProps) {
    const pathname = usePathname();
    const router = useRouter();

    const supabase = useMemo(
        () => createClient(),
        [],
    );

    const [mobileOpen, setMobileOpen] =
        useState(false);

    const [loggingOut, setLoggingOut] =
        useState(false);

    const [
        account,
        setAccount,
    ] =
        useState<
            SidebarAccount | null
        >(() => memoryCachedAccount);

    const [unreadCounts, setUnreadCounts] = useState<{
        inbox: number;
        alerts: number;
    }>({
        inbox: 0,
        alerts: 0,
    });

    const isProtectedPage =
        protectedRoutes.some(
            (route) =>
                pathname === route ||
                pathname.startsWith(
                    `${route}/`,
                ),
        );

    /* =========================================================
       ACCOUNT / PROFILE AVATAR
    ========================================================= */

    const loadAccount =
        useCallback(
            async (force = false) => {
                if (
                    !isProtectedPage
                ) {
                    setAccount(
                        null,
                    );

                    return;
                }

                if (!force && memoryCachedAccount) {
                    setAccount(memoryCachedAccount);
                    return;
                }

                const {
                    data: {
                        user,
                    },
                    error:
                    userError,
                } =
                    await supabase
                        .auth
                        .getUser();

                if (
                    userError ||
                    !user
                ) {
                    setAccount(
                        null,
                    );

                    return;
                }

                const authName =
                    typeof user
                        .user_metadata
                        ?.full_name ===
                        "string"
                        ? user
                            .user_metadata
                            .full_name
                        : "";

                const {
                    data:
                    profile,
                    error:
                    profileError,
                } =
                    await supabase
                        .from(
                            "profiles",
                        )
                        .select(
                            `
                            full_name,
                            avatar_path
                            `,
                        )
                        .eq(
                            "id",
                            user.id,
                        )
                        .maybeSingle();

                if (
                    profileError
                ) {
                    console.warn(
                        "SmartGuard shell profile load:",
                        profileError,
                    );
                }

                const profileName =
                    typeof profile
                        ?.full_name ===
                        "string"
                        ? profile
                            .full_name
                        : "";

                const name =
                    profileName ||
                    authName ||
                    "SmartGuard User";

                const email =
                    user.email ??
                    "";

                const avatarPath =
                    typeof profile
                        ?.avatar_path ===
                        "string"
                        ? profile
                            .avatar_path
                        : null;

                let avatarUrl:
                    string | null =
                    null;

                if (
                    avatarPath
                ) {
                    const {
                        data:
                        signed,
                        error:
                        signedError,
                    } =
                        await supabase
                            .storage
                            .from(
                                AVATAR_BUCKET,
                            )
                            .createSignedUrl(
                                avatarPath,
                                AVATAR_SIGNED_URL_SECONDS,
                            );

                    if (
                        signedError
                    ) {
                        console.warn(
                            "SmartGuard shell avatar URL:",
                            signedError,
                        );
                    } else {
                        avatarUrl =
                            signed
                                ?.signedUrl ??
                            null;
                    }
                }

                const nextAccount: SidebarAccount = {
                    name,
                    email,
                    initials:
                        getInitials(
                            name,
                            email,
                        ),
                    avatarUrl,
                };

                memoryCachedAccount = nextAccount;
                setAccount(nextAccount);
            },
            [
                isProtectedPage,
                supabase,
            ],
        );

    /* =========================================================
       UNREAD COUNTS (INBOX & ALERTS)
    ========================================================= */

    const loadUnreadCounts =
        useCallback(
            async () => {
                if (!isProtectedPage) return;

                try {
                    // Fetch inbox unread count in fast count-only mode
                    const inboxRes = await fetch("/api/inbox?countOnly=true");
                    let inboxCount = 0;
                    if (inboxRes.ok) {
                        const inboxData = await inboxRes.json();
                        inboxCount = inboxData.unreadCounts?.total ?? 0;
                    }

                    // Fetch unacknowledged alerts count
                    const { count: alertsCount } = await supabase
                        .from("alerts")
                        .select("id", { count: "exact", head: true })
                        .is("acknowledged_at", null)
                        .in("severity", ["WARNING", "CRITICAL"]);

                    setUnreadCounts({
                        inbox: inboxCount,
                        alerts: alertsCount ?? 0,
                    });
                } catch {
                    // silent fallback
                }
            },
            [isProtectedPage, supabase],
        );

    useEffect(() => {
        if (
            !isProtectedPage
        ) {
            return;
        }

        const initialLoadTimer =
            window.setTimeout(
                () => {
                    void loadAccount();
                    void loadUnreadCounts();
                },
                0,
            );

        // Polling interval for unread indicators (every 30s instead of 15s to reduce network chatter)
        const intervalId = window.setInterval(() => {
            void loadUnreadCounts();
        }, 30000);

        function handleProfileChange() {
            void loadAccount(true);
        }

        function handleCountsChange() {
            void loadUnreadCounts();
        }

        // Proactively refresh Supabase session when returning to the tab after sleep/idle
        function handleVisibilityChange() {
            if (document.visibilityState === "visible") {
                void supabase.auth.getSession();
            }
        }

        window.addEventListener(
            "smartguard-profile-change",
            handleProfileChange,
        );

        window.addEventListener(
            "smartguard-inbox-change",
            handleCountsChange,
        );

        document.addEventListener(
            "visibilitychange",
            handleVisibilityChange,
        );

        return () => {
            window.clearTimeout(
                initialLoadTimer,
            );
            window.clearInterval(intervalId);

            window.removeEventListener(
                "smartguard-profile-change",
                handleProfileChange,
            );

            window.removeEventListener(
                "smartguard-inbox-change",
                handleCountsChange,
            );

            document.removeEventListener(
                "visibilitychange",
                handleVisibilityChange,
            );
        };
    }, [
        isProtectedPage,
        loadAccount,
        loadUnreadCounts,
        supabase,
    ]);

    /* =========================================================
       IDLE ROUTE PREFETCHING & CLIENT CACHE WARMING
       Prefetches primary routes into Next.js router cache during
       idle time so navigating between pages feels instant.
    ========================================================= */
    useEffect(() => {
        if (!isProtectedPage) {
            return;
        }

        const prefetchTimer = window.setTimeout(() => {
            for (const item of navigationItems) {
                if (item.href !== pathname) {
                    router.prefetch(item.href);
                }
            }
            router.prefetch("/profile");
        }, 1200);

        return () => {
            window.clearTimeout(prefetchTimer);
        };
    }, [isProtectedPage, pathname, router]);

    /*
     * Authentication pages and public pages
     * do not receive the authenticated app shell.
     */
    if (!isProtectedPage) {
        return <>{children}</>;
    }

    async function handleLogout() {
        if (loggingOut) {
            return;
        }

        setLoggingOut(true);

        try {
            memoryCachedAccount = null;
            await supabase.auth.signOut();

            router.replace("/login");
            router.refresh();
        } finally {
            setLoggingOut(false);
        }
    }

    function isActiveRoute(
        href: string,
    ) {
        return (
            pathname === href ||
            pathname.startsWith(
                `${href}/`,
            )
        );
    }

    return (
        <>
            <style>
                {DARK_THEME_CSS}
            </style>

            <div
                data-smartguard-protected-shell="true"
                className="min-h-screen bg-[#F7F9F8] text-[#17211D]"
            >

                {/* MOBILE HEADER */}

                <header className="flex h-16 items-center justify-between border-b border-[#D9E1DE] bg-white px-4 lg:hidden">

                    <div className="flex items-center gap-3">

                        <div className="flex size-9 items-center justify-center rounded-lg bg-[#007A58] text-white">
                            <Gauge className="size-5" />
                        </div>

                        <div>
                            <div className="text-sm font-semibold">
                                SmartGuard
                            </div>

                            <div className="text-[10px] text-[#66736E]">
                                Control Panel
                            </div>
                        </div>

                    </div>

                    <div className="flex items-center gap-2">

                        {account ? (
                            <Link
                                href="/profile"
                                prefetch={true}
                                aria-label="Open profile"
                                title={account.name}
                                className="flex size-9 items-center justify-center overflow-hidden rounded-full border border-[#D9E1DE] bg-[#ECFDF7] text-[10px] font-bold text-[#007A58]"
                            >
                                {account.avatarUrl ? (
                                    <img
                                        src={
                                            account.avatarUrl
                                        }
                                        alt={`${account.name} profile`}
                                        className="h-full w-full object-cover"
                                    />
                                ) : (
                                    account.initials
                                )}
                            </Link>
                        ) : null}

                        <button
                            type="button"
                            onClick={() =>
                                setMobileOpen(true)
                            }
                            className="flex size-10 items-center justify-center rounded-lg border border-[#D9E1DE] bg-white"
                            aria-label="Open navigation"
                        >
                            <Menu className="size-5" />
                        </button>

                    </div>

                </header>

                <div className="flex min-h-screen">

                    {/* DESKTOP SIDEBAR */}

                    <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 border-r border-[#D9E1DE] bg-white lg:flex lg:flex-col">

                        <SidebarContent
                            account={
                                account
                            }
                            unreadCounts={
                                unreadCounts
                            }
                            isActiveRoute={
                                isActiveRoute
                            }
                            onLogout={
                                handleLogout
                            }
                            loggingOut={
                                loggingOut
                            }
                        />

                    </aside>

                    {/* MOBILE OVERLAY */}

                    {mobileOpen ? (
                        <div className="fixed inset-0 z-50 lg:hidden">

                            <button
                                type="button"
                                aria-label="Close navigation"
                                onClick={() =>
                                    setMobileOpen(
                                        false,
                                    )
                                }
                                className="absolute inset-0 bg-black/50 backdrop-blur-[2px]"
                            />

                            <aside className="absolute inset-y-0 left-0 flex w-72 flex-col bg-white shadow-xl">

                                <div className="flex h-16 items-center justify-between border-b border-[#D9E1DE] px-4">

                                    <div className="font-semibold">
                                        SmartGuard
                                    </div>

                                    <button
                                        type="button"
                                        onClick={() =>
                                            setMobileOpen(
                                                false,
                                            )
                                        }
                                        className="flex size-9 items-center justify-center rounded-lg border border-[#D9E1DE]"
                                        aria-label="Close navigation"
                                    >
                                        <X className="size-5" />
                                    </button>

                                </div>

                                <SidebarContent
                                    account={
                                        account
                                    }
                                    unreadCounts={
                                        unreadCounts
                                    }
                                    isActiveRoute={
                                        isActiveRoute
                                    }
                                    onNavigate={() =>
                                        setMobileOpen(
                                            false,
                                        )
                                    }
                                    onLogout={
                                        handleLogout
                                    }
                                    loggingOut={
                                        loggingOut
                                    }
                                />

                            </aside>

                        </div>
                    ) : null}

                    {/* MAIN CONTENT */}

                    <main className="min-w-0 flex-1 lg:ml-64">

                        <div className="mx-auto w-full max-w-[1600px] p-4 sm:p-6 lg:p-8">
                            {children}
                        </div>

                    </main>

                </div>

            </div>
        </>
    );
}

type SidebarContentProps = {
    account:
    SidebarAccount | null;
    unreadCounts?: {
        inbox: number;
        alerts: number;
    };
    isActiveRoute: (
        href: string,
    ) => boolean;
    onNavigate?: () => void;
    onLogout: () => Promise<void>;
    loggingOut: boolean;
};

function SidebarContent({
    account,
    unreadCounts = { inbox: 0, alerts: 0 },
    isActiveRoute,
    onNavigate,
    onLogout,
    loggingOut,
}: SidebarContentProps) {
    const router = useRouter();

    return (
        <>
            <div className="flex h-20 items-center justify-between gap-3 border-b border-[#D9E1DE] px-5">

                <div className="flex min-w-0 items-center gap-3">

                    <div className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-[#007A58] text-white">
                        <Gauge className="size-5" />
                    </div>

                    <div className="min-w-0">
                        <div className="truncate text-[15px] font-semibold">
                            SmartGuard
                        </div>

                        <div className="truncate text-[10px] uppercase tracking-[0.12em] text-[#66736E]">
                            Control Panel
                        </div>
                    </div>

                </div>

                {account ? (
                    <Link
                        href="/profile"
                        prefetch={true}
                        onClick={
                            onNavigate
                        }
                        aria-label="Open profile"
                        title={account.name}
                        className="flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-full border border-[#D9E1DE] bg-[#ECFDF7] text-[10px] font-bold text-[#007A58] shadow-sm transition hover:scale-[1.03]"
                    >
                        {account.avatarUrl ? (
                            <img
                                src={
                                    account.avatarUrl
                                }
                                alt={`${account.name} profile`}
                                className="h-full w-full object-cover"
                            />
                        ) : (
                            account.initials
                        )}
                    </Link>
                ) : null}

            </div>

            <nav className="flex-1 overflow-y-auto p-3">

                <div className="space-y-1">

                    {navigationItems.map(
                        (item) => {
                            const Icon =
                                item.icon;

                            const active =
                                isActiveRoute(
                                    item.href,
                                );

                            const badgeCount =
                                item.href === "/inbox"
                                    ? unreadCounts.inbox
                                    : item.href === "/alerts"
                                        ? unreadCounts.alerts
                                        : 0;

                            const isInbox = item.href === "/inbox";

                            return (
                                <Link
                                    key={
                                        item.href
                                    }
                                    href={
                                        item.href
                                    }
                                    prefetch={true}
                                    onMouseEnter={() => {
                                        router.prefetch(item.href);
                                    }}
                                    onClick={
                                        onNavigate
                                    }
                                    className={`
                                        flex
                                        items-center
                                        justify-between
                                        gap-3
                                        rounded-lg
                                        px-3
                                        py-2.5
                                        text-[13px]
                                        font-medium
                                        transition-colors
                                        ${active
                                            ? "bg-[#ECFDF7] text-[#007A58]"
                                            : "text-[#33413C] hover:bg-[#F2F5F4]"
                                        }
                                    `}
                                >
                                    <div className="flex items-center gap-3 min-w-0">
                                        <Icon
                                            className="size-[18px] shrink-0"
                                            strokeWidth={
                                                1.8
                                            }
                                        />

                                        <span className="truncate">
                                            {
                                                item.label
                                            }
                                        </span>
                                    </div>

                                    {badgeCount > 0 && (
                                        <span
                                            className={`flex h-5 min-w-[20px] items-center justify-center rounded-full px-1.5 text-[10px] font-bold shadow-sm ${
                                                isInbox
                                                    ? "bg-[#007A58] text-white"
                                                    : "bg-amber-500 text-white"
                                            }`}
                                        >
                                            {badgeCount > 99 ? "99+" : badgeCount}
                                        </span>
                                    )}
                                </Link>
                            );
                        },
                    )}

                </div>

            </nav>

            <div className="border-t border-[#D9E1DE] p-3">

                {account ? (
                    <Link
                        href="/profile"
                        onClick={
                            onNavigate
                        }
                        className="mb-2 flex items-center gap-3 rounded-[10px] border border-[#D9E1DE] bg-[#F7F9F8] p-2.5 transition hover:bg-[#F2F5F4]"
                    >
                        <div className="flex size-9 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#ECFDF7] text-[10px] font-bold text-[#007A58]">

                            {account.avatarUrl ? (
                                <img
                                    src={
                                        account.avatarUrl
                                    }
                                    alt={`${account.name} profile`}
                                    className="h-full w-full object-cover"
                                />
                            ) : (
                                account.initials
                            )}

                        </div>

                        <div className="min-w-0">

                            <p className="truncate text-[11px] font-semibold text-[#17211D]">
                                {account.name}
                            </p>

                            <p className="mt-0.5 truncate text-[8px] text-[#66736E]">
                                {account.email}
                            </p>

                            <p className="mt-1 text-[7px] font-semibold uppercase tracking-[0.08em] text-[#007A58]">
                                View profile
                            </p>

                        </div>
                    </Link>
                ) : null}

                <button
                    type="button"
                    disabled={loggingOut}
                    onClick={() =>
                        void onLogout()
                    }
                    className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-[13px] font-medium text-[#8B2020] transition-colors hover:bg-[#FFF1F1] disabled:opacity-50"
                >
                    <LogOut
                        className="size-[18px]"
                        strokeWidth={1.8}
                    />

                    {loggingOut
                        ? "Signing out..."
                        : "Logout"}
                </button>

            </div>
        </>
    );
}

function getInitials(
    name:
        string,
    email:
        string,
) {
    const trimmedName =
        name.trim();

    if (
        trimmedName
    ) {
        return trimmedName
            .split(
                /\s+/,
            )
            .slice(
                0,
                2,
            )
            .map(
                (
                    word,
                ) =>
                    word[0],
            )
            .join(
                "",
            )
            .toUpperCase();
    }

    const emailName =
        email.split(
            "@",
        )[0] ??
        email;

    return (
        emailName
            .slice(
                0,
                2,
            )
            .toUpperCase() ||
        "SG"
    );
}


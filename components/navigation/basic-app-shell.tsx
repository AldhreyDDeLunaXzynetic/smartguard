"use client";

/* eslint-disable @next/next/no-img-element */

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
    useCallback,
    useEffect,
    useMemo,
    useRef,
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

let memoryCachedAccount: SidebarAccount | null = null;
let memoryCachedUnreadCounts: { inbox: number; alerts: number } = {
    inbox: 0,
    alerts: 0,
};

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
    }>(() => memoryCachedUnreadCounts);

    const [pendingNav, setPendingNav] = useState<{
        href: string;
        fromPathname: string;
    } | null>(null);
    const hasWarmedRoutesRef = useRef(false);

    const pendingHref =
        pendingNav && pendingNav.fromPathname === pathname
            ? pendingNav.href
            : null;

    const startPendingNavigation = useCallback(
        (href: string) => {
            if (href !== pathname) {
                setPendingNav({ href, fromPathname: pathname });
            }
        },
        [pathname],
    );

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
                    const [inboxRes, alertsRes] = await Promise.all([
                        fetch("/api/inbox?countOnly=true"),
                        supabase
                            .from("alerts")
                            .select("id", { count: "exact", head: true })
                            .is("acknowledged_at", null)
                            .in("severity", ["WARNING", "CRITICAL"]),
                    ]);

                    let inboxCount = memoryCachedUnreadCounts.inbox;
                    if (inboxRes.ok) {
                        const inboxData = await inboxRes.json();
                        inboxCount = inboxData.unreadCounts?.total ?? 0;
                    }

                    const nextCounts = {
                        inbox: inboxCount,
                        alerts: alertsRes.count ?? 0,
                    };
                    memoryCachedUnreadCounts = nextCounts;
                    setUnreadCounts(nextCounts);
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
       Stagger primary route warm-up once per authenticated mount
       without firing a 10-route request storm on every page switch.
    ========================================================= */
    useEffect(() => {
        if (!isProtectedPage || hasWarmedRoutesRef.current) {
            return;
        }
        hasWarmedRoutesRef.current = true;

        const targets = [
            ...navigationItems.map((item) => item.href),
            "/profile",
        ].filter((href) => href !== pathname);

        let index = 0;
        let stepTimer: number | undefined;

        const warmNext = () => {
            if (index >= targets.length) {
                return;
            }
            const nextHref = targets[index++];
            router.prefetch(nextHref);
            stepTimer = window.setTimeout(warmNext, 220);
        };

        const initialTimer = window.setTimeout(warmNext, 1400);

        return () => {
            window.clearTimeout(initialTimer);
            if (stepTimer !== undefined) {
                window.clearTimeout(stepTimer);
            }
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
            memoryCachedUnreadCounts = { inbox: 0, alerts: 0 };
            hasWarmedRoutesRef.current = false;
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
        const current = pendingHref ?? pathname;
        return (
            current === href ||
            current.startsWith(
                `${href}/`,
            )
        );
    }

    return (
        <>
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
                                onClick={() => startPendingNavigation("/profile")}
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
                            onNavigate={startPendingNavigation}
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
                                    onNavigate={(href) => {
                                        startPendingNavigation(href);
                                        setMobileOpen(
                                            false,
                                        );
                                    }}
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
    onNavigate?: (href: string) => void;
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
                        onMouseEnter={() => {
                            router.prefetch("/profile");
                        }}
                        onClick={() => onNavigate?.("/profile")}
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
                                    onFocus={() => {
                                        router.prefetch(item.href);
                                    }}
                                    onClick={() => onNavigate?.(item.href)}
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
                        prefetch={true}
                        onMouseEnter={() => {
                            router.prefetch("/profile");
                        }}
                        onClick={() => onNavigate?.("/profile")}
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


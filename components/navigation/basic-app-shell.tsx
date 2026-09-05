"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useMemo, useState } from "react";

import {
    AlertTriangle,
    BarChart3,
    Bell,
    Command,
    Gauge,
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

const protectedRoutes = [
    "/dashboard",
    "/devices",
    "/monitoring",
    "/alerts",
    "/history",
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

    const isProtectedPage =
        protectedRoutes.some(
            (route) =>
                pathname === route ||
                pathname.startsWith(
                    `${route}/`,
                ),
        );

    /*
     * Authentication pages and other
     * public pages do not receive
     * the sidebar.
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
        <div className="min-h-screen bg-[#F7F9F8] text-[#17211D]">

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

            </header>

            <div className="flex min-h-screen">

                {/* DESKTOP SIDEBAR */}

                <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 border-r border-[#D9E1DE] bg-white lg:flex lg:flex-col">

                    <SidebarContent
                        pathname={pathname}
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
                            className="absolute inset-0 bg-black/30"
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
                                pathname={
                                    pathname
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
    );
}

type SidebarContentProps = {
    pathname: string;
    isActiveRoute: (
        href: string,
    ) => boolean;
    onNavigate?: () => void;
    onLogout: () => Promise<void>;
    loggingOut: boolean;
};

function SidebarContent({
    pathname,
    isActiveRoute,
    onNavigate,
    onLogout,
    loggingOut,
}: SidebarContentProps) {
    return (
        <>
            <div className="flex h-20 items-center border-b border-[#D9E1DE] px-5">

                <div className="flex items-center gap-3">

                    <div className="flex size-10 items-center justify-center rounded-lg bg-[#007A58] text-white">
                        <Gauge className="size-5" />
                    </div>

                    <div>
                        <div className="text-[15px] font-semibold">
                            SmartGuard
                        </div>

                        <div className="text-[10px] uppercase tracking-[0.12em] text-[#66736E]">
                            Control Panel
                        </div>
                    </div>

                </div>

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

                            return (
                                <Link
                                    key={
                                        item.href
                                    }
                                    href={
                                        item.href
                                    }
                                    onClick={
                                        onNavigate
                                    }
                                    className={`
                                        flex
                                        items-center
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
                                    <Icon
                                        className="size-[18px] shrink-0"
                                        strokeWidth={
                                            1.8
                                        }
                                    />

                                    <span>
                                        {
                                            item.label
                                        }
                                    </span>
                                </Link>
                            );
                        },
                    )}

                </div>

            </nav>

            <div className="border-t border-[#D9E1DE] p-3">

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
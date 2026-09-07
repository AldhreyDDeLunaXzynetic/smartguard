"use client";

import type {
    ReactNode,
} from "react";

import Link from "next/link";

import {
    ArrowRight,
    Globe2,
    LockKeyhole,
    ShieldCheck,
    Zap,
} from "lucide-react";

type FinalCtaSectionProps = {
    signedIn: boolean;
};

const footerNavigation = [
    {
        label: "Home",
        href: "#home",
    },
    {
        label: "Features",
        href: "#features",
    },
    {
        label: "Safety",
        href: "#safety",
    },
    {
        label: "Monitoring",
        href: "#monitoring",
    },
    {
        label: "About",
        href: "#about",
    },
    {
        label: "Developers",
        href: "#developers",
    },
];

export default function FinalCtaSection({
    signedIn,
}: FinalCtaSectionProps) {
    return (
        <footer className="relative overflow-hidden bg-[#06100C] px-5 text-white sm:px-8 lg:px-12">

            {/* =================================================
                SUBTLE BACKGROUND
            ================================================= */}

            <div className="pointer-events-none absolute inset-0">

                <div className="absolute left-1/2 top-0 h-px w-[74%] -translate-x-1/2 bg-gradient-to-r from-transparent via-[#34D399]/18 to-transparent" />

                <div className="absolute -left-[190px] top-[10%] size-[430px] rounded-full border border-[#34D399]/[0.025]" />

                <div className="absolute -right-[180px] bottom-[-120px] size-[450px] rounded-full border border-white/[0.02]" />

                <div className="absolute bottom-[-160px] left-1/2 h-[300px] w-[700px] -translate-x-1/2 rounded-full bg-[#10B981]/[0.025] blur-[120px]" />

            </div>

            <div className="relative mx-auto w-full max-w-[1380px]">

                {/* =================================================
                    MAIN FOOTER
                ================================================= */}

                <div className="grid gap-10 border-b border-white/[0.07] pb-11 pt-14 lg:grid-cols-[1.15fr_0.85fr_0.8fr] lg:pb-12 lg:pt-16">

                    {/* =================================================
                        BRAND
                    ================================================= */}

                    <div>

                        <Link
                            href="/"
                            className="inline-flex items-center gap-3"
                        >
                            <div className="flex size-10 items-center justify-center rounded-[10px] border border-[#34D399]/15 bg-[#0B2118] text-[#4ADEA8]">

                                <ShieldCheck className="size-[18px]" />

                            </div>

                            <div>

                                <p className="text-[13px] font-bold tracking-[0.13em] text-white">
                                    SMARTGUARD
                                </p>

                                <p className="mt-[2px] text-[7px] font-semibold uppercase tracking-[0.17em] text-white/30">
                                    Intelligent Power
                                </p>

                            </div>

                        </Link>

                        <p className="mt-5 max-w-[430px] text-[10px] leading-5 text-white/34">
                            An integrated smart electrical monitoring and
                            protection platform combining local hardware safety
                            with secure web-based visibility and controlled
                            remote interaction.
                        </p>

                        {/* BADGES */}

                        <div className="mt-6 flex flex-wrap gap-2">

                            <FooterBadge
                                icon={
                                    <Zap className="size-[11px]" />
                                }
                                label="Electrical Monitoring"
                            />

                            <FooterBadge
                                icon={
                                    <ShieldCheck className="size-[11px]" />
                                }
                                label="Protection"
                            />

                            <FooterBadge
                                icon={
                                    <LockKeyhole className="size-[11px]" />
                                }
                                label="Secure Access"
                            />

                        </div>

                    </div>

                    {/* =================================================
                        NAVIGATION
                    ================================================= */}

                    <div className="grid grid-cols-2 gap-8">

                        <div>

                            <p className="text-[8px] font-bold uppercase tracking-[0.15em] text-white/30">
                                Platform
                            </p>

                            <div className="mt-5 space-y-3">

                                {footerNavigation
                                    .slice(
                                        0,
                                        3,
                                    )
                                    .map(
                                        (
                                            item,
                                        ) => (
                                            <FooterLink
                                                key={
                                                    item.label
                                                }
                                                href={
                                                    item.href
                                                }
                                            >
                                                {
                                                    item.label
                                                }
                                            </FooterLink>
                                        ),
                                    )}

                            </div>

                        </div>

                        <div>

                            <p className="text-[8px] font-bold uppercase tracking-[0.15em] text-white/30">
                                Explore
                            </p>

                            <div className="mt-5 space-y-3">

                                {footerNavigation
                                    .slice(
                                        3,
                                    )
                                    .map(
                                        (
                                            item,
                                        ) => (
                                            <FooterLink
                                                key={
                                                    item.label
                                                }
                                                href={
                                                    item.href
                                                }
                                            >
                                                {
                                                    item.label
                                                }
                                            </FooterLink>
                                        ),
                                    )}

                            </div>

                        </div>

                    </div>

                    {/* =================================================
                        SMARTGUARD ACCESS
                    ================================================= */}

                    <div>

                        <p className="text-[8px] font-bold uppercase tracking-[0.15em] text-white/30">
                            SmartGuard Access
                        </p>

                        <div className="mt-5 space-y-3">

                            <Link
                                href={
                                    signedIn
                                        ? "/dashboard"
                                        : "/login"
                                }
                                className="group flex items-center justify-between rounded-[12px] border border-white/[0.07] bg-white/[0.025] px-4 py-3 transition duration-200 hover:border-[#34D399]/18 hover:bg-white/[0.04]"
                            >
                                <div>

                                    <p className="text-[9px] font-semibold text-white/68">
                                        {signedIn
                                            ? "Dashboard"
                                            : "Login"}
                                    </p>

                                    <p className="mt-1 text-[7.5px] text-white/28">
                                        {signedIn
                                            ? "Open your SmartGuard workspace"
                                            : "Access your SmartGuard account"}
                                    </p>

                                </div>

                                <ArrowRight className="size-[14px] text-[#4ADEA8]/60 transition-transform duration-200 group-hover:translate-x-1" />

                            </Link>

                            {!signedIn ? (
                                <Link
                                    href="/signup"
                                    className="group flex items-center justify-between rounded-[12px] border border-white/[0.07] bg-white/[0.025] px-4 py-3 transition duration-200 hover:border-[#34D399]/18 hover:bg-white/[0.04]"
                                >
                                    <div>

                                        <p className="text-[9px] font-semibold text-white/68">
                                            Create Account
                                        </p>

                                        <p className="mt-1 text-[7.5px] text-white/28">
                                            Start using SmartGuard
                                        </p>

                                    </div>

                                    <ArrowRight className="size-[14px] text-[#4ADEA8]/60 transition-transform duration-200 group-hover:translate-x-1" />

                                </Link>
                            ) : null}

                        </div>

                    </div>

                </div>

                {/* =================================================
                    FOOTER BOTTOM
                ================================================= */}

                <div className="flex flex-col gap-5 py-7 sm:flex-row sm:items-center sm:justify-between">

                    <div className="flex flex-wrap items-center gap-x-5 gap-y-2">

                        <p className="text-[8px] font-medium text-white/25">
                            © 2026 SmartGuard
                        </p>

                        <span className="hidden h-3 w-px bg-white/[0.08] sm:block" />

                        <p className="text-[8px] text-white/22">
                            Smart Electrical Protection Platform
                        </p>

                    </div>

                    <div className="flex flex-wrap items-center gap-4">

                        <div className="flex items-center gap-2">

                            <span className="size-1.5 rounded-full bg-[#34D399]" />

                            <span className="text-[8px] font-medium text-white/28">
                                Hardware-first architecture
                            </span>

                        </div>

                        <div className="flex items-center gap-2">

                            <Globe2 className="size-[11px] text-white/24" />

                            <span className="text-[8px] font-medium text-white/28">
                                xzynetic.engineer
                            </span>

                        </div>

                    </div>

                </div>

            </div>

        </footer>
    );
}

/* ============================================================
   FOOTER LINK
============================================================ */

function FooterLink({
    href,
    children,
}: {
    href: string;
    children: ReactNode;
}) {
    return (
        <Link
            href={href}
            className="block text-[9px] font-medium text-white/40 transition duration-200 hover:translate-x-1 hover:text-[#4ADEA8]"
        >
            {children}
        </Link>
    );
}

/* ============================================================
   FOOTER BADGE
============================================================ */

function FooterBadge({
    icon,
    label,
}: {
    icon: ReactNode;
    label: string;
}) {
    return (
        <div className="inline-flex items-center gap-2 rounded-full border border-white/[0.065] bg-white/[0.025] px-3 py-1.5">

            <span className="text-[#4ADEA8]/65">
                {icon}
            </span>

            <span className="text-[7px] font-medium text-white/32">
                {label}
            </span>

        </div>
    );
}
"use client";

import {
    useEffect,
    useState,
} from "react";

import Link from "next/link";

import {
    ArrowRight,
    Menu,
    ShieldCheck,
    X,
} from "lucide-react";

import {
    AnimatePresence,
    motion,
    useReducedMotion,
} from "motion/react";

type LandingNavigationProps = {
    signedIn: boolean;
};

const navigation = [
    {
        label: "Home",
        id: "home",
    },
    {
        label: "Features",
        id: "features",
    },
    {
        label: "Safety",
        id: "safety",
    },
    {
        label: "Monitoring",
        id: "monitoring",
    },
    {
        label: "About",
        id: "about",
    },
];

export default function LandingNavigation({
    signedIn,
}: LandingNavigationProps) {
    const reduceMotion =
        useReducedMotion();

    const [
        mobileOpen,
        setMobileOpen,
    ] =
        useState(false);

    const [
        activeSection,
        setActiveSection,
    ] =
        useState("home");

    const [
        scrolled,
        setScrolled,
    ] =
        useState(false);

    /* ============================================================
       SCROLL STATE
    ============================================================ */

    useEffect(() => {
        const handleScroll = () => {
            setScrolled(
                window.scrollY >
                32,
            );
        };

        handleScroll();

        window.addEventListener(
            "scroll",
            handleScroll,
            {
                passive: true,
            },
        );

        return () => {
            window.removeEventListener(
                "scroll",
                handleScroll,
            );
        };
    }, []);

    /* ============================================================
       ACTIVE SECTION
    ============================================================ */

    useEffect(() => {
        const sectionIds =
            navigation.map(
                (
                    item,
                ) =>
                    item.id,
            );

        const sections =
            sectionIds
                .map(
                    (
                        id,
                    ) =>
                        document.getElementById(
                            id,
                        ),
                )
                .filter(
                    (
                        section,
                    ): section is HTMLElement =>
                        Boolean(
                            section,
                        ),
                );

        if (
            sections.length ===
            0
        ) {
            return;
        }

        const observer =
            new IntersectionObserver(
                (
                    entries,
                ) => {
                    const visible =
                        entries
                            .filter(
                                (
                                    entry,
                                ) =>
                                    entry.isIntersecting,
                            )
                            .sort(
                                (
                                    a,
                                    b,
                                ) =>
                                    b.intersectionRatio -
                                    a.intersectionRatio,
                            );

                    if (
                        visible.length >
                        0
                    ) {
                        setActiveSection(
                            visible[0]
                                .target
                                .id,
                        );
                    }
                },
                {
                    root: null,
                    rootMargin:
                        "-25% 0px -60% 0px",
                    threshold: [
                        0,
                        0.05,
                        0.1,
                        0.2,
                        0.35,
                        0.5,
                    ],
                },
            );

        sections.forEach(
            (
                section,
            ) =>
                observer.observe(
                    section,
                ),
        );

        return () => {
            observer.disconnect();
        };
    }, []);

    /* ============================================================
       SMOOTH SECTION SCROLL
    ============================================================ */

    function scrollToSection(
        id: string,
    ) {
        const section =
            document.getElementById(
                id,
            );

        if (!section) {
            return;
        }

        setMobileOpen(
            false,
        );

        const navigationOffset =
            92;

        const top =
            section.getBoundingClientRect()
                .top +
            window.scrollY -
            navigationOffset;

        window.scrollTo({
            top,
            behavior:
                reduceMotion
                    ? "auto"
                    : "smooth",
        });
    }

    return (
        <motion.header
            initial={
                reduceMotion
                    ? false
                    : {
                        opacity: 0,
                        y: -18,
                    }
            }
            animate={{
                opacity: 1,
                y: 0,
            }}
            transition={{
                duration: 0.65,
                ease: [
                    0.22,
                    1,
                    0.36,
                    1,
                ],
            }}
            className="pointer-events-none fixed inset-x-0 top-0 z-[100] px-4 pt-4 sm:px-6 lg:px-8"
        >
            {/* =================================================
                NAVBAR SHELL
            ================================================= */}

            <motion.div
                animate={{
                    maxWidth:
                        scrolled
                            ? 1180
                            : 1420,
                }}
                transition={{
                    duration: 0.35,
                    ease: [
                        0.22,
                        1,
                        0.36,
                        1,
                    ],
                }}
                className={[
                    "pointer-events-auto mx-auto grid h-[64px] grid-cols-[1fr_auto] items-center rounded-[20px] border px-4 transition-all duration-300 lg:grid-cols-[1fr_auto_1fr] lg:px-5",
                    scrolled
                        ? "border-white/[0.10] bg-[#06100C]/88 shadow-[0_16px_45px_rgba(0,0,0,0.18)] backdrop-blur-2xl"
                        : "border-white/[0.08] bg-[#06100C]/55 backdrop-blur-xl",
                ].join(
                    " ",
                )}
            >
                {/* =================================================
                    BRAND
                ================================================= */}

                <button
                    type="button"
                    onClick={() =>
                        scrollToSection(
                            "home",
                        )
                    }
                    className="group flex items-center gap-3 justify-self-start"
                >
                    <motion.div
                        whileHover={
                            reduceMotion
                                ? undefined
                                : {
                                    scale: 1.05,
                                    rotate: 2,
                                }
                        }
                        className="flex size-9 items-center justify-center rounded-[9px] border border-[#34D399]/18 bg-[#0B2118] text-[#4ADEA8]"
                    >
                        <ShieldCheck className="size-[17px]" />
                    </motion.div>

                    <div className="text-left">

                        <p className="text-[11px] font-bold tracking-[0.13em] text-white">
                            SMARTGUARD
                        </p>

                        <p className="mt-[2px] text-[6.5px] font-semibold uppercase tracking-[0.17em] text-white/35">
                            Intelligent Power
                        </p>

                    </div>
                </button>

                {/* =================================================
                    DESKTOP NAV
                ================================================= */}

                <nav className="hidden items-center justify-self-center rounded-full border border-white/[0.07] bg-white/[0.025] p-[4px] lg:flex">

                    {navigation.map(
                        (
                            item,
                        ) => {
                            const active =
                                activeSection ===
                                item.id;

                            return (
                                <button
                                    key={
                                        item.id
                                    }
                                    type="button"
                                    onClick={() =>
                                        scrollToSection(
                                            item.id,
                                        )
                                    }
                                    className={[
                                        "relative flex h-[38px] min-w-[102px] items-center justify-center rounded-full px-4 text-[10px] font-semibold transition duration-200",
                                        active
                                            ? "bg-white/[0.08] text-white"
                                            : "text-white/55 hover:bg-white/[0.045] hover:text-white/85",
                                    ].join(
                                        " ",
                                    )}
                                >
                                    {
                                        item.label
                                    }

                                    <motion.span
                                        animate={{
                                            width:
                                                active
                                                    ? 18
                                                    : 0,
                                            opacity:
                                                active
                                                    ? 1
                                                    : 0,
                                        }}
                                        className="absolute bottom-[5px] left-1/2 h-[2px] -translate-x-1/2 rounded-full bg-[#34D399]"
                                    />

                                </button>
                            );
                        },
                    )}

                </nav>

                {/* =================================================
                    DESKTOP ACTIONS
                ================================================= */}

                <div className="hidden items-center justify-self-end gap-2 lg:flex">

                    {signedIn ? (
                        <Link
                            href="/dashboard"
                            className="group inline-flex h-[40px] items-center gap-2 rounded-full border border-[#34D399]/25 bg-[#0B281D] px-5 text-[9.5px] font-semibold text-[#C9F9E5] transition hover:border-[#34D399]/50 hover:bg-[#103427]"
                        >
                            Dashboard

                            <ArrowRight className="size-[14px] transition-transform group-hover:translate-x-1" />
                        </Link>
                    ) : (
                        <>
                            <Link
                                href="/login"
                                className="inline-flex h-[40px] items-center rounded-full px-4 text-[9.5px] font-semibold text-white/62 transition hover:text-white"
                            >
                                Login
                            </Link>

                            <Link
                                href="/signup"
                                className="group inline-flex h-[40px] items-center gap-2 rounded-full bg-[#10B981] px-5 text-[9.5px] font-bold text-[#04150D] transition hover:bg-[#34D399]"
                            >
                                Get Started

                                <ArrowRight className="size-[14px] transition-transform group-hover:translate-x-1" />
                            </Link>
                        </>
                    )}

                </div>

                {/* =================================================
                    MOBILE BUTTON
                ================================================= */}

                <button
                    type="button"
                    aria-label="Toggle navigation"
                    onClick={() =>
                        setMobileOpen(
                            (
                                current,
                            ) =>
                                !current,
                        )
                    }
                    className="flex size-9 items-center justify-center justify-self-end rounded-[9px] border border-white/[0.08] bg-white/[0.035] text-white/75 lg:hidden"
                >
                    {mobileOpen ? (
                        <X className="size-[15px]" />
                    ) : (
                        <Menu className="size-[15px]" />
                    )}
                </button>

            </motion.div>

            {/* =================================================
                MOBILE PANEL
            ================================================= */}

            <AnimatePresence>

                {mobileOpen ? (
                    <motion.div
                        initial={{
                            opacity: 0,
                            y: -8,
                            scale: 0.98,
                        }}
                        animate={{
                            opacity: 1,
                            y: 0,
                            scale: 1,
                        }}
                        exit={{
                            opacity: 0,
                            y: -8,
                            scale: 0.98,
                        }}
                        transition={{
                            duration: 0.2,
                        }}
                        className="pointer-events-auto mx-auto mt-2 max-w-[640px] overflow-hidden rounded-[18px] border border-white/[0.09] bg-[#06100C]/95 p-3 shadow-[0_20px_55px_rgba(0,0,0,0.3)] backdrop-blur-2xl lg:hidden"
                    >
                        <div className="space-y-1">

                            {navigation.map(
                                (
                                    item,
                                ) => {
                                    const active =
                                        activeSection ===
                                        item.id;

                                    return (
                                        <button
                                            key={
                                                item.id
                                            }
                                            type="button"
                                            onClick={() =>
                                                scrollToSection(
                                                    item.id,
                                                )
                                            }
                                            className={[
                                                "flex h-11 w-full items-center justify-between rounded-[10px] px-4 text-left text-[10px] font-semibold transition",
                                                active
                                                    ? "bg-[#0C281D] text-[#7FE8BC]"
                                                    : "text-white/55 hover:bg-white/[0.04] hover:text-white",
                                            ].join(
                                                " ",
                                            )}
                                        >
                                            {
                                                item.label
                                            }

                                            {active ? (
                                                <span className="size-1.5 rounded-full bg-[#34D399]" />
                                            ) : null}

                                        </button>
                                    );
                                },
                            )}

                        </div>

                        <div className="mt-3 border-t border-white/[0.07] pt-3">

                            {signedIn ? (
                                <Link
                                    href="/dashboard"
                                    className="flex h-11 items-center justify-center rounded-[10px] bg-[#10B981] text-[10px] font-bold text-[#04150D]"
                                >
                                    Open Dashboard
                                </Link>
                            ) : (
                                <div className="grid grid-cols-2 gap-2">

                                    <Link
                                        href="/login"
                                        className="flex h-11 items-center justify-center rounded-[10px] border border-white/[0.08] bg-white/[0.03] text-[10px] font-semibold text-white/65"
                                    >
                                        Login
                                    </Link>

                                    <Link
                                        href="/signup"
                                        className="flex h-11 items-center justify-center rounded-[10px] bg-[#10B981] text-[10px] font-bold text-[#04150D]"
                                    >
                                        Get Started
                                    </Link>

                                </div>
                            )}

                        </div>

                    </motion.div>
                ) : null}

            </AnimatePresence>

        </motion.header>
    );
}
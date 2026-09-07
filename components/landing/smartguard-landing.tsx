"use client";

import type {
    ReactNode,
} from "react";

import {
    useState,
} from "react";

import Link from "next/link";

import {
    Activity,
    ArrowRight,
    BarChart3,
    CheckCircle2,
    ChevronRight,
    History,
    Menu,
    ShieldCheck,
    X,
} from "lucide-react";

import {
    motion,
    useReducedMotion,
} from "motion/react";

type SmartGuardLandingProps = {
    signedIn:
    boolean;
};

const navigation = [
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
];

const capabilities = [
    {
        number: "01",
        title: "Live Monitoring",
        description: "Realtime telemetry",
        icon: (
            <Activity className="size-[15px]" />
        ),
    },
    {
        number: "02",
        title: "Safety Protection",
        description: "Local hardware control",
        icon: (
            <ShieldCheck className="size-[15px]" />
        ),
    },
    {
        number: "03",
        title: "Energy Insight",
        description: "Usage and history",
        icon: (
            <BarChart3 className="size-[15px]" />
        ),
    },
    {
        number: "04",
        title: "Auditable Control",
        description: "Tracked requests",
        icon: (
            <History className="size-[15px]" />
        ),
    },
];

export default function SmartGuardLanding({
    signedIn,
}: SmartGuardLandingProps) {
    const [
        mobileOpen,
        setMobileOpen,
    ] =
        useState(false);

    const reduceMotion =
        useReducedMotion();

    return (
        <main
            id="home"
            className="relative min-h-screen overflow-hidden bg-[#06100C] text-white"
        >
            {/* =================================================
                ANIMATED BACKGROUND
            ================================================= */}

            <motion.div
                className="absolute -inset-[2%] bg-cover bg-center bg-no-repeat opacity-[0.48]"
                style={{
                    backgroundImage:
                        "url('/smartguard-hero-bg.png')",
                }}
                initial={
                    reduceMotion
                        ? false
                        : {
                            scale: 1.04,
                            x: 0,
                            y: 0,
                        }
                }
                animate={
                    reduceMotion
                        ? undefined
                        : {
                            scale: [
                                1.04,
                                1.075,
                                1.04,
                            ],
                            x: [
                                0,
                                -8,
                                0,
                            ],
                            y: [
                                0,
                                -4,
                                0,
                            ],
                        }
                }
                transition={{
                    duration: 22,
                    repeat:
                        Infinity,
                    ease:
                        "easeInOut",
                }}
            />

            {/* =================================================
                DARK BACKGROUND CONTROL
            ================================================= */}

            <div className="absolute inset-0 bg-[#020A07]/48" />

            <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(2,8,6,0.46)_0%,rgba(2,8,6,0.24)_38%,rgba(2,8,6,0.36)_67%,rgba(2,8,6,0.88)_100%)]" />

            <div className="absolute inset-0 bg-[linear-gradient(90deg,rgba(2,8,6,0.38)_0%,rgba(2,8,6,0.14)_42%,rgba(2,8,6,0.14)_65%,rgba(2,8,6,0.32)_100%)]" />

            {/* =================================================
                SUBTLE ANIMATED ATMOSPHERE
            ================================================= */}

            <motion.div
                className="pointer-events-none absolute left-1/2 top-[28%] h-[420px] w-[720px] -translate-x-1/2 rounded-full bg-[#10B981]/[0.035] blur-[110px]"
                animate={
                    reduceMotion
                        ? undefined
                        : {
                            opacity: [
                                0.25,
                                0.6,
                                0.25,
                            ],
                            scale: [
                                0.9,
                                1.08,
                                0.9,
                            ],
                        }
                }
                transition={{
                    duration: 7,
                    repeat:
                        Infinity,
                    ease:
                        "easeInOut",
                }}
            />

            <div className="absolute left-0 right-0 top-0 h-px bg-white/10" />

            {/* =================================================
                NAVIGATION
            ================================================= */}

            <motion.header
                className="relative z-40"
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
                    duration: 0.7,
                    ease: [
                        0.22,
                        1,
                        0.36,
                        1,
                    ],
                }}
            >
                <div className="grid h-[84px] w-full grid-cols-[1fr_auto_1fr] items-center px-6 sm:px-10 lg:px-14 xl:px-20 2xl:px-24">

                    {/* =================================================
                        LEFT BRAND
                    ================================================= */}

                    <motion.div
                        className="justify-self-start"
                        initial={
                            reduceMotion
                                ? false
                                : {
                                    opacity: 0,
                                    x: -24,
                                }
                        }
                        animate={{
                            opacity: 1,
                            x: 0,
                        }}
                        transition={{
                            delay: 0.15,
                            duration: 0.7,
                        }}
                    >
                        <Link
                            href="/"
                            className="group flex items-center gap-3"
                        >
                            <motion.div
                                className="flex size-10 items-center justify-center rounded-[10px] border border-white/12 bg-[#081510]"
                                whileHover={
                                    reduceMotion
                                        ? undefined
                                        : {
                                            scale: 1.06,
                                            rotate: 2,
                                        }
                                }
                                transition={{
                                    type: "spring",
                                    stiffness: 280,
                                    damping: 18,
                                }}
                            >
                                <ShieldCheck className="size-[19px] text-[#34D399]" />
                            </motion.div>

                            <div className="flex flex-col">

                                <span className="text-[13px] font-bold tracking-[0.13em] text-white">
                                    SMARTGUARD
                                </span>

                                <span className="mt-[2px] text-[7px] font-semibold uppercase tracking-[0.18em] text-white/42">
                                    Intelligent Power
                                </span>

                            </div>
                        </Link>
                    </motion.div>

                    {/* =================================================
                        CENTER GLASS NAVIGATION
                    ================================================= */}

                    <nav className="hidden justify-self-center lg:flex">

                        <motion.div
                            className="flex min-w-[570px] items-center justify-between rounded-full border border-white/[0.11] bg-[#07110D]/48 p-[5px] shadow-[0_10px_28px_rgba(0,0,0,0.16)] backdrop-blur-2xl xl:min-w-[630px]"
                            initial={
                                reduceMotion
                                    ? false
                                    : {
                                        opacity: 0,
                                        scale: 0.96,
                                    }
                            }
                            animate={{
                                opacity: 1,
                                scale: 1,
                            }}
                            transition={{
                                delay: 0.22,
                                duration: 0.65,
                            }}
                        >
                            {navigation.map(
                                (
                                    item,
                                    index,
                                ) => (
                                    <motion.div
                                        key={
                                            item.label
                                        }
                                        initial={
                                            reduceMotion
                                                ? false
                                                : {
                                                    opacity: 0,
                                                    y: -6,
                                                }
                                        }
                                        animate={{
                                            opacity: 1,
                                            y: 0,
                                        }}
                                        transition={{
                                            delay:
                                                0.32 +
                                                index *
                                                0.06,
                                        }}
                                    >
                                        <Link
                                            href={
                                                item.href
                                            }
                                            className="group relative flex h-[38px] min-w-[102px] items-center justify-center rounded-full px-5 text-[10.5px] font-semibold tracking-[0.01em] text-white/72 transition-all duration-200 hover:bg-white/[0.10] hover:text-white xl:min-w-[114px]"
                                        >
                                            <span>
                                                {
                                                    item.label
                                                }
                                            </span>

                                            <span className="absolute bottom-[5px] left-1/2 h-[2px] w-0 -translate-x-1/2 rounded-full bg-[#34D399] transition-all duration-200 group-hover:w-[16px]" />
                                        </Link>
                                    </motion.div>
                                ),
                            )}
                        </motion.div>

                    </nav>

                    {/* =================================================
                        RIGHT ACTIONS
                    ================================================= */}

                    <motion.div
                        className="hidden items-center justify-self-end gap-3 lg:flex"
                        initial={
                            reduceMotion
                                ? false
                                : {
                                    opacity: 0,
                                    x: 24,
                                }
                        }
                        animate={{
                            opacity: 1,
                            x: 0,
                        }}
                        transition={{
                            delay: 0.2,
                            duration: 0.7,
                        }}
                    >

                        {signedIn ? (
                            <Link
                                href="/dashboard"
                                className="group inline-flex h-[43px] items-center gap-2.5 rounded-full border border-[#34D399]/34 bg-[#0A2B1E] px-5 text-[10.5px] font-semibold text-[#C7F9E2] transition hover:border-[#34D399]/65 hover:bg-[#0F3827]"
                            >
                                Open Dashboard

                                <ArrowRight className="size-4 transition-transform duration-200 group-hover:translate-x-1" />
                            </Link>
                        ) : (
                            <>
                                <Link
                                    href="/login"
                                    className="group relative flex h-[43px] items-center rounded-full px-5 text-[10.5px] font-semibold text-white/76 transition hover:text-white"
                                >
                                    Login

                                    <span className="absolute bottom-[6px] left-1/2 h-[2px] w-0 -translate-x-1/2 rounded-full bg-[#34D399] transition-all duration-200 group-hover:w-[16px]" />
                                </Link>

                                <Link
                                    href="/signup"
                                    className="group inline-flex h-[43px] items-center gap-2.5 rounded-full border border-[#34D399]/38 bg-[#0B2D20] px-5 text-[10.5px] font-semibold text-[#CBFCE6] transition hover:border-[#34D399]/68 hover:bg-[#103B29]"
                                >
                                    Get Started

                                    <ArrowRight className="size-4 transition-transform duration-200 group-hover:translate-x-1" />
                                </Link>
                            </>
                        )}

                    </motion.div>

                    {/* =================================================
                        MOBILE MENU
                    ================================================= */}

                    <div className="col-start-3 ml-auto lg:hidden">

                        <motion.button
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
                            whileTap={
                                reduceMotion
                                    ? undefined
                                    : {
                                        scale: 0.92,
                                    }
                            }
                            className="flex size-10 items-center justify-center rounded-[10px] border border-white/12 bg-[#07130F] text-white/90"
                        >
                            {mobileOpen ? (
                                <X className="size-4" />
                            ) : (
                                <Menu className="size-4" />
                            )}
                        </motion.button>

                    </div>

                </div>

                {/* =================================================
                    MOBILE NAV
                ================================================= */}

                {mobileOpen ? (
                    <motion.div
                        initial={{
                            opacity: 0,
                            y: -10,
                            scale: 0.98,
                        }}
                        animate={{
                            opacity: 1,
                            y: 0,
                            scale: 1,
                        }}
                        className="mx-4 rounded-[14px] border border-white/10 bg-[#07130F] p-3 shadow-xl lg:hidden"
                    >

                        <div className="space-y-1">

                            {navigation.map(
                                (
                                    item,
                                ) => (
                                    <Link
                                        key={
                                            item.label
                                        }
                                        href={
                                            item.href
                                        }
                                        onClick={() =>
                                            setMobileOpen(
                                                false,
                                            )
                                        }
                                        className="flex h-11 items-center rounded-[9px] px-3 text-[11px] font-semibold text-white/72 transition hover:bg-white/[0.07] hover:text-white"
                                    >
                                        {
                                            item.label
                                        }
                                    </Link>
                                ),
                            )}

                        </div>

                        <div className="mt-3 border-t border-white/10 pt-3">

                            <Link
                                href={
                                    signedIn
                                        ? "/dashboard"
                                        : "/login"
                                }
                                className="flex h-11 items-center justify-center rounded-[9px] bg-[#007A58] text-[11px] font-semibold text-white"
                            >
                                {signedIn
                                    ? "Open Dashboard"
                                    : "Login to SmartGuard"}
                            </Link>

                        </div>

                    </motion.div>
                ) : null}

            </motion.header>

            {/* =================================================
                HERO
            ================================================= */}

            <section className="relative z-20 mx-auto flex min-h-[calc(100vh-84px)] w-full max-w-[1600px] flex-col px-5 sm:px-8 lg:px-12">

                <div className="flex flex-1 items-start justify-center pt-[8vh] text-center sm:pt-[8.5vh] lg:pt-[8vh]">

                    <div className="flex w-full max-w-[900px] flex-col items-center">

                        {/* =================================================
                            PLATFORM BADGE
                        ================================================= */}

                        <motion.div
                            initial={
                                reduceMotion
                                    ? false
                                    : {
                                        opacity: 0,
                                        y: 16,
                                        scale: 0.94,
                                    }
                            }
                            animate={{
                                opacity: 1,
                                y: 0,
                                scale: 1,
                            }}
                            transition={{
                                delay: 0.42,
                                duration: 0.65,
                                ease: [
                                    0.22,
                                    1,
                                    0.36,
                                    1,
                                ],
                            }}
                            className="inline-flex min-h-[34px] items-center gap-2.5 rounded-full border border-[#34D399]/20 bg-[#06140F] px-4"
                        >

                            <span className="relative flex size-[9px] items-center justify-center">

                                <motion.span
                                    className="absolute size-[18px] rounded-full border border-[#34D399]/30"
                                    animate={
                                        reduceMotion
                                            ? undefined
                                            : {
                                                scale: [
                                                    0.7,
                                                    1.7,
                                                ],
                                                opacity: [
                                                    0.65,
                                                    0,
                                                ],
                                            }
                                    }
                                    transition={{
                                        duration: 2.4,
                                        repeat:
                                            Infinity,
                                        ease:
                                            "easeOut",
                                    }}
                                />

                                <motion.span
                                    className="absolute size-[13px] rounded-full bg-[#34D399]/14 blur-[4px]"
                                    animate={
                                        reduceMotion
                                            ? undefined
                                            : {
                                                opacity: [
                                                    0.3,
                                                    0.8,
                                                    0.3,
                                                ],
                                                scale: [
                                                    0.8,
                                                    1.25,
                                                    0.8,
                                                ],
                                            }
                                    }
                                    transition={{
                                        duration: 2.2,
                                        repeat:
                                            Infinity,
                                    }}
                                />

                                <span className="relative inline-flex size-[7px] rounded-full bg-[#34D399] shadow-[0_0_10px_rgba(52,211,153,0.75)]" />

                            </span>

                            <span className="text-[9.5px] font-semibold uppercase tracking-[0.14em] text-white/78">
                                Smart Electrical Protection Platform
                            </span>

                        </motion.div>

                        {/* =================================================
                            HEADLINE
                        ================================================= */}

                        <motion.h1
                            className="mt-6 text-[46px] font-semibold leading-[0.96] tracking-[-0.055em] text-white drop-shadow-[0_4px_18px_rgba(0,0,0,0.32)] sm:text-[64px] lg:text-[78px]"
                            initial={
                                reduceMotion
                                    ? false
                                    : {
                                        opacity: 0,
                                        y: 30,
                                    }
                            }
                            animate={{
                                opacity: 1,
                                y: 0,
                            }}
                            transition={{
                                delay: 0.52,
                                duration: 0.85,
                                ease: [
                                    0.22,
                                    1,
                                    0.36,
                                    1,
                                ],
                            }}
                        >
                            <motion.span
                                className="inline-block"
                                initial={
                                    reduceMotion
                                        ? false
                                        : {
                                            opacity: 0,
                                            y: 22,
                                        }
                                }
                                animate={{
                                    opacity: 1,
                                    y: 0,
                                }}
                                transition={{
                                    delay: 0.52,
                                    duration: 0.75,
                                }}
                            >
                                Power intelligence,
                            </motion.span>

                            <br />

                            <motion.span
                                className="inline-block text-[#4ADEA8]"
                                initial={
                                    reduceMotion
                                        ? false
                                        : {
                                            opacity: 0,
                                            y: 24,
                                        }
                                }
                                animate={{
                                    opacity: 1,
                                    y: 0,
                                }}
                                transition={{
                                    delay: 0.68,
                                    duration: 0.78,
                                }}
                            >
                                built around safety.
                            </motion.span>

                        </motion.h1>

                        {/* =================================================
                            DESCRIPTION
                        ================================================= */}

                        <motion.p
                            className="mt-5 max-w-[700px] text-[12.5px] font-medium leading-[1.85] text-white/72 drop-shadow-[0_2px_12px_rgba(0,0,0,0.45)] sm:text-[13.5px]"
                            initial={
                                reduceMotion
                                    ? false
                                    : {
                                        opacity: 0,
                                        y: 18,
                                    }
                            }
                            animate={{
                                opacity: 1,
                                y: 0,
                            }}
                            transition={{
                                delay: 0.85,
                                duration: 0.7,
                            }}
                        >
                            SmartGuard brings realtime electrical monitoring,
                            device condition, safety events, energy insight and
                            controlled remote operation into one secure platform.
                        </motion.p>

                        {/* =================================================
                            ACTION BUTTONS
                        ================================================= */}

                        <motion.div
                            className="mt-8 flex flex-col items-center gap-4 sm:flex-row"
                            initial={
                                reduceMotion
                                    ? false
                                    : {
                                        opacity: 0,
                                        y: 20,
                                    }
                            }
                            animate={{
                                opacity: 1,
                                y: 0,
                            }}
                            transition={{
                                delay: 1,
                                duration: 0.65,
                            }}
                        >

                            <motion.div
                                animate={
                                    reduceMotion
                                        ? undefined
                                        : {
                                            y: [
                                                0,
                                                -3,
                                                0,
                                            ],
                                        }
                                }
                                transition={{
                                    duration: 3.5,
                                    repeat:
                                        Infinity,
                                    ease:
                                        "easeInOut",
                                }}
                            >
                                <Link
                                    href={
                                        signedIn
                                            ? "/dashboard"
                                            : "/login"
                                    }
                                    className="group inline-flex h-[54px] min-w-[210px] items-center justify-center gap-3 rounded-full bg-[#10B981] px-8 text-[11px] font-bold tracking-[0.015em] text-[#03110B] shadow-[0_15px_42px_rgba(16,185,129,0.24)] transition-all duration-200 hover:-translate-y-[2px] hover:bg-[#34D399] hover:shadow-[0_18px_48px_rgba(16,185,129,0.30)]"
                                >
                                    {signedIn
                                        ? "Open Dashboard"
                                        : "Open SmartGuard"}

                                    <ArrowRight className="size-[17px] transition-transform duration-200 group-hover:translate-x-1" />
                                </Link>
                            </motion.div>

                            <Link
                                href="#features"
                                className="group inline-flex h-[54px] min-w-[210px] items-center justify-center gap-3 rounded-full border border-white/16 bg-[#07130F] px-8 text-[11px] font-semibold text-white/84 transition-all duration-200 hover:-translate-y-[2px] hover:border-white/30 hover:bg-[#0B1C16] hover:text-white"
                            >
                                Explore Platform

                                <ChevronRight className="size-[17px] transition-transform duration-200 group-hover:translate-x-1" />
                            </Link>

                        </motion.div>

                        {/* =================================================
                            TRUST POINTS
                        ================================================= */}

                        <div className="mt-7 flex flex-wrap items-center justify-center gap-x-8 gap-y-3">

                            <TrustPoint
                                index={0}
                                reduceMotion={
                                    Boolean(
                                        reduceMotion,
                                    )
                                }
                                text="Realtime telemetry"
                            />

                            <TrustPoint
                                index={1}
                                reduceMotion={
                                    Boolean(
                                        reduceMotion,
                                    )
                                }
                                text="Hardware-first safety"
                            />

                            <TrustPoint
                                index={2}
                                reduceMotion={
                                    Boolean(
                                        reduceMotion,
                                    )
                                }
                                text="Auditable commands"
                            />

                        </div>

                    </div>

                </div>

                {/* =================================================
                    ANIMATED BOTTOM SYSTEM STRIP
                ================================================= */}

                <motion.div
                    id="features"
                    className="mx-auto mb-5 w-full max-w-[1020px]"
                    initial={
                        reduceMotion
                            ? false
                            : {
                                opacity: 0,
                                y: 28,
                            }
                    }
                    animate={{
                        opacity: 1,
                        y: 0,
                    }}
                    transition={{
                        delay: 1.18,
                        duration: 0.8,
                        ease: [
                            0.22,
                            1,
                            0.36,
                            1,
                        ],
                    }}
                >

                    <div className="overflow-hidden rounded-[13px] border border-white/[0.08] bg-[#06130F]/90 shadow-[0_12px_36px_rgba(0,0,0,0.20)]">

                        <div className="grid grid-cols-2 lg:grid-cols-4">

                            {capabilities.map(
                                (
                                    capability,
                                    index,
                                ) => (
                                    <CompactCapability
                                        key={
                                            capability.number
                                        }
                                        icon={
                                            capability.icon
                                        }
                                        number={
                                            capability.number
                                        }
                                        title={
                                            capability.title
                                        }
                                        description={
                                            capability.description
                                        }
                                        index={
                                            index
                                        }
                                        reduceMotion={
                                            Boolean(
                                                reduceMotion,
                                            )
                                        }
                                    />
                                ),
                            )}

                        </div>

                    </div>

                </motion.div>

            </section>

            {/* =================================================
                FUTURE SECTION ANCHORS
            ================================================= */}

            <div
                id="safety"
                className="absolute bottom-0"
            />

            <div
                id="monitoring"
                className="absolute bottom-0"
            />

            <div
                id="about"
                className="absolute bottom-0"
            />

        </main>
    );
}

/* ============================================================
   COMPACT CAPABILITY
============================================================ */

function CompactCapability({
    icon,
    number,
    title,
    description,
    index,
    reduceMotion,
}: {
    icon:
    ReactNode;

    number:
    string;

    title:
    string;

    description:
    string;

    index:
    number;

    reduceMotion:
    boolean;
}) {
    return (
        <motion.div
            initial={
                reduceMotion
                    ? false
                    : {
                        opacity: 0,
                        y: 14,
                    }
            }
            animate={{
                opacity: 1,
                y: 0,
            }}
            transition={{
                delay:
                    1.28 +
                    index *
                    0.08,
                duration: 0.55,
            }}
            whileHover={
                reduceMotion
                    ? undefined
                    : {
                        y: -3,
                    }
            }
            className="group flex min-h-[78px] items-center gap-3 border-b border-white/[0.07] px-4 py-3 transition-colors duration-200 hover:bg-white/[0.04] lg:border-b-0 lg:border-r lg:last:border-r-0"
        >

            <motion.div
                className="flex size-[34px] shrink-0 items-center justify-center rounded-[8px] border border-[#34D399]/16 bg-[#09241A] text-[#4ADEA8]"
                whileHover={
                    reduceMotion
                        ? undefined
                        : {
                            scale: 1.1,
                            rotate: -3,
                        }
                }
                transition={{
                    type: "spring",
                    stiffness: 300,
                    damping: 18,
                }}
            >
                {icon}
            </motion.div>

            <div className="min-w-0 flex-1">

                <div className="flex items-center justify-between gap-2">

                    <h3 className="truncate text-[9.5px] font-semibold text-white/92">
                        {title}
                    </h3>

                    <span className="font-mono text-[7px] text-white/24">
                        {number}
                    </span>

                </div>

                <p className="mt-1 text-[8px] font-medium text-white/43">
                    {description}
                </p>

            </div>

        </motion.div>
    );
}

/* ============================================================
   TRUST POINT
============================================================ */

function TrustPoint({
    text,
    index,
    reduceMotion,
}: {
    text:
    string;

    index:
    number;

    reduceMotion:
    boolean;
}) {
    return (
        <motion.span
            initial={
                reduceMotion
                    ? false
                    : {
                        opacity: 0,
                        y: 8,
                    }
            }
            animate={{
                opacity: 1,
                y: 0,
            }}
            transition={{
                delay:
                    1.1 +
                    index *
                    0.1,
                duration: 0.5,
            }}
            className="inline-flex items-center gap-2 text-[9.5px] font-medium text-white/60"
        >

            <motion.span
                animate={
                    reduceMotion
                        ? undefined
                        : {
                            scale: [
                                1,
                                1.12,
                                1,
                            ],
                        }
                }
                transition={{
                    delay:
                        1.5 +
                        index *
                        0.4,
                    duration: 2.8,
                    repeat:
                        Infinity,
                    ease:
                        "easeInOut",
                }}
            >
                <CheckCircle2 className="size-[13px] text-[#4ADEA8]" />
            </motion.span>

            {text}

        </motion.span>
    );
}
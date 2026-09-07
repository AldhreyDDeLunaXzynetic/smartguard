"use client";

import type { ReactNode } from "react";

import Link from "next/link";

import {
    Activity,
    ArrowRight,
    BarChart3,
    CheckCircle2,
    ChevronRight,
    History,
    ShieldCheck,
} from "lucide-react";

import {
    motion,
    useReducedMotion,
} from "motion/react";

import LandingNavigation from "@/components/landing/landing-navigation";

import FeaturesSection from "@/components/landing/sections/features-section";
import SafetySection from "@/components/landing/sections/safety-section";
import MonitoringSection from "@/components/landing/sections/monitoring-section";
import HowItWorksSection from "@/components/landing/sections/how-it-works-section";
import AboutSection from "@/components/landing/sections/about-section";
import DevelopersSection from "@/components/landing/sections/developers-section";
import FinalCtaSection from "@/components/landing/sections/final-cta-section";

type SmartGuardLandingProps = {
    signedIn: boolean;
};

const capabilities = [
    {
        number: "01",
        title: "Live Monitoring",
        description: "Realtime telemetry",
        icon: <Activity className="size-[15px]" />,
    },
    {
        number: "02",
        title: "Safety Protection",
        description: "Local hardware control",
        icon: <ShieldCheck className="size-[15px]" />,
    },
    {
        number: "03",
        title: "Energy Insight",
        description: "Usage and history",
        icon: <BarChart3 className="size-[15px]" />,
    },
    {
        number: "04",
        title: "Auditable Control",
        description: "Tracked requests",
        icon: <History className="size-[15px]" />,
    },
];

export default function SmartGuardLanding({
    signedIn,
}: SmartGuardLandingProps) {
    const reduceMotion = useReducedMotion();

    return (
        <main className="relative min-h-screen overflow-x-hidden bg-[#06100C] text-white">

            {/* =================================================
                FIXED / FLOATING LANDING NAVIGATION
            ================================================= */}

            <LandingNavigation
                signedIn={signedIn}
            />

            {/* =================================================
                HERO
            ================================================= */}

            <section
                id="home"
                className="relative min-h-screen overflow-hidden"
            >

                {/* =================================================
                    ANIMATED HERO BACKGROUND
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
                        repeat: Infinity,
                        ease: "easeInOut",
                    }}
                />

                {/* =================================================
                    HERO DARK OVERLAYS
                ================================================= */}

                <div className="absolute inset-0 bg-[#020A07]/48" />

                <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(2,8,6,0.46)_0%,rgba(2,8,6,0.24)_38%,rgba(2,8,6,0.36)_67%,rgba(2,8,6,0.88)_100%)]" />

                <div className="absolute inset-0 bg-[linear-gradient(90deg,rgba(2,8,6,0.38)_0%,rgba(2,8,6,0.14)_42%,rgba(2,8,6,0.14)_65%,rgba(2,8,6,0.32)_100%)]" />

                {/* =================================================
                    ANIMATED ATMOSPHERE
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
                        repeat: Infinity,
                        ease: "easeInOut",
                    }}
                />

                <div className="absolute left-0 right-0 top-0 h-px bg-white/10" />

                {/* =================================================
                    HERO CONTENT
                ================================================= */}

                <div className="relative z-20 mx-auto flex min-h-screen w-full max-w-[1600px] flex-col px-5 pt-[84px] sm:px-8 lg:px-12">

                    {/* =================================================
                        CENTER HERO AREA
                    ================================================= */}

                    <div className="flex flex-1 items-start justify-center pt-[7vh] text-center sm:pt-[8vh] lg:pt-[7vh]">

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
                                            repeat: Infinity,
                                            ease: "easeOut",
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
                                            repeat: Infinity,
                                        }}
                                    />

                                    <span className="relative inline-flex size-[7px] rounded-full bg-[#34D399] shadow-[0_0_10px_rgba(52,211,153,0.75)]" />

                                </span>

                                <span className="text-[9.5px] font-semibold uppercase tracking-[0.14em] text-white/78">
                                    Smart Electrical Protection Platform
                                </span>

                            </motion.div>

                            {/* =================================================
                                HERO HEADLINE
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
                                HERO DESCRIPTION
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
                                device condition, safety events, energy insight
                                and controlled remote operation into one secure
                                platform.
                            </motion.p>

                            {/* =================================================
                                HERO BUTTONS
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

                                {/* PRIMARY */}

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
                                        repeat: Infinity,
                                        ease: "easeInOut",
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

                                {/* SECONDARY */}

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
                                    reduceMotion={Boolean(
                                        reduceMotion,
                                    )}
                                    text="Realtime telemetry"
                                />

                                <TrustPoint
                                    index={1}
                                    reduceMotion={Boolean(
                                        reduceMotion,
                                    )}
                                    text="Hardware-first safety"
                                />

                                <TrustPoint
                                    index={2}
                                    reduceMotion={Boolean(
                                        reduceMotion,
                                    )}
                                    text="Auditable commands"
                                />

                            </div>

                        </div>

                    </div>

                    {/* =================================================
                        HERO CAPABILITY STRIP
                    ================================================= */}

                    <motion.div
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
                                            reduceMotion={Boolean(
                                                reduceMotion,
                                            )}
                                        />
                                    ),
                                )}

                            </div>

                        </div>

                    </motion.div>

                </div>

            </section>

            {/* =================================================
                FEATURES
            ================================================= */}

            <FeaturesSection />

            {/* =================================================
                SAFETY
            ================================================= */}

            <SafetySection />

            {/* =================================================
                MONITORING
            ================================================= */}

            <MonitoringSection
                signedIn={signedIn}
            />

            {/* =================================================
                HOW SMARTGUARD WORKS
            ================================================= */}

            <HowItWorksSection />

            {/* =================================================
                ABOUT
            ================================================= */}

            <AboutSection />

            {/* =================================================
                DEVELOPERS
            ================================================= */}

            <DevelopersSection />

            {/* =================================================
                FOOTER
            ================================================= */}

            <FinalCtaSection
                signedIn={signedIn}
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
    icon: ReactNode;
    number: string;
    title: string;
    description: string;
    index: number;
    reduceMotion: boolean;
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
            {/* ICON */}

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

            {/* CONTENT */}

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
    text: string;
    index: number;
    reduceMotion: boolean;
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
                    repeat: Infinity,
                    ease: "easeInOut",
                }}
            >
                <CheckCircle2 className="size-[13px] text-[#4ADEA8]" />
            </motion.span>

            {text}

        </motion.span>
    );
}
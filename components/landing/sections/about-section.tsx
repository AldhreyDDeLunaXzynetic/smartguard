"use client";

import type {
    ReactNode,
} from "react";

import {
    ArrowRight,
    CheckCircle2,
    CircuitBoard,
    Cpu,
    Database,
    Globe2,
    LockKeyhole,
    Mail,
    Radio,
    Server,
    ShieldCheck,
    Wifi,
    Zap,
} from "lucide-react";

import {
    motion,
    useReducedMotion,
} from "motion/react";

const hardwareItems = [
    {
        title: "ATmega Controller",
        description:
            "Processes local sensor information and maintains SmartGuard's safety and relay-control logic.",
        icon: (
            <Cpu className="size-[17px]" />
        ),
    },
    {
        title: "ESP-01 Connectivity",
        description:
            "Provides the network communication layer between the physical SmartGuard device and the web platform.",
        icon: (
            <Wifi className="size-[17px]" />
        ),
    },
    {
        title: "Relay & Protection",
        description:
            "Handles physical switching while local hardware logic determines whether an operation is allowed.",
        icon: (
            <Zap className="size-[17px]" />
        ),
    },
    {
        title: "Electrical Sensing",
        description:
            "Collects the electrical measurements used for monitoring, analysis and protection decisions.",
        icon: (
            <CircuitBoard className="size-[17px]" />
        ),
    },
];

const softwareItems = [
    {
        title: "SmartGuard Web",
        description:
            "Provides the responsive interface for monitoring, devices, alerts, history and remote requests.",
        icon: (
            <Globe2 className="size-[17px]" />
        ),
    },
    {
        title: "Supabase",
        description:
            "Supports authentication, database services, realtime updates and controlled data access.",
        icon: (
            <Database className="size-[17px]" />
        ),
    },
    {
        title: "Secure Device API",
        description:
            "Authenticates SmartGuard devices and handles telemetry, commands and hardware acknowledgements.",
        icon: (
            <Server className="size-[17px]" />
        ),
    },
    {
        title: "Resend",
        description:
            "Provides the email infrastructure used by SmartGuard for account and authentication-related messages.",
        icon: (
            <Mail className="size-[17px]" />
        ),
    },
];

export default function AboutSection() {
    const reduceMotion =
        useReducedMotion();

    return (
        <section
            id="about"
            className="relative overflow-hidden bg-[#F3F6F4] px-5 py-24 text-[#17211D] sm:px-8 lg:px-12 lg:py-32"
        >
            {/* =================================================
                BACKGROUND GEOMETRY
            ================================================= */}

            <div className="pointer-events-none absolute inset-0">

                <div className="absolute left-1/2 top-0 h-px w-[74%] -translate-x-1/2 bg-gradient-to-r from-transparent via-[#0F4D3B]/15 to-transparent" />

                <div className="absolute -left-[190px] top-[20%] size-[450px] rounded-full border border-[#0F4D3B]/[0.04]" />

                <div className="absolute -right-[170px] bottom-[8%] size-[430px] rounded-full border border-[#0F4D3B]/[0.04]" />

                <div className="absolute left-[12%] top-[25%] size-[340px] rounded-full bg-[#10B981]/[0.035] blur-[120px]" />

                <div className="absolute bottom-[10%] right-[8%] size-[360px] rounded-full bg-[#007A58]/[0.025] blur-[120px]" />

            </div>

            <div className="relative mx-auto w-full max-w-[1380px]">

                {/* =================================================
                    HEADER
                ================================================= */}

                <motion.div
                    initial={
                        reduceMotion
                            ? false
                            : {
                                opacity: 0,
                                y: 24,
                            }
                    }
                    whileInView={{
                        opacity: 1,
                        y: 0,
                    }}
                    viewport={{
                        once: true,
                        amount: 0.35,
                    }}
                    transition={{
                        duration: 0.72,
                        ease: [
                            0.22,
                            1,
                            0.36,
                            1,
                        ],
                    }}
                    className="grid gap-8 lg:grid-cols-[0.88fr_1.12fr] lg:items-end"
                >

                    <div>

                        <div className="inline-flex items-center gap-2">

                            <span className="h-px w-7 bg-[#007A58]" />

                            <span className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#007A58]">
                                About SmartGuard
                            </span>

                        </div>

                        <h2 className="mt-5 max-w-[680px] text-[34px] font-semibold leading-[1.02] tracking-[-0.045em] text-[#17211D] sm:text-[44px] lg:text-[52px]">

                            Hardware and software working as one protection platform.

                        </h2>

                    </div>

                    <div className="lg:justify-self-end">

                        <p className="max-w-[550px] text-[13px] leading-7 text-[#66736E] sm:text-[14px]">

                            SmartGuard was developed as an integrated electrical
                            monitoring and protection system. Its physical hardware
                            handles local control and protection, while the web
                            platform provides visibility, history, device management
                            and secure remote-request capability.

                        </p>

                    </div>

                </motion.div>

                {/* =================================================
                    CENTRAL STATEMENT
                ================================================= */}

                <motion.div
                    initial={
                        reduceMotion
                            ? false
                            : {
                                opacity: 0,
                                y: 24,
                            }
                    }
                    whileInView={{
                        opacity: 1,
                        y: 0,
                    }}
                    viewport={{
                        once: true,
                        amount: 0.25,
                    }}
                    transition={{
                        delay: 0.08,
                        duration: 0.72,
                    }}
                    className="relative mt-14 overflow-hidden rounded-[24px] border border-[#CDD8D3] bg-[#183B31] p-6 text-white shadow-[0_20px_60px_rgba(28,60,49,0.12)] sm:p-8 lg:p-10"
                >
                    {/* geometry */}

                    <div className="pointer-events-none absolute -right-24 -top-24 size-72 rounded-full border border-white/[0.05]" />

                    <div className="pointer-events-none absolute -right-12 -top-12 size-44 rounded-full border border-white/[0.05]" />

                    <div className="pointer-events-none absolute bottom-[-100px] left-[18%] size-64 rounded-full bg-[#10B981]/[0.06] blur-[80px]" />

                    <div className="relative grid gap-10 lg:grid-cols-[1fr_auto_1fr] lg:items-center">

                        {/* HARDWARE */}

                        <div>

                            <div className="flex items-center gap-3">

                                <div className="flex size-11 items-center justify-center rounded-[11px] border border-white/10 bg-white/[0.06] text-[#74E7B7]">

                                    <CircuitBoard className="size-5" />

                                </div>

                                <div>

                                    <p className="text-[9px] font-bold uppercase tracking-[0.16em] text-[#86F0C5]">
                                        Physical Layer
                                    </p>

                                    <h3 className="mt-1 text-[22px] font-semibold tracking-[-0.03em] text-white">
                                        Hardware
                                    </h3>

                                </div>

                            </div>

                            <p className="mt-5 max-w-[460px] text-[11px] leading-6 text-white/48">
                                SmartGuard hardware measures electrical conditions,
                                maintains local safety logic and controls the physical
                                relay independently from the browser.
                            </p>

                            <div className="mt-6 flex flex-wrap gap-2">

                                <TechnologyTag>
                                    ATmega
                                </TechnologyTag>

                                <TechnologyTag>
                                    ESP-01
                                </TechnologyTag>

                                <TechnologyTag>
                                    Sensors
                                </TechnologyTag>

                                <TechnologyTag>
                                    Relay
                                </TechnologyTag>

                            </div>

                        </div>

                        {/* PLUS */}

                        <div className="flex justify-center">

                            <motion.div
                                animate={
                                    reduceMotion
                                        ? undefined
                                        : {
                                            scale: [
                                                1,
                                                1.08,
                                                1,
                                            ],
                                        }
                                }
                                transition={{
                                    duration: 3,
                                    repeat:
                                        Infinity,
                                    ease:
                                        "easeInOut",
                                }}
                                className="flex size-12 items-center justify-center rounded-full border border-[#74E7B7]/20 bg-[#0D2C22] text-[20px] font-light text-[#74E7B7]"
                            >
                                +
                            </motion.div>

                        </div>

                        {/* SOFTWARE */}

                        <div>

                            <div className="flex items-center gap-3">

                                <div className="flex size-11 items-center justify-center rounded-[11px] border border-white/10 bg-white/[0.06] text-[#74E7B7]">

                                    <Globe2 className="size-5" />

                                </div>

                                <div>

                                    <p className="text-[9px] font-bold uppercase tracking-[0.16em] text-[#86F0C5]">
                                        Digital Layer
                                    </p>

                                    <h3 className="mt-1 text-[22px] font-semibold tracking-[-0.03em] text-white">
                                        Software
                                    </h3>

                                </div>

                            </div>

                            <p className="mt-5 max-w-[460px] text-[11px] leading-6 text-white/48">
                                The SmartGuard platform organizes device information,
                                telemetry, alerts, command history and account access
                                through a secure web interface.
                            </p>

                            <div className="mt-6 flex flex-wrap gap-2">

                                <TechnologyTag>
                                    Next.js
                                </TechnologyTag>

                                <TechnologyTag>
                                    Supabase
                                </TechnologyTag>

                                <TechnologyTag>
                                    Realtime
                                </TechnologyTag>

                                <TechnologyTag>
                                    Resend
                                </TechnologyTag>

                            </div>

                        </div>

                    </div>

                    {/* RESULT */}

                    <div className="relative mt-9 border-t border-white/[0.08] pt-7">

                        <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">

                            <div className="flex items-center gap-4">

                                <div className="flex size-11 shrink-0 items-center justify-center rounded-[11px] bg-[#10B981] text-[#062016]">

                                    <ShieldCheck className="size-5" />

                                </div>

                                <div>

                                    <p className="text-[10px] font-semibold text-white/50">
                                        Combined System
                                    </p>

                                    <p className="mt-1 text-[14px] font-semibold text-white">
                                        SmartGuard Intelligent Power Protection
                                    </p>

                                </div>

                            </div>

                            <div className="flex items-center gap-2 text-[9px] font-semibold text-[#86F0C5]">

                                Integrated architecture

                                <ArrowRight className="size-3.5" />

                            </div>

                        </div>

                    </div>

                </motion.div>

                {/* =================================================
                    HARDWARE + SOFTWARE DETAIL
                ================================================= */}

                <div className="mt-5 grid gap-5 xl:grid-cols-2">

                    {/* =================================================
                        HARDWARE PANEL
                    ================================================= */}

                    <TechnologyPanel
                        title="Hardware System"
                        eyebrow="Physical Protection"
                        description="The local SmartGuard device remains responsible for electrical sensing, validation, protection and relay behavior."
                        icon={
                            <CircuitBoard className="size-[19px]" />
                        }
                        items={
                            hardwareItems
                        }
                        delay={0}
                    />

                    {/* =================================================
                        SOFTWARE PANEL
                    ================================================= */}

                    <TechnologyPanel
                        title="Software Platform"
                        eyebrow="Web & Cloud"
                        description="The web platform provides the information and services required to securely interact with connected SmartGuard devices."
                        icon={
                            <Globe2 className="size-[19px]" />
                        }
                        items={
                            softwareItems
                        }
                        delay={0.1}
                    />

                </div>

                {/* =================================================
                    ARCHITECTURE FLOW
                ================================================= */}

                <motion.div
                    initial={
                        reduceMotion
                            ? false
                            : {
                                opacity: 0,
                                y: 22,
                            }
                    }
                    whileInView={{
                        opacity: 1,
                        y: 0,
                    }}
                    viewport={{
                        once: true,
                        amount: 0.22,
                    }}
                    transition={{
                        delay: 0.12,
                        duration: 0.7,
                    }}
                    className="mt-5 overflow-hidden rounded-[20px] border border-[#D6DFDB] bg-white"
                >
                    {/* HEADER */}

                    <div className="flex flex-col gap-3 border-b border-[#E0E7E4] px-5 py-4 sm:flex-row sm:items-center sm:justify-between">

                        <div>

                            <p className="text-[9px] font-bold uppercase tracking-[0.15em] text-[#007A58]">
                                SmartGuard Architecture
                            </p>

                            <p className="mt-1 text-[10px] text-[#7B8882]">
                                From physical measurement to secure user visibility
                            </p>

                        </div>

                        <div className="flex items-center gap-2">

                            <span className="relative flex size-2">

                                <motion.span
                                    className="absolute inline-flex size-full rounded-full bg-[#10B981]"
                                    animate={
                                        reduceMotion
                                            ? undefined
                                            : {
                                                scale: [
                                                    1,
                                                    1.9,
                                                ],
                                                opacity: [
                                                    0.5,
                                                    0,
                                                ],
                                            }
                                    }
                                    transition={{
                                        duration: 2.2,
                                        repeat:
                                            Infinity,
                                        ease:
                                            "easeOut",
                                    }}
                                />

                                <span className="relative inline-flex size-2 rounded-full bg-[#10B981]" />

                            </span>

                            <span className="text-[8px] font-semibold uppercase tracking-[0.12em] text-[#76837E]">
                                End-to-End System
                            </span>

                        </div>

                    </div>

                    {/* FLOW */}

                    <div className="grid gap-px bg-[#DEE6E2] sm:grid-cols-2 lg:grid-cols-7">

                        <ArchitectureItem
                            number="01"
                            icon={
                                <Zap className="size-[16px]" />
                            }
                            title="Electrical"
                            subtitle="Load & sensing"
                        />

                        <ArchitectureItem
                            number="02"
                            icon={
                                <Cpu className="size-[16px]" />
                            }
                            title="ATmega"
                            subtitle="Local controller"
                            active
                        />

                        <ArchitectureItem
                            number="03"
                            icon={
                                <Radio className="size-[16px]" />
                            }
                            title="ESP-01"
                            subtitle="Connectivity"
                        />

                        <ArchitectureItem
                            number="04"
                            icon={
                                <LockKeyhole className="size-[16px]" />
                            }
                            title="Secure API"
                            subtitle="Device exchange"
                        />

                        <ArchitectureItem
                            number="05"
                            icon={
                                <Database className="size-[16px]" />
                            }
                            title="Supabase"
                            subtitle="Data services"
                        />

                        <ArchitectureItem
                            number="06"
                            icon={
                                <Globe2 className="size-[16px]" />
                            }
                            title="Web App"
                            subtitle="User workspace"
                        />

                        <ArchitectureItem
                            number="07"
                            icon={
                                <ShieldCheck className="size-[16px]" />
                            }
                            title="Verified"
                            subtitle="Hardware result"
                            active
                        />

                    </div>

                </motion.div>

                {/* =================================================
                    DESIGN PRINCIPLES
                ================================================= */}

                <div className="mt-5 grid gap-4 md:grid-cols-3">

                    <Principle
                        number="01"
                        title="Hardware-first"
                        description="Protection authority remains with the physical SmartGuard controller."
                    />

                    <Principle
                        number="02"
                        title="Connected visibility"
                        description="Users can monitor electrical and device information through one web platform."
                    />

                    <Principle
                        number="03"
                        title="Secure integration"
                        description="Authentication and controlled device communication connect the hardware and software layers."
                    />

                </div>

                {/* =================================================
                    DEVELOPERS TRANSITION
                ================================================= */}

                <motion.div
                    initial={
                        reduceMotion
                            ? false
                            : {
                                opacity: 0,
                                y: 18,
                            }
                    }
                    whileInView={{
                        opacity: 1,
                        y: 0,
                    }}
                    viewport={{
                        once: true,
                    }}
                    transition={{
                        delay: 0.15,
                        duration: 0.7,
                    }}
                    className="mt-12 flex flex-col gap-6 border-t border-[#D7E0DC] pt-8 sm:flex-row sm:items-center sm:justify-between"
                >
                    <div>

                        <p className="text-[9px] font-bold uppercase tracking-[0.15em] text-[#007A58]">
                            Built By
                        </p>

                        <p className="mt-2 text-[17px] font-semibold tracking-[-0.025em] text-[#26342F]">
                            The SmartGuard Development Team
                        </p>

                        <p className="mt-2 max-w-[610px] text-[10px] leading-5 text-[#7A8782]">
                            SmartGuard combines web development, electrical
                            engineering, hardware design, fabrication,
                            documentation and quality assurance.
                        </p>

                    </div>

                    <a
                        href="#developers"
                        className="group inline-flex h-[46px] shrink-0 items-center justify-center gap-2.5 rounded-full border border-[#C8D3CE] bg-white px-6 text-[10px] font-semibold text-[#46544F] transition hover:border-[#9DB3AA] hover:text-[#007A58]"
                    >
                        Meet the Developers

                        <ArrowRight className="size-[14px] transition-transform duration-200 group-hover:translate-x-1" />
                    </a>

                </motion.div>

            </div>

        </section>
    );
}

/* ============================================================
   TECHNOLOGY PANEL
============================================================ */

function TechnologyPanel({
    title,
    eyebrow,
    description,
    icon,
    items,
    delay,
}: {
    title:
    string;

    eyebrow:
    string;

    description:
    string;

    icon:
    ReactNode;

    items:
    {
        title: string;
        description: string;
        icon: ReactNode;
    }[];

    delay:
    number;
}) {
    const reduceMotion =
        useReducedMotion();

    return (
        <motion.article
            initial={
                reduceMotion
                    ? false
                    : {
                        opacity: 0,
                        y: 24,
                    }
            }
            whileInView={{
                opacity: 1,
                y: 0,
            }}
            viewport={{
                once: true,
                amount: 0.2,
            }}
            transition={{
                delay,
                duration: 0.7,
                ease: [
                    0.22,
                    1,
                    0.36,
                    1,
                ],
            }}
            className="rounded-[22px] border border-[#D6DFDB] bg-white p-5 sm:p-6"
        >
            <div className="flex items-start justify-between gap-4">

                <div className="flex items-center gap-3">

                    <div className="flex size-11 shrink-0 items-center justify-center rounded-[11px] border border-[#CDE0D8] bg-[#E9F6F1] text-[#007A58]">

                        {icon}

                    </div>

                    <div>

                        <p className="text-[8px] font-bold uppercase tracking-[0.14em] text-[#007A58]">
                            {eyebrow}
                        </p>

                        <h3 className="mt-1 text-[18px] font-semibold tracking-[-0.025em] text-[#26342F]">
                            {title}
                        </h3>

                    </div>

                </div>

            </div>

            <p className="mt-5 max-w-[560px] text-[11px] leading-6 text-[#74817C]">
                {description}
            </p>

            <div className="mt-6 grid gap-3 sm:grid-cols-2">

                {items.map(
                    (
                        item,
                    ) => (
                        <div
                            key={
                                item.title
                            }
                            className="group rounded-[14px] border border-[#E0E7E4] bg-[#F8FAF9] p-4 transition hover:border-[#BFD3CA] hover:bg-[#F5F9F7]"
                        >
                            <div className="flex size-9 items-center justify-center rounded-[9px] bg-[#E8F5F0] text-[#007A58]">

                                {
                                    item.icon
                                }

                            </div>

                            <p className="mt-4 text-[10px] font-semibold text-[#34423D]">
                                {
                                    item.title
                                }
                            </p>

                            <p className="mt-2 text-[8.5px] leading-4 text-[#87938E]">
                                {
                                    item.description
                                }
                            </p>

                        </div>
                    ),
                )}

            </div>

        </motion.article>
    );
}

/* ============================================================
   TECHNOLOGY TAG
============================================================ */

function TechnologyTag({
    children,
}: {
    children:
    ReactNode;
}) {
    return (
        <span className="rounded-full border border-white/[0.09] bg-white/[0.055] px-3 py-1.5 text-[8px] font-semibold text-white/52">
            {children}
        </span>
    );
}

/* ============================================================
   ARCHITECTURE ITEM
============================================================ */

function ArchitectureItem({
    number,
    icon,
    title,
    subtitle,
    active = false,
}: {
    number:
    string;

    icon:
    ReactNode;

    title:
    string;

    subtitle:
    string;

    active?:
    boolean;
}) {
    const reduceMotion =
        useReducedMotion();

    return (
        <motion.div
            whileHover={
                reduceMotion
                    ? undefined
                    : {
                        y: -3,
                    }
            }
            transition={{
                type: "spring",
                stiffness: 280,
                damping: 20,
            }}
            className={[
                "relative bg-white px-4 py-5",
                active
                    ? "bg-[#EFF8F4]"
                    : "",
            ].join(" ")}
        >
            <div className="flex items-start justify-between">

                <div
                    className={[
                        "flex size-9 items-center justify-center rounded-[9px]",
                        active
                            ? "bg-[#DFF4EB] text-[#007A58]"
                            : "bg-[#F0F4F2] text-[#76837D]",
                    ].join(" ")}
                >
                    {icon}
                </div>

                <span className="font-mono text-[7px] text-[#ADB6B2]">
                    {number}
                </span>

            </div>

            <p className="mt-4 text-[9px] font-semibold text-[#394741]">
                {title}
            </p>

            <p className="mt-1 text-[7.5px] text-[#909B96]">
                {subtitle}
            </p>

        </motion.div>
    );
}

/* ============================================================
   PRINCIPLE
============================================================ */

function Principle({
    number,
    title,
    description,
}: {
    number:
    string;

    title:
    string;

    description:
    string;
}) {
    const reduceMotion =
        useReducedMotion();

    return (
        <motion.div
            whileHover={
                reduceMotion
                    ? undefined
                    : {
                        y: -4,
                    }
            }
            transition={{
                type: "spring",
                stiffness: 280,
                damping: 20,
            }}
            className="rounded-[17px] border border-[#D9E1DE] bg-white p-5"
        >
            <div className="flex items-center justify-between">

                <CheckCircle2 className="size-[15px] text-[#10B981]" />

                <span className="font-mono text-[7px] text-[#A5B0AB]">
                    {number}
                </span>

            </div>

            <h3 className="mt-5 text-[13px] font-semibold text-[#31403A]">
                {title}
            </h3>

            <p className="mt-2 text-[9px] leading-5 text-[#7F8B86]">
                {description}
            </p>

        </motion.div>
    );
}
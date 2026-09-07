"use client";

import type {
    ReactNode,
} from "react";

import {
    Activity,
    ArrowRight,
    CheckCircle2,
    Cpu,
    LockKeyhole,
    Monitor,
    PlugZap,
    ShieldCheck,
    Wifi,
    Zap,
} from "lucide-react";

import {
    motion,
    useReducedMotion,
} from "motion/react";

const protectionPrinciples = [
    {
        number: "01",
        title: "Local Protection",
        description:
            "Critical protection remains with the local controller. Safety does not depend on an internet connection or the web application.",
        icon: (
            <ShieldCheck className="size-[18px]" />
        ),
    },
    {
        number: "02",
        title: "Hardware Validation",
        description:
            "Remote actions are treated as requests. The SmartGuard hardware validates whether an operation can safely be performed.",
        icon: (
            <Cpu className="size-[18px]" />
        ),
    },
    {
        number: "03",
        title: "Auditable Commands",
        description:
            "Remote requests remain traceable from the user request through device delivery and the final hardware acknowledgement.",
        icon: (
            <LockKeyhole className="size-[18px]" />
        ),
    },
];

export default function SafetySection() {
    const reduceMotion =
        useReducedMotion();

    return (
        <section
            id="safety"
            className="relative overflow-hidden bg-[#06100C] px-5 py-24 text-white sm:px-8 lg:px-12 lg:py-32"
        >
            {/* =================================================
                BACKGROUND GEOMETRY
            ================================================= */}

            <div className="pointer-events-none absolute inset-0">

                <div className="absolute left-1/2 top-0 h-px w-[72%] -translate-x-1/2 bg-gradient-to-r from-transparent via-[#34D399]/20 to-transparent" />

                <div className="absolute -left-[190px] top-[18%] size-[500px] rounded-full border border-[#34D399]/[0.04]" />

                <div className="absolute -left-[130px] top-[23%] size-[380px] rounded-full border border-[#34D399]/[0.04]" />

                <div className="absolute -right-[180px] bottom-[5%] size-[460px] rounded-full border border-white/[0.025]" />

                <div className="absolute left-[8%] top-[25%] size-[300px] rounded-full bg-[#10B981]/[0.025] blur-[100px]" />

                <div className="absolute bottom-[10%] right-[6%] size-[340px] rounded-full bg-[#34D399]/[0.02] blur-[110px]" />

            </div>

            <div className="relative mx-auto w-full max-w-[1380px]">

                {/* =================================================
                    SECTION HEADER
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
                        duration: 0.7,
                        ease: [
                            0.22,
                            1,
                            0.36,
                            1,
                        ],
                    }}
                    className="grid gap-8 lg:grid-cols-[0.9fr_1.1fr] lg:items-end"
                >

                    <div>

                        <div className="inline-flex items-center gap-2">

                            <span className="h-px w-7 bg-[#34D399]" />

                            <span className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#4ADEA8]">
                                Hardware-First Safety
                            </span>

                        </div>

                        <h2 className="mt-5 max-w-[650px] text-[34px] font-semibold leading-[1.02] tracking-[-0.04em] text-white sm:text-[44px] lg:text-[52px]">

                            Protection does not depend on the internet.

                        </h2>

                    </div>

                    <div className="lg:justify-self-end">

                        <p className="max-w-[540px] text-[13px] leading-7 text-white/54 sm:text-[14px]">

                            SmartGuard separates remote monitoring from physical
                            protection. The web application can request an action,
                            but the local hardware remains responsible for deciding
                            whether that action is safe to execute.

                        </p>

                    </div>

                </motion.div>

                {/* =================================================
                    ARCHITECTURE AREA
                ================================================= */}

                <div className="mt-14 grid gap-5 xl:grid-cols-[0.78fr_1.22fr]">

                    {/* =================================================
                        LEFT SAFETY STATEMENT
                    ================================================= */}

                    <motion.div
                        initial={
                            reduceMotion
                                ? false
                                : {
                                    opacity: 0,
                                    x: -28,
                                }
                        }
                        whileInView={{
                            opacity: 1,
                            x: 0,
                        }}
                        viewport={{
                            once: true,
                            amount: 0.25,
                        }}
                        transition={{
                            duration: 0.75,
                            ease: [
                                0.22,
                                1,
                                0.36,
                                1,
                            ],
                        }}
                        className="relative overflow-hidden rounded-[22px] border border-white/[0.07] bg-[#091712] p-6 sm:p-8"
                    >

                        {/* subtle geometry */}

                        <div className="pointer-events-none absolute -right-16 -top-16 size-48 rounded-full border border-[#34D399]/[0.05]" />

                        <div className="pointer-events-none absolute -right-6 -top-6 size-28 rounded-full border border-[#34D399]/[0.05]" />

                        <div className="relative">

                            <div className="flex items-center justify-between">

                                <div className="flex size-11 items-center justify-center rounded-[11px] border border-[#34D399]/20 bg-[#0D2A1E] text-[#4ADEA8]">

                                    <ShieldCheck className="size-5" />

                                </div>

                                <span className="font-mono text-[8px] uppercase tracking-[0.14em] text-white/24">
                                    Safety Layer
                                </span>

                            </div>

                            <div className="mt-10">

                                <p className="text-[10px] font-bold uppercase tracking-[0.15em] text-[#4ADEA8]">
                                    Core Principle
                                </p>

                                <h3 className="mt-3 max-w-[460px] text-[27px] font-semibold leading-[1.08] tracking-[-0.035em] text-white sm:text-[31px]">

                                    The website never becomes the protection controller.

                                </h3>

                                <p className="mt-5 max-w-[500px] text-[12.5px] leading-6 text-white/48 sm:text-[13px]">

                                    SmartGuard keeps safety-critical decisions at the
                                    device level. This means loss of connectivity does
                                    not remove the local protection logic responsible
                                    for the relay and connected electrical load.

                                </p>

                            </div>

                            <div className="mt-9 space-y-3">

                                <SafetyCheck text="Local protection remains active offline" />

                                <SafetyCheck text="Remote ON requests require hardware validation" />

                                <SafetyCheck text="Device acknowledgement confirms the final result" />

                            </div>

                            {/* status line */}

                            <div className="mt-10 flex items-center justify-between border-t border-white/[0.06] pt-5">

                                <div className="flex items-center gap-2">

                                    <span className="relative flex size-2">

                                        <motion.span
                                            className="absolute inline-flex size-full rounded-full bg-[#34D399]"
                                            animate={
                                                reduceMotion
                                                    ? undefined
                                                    : {
                                                        scale: [
                                                            1,
                                                            1.9,
                                                        ],
                                                        opacity: [
                                                            0.55,
                                                            0,
                                                        ],
                                                    }
                                            }
                                            transition={{
                                                duration: 2.3,
                                                repeat:
                                                    Infinity,
                                                ease:
                                                    "easeOut",
                                            }}
                                        />

                                        <span className="relative inline-flex size-2 rounded-full bg-[#34D399]" />

                                    </span>

                                    <span className="text-[9px] font-semibold text-white/56">
                                        Local protection architecture
                                    </span>

                                </div>

                                <span className="text-[8px] font-semibold uppercase tracking-[0.13em] text-[#4ADEA8]">
                                    Hardware Controlled
                                </span>

                            </div>

                        </div>

                    </motion.div>

                    {/* =================================================
                        RIGHT SYSTEM FLOW
                    ================================================= */}

                    <motion.div
                        initial={
                            reduceMotion
                                ? false
                                : {
                                    opacity: 0,
                                    x: 28,
                                }
                        }
                        whileInView={{
                            opacity: 1,
                            x: 0,
                        }}
                        viewport={{
                            once: true,
                            amount: 0.2,
                        }}
                        transition={{
                            duration: 0.75,
                            delay: 0.08,
                            ease: [
                                0.22,
                                1,
                                0.36,
                                1,
                            ],
                        }}
                        className="relative overflow-hidden rounded-[22px] border border-white/[0.07] bg-[#081510] p-5 sm:p-7"
                    >

                        {/* =================================================
                            FLOW HEADER
                        ================================================= */}

                        <div className="flex flex-col gap-4 border-b border-white/[0.06] pb-5 sm:flex-row sm:items-center sm:justify-between">

                            <div>

                                <p className="text-[9px] font-bold uppercase tracking-[0.16em] text-[#4ADEA8]">
                                    System Architecture
                                </p>

                                <p className="mt-1.5 text-[12px] font-medium text-white/52">
                                    Local protection first. Connectivity second.
                                </p>

                            </div>

                            <div className="flex items-center gap-2">

                                <span className="size-1.5 rounded-full bg-[#34D399]" />

                                <span className="font-mono text-[8px] uppercase tracking-[0.12em] text-white/32">
                                    Protected Signal Path
                                </span>

                            </div>

                        </div>

                        {/* =================================================
                            DESKTOP FLOW
                        ================================================= */}

                        <div className="relative mt-8 hidden min-h-[330px] lg:block">

                            {/* MAIN CONNECTION LINE */}

                            <div className="absolute left-[7%] right-[7%] top-[96px] h-px bg-white/[0.07]" />

                            {/* ANIMATED SIGNAL */}

                            <motion.div
                                className="absolute left-[7%] top-[95px] h-[2px] bg-gradient-to-r from-transparent via-[#34D399] to-transparent"
                                initial={{
                                    width: "0%",
                                }}
                                whileInView={
                                    reduceMotion
                                        ? {
                                            width:
                                                "86%",
                                        }
                                        : {
                                            width:
                                                "86%",
                                        }
                                }
                                viewport={{
                                    once: true,
                                }}
                                transition={{
                                    duration: 1.8,
                                    delay: 0.25,
                                    ease: [
                                        0.22,
                                        1,
                                        0.36,
                                        1,
                                    ],
                                }}
                            />

                            {/* MOVING SIGNAL DOT */}

                            {!reduceMotion ? (
                                <motion.div
                                    className="absolute top-[92px] z-20 size-[8px] rounded-full bg-[#4ADEA8] shadow-[0_0_14px_rgba(74,222,168,0.8)]"
                                    animate={{
                                        left: [
                                            "7%",
                                            "91%",
                                        ],
                                        opacity: [
                                            0,
                                            1,
                                            1,
                                            0,
                                        ],
                                    }}
                                    transition={{
                                        duration: 4.8,
                                        repeat:
                                            Infinity,
                                        repeatDelay: 1.2,
                                        ease:
                                            "easeInOut",
                                    }}
                                />
                            ) : null}

                            <div className="relative grid grid-cols-5 gap-3">

                                <FlowNode
                                    delay={0}
                                    icon={
                                        <PlugZap className="size-[19px]" />
                                    }
                                    label="Electrical Load"
                                    detail="Connected appliance"
                                />

                                <FlowNode
                                    delay={0.1}
                                    icon={
                                        <Cpu className="size-[19px]" />
                                    }
                                    label="ATmega"
                                    detail="Local protection logic"
                                    emphasized
                                />

                                <FlowNode
                                    delay={0.2}
                                    icon={
                                        <Zap className="size-[19px]" />
                                    }
                                    label="Relay"
                                    detail="Physical switching"
                                    emphasized
                                />

                                <FlowNode
                                    delay={0.3}
                                    icon={
                                        <Wifi className="size-[19px]" />
                                    }
                                    label="ESP-01"
                                    detail="Network communication"
                                />

                                <FlowNode
                                    delay={0.4}
                                    icon={
                                        <Monitor className="size-[19px]" />
                                    }
                                    label="SmartGuard"
                                    detail="Web monitoring"
                                />

                            </div>

                            {/* =================================================
                                CONTROL AUTHORITY LABEL
                            ================================================= */}

                            <div className="absolute bottom-0 left-[20%] right-[38%]">

                                <div className="rounded-[12px] border border-[#34D399]/15 bg-[#0A2118] px-4 py-3">

                                    <div className="flex items-center justify-between gap-3">

                                        <div className="flex items-center gap-2">

                                            <ShieldCheck className="size-[14px] text-[#4ADEA8]" />

                                            <span className="text-[9px] font-semibold text-white/68">
                                                Safety authority stays here
                                            </span>

                                        </div>

                                        <span className="text-[8px] font-mono text-[#4ADEA8]/70">
                                            LOCAL
                                        </span>

                                    </div>

                                </div>

                                <div className="mx-auto h-7 w-px bg-gradient-to-b from-[#34D399]/30 to-transparent" />

                            </div>

                        </div>

                        {/* =================================================
                            MOBILE / TABLET FLOW
                        ================================================= */}

                        <div className="relative mt-6 space-y-0 lg:hidden">

                            <MobileFlowNode
                                index={0}
                                icon={
                                    <PlugZap className="size-[18px]" />
                                }
                                label="Electrical Load"
                                detail="Connected appliance"
                            />

                            <VerticalConnector />

                            <MobileFlowNode
                                index={1}
                                icon={
                                    <Cpu className="size-[18px]" />
                                }
                                label="ATmega"
                                detail="Local protection logic"
                                emphasized
                            />

                            <VerticalConnector />

                            <MobileFlowNode
                                index={2}
                                icon={
                                    <Zap className="size-[18px]" />
                                }
                                label="Relay"
                                detail="Physical switching"
                                emphasized
                            />

                            <VerticalConnector />

                            <MobileFlowNode
                                index={3}
                                icon={
                                    <Wifi className="size-[18px]" />
                                }
                                label="ESP-01"
                                detail="Network communication"
                            />

                            <VerticalConnector />

                            <MobileFlowNode
                                index={4}
                                icon={
                                    <Monitor className="size-[18px]" />
                                }
                                label="SmartGuard Web"
                                detail="Monitoring and requests"
                            />

                        </div>

                        {/* =================================================
                            WEB SAFETY NOTE
                        ================================================= */}

                        <div className="mt-6 flex items-start gap-3 rounded-[13px] border border-white/[0.06] bg-[#06100C] p-4">

                            <div className="mt-[1px] flex size-8 shrink-0 items-center justify-center rounded-[8px] bg-[#0C281D] text-[#4ADEA8]">

                                <Activity className="size-[15px]" />

                            </div>

                            <div>

                                <p className="text-[10px] font-semibold text-white/78">
                                    The dashboard observes and requests.
                                </p>

                                <p className="mt-1 text-[9px] leading-5 text-white/38">
                                    Physical relay state changes are confirmed by
                                    the SmartGuard hardware rather than assumed by
                                    the browser.
                                </p>

                            </div>

                        </div>

                    </motion.div>

                </div>

                {/* =================================================
                    THREE SAFETY PRINCIPLES
                ================================================= */}

                <div className="mt-5 grid gap-4 md:grid-cols-3">

                    {protectionPrinciples.map(
                        (
                            principle,
                            index,
                        ) => (
                            <ProtectionPrinciple
                                key={
                                    principle.number
                                }
                                number={
                                    principle.number
                                }
                                title={
                                    principle.title
                                }
                                description={
                                    principle.description
                                }
                                icon={
                                    principle.icon
                                }
                                index={
                                    index
                                }
                            />
                        ),
                    )}

                </div>

                {/* =================================================
                    BOTTOM STATEMENT
                ================================================= */}

                <motion.div
                    initial={
                        reduceMotion
                            ? false
                            : {
                                opacity: 0,
                                y: 16,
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
                        delay: 0.2,
                        duration: 0.7,
                    }}
                    className="mt-10 flex flex-col gap-5 border-t border-white/[0.06] pt-6 sm:flex-row sm:items-center sm:justify-between"
                >

                    <div>

                        <p className="text-[10px] font-semibold text-white/64">
                            SmartGuard Safety Architecture
                        </p>

                        <p className="mt-1 text-[9px] text-white/32">
                            Designed around separation between web control and local electrical protection.
                        </p>

                    </div>

                    <div className="flex items-center gap-2 text-[9px] font-semibold text-[#4ADEA8]">

                        Hardware-first by design

                        <ArrowRight className="size-3.5" />

                    </div>

                </motion.div>

            </div>

        </section>
    );
}

/* ============================================================
   FLOW NODE
============================================================ */

function FlowNode({
    icon,
    label,
    detail,
    delay,
    emphasized = false,
}: {
    icon:
    ReactNode;

    label:
    string;

    detail:
    string;

    delay:
    number;

    emphasized?:
    boolean;
}) {
    const reduceMotion =
        useReducedMotion();

    return (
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
                delay:
                    0.15 +
                    delay,
                duration: 0.6,
            }}
            className="relative z-10 flex flex-col items-center text-center"
        >

            <motion.div
                whileHover={
                    reduceMotion
                        ? undefined
                        : {
                            y: -4,
                            scale: 1.04,
                        }
                }
                transition={{
                    type: "spring",
                    stiffness: 280,
                    damping: 18,
                }}
                className={[
                    "flex size-[68px] items-center justify-center rounded-[18px] border",
                    emphasized
                        ? "border-[#34D399]/28 bg-[#0D2A1E] text-[#4ADEA8] shadow-[0_8px_26px_rgba(16,185,129,0.08)]"
                        : "border-white/[0.08] bg-[#0A1712] text-white/58",
                ].join(" ")}
            >
                {icon}
            </motion.div>

            <span className="mt-4 text-[10px] font-semibold text-white/82">
                {label}
            </span>

            <span className="mt-1 max-w-[110px] text-[8px] leading-4 text-white/34">
                {detail}
            </span>

        </motion.div>
    );
}

/* ============================================================
   MOBILE FLOW NODE
============================================================ */

function MobileFlowNode({
    icon,
    label,
    detail,
    index,
    emphasized = false,
}: {
    icon:
    ReactNode;

    label:
    string;

    detail:
    string;

    index:
    number;

    emphasized?:
    boolean;
}) {
    const reduceMotion =
        useReducedMotion();

    return (
        <motion.div
            initial={
                reduceMotion
                    ? false
                    : {
                        opacity: 0,
                        x: -14,
                    }
            }
            whileInView={{
                opacity: 1,
                x: 0,
            }}
            viewport={{
                once: true,
            }}
            transition={{
                delay:
                    index *
                    0.08,
                duration: 0.55,
            }}
            className={[
                "flex items-center gap-4 rounded-[14px] border p-4",
                emphasized
                    ? "border-[#34D399]/20 bg-[#0B241A]"
                    : "border-white/[0.06] bg-[#091510]",
            ].join(" ")}
        >

            <div
                className={[
                    "flex size-10 shrink-0 items-center justify-center rounded-[10px]",
                    emphasized
                        ? "bg-[#0E3022] text-[#4ADEA8]"
                        : "bg-[#0C1A15] text-white/54",
                ].join(" ")}
            >
                {icon}
            </div>

            <div>

                <p className="text-[10px] font-semibold text-white/80">
                    {label}
                </p>

                <p className="mt-1 text-[8.5px] text-white/34">
                    {detail}
                </p>

            </div>

        </motion.div>
    );
}

/* ============================================================
   VERTICAL CONNECTOR
============================================================ */

function VerticalConnector() {
    return (
        <div className="ml-[35px] h-6 w-px bg-gradient-to-b from-[#34D399]/35 to-white/[0.06]" />
    );
}

/* ============================================================
   SAFETY CHECK
============================================================ */

function SafetyCheck({
    text,
}: {
    text:
    string;
}) {
    return (
        <div className="flex items-start gap-3">

            <CheckCircle2 className="mt-[2px] size-[14px] shrink-0 text-[#4ADEA8]" />

            <p className="text-[10px] leading-5 text-white/54">
                {text}
            </p>

        </div>
    );
}

/* ============================================================
   PROTECTION PRINCIPLE
============================================================ */

function ProtectionPrinciple({
    number,
    title,
    description,
    icon,
    index,
}: {
    number:
    string;

    title:
    string;

    description:
    string;

    icon:
    ReactNode;

    index:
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
                        y: 22,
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
                delay:
                    index *
                    0.1,
                duration: 0.65,
                ease: [
                    0.22,
                    1,
                    0.36,
                    1,
                ],
            }}
            whileHover={
                reduceMotion
                    ? undefined
                    : {
                        y: -4,
                    }
            }
            className="group rounded-[18px] border border-white/[0.065] bg-[#091510] p-5 transition-colors duration-300 hover:border-[#34D399]/18 hover:bg-[#0B1914]"
        >

            <div className="flex items-start justify-between">

                <div className="flex size-10 items-center justify-center rounded-[10px] border border-[#34D399]/16 bg-[#0B251B] text-[#4ADEA8] transition duration-300 group-hover:border-[#34D399]/32 group-hover:bg-[#0E3022]">

                    {icon}

                </div>

                <span className="font-mono text-[8px] text-white/22">
                    {number}
                </span>

            </div>

            <h3 className="mt-5 text-[15px] font-semibold tracking-[-0.015em] text-white/88">
                {title}
            </h3>

            <p className="mt-2 text-[10px] leading-5 text-white/40">
                {description}
            </p>

        </motion.article>
    );
}
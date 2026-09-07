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
    Radio,
    ShieldCheck,
    Wifi,
} from "lucide-react";

import {
    motion,
    useReducedMotion,
} from "motion/react";

const processSteps = [
    {
        number: "01",
        label: "Connect",
        title: "SmartGuard securely connects.",
        description:
            "The SmartGuard device establishes its network connection and authenticates with the platform using its own device credentials.",
        icon: (
            <Wifi className="size-[21px]" />
        ),
        details: [
            "Device authentication",
            "Secure API connection",
            "Device identity verification",
        ],
    },
    {
        number: "02",
        label: "Monitor",
        title: "Telemetry reaches the dashboard.",
        description:
            "Electrical measurements and device condition are transmitted so users can see what is happening through the SmartGuard web interface.",
        icon: (
            <Activity className="size-[21px]" />
        ),
        details: [
            "Realtime measurements",
            "Device state visibility",
            "Historical monitoring",
        ],
    },
    {
        number: "03",
        label: "Protect & Control",
        title: "Hardware validates requested actions.",
        description:
            "Remote actions are sent as requests. The local controller remains responsible for protection, relay behavior and the final hardware result.",
        icon: (
            <ShieldCheck className="size-[21px]" />
        ),
        details: [
            "Local protection logic",
            "Hardware validation",
            "Command acknowledgement",
        ],
    },
];

export default function HowItWorksSection() {
    const reduceMotion =
        useReducedMotion();

    return (
        <section
            id="how-it-works"
            className="relative overflow-hidden bg-[#08120E] px-5 py-24 text-white sm:px-8 lg:px-12 lg:py-28"
        >
            {/* =================================================
                BACKGROUND
            ================================================= */}

            <div className="pointer-events-none absolute inset-0">

                <div className="absolute left-1/2 top-0 h-px w-[74%] -translate-x-1/2 bg-gradient-to-r from-transparent via-[#34D399]/18 to-transparent" />

                <div className="absolute left-[12%] top-[20%] size-[360px] rounded-full bg-[#10B981]/[0.025] blur-[120px]" />

                <div className="absolute bottom-[5%] right-[8%] size-[380px] rounded-full bg-[#34D399]/[0.018] blur-[130px]" />

                <div className="absolute -left-[170px] bottom-[10%] size-[420px] rounded-full border border-white/[0.025]" />

                <div className="absolute -right-[180px] top-[15%] size-[460px] rounded-full border border-[#34D399]/[0.035]" />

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
                        duration: 0.72,
                        ease: [
                            0.22,
                            1,
                            0.36,
                            1,
                        ],
                    }}
                    className="mx-auto max-w-[760px] text-center"
                >
                    <div className="inline-flex items-center gap-2">

                        <span className="h-px w-7 bg-[#34D399]" />

                        <span className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#4ADEA8]">
                            How SmartGuard Works
                        </span>

                        <span className="h-px w-7 bg-[#34D399]" />

                    </div>

                    <h2 className="mt-5 text-[34px] font-semibold leading-[1.02] tracking-[-0.045em] text-white sm:text-[44px] lg:text-[52px]">
                        From connected device
                        <br />
                        to protected operation.
                    </h2>

                    <p className="mx-auto mt-5 max-w-[650px] text-[13px] leading-7 text-white/50 sm:text-[14px]">
                        SmartGuard connects the physical device, the local
                        controller and the web platform without moving
                        safety-critical authority away from the hardware.
                    </p>
                </motion.div>

                {/* =================================================
                    MAIN PROCESS
                ================================================= */}

                <div className="relative mt-16">

                    {/* =================================================
                        DESKTOP CONNECTION LINE
                    ================================================= */}

                    <div className="pointer-events-none absolute left-[16%] right-[16%] top-[60px] hidden h-px bg-white/[0.07] lg:block" />

                    <motion.div
                        className="pointer-events-none absolute left-[16%] top-[59px] hidden h-[2px] bg-gradient-to-r from-transparent via-[#34D399] to-transparent lg:block"
                        initial={
                            reduceMotion
                                ? false
                                : {
                                    width: "0%",
                                }
                        }
                        whileInView={{
                            width: "68%",
                        }}
                        viewport={{
                            once: true,
                        }}
                        transition={{
                            delay: 0.25,
                            duration: 1.8,
                            ease: [
                                0.22,
                                1,
                                0.36,
                                1,
                            ],
                        }}
                    />

                    {/* MOVING SIGNAL */}

                    {!reduceMotion ? (
                        <motion.div
                            className="pointer-events-none absolute top-[55px] z-20 hidden size-[9px] rounded-full bg-[#4ADEA8] shadow-[0_0_16px_rgba(74,222,168,0.85)] lg:block"
                            animate={{
                                left: [
                                    "16%",
                                    "83%",
                                ],
                                opacity: [
                                    0,
                                    1,
                                    1,
                                    0,
                                ],
                            }}
                            transition={{
                                duration: 5,
                                repeat:
                                    Infinity,
                                repeatDelay: 1.4,
                                ease:
                                    "easeInOut",
                            }}
                        />
                    ) : null}

                    {/* =================================================
                        PROCESS CARDS
                    ================================================= */}

                    <div className="grid gap-5 lg:grid-cols-3">

                        {processSteps.map(
                            (
                                step,
                                index,
                            ) => (
                                <ProcessStep
                                    key={
                                        step.number
                                    }
                                    number={
                                        step.number
                                    }
                                    label={
                                        step.label
                                    }
                                    title={
                                        step.title
                                    }
                                    description={
                                        step.description
                                    }
                                    icon={
                                        step.icon
                                    }
                                    details={
                                        step.details
                                    }
                                    index={
                                        index
                                    }
                                />
                            ),
                        )}

                    </div>

                </div>

                {/* =================================================
                    SYSTEM TRANSITION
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
                        delay: 0.18,
                        duration: 0.72,
                    }}
                    className="mt-8 overflow-hidden rounded-[20px] border border-white/[0.07] bg-[#0A1712]"
                >
                    {/* HEADER */}

                    <div className="flex flex-col gap-3 border-b border-white/[0.06] px-5 py-4 sm:flex-row sm:items-center sm:justify-between">

                        <div>

                            <p className="text-[9px] font-bold uppercase tracking-[0.15em] text-[#4ADEA8]">
                                SmartGuard Signal Path
                            </p>

                            <p className="mt-1 text-[10px] text-white/40">
                                Physical system to secure web visibility
                            </p>

                        </div>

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

                                <span className="relative inline-flex size-2 rounded-full bg-[#34D399]" />

                            </span>

                            <span className="text-[8px] font-semibold uppercase tracking-[0.12em] text-white/38">
                                Connected Architecture
                            </span>

                        </div>

                    </div>

                    {/* =================================================
                        ARCHITECTURE ROW
                    ================================================= */}

                    <div className="grid gap-px bg-white/[0.055] sm:grid-cols-2 lg:grid-cols-6">

                        <ArchitectureNode
                            icon={
                                <PlugZap className="size-[17px]" />
                            }
                            title="Electrical Load"
                            subtitle="Connected equipment"
                        />

                        <ArchitectureNode
                            icon={
                                <Cpu className="size-[17px]" />
                            }
                            title="ATmega"
                            subtitle="Protection controller"
                            active
                        />

                        <ArchitectureNode
                            icon={
                                <Radio className="size-[17px]" />
                            }
                            title="ESP-01"
                            subtitle="Network interface"
                        />

                        <ArchitectureNode
                            icon={
                                <LockKeyhole className="size-[17px]" />
                            }
                            title="Secure API"
                            subtitle="Authenticated exchange"
                        />

                        <ArchitectureNode
                            icon={
                                <Monitor className="size-[17px]" />
                            }
                            title="Web Platform"
                            subtitle="Monitoring & requests"
                        />

                        <ArchitectureNode
                            icon={
                                <ShieldCheck className="size-[17px]" />
                            }
                            title="Hardware Result"
                            subtitle="Verified acknowledgement"
                            active
                        />

                    </div>

                </motion.div>

                {/* =================================================
                    KEY MESSAGE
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
                        delay: 0.2,
                        duration: 0.7,
                    }}
                    className="mt-8 flex flex-col gap-6 rounded-[18px] border border-[#34D399]/10 bg-[#0A1C15] p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6"
                >
                    <div className="flex items-start gap-4">

                        <div className="flex size-11 shrink-0 items-center justify-center rounded-[11px] border border-[#34D399]/18 bg-[#0D2C20] text-[#4ADEA8]">

                            <ShieldCheck className="size-[19px]" />

                        </div>

                        <div>

                            <p className="text-[11px] font-semibold text-white/86">
                                Monitoring is connected. Protection stays local.
                            </p>

                            <p className="mt-2 max-w-[720px] text-[10px] leading-5 text-white/42">
                                SmartGuard uses the web platform to provide visibility,
                                history and remote-request capability while keeping
                                final relay and protection decisions with the local
                                hardware.
                            </p>

                        </div>

                    </div>

                    <div className="flex shrink-0 items-center gap-2 text-[9px] font-semibold text-[#4ADEA8]">

                        Hardware-first architecture

                        <ArrowRight className="size-3.5" />

                    </div>

                </motion.div>

            </div>

        </section>
    );
}

/* ============================================================
   PROCESS STEP
============================================================ */

function ProcessStep({
    number,
    label,
    title,
    description,
    icon,
    details,
    index,
}: {
    number:
    string;

    label:
    string;

    title:
    string;

    description:
    string;

    icon:
    ReactNode;

    details:
    string[];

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
                        y: 28,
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
                delay:
                    index *
                    0.12,
                duration: 0.7,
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
                        y: -5,
                    }
            }
            className="group relative overflow-hidden rounded-[21px] border border-white/[0.07] bg-[#0A1712] p-6 transition-colors duration-300 hover:border-[#34D399]/18 hover:bg-[#0C1B15]"
        >
            {/* GEOMETRY */}

            <div className="pointer-events-none absolute -right-14 -top-14 size-40 rounded-full border border-white/[0.03]" />

            <div className="pointer-events-none absolute -right-6 -top-6 size-24 rounded-full border border-white/[0.03]" />

            <div className="relative">

                {/* ICON + NUMBER */}

                <div className="flex items-start justify-between">

                    <motion.div
                        whileHover={
                            reduceMotion
                                ? undefined
                                : {
                                    scale: 1.08,
                                    rotate: -2,
                                }
                        }
                        transition={{
                            type: "spring",
                            stiffness: 280,
                            damping: 18,
                        }}
                        className="relative z-10 flex size-[64px] items-center justify-center rounded-[17px] border border-[#34D399]/20 bg-[#0D291E] text-[#4ADEA8]"
                    >
                        {icon}
                    </motion.div>

                    <span className="font-mono text-[9px] tracking-[0.14em] text-white/22">
                        {number}
                    </span>

                </div>

                {/* LABEL */}

                <div className="mt-8 inline-flex items-center gap-2">

                    <span className="size-1.5 rounded-full bg-[#34D399]" />

                    <span className="text-[9px] font-bold uppercase tracking-[0.15em] text-[#4ADEA8]">
                        {label}
                    </span>

                </div>

                {/* TITLE */}

                <h3 className="mt-3 max-w-[330px] text-[21px] font-semibold leading-[1.1] tracking-[-0.03em] text-white sm:text-[23px]">
                    {title}
                </h3>

                {/* DESCRIPTION */}

                <p className="mt-4 min-h-[72px] text-[11px] leading-6 text-white/43">
                    {description}
                </p>

                {/* DETAILS */}

                <div className="mt-6 space-y-2.5 border-t border-white/[0.06] pt-5">

                    {details.map(
                        (
                            detail,
                        ) => (
                            <div
                                key={
                                    detail
                                }
                                className="flex items-center gap-2.5"
                            >
                                <CheckCircle2 className="size-[12px] shrink-0 text-[#4ADEA8]" />

                                <span className="text-[9px] font-medium text-white/46">
                                    {detail}
                                </span>

                            </div>
                        ),
                    )}

                </div>

            </div>

        </motion.article>
    );
}

/* ============================================================
   ARCHITECTURE NODE
============================================================ */

function ArchitectureNode({
    icon,
    title,
    subtitle,
    active = false,
}: {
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
                "group relative bg-[#08130F] px-4 py-5",
                active
                    ? "bg-[#0A1E17]"
                    : "",
            ].join(" ")}
        >
            <div
                className={[
                    "flex size-9 items-center justify-center rounded-[9px]",
                    active
                        ? "border border-[#34D399]/18 bg-[#0D2C20] text-[#4ADEA8]"
                        : "border border-white/[0.06] bg-[#0B1914] text-white/45",
                ].join(" ")}
            >
                {icon}
            </div>

            <p className="mt-4 text-[9px] font-semibold text-white/74">
                {title}
            </p>

            <p className="mt-1 text-[7.5px] leading-4 text-white/30">
                {subtitle}
            </p>

        </motion.div>
    );
}
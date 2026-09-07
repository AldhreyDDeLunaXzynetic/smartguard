"use client";

import type { ReactNode } from "react";

import {
    Activity,
    ArrowUpRight,
    BarChart3,
    BellRing,
    Cpu,
    Gauge,
    ShieldCheck,
    Zap,
} from "lucide-react";

import {
    motion,
    useReducedMotion,
} from "motion/react";

export default function FeaturesSection() {
    const reduceMotion = useReducedMotion();

    return (
        <section
            id="features"
            className="relative overflow-hidden bg-[#F3F6F4] px-5 py-24 text-[#17211D] sm:px-8 lg:px-12 lg:py-32"
        >
            {/* =================================================
                BACKGROUND DECORATION
            ================================================= */}

            <div className="pointer-events-none absolute inset-0">

                <div className="absolute left-1/2 top-0 h-px w-[76%] -translate-x-1/2 bg-gradient-to-r from-transparent via-[#007A58]/15 to-transparent" />

                <div className="absolute -left-[210px] top-[8%] size-[470px] rounded-full border border-[#007A58]/[0.045]" />

                <div className="absolute -left-[130px] top-[14%] size-[310px] rounded-full border border-[#007A58]/[0.035]" />

                <div className="absolute -right-[200px] bottom-[6%] size-[450px] rounded-full border border-[#007A58]/[0.035]" />

                <div className="absolute left-[11%] top-[28%] size-[330px] rounded-full bg-[#10B981]/[0.035] blur-[115px]" />

                <div className="absolute bottom-[12%] right-[8%] size-[360px] rounded-full bg-[#007A58]/[0.025] blur-[120px]" />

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
                        ease: [0.22, 1, 0.36, 1],
                    }}
                    className="grid gap-8 lg:grid-cols-[0.92fr_1.08fr] lg:items-end"
                >
                    <div>

                        <div className="inline-flex items-center gap-2">

                            <span className="h-px w-7 bg-[#007A58]" />

                            <span className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#007A58]">
                                Platform Features
                            </span>

                        </div>

                        <h2 className="mt-5 max-w-[700px] text-[34px] font-semibold leading-[1.02] tracking-[-0.045em] text-[#17211D] sm:text-[44px] lg:text-[52px]">
                            Everything you need to understand your power.
                        </h2>

                    </div>

                    <div className="lg:justify-self-end">

                        <p className="max-w-[540px] text-[13px] leading-7 text-[#66736E] sm:text-[14px]">
                            SmartGuard combines realtime electrical measurements,
                            energy information, alerts and connected-device
                            visibility in one focused workspace.
                        </p>

                    </div>

                </motion.div>

                {/* =================================================
                    FEATURE GRID
                ================================================= */}

                <div className="mt-14 grid gap-5 lg:grid-cols-12 lg:grid-rows-[280px_250px]">

                    {/* =================================================
                        LIVE MONITORING
                    ================================================= */}

                    <FeatureCard
                        index={0}
                        className="lg:col-span-7 lg:row-span-2"
                    >
                        <div className="flex h-full flex-col">

                            <div className="flex items-start justify-between gap-5">

                                <div>

                                    <FeatureNumber>
                                        01
                                    </FeatureNumber>

                                    <FeatureIcon>
                                        <Activity className="size-[18px]" />
                                    </FeatureIcon>

                                    <h3 className="mt-5 text-[24px] font-semibold tracking-[-0.035em] text-[#17211D] sm:text-[28px]">
                                        Live Monitoring
                                    </h3>

                                    <p className="mt-3 max-w-[480px] text-[11px] leading-6 text-[#74817C]">
                                        Watch changing electrical measurements and
                                        device condition through one responsive
                                        monitoring interface.
                                    </p>

                                </div>

                                <ArrowUpRight className="size-[18px] text-[#9CA8A3]" />

                            </div>

                            {/* TELEMETRY MOCKUP */}

                            <div className="mt-8 flex flex-1 items-end">

                                <div className="w-full overflow-hidden rounded-[18px] border border-[#D8E1DD] bg-[#F8FAF9]">

                                    {/* TOP */}

                                    <div className="flex items-center justify-between border-b border-[#E1E8E5] px-4 py-3 sm:px-5">

                                        <div className="flex items-center gap-3">

                                            <div className="flex size-9 items-center justify-center rounded-[9px] bg-[#E3F4ED] text-[#007A58]">

                                                <Zap className="size-[15px]" />

                                            </div>

                                            <div>

                                                <p className="text-[9px] font-semibold text-[#34423D]">
                                                    Main Outlet
                                                </p>

                                                <p className="mt-1 text-[7px] text-[#8B9691]">
                                                    SmartGuard Prototype
                                                </p>

                                            </div>

                                        </div>

                                        <div className="flex items-center gap-2 rounded-full border border-[#CDE4DB] bg-[#ECF8F3] px-3 py-1.5">

                                            <span className="relative flex size-1.5">

                                                <motion.span
                                                    className="absolute inline-flex size-full rounded-full bg-[#10B981]"
                                                    animate={
                                                        reduceMotion
                                                            ? undefined
                                                            : {
                                                                scale: [1, 2],
                                                                opacity: [0.5, 0],
                                                            }
                                                    }
                                                    transition={{
                                                        duration: 2,
                                                        repeat: Infinity,
                                                        ease: "easeOut",
                                                    }}
                                                />

                                                <span className="relative inline-flex size-1.5 rounded-full bg-[#10B981]" />

                                            </span>

                                            <span className="text-[7px] font-bold uppercase tracking-[0.12em] text-[#007A58]">
                                                Live
                                            </span>

                                        </div>

                                    </div>

                                    {/* VALUES */}

                                    <div className="grid grid-cols-2 gap-px bg-[#DEE6E2] sm:grid-cols-4">

                                        <TelemetryMetric
                                            label="Voltage"
                                            value="229.8"
                                            unit="V"
                                        />

                                        <TelemetryMetric
                                            label="Current"
                                            value="2.41"
                                            unit="A"
                                        />

                                        <TelemetryMetric
                                            label="Power"
                                            value="554"
                                            unit="W"
                                        />

                                        <TelemetryMetric
                                            label="Device"
                                            value="Online"
                                        />

                                    </div>

                                    {/* MINI CHART */}

                                    <div className="px-4 pb-4 pt-5 sm:px-5">

                                        <div className="flex h-[72px] items-end gap-[5px]">

                                            {[
                                                32,
                                                45,
                                                38,
                                                52,
                                                46,
                                                61,
                                                55,
                                                68,
                                                60,
                                                73,
                                                66,
                                                79,
                                                72,
                                                84,
                                                77,
                                                90,
                                                82,
                                                94,
                                            ].map(
                                                (
                                                    height,
                                                    index,
                                                ) => (
                                                    <motion.div
                                                        key={
                                                            index
                                                        }
                                                        initial={
                                                            reduceMotion
                                                                ? false
                                                                : {
                                                                    height: 0,
                                                                }
                                                        }
                                                        whileInView={{
                                                            height:
                                                                `${height}%`,
                                                        }}
                                                        viewport={{
                                                            once: true,
                                                        }}
                                                        transition={{
                                                            delay:
                                                                0.15 +
                                                                index *
                                                                0.018,
                                                            duration: 0.45,
                                                        }}
                                                        className="flex-1 rounded-t-[3px] bg-[#C5EADF]"
                                                    />
                                                ),
                                            )}

                                        </div>

                                    </div>

                                </div>

                            </div>

                        </div>
                    </FeatureCard>

                    {/* =================================================
                        ENERGY INTELLIGENCE
                    ================================================= */}

                    <FeatureCard
                        index={1}
                        className="lg:col-span-5"
                    >
                        <div className="flex h-full flex-col">

                            <div className="flex items-start justify-between">

                                <div className="flex items-center gap-3">

                                    <FeatureIcon>
                                        <BarChart3 className="size-[18px]" />
                                    </FeatureIcon>

                                    <div>

                                        <FeatureNumber>
                                            02
                                        </FeatureNumber>

                                        <h3 className="mt-1 text-[18px] font-semibold tracking-[-0.025em] text-[#17211D]">
                                            Energy Intelligence
                                        </h3>

                                    </div>

                                </div>

                                <ArrowUpRight className="size-[17px] text-[#A0AAA6]" />

                            </div>

                            <p className="mt-5 max-w-[430px] text-[10.5px] leading-5 text-[#74817C]">
                                Understand current power activity and build a
                                clearer picture of how connected equipment uses
                                electricity over time.
                            </p>

                            <div className="mt-auto grid grid-cols-3 gap-2 pt-6">

                                <SmallMetric
                                    label="Realtime"
                                    value="554 W"
                                />

                                <SmallMetric
                                    label="Voltage"
                                    value="229.8 V"
                                />

                                <SmallMetric
                                    label="Current"
                                    value="2.41 A"
                                />

                            </div>

                        </div>
                    </FeatureCard>

                    {/* =================================================
                        ALERTS
                    ================================================= */}

                    <FeatureCard
                        index={2}
                        className="lg:col-span-3"
                    >
                        <div className="flex h-full flex-col">

                            <div className="flex items-start justify-between">

                                <FeatureIcon>
                                    <BellRing className="size-[18px]" />
                                </FeatureIcon>

                                <FeatureNumber>
                                    03
                                </FeatureNumber>

                            </div>

                            <h3 className="mt-6 text-[17px] font-semibold tracking-[-0.025em] text-[#17211D]">
                                Safety Alerts
                            </h3>

                            <p className="mt-3 text-[10px] leading-5 text-[#74817C]">
                                Important device and protection events remain
                                visible so users know when something requires
                                attention.
                            </p>

                            <div className="mt-auto pt-5">

                                <div className="flex items-center gap-3 rounded-[12px] border border-[#D7E5DF] bg-[#EFF8F4] p-3">

                                    <div className="flex size-8 items-center justify-center rounded-[8px] bg-[#DDF3EA] text-[#007A58]">

                                        <ShieldCheck className="size-[14px]" />

                                    </div>

                                    <div>

                                        <p className="text-[8px] font-semibold text-[#34423D]">
                                            System Normal
                                        </p>

                                        <p className="mt-1 text-[7px] text-[#83908B]">
                                            No active safety events
                                        </p>

                                    </div>

                                </div>

                            </div>

                        </div>
                    </FeatureCard>

                    {/* =================================================
                        DEVICES
                    ================================================= */}

                    <FeatureCard
                        index={3}
                        className="lg:col-span-2"
                    >
                        <div className="flex h-full flex-col">

                            <div className="flex items-start justify-between">

                                <FeatureIcon>
                                    <Cpu className="size-[18px]" />
                                </FeatureIcon>

                                <FeatureNumber>
                                    04
                                </FeatureNumber>

                            </div>

                            <h3 className="mt-6 text-[17px] font-semibold tracking-[-0.025em] text-[#17211D]">
                                Devices
                            </h3>

                            <p className="mt-3 text-[10px] leading-5 text-[#74817C]">
                                Manage multiple SmartGuard units from one account.
                            </p>

                            <div className="mt-auto pt-5">

                                <div className="rounded-[12px] border border-[#D9E3DF] bg-[#F7F9F8] p-3">

                                    <div className="flex items-center justify-between">

                                        <div>

                                            <p className="text-[8px] font-semibold text-[#34423D]">
                                                SmartGuard
                                            </p>

                                            <p className="mt-1 text-[7px] text-[#8A9590]">
                                                SG-002
                                            </p>

                                        </div>

                                        <span className="size-2 rounded-full bg-[#10B981]" />

                                    </div>

                                    <div className="mt-4 flex items-center justify-between border-t border-[#E2E8E5] pt-3">

                                        <span className="text-[7px] text-[#87928D]">
                                            Status
                                        </span>

                                        <span className="text-[7px] font-semibold text-[#007A58]">
                                            Online
                                        </span>

                                    </div>

                                </div>

                            </div>

                        </div>
                    </FeatureCard>

                </div>

                {/* =================================================
                    BOTTOM NOTE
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
                        delay: 0.15,
                        duration: 0.65,
                    }}
                    className="mt-10 flex flex-col gap-5 border-t border-[#D7E0DC] pt-6 sm:flex-row sm:items-center sm:justify-between"
                >
                    <div>

                        <p className="text-[10px] font-semibold text-[#42514B]">
                            SmartGuard Platform
                        </p>

                        <p className="mt-1 text-[9px] text-[#89948F]">
                            Monitoring, visibility and safety information in one workspace.
                        </p>

                    </div>

                    <div className="flex items-center gap-2 text-[9px] font-semibold text-[#007A58]">

                        <Gauge className="size-[13px]" />

                        Realtime electrical insight

                    </div>

                </motion.div>

            </div>

        </section>
    );
}

/* ============================================================
   FEATURE CARD
============================================================ */

function FeatureCard({
    children,
    className = "",
    index,
}: {
    children: ReactNode;
    className?: string;
    index: number;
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
                amount: 0.18,
            }}
            transition={{
                delay:
                    index *
                    0.08,
                duration: 0.68,
                ease: [0.22, 1, 0.36, 1],
            }}
            whileHover={
                reduceMotion
                    ? undefined
                    : {
                        y: -5,
                    }
            }
            className={[
                "group relative overflow-hidden rounded-[22px] border border-[#D6DFDB] bg-white p-5 shadow-[0_12px_36px_rgba(22,46,37,0.045)] transition-colors duration-300 hover:border-[#B7CCC3] hover:bg-[#FCFDFC] sm:p-6",
                className,
            ].join(" ")}
        >
            {/* subtle geometry */}

            <div className="pointer-events-none absolute -right-16 -top-16 size-44 rounded-full border border-[#007A58]/[0.035]" />

            <div className="pointer-events-none absolute -right-7 -top-7 size-28 rounded-full border border-[#007A58]/[0.025]" />

            <div className="relative h-full">
                {children}
            </div>

        </motion.article>
    );
}

/* ============================================================
   FEATURE ICON
============================================================ */

function FeatureIcon({
    children,
}: {
    children: ReactNode;
}) {
    return (
        <div className="flex size-11 items-center justify-center rounded-[11px] border border-[#CDE0D8] bg-[#E9F6F1] text-[#007A58]">
            {children}
        </div>
    );
}

/* ============================================================
   FEATURE NUMBER
============================================================ */

function FeatureNumber({
    children,
}: {
    children: ReactNode;
}) {
    return (
        <span className="font-mono text-[8px] font-semibold tracking-[0.12em] text-[#A2ACA7]">
            {children}
        </span>
    );
}

/* ============================================================
   TELEMETRY METRIC
============================================================ */

function TelemetryMetric({
    label,
    value,
    unit,
}: {
    label: string;
    value: string;
    unit?: string;
}) {
    return (
        <div className="bg-white px-4 py-4">

            <p className="text-[7px] font-semibold uppercase tracking-[0.1em] text-[#909B96]">
                {label}
            </p>

            <div className="mt-2 flex items-end gap-1">

                <span className="text-[16px] font-semibold tracking-[-0.03em] text-[#26342F]">
                    {value}
                </span>

                {unit ? (
                    <span className="pb-[2px] text-[7px] font-semibold text-[#909B96]">
                        {unit}
                    </span>
                ) : null}

            </div>

        </div>
    );
}

/* ============================================================
   SMALL METRIC
============================================================ */

function SmallMetric({
    label,
    value,
}: {
    label: string;
    value: string;
}) {
    return (
        <div className="rounded-[11px] border border-[#DEE6E2] bg-[#F8FAF9] p-3">

            <p className="text-[7px] text-[#909B96]">
                {label}
            </p>

            <p className="mt-2 text-[10px] font-semibold text-[#34423D]">
                {value}
            </p>

        </div>
    );
}
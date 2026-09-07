"use client";

import type {
    ReactNode,
} from "react";

import Link from "next/link";

import {
    Activity,
    AlertTriangle,
    ArrowRight,
    BarChart3,
    Bell,
    ChevronDown,
    CirclePower,
    Gauge,
    History,
    HousePlug,
    LayoutDashboard,
    MoreHorizontal,
    PlugZap,
    ShieldCheck,
    Thermometer,
    Wifi,
    Zap,
} from "lucide-react";

import {
    motion,
    useReducedMotion,
} from "motion/react";

type MonitoringSectionProps = {
    signedIn:
    boolean;
};

const chartBars = [
    28,
    36,
    30,
    44,
    39,
    48,
    42,
    55,
    50,
    62,
    58,
    68,
    60,
    74,
    70,
    78,
    73,
    84,
    78,
    88,
    82,
    92,
    86,
    95,
];

const miniDevices = [
    {
        name: "Main Outlet",
        room: "Living Room",
        status: "Online",
        power: "554 W",
        icon: (
            <PlugZap className="size-[14px]" />
        ),
    },
    {
        name: "Workstation",
        room: "Office",
        status: "Online",
        power: "218 W",
        icon: (
            <HousePlug className="size-[14px]" />
        ),
    },
    {
        name: "Appliance",
        room: "Kitchen",
        status: "Protected",
        power: "346 W",
        icon: (
            <ShieldCheck className="size-[14px]" />
        ),
    },
];

export default function MonitoringSection({
    signedIn,
}: MonitoringSectionProps) {
    const reduceMotion =
        useReducedMotion();

    return (
        <section
            id="monitoring"
            className="relative overflow-hidden bg-[#F3F6F4] px-5 py-24 text-[#17211D] sm:px-8 lg:px-12 lg:py-32"
        >
            {/* =================================================
                BACKGROUND GEOMETRY
            ================================================= */}

            <div className="pointer-events-none absolute inset-0">

                <div className="absolute left-1/2 top-0 h-px w-[76%] -translate-x-1/2 bg-gradient-to-r from-transparent via-[#0F4D3B]/15 to-transparent" />

                <div className="absolute -left-[180px] top-[12%] size-[430px] rounded-full border border-[#0F4D3B]/[0.045]" />

                <div className="absolute -right-[180px] bottom-[8%] size-[460px] rounded-full border border-[#0F4D3B]/[0.04]" />

                <div className="absolute left-[12%] top-[20%] size-[320px] rounded-full bg-[#10B981]/[0.035] blur-[110px]" />

                <div className="absolute bottom-[10%] right-[8%] size-[360px] rounded-full bg-[#007A58]/[0.025] blur-[120px]" />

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
                    className="grid gap-8 lg:grid-cols-[0.9fr_1.1fr] lg:items-end"
                >

                    <div>

                        <div className="inline-flex items-center gap-2">

                            <span className="h-px w-7 bg-[#007A58]" />

                            <span className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#007A58]">
                                SmartGuard Monitoring
                            </span>

                        </div>

                        <h2 className="mt-5 max-w-[700px] text-[34px] font-semibold leading-[1.02] tracking-[-0.045em] text-[#17211D] sm:text-[44px] lg:text-[52px]">

                            One view for every connected SmartGuard device.

                        </h2>

                    </div>

                    <div className="lg:justify-self-end">

                        <p className="max-w-[540px] text-[13px] leading-7 text-[#66736E] sm:text-[14px]">

                            The SmartGuard dashboard brings device condition,
                            electrical telemetry, alerts, energy activity and
                            command visibility together in one responsive
                            workspace.

                        </p>

                    </div>

                </motion.div>

                {/* =================================================
                    MAIN CONTENT
                ================================================= */}

                <div className="mt-14 grid gap-8 xl:grid-cols-[1.34fr_0.66fr] xl:items-center">

                    {/* =================================================
                        DASHBOARD PREVIEW
                    ================================================= */}

                    <motion.div
                        initial={
                            reduceMotion
                                ? false
                                : {
                                    opacity: 0,
                                    x: -30,
                                    scale: 0.985,
                                }
                        }
                        whileInView={{
                            opacity: 1,
                            x: 0,
                            scale: 1,
                        }}
                        viewport={{
                            once: true,
                            amount: 0.18,
                        }}
                        transition={{
                            duration: 0.8,
                            ease: [
                                0.22,
                                1,
                                0.36,
                                1,
                            ],
                        }}
                        className="relative"
                    >

                        {/* preview shadow */}

                        <div className="absolute inset-x-[8%] bottom-[-34px] h-[70px] rounded-full bg-[#153D30]/10 blur-[42px]" />

                        <div className="relative overflow-hidden rounded-[24px] border border-[#C9D5D0] bg-[#E9EEEB] p-[7px] shadow-[0_25px_75px_rgba(20,45,36,0.14)]">

                            <div className="overflow-hidden rounded-[18px] border border-[#D6DFDB] bg-[#F8FAF9]">

                                <div className="grid min-h-[610px] grid-cols-[62px_1fr] sm:grid-cols-[72px_1fr]">

                                    {/* =================================================
                                        MINI SIDEBAR
                                    ================================================= */}

                                    <div className="flex flex-col items-center border-r border-[#DCE4E1] bg-[#183B31] px-2 py-4">

                                        <div className="flex size-9 items-center justify-center rounded-[10px] bg-[#214A3E] text-[#74E7B7]">

                                            <ShieldCheck className="size-[17px]" />

                                        </div>

                                        <div className="mt-8 flex flex-1 flex-col items-center gap-2">

                                            <PreviewNavIcon
                                                active
                                                icon={
                                                    <LayoutDashboard className="size-[14px]" />
                                                }
                                            />

                                            <PreviewNavIcon
                                                icon={
                                                    <PlugZap className="size-[14px]" />
                                                }
                                            />

                                            <PreviewNavIcon
                                                icon={
                                                    <Activity className="size-[14px]" />
                                                }
                                            />

                                            <PreviewNavIcon
                                                icon={
                                                    <Bell className="size-[14px]" />
                                                }
                                            />

                                            <PreviewNavIcon
                                                icon={
                                                    <History className="size-[14px]" />
                                                }
                                            />

                                        </div>

                                        <div className="flex size-8 items-center justify-center rounded-full border border-white/10 bg-white/[0.06] text-[8px] font-bold text-white/70">
                                            SG
                                        </div>

                                    </div>

                                    {/* =================================================
                                        DASHBOARD BODY
                                    ================================================= */}

                                    <div className="min-w-0 p-4 sm:p-5">

                                        {/* TOP BAR */}

                                        <div className="flex items-center justify-between gap-4">

                                            <div>

                                                <p className="text-[8px] font-medium uppercase tracking-[0.11em] text-[#84918C]">
                                                    Dashboard
                                                </p>

                                                <h3 className="mt-1 text-[16px] font-semibold tracking-[-0.025em] text-[#17211D] sm:text-[18px]">
                                                    Good morning
                                                </h3>

                                            </div>

                                            <div className="flex items-center gap-2">

                                                <div className="hidden items-center gap-2 rounded-[9px] border border-[#D6E0DC] bg-white px-3 py-2 sm:flex">

                                                    <span className="size-1.5 rounded-full bg-[#10B981]" />

                                                    <span className="text-[8px] font-semibold text-[#52615B]">
                                                        SG-002
                                                    </span>

                                                    <ChevronDown className="size-3 text-[#98A39F]" />

                                                </div>

                                                <div className="flex size-8 items-center justify-center rounded-[9px] border border-[#D6E0DC] bg-white text-[#68756F]">

                                                    <Bell className="size-[13px]" />

                                                </div>

                                            </div>

                                        </div>

                                        {/* =================================================
                                            PRIMARY GRID
                                        ================================================= */}

                                        <div className="mt-5 grid gap-3 lg:grid-cols-[1.3fr_0.7fr]">

                                            {/* ENERGY CARD */}

                                            <div className="rounded-[16px] border border-[#DDE5E2] bg-white p-4">

                                                <div className="flex items-start justify-between">

                                                    <div>

                                                        <p className="text-[8px] font-semibold uppercase tracking-[0.1em] text-[#83908B]">
                                                            Realtime Power
                                                        </p>

                                                        <div className="mt-2 flex items-end gap-1.5">

                                                            <span className="text-[26px] font-semibold tracking-[-0.045em] text-[#17211D]">
                                                                554
                                                            </span>

                                                            <span className="pb-[3px] text-[9px] font-semibold text-[#7D8984]">
                                                                W
                                                            </span>

                                                        </div>

                                                    </div>

                                                    <div className="flex size-8 items-center justify-center rounded-[9px] bg-[#E9FAF3] text-[#007A58]">

                                                        <Zap className="size-[14px]" />

                                                    </div>

                                                </div>

                                                {/* CHART */}

                                                <div className="mt-5 flex h-[105px] items-end gap-[3px]">

                                                    {chartBars.map(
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
                                                                            height:
                                                                                0,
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
                                                                        0.2 +
                                                                        index *
                                                                        0.018,
                                                                    duration:
                                                                        0.45,
                                                                }}
                                                                className="min-w-0 flex-1 rounded-t-[2px] bg-[#CDEEE1]"
                                                            />
                                                        ),
                                                    )}

                                                </div>

                                                <div className="mt-2 flex items-center justify-between text-[7px] text-[#A0ABA6]">

                                                    <span>
                                                        09:00
                                                    </span>

                                                    <span>
                                                        12:00
                                                    </span>

                                                    <span>
                                                        15:00
                                                    </span>

                                                    <span>
                                                        Now
                                                    </span>

                                                </div>

                                            </div>

                                            {/* DEVICE CONDITION */}

                                            <div className="rounded-[16px] border border-[#DDE5E2] bg-[#EFF7F3] p-4">

                                                <div className="flex items-start justify-between">

                                                    <div>

                                                        <p className="text-[8px] font-semibold uppercase tracking-[0.1em] text-[#788780]">
                                                            Device Condition
                                                        </p>

                                                        <p className="mt-2 text-[16px] font-semibold tracking-[-0.025em] text-[#183B31]">
                                                            Protected
                                                        </p>

                                                    </div>

                                                    <div className="flex size-8 items-center justify-center rounded-[9px] bg-[#DDF5EB] text-[#007A58]">

                                                        <ShieldCheck className="size-[15px]" />

                                                    </div>

                                                </div>

                                                <div className="mt-5 space-y-3">

                                                    <ConditionRow
                                                        label="Connection"
                                                        value="Online"
                                                        good
                                                    />

                                                    <ConditionRow
                                                        label="Relay"
                                                        value="On"
                                                    />

                                                    <ConditionRow
                                                        label="Safety"
                                                        value="Normal"
                                                        good
                                                    />

                                                </div>

                                                <div className="mt-5 rounded-[11px] border border-[#D8E9E1] bg-white/75 p-3">

                                                    <div className="flex items-center gap-2">

                                                        <span className="size-1.5 rounded-full bg-[#10B981]" />

                                                        <span className="text-[8px] font-semibold text-[#52615B]">
                                                            Hardware responding
                                                        </span>

                                                    </div>

                                                </div>

                                            </div>

                                        </div>

                                        {/* =================================================
                                            METRIC CARDS
                                        ================================================= */}

                                        <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">

                                            <DashboardMetric
                                                icon={
                                                    <Zap className="size-[13px]" />
                                                }
                                                label="Voltage"
                                                value="229.8 V"
                                            />

                                            <DashboardMetric
                                                icon={
                                                    <Gauge className="size-[13px]" />
                                                }
                                                label="Current"
                                                value="2.41 A"
                                            />

                                            <DashboardMetric
                                                icon={
                                                    <Thermometer className="size-[13px]" />
                                                }
                                                label="Temperature"
                                                value="37.4 °C"
                                            />

                                            <DashboardMetric
                                                icon={
                                                    <Wifi className="size-[13px]" />
                                                }
                                                label="Connection"
                                                value="Online"
                                            />

                                        </div>

                                        {/* =================================================
                                            LOWER GRID
                                        ================================================= */}

                                        <div className="mt-3 grid gap-3 lg:grid-cols-[1.18fr_0.82fr]">

                                            {/* DEVICES */}

                                            <div className="rounded-[16px] border border-[#DDE5E2] bg-white p-4">

                                                <div className="flex items-center justify-between">

                                                    <div>

                                                        <p className="text-[8px] font-semibold uppercase tracking-[0.1em] text-[#83908B]">
                                                            Devices
                                                        </p>

                                                        <p className="mt-1 text-[11px] font-semibold text-[#26342F]">
                                                            Connected equipment
                                                        </p>

                                                    </div>

                                                    <MoreHorizontal className="size-[15px] text-[#9AA59F]" />

                                                </div>

                                                <div className="mt-4 grid gap-2 sm:grid-cols-3">

                                                    {miniDevices.map(
                                                        (
                                                            device,
                                                        ) => (
                                                            <div
                                                                key={
                                                                    device.name
                                                                }
                                                                className="rounded-[11px] border border-[#E0E7E4] bg-[#F8FAF9] p-3"
                                                            >

                                                                <div className="flex size-7 items-center justify-center rounded-[8px] bg-[#E7F6F0] text-[#007A58]">

                                                                    {
                                                                        device.icon
                                                                    }

                                                                </div>

                                                                <p className="mt-3 truncate text-[8.5px] font-semibold text-[#26342F]">
                                                                    {
                                                                        device.name
                                                                    }
                                                                </p>

                                                                <p className="mt-1 truncate text-[7px] text-[#89948F]">
                                                                    {
                                                                        device.room
                                                                    }
                                                                </p>

                                                                <div className="mt-3 flex items-center justify-between">

                                                                    <span className="text-[7px] font-semibold text-[#007A58]">
                                                                        {
                                                                            device.status
                                                                        }
                                                                    </span>

                                                                    <span className="text-[7px] font-semibold text-[#69756F]">
                                                                        {
                                                                            device.power
                                                                        }
                                                                    </span>

                                                                </div>

                                                            </div>
                                                        ),
                                                    )}

                                                </div>

                                            </div>

                                            {/* SAFETY SUMMARY */}

                                            <div className="relative overflow-hidden rounded-[16px] bg-[#193C32] p-4 text-white">

                                                <div className="absolute -right-10 -top-10 size-32 rounded-full border border-white/[0.05]" />

                                                <div className="absolute -right-4 -top-4 size-20 rounded-full border border-white/[0.05]" />

                                                <div className="relative">

                                                    <div className="flex items-start justify-between">

                                                        <div className="flex size-8 items-center justify-center rounded-[9px] bg-white/[0.08] text-[#65E6B4]">

                                                            <ShieldCheck className="size-[14px]" />

                                                        </div>

                                                        <span className="text-[7px] font-semibold uppercase tracking-[0.11em] text-white/35">
                                                            Safety
                                                        </span>

                                                    </div>

                                                    <p className="mt-5 text-[15px] font-semibold tracking-[-0.02em]">
                                                        System Normal
                                                    </p>

                                                    <p className="mt-1 text-[8px] leading-4 text-white/45">
                                                        No active safety events detected.
                                                    </p>

                                                    <div className="mt-5 flex items-center gap-2">

                                                        <span className="relative flex size-2">

                                                            <span className="absolute inline-flex size-full animate-ping rounded-full bg-[#4ADEA8] opacity-40" />

                                                            <span className="relative inline-flex size-2 rounded-full bg-[#4ADEA8]" />

                                                        </span>

                                                        <span className="text-[8px] font-semibold text-[#A7F3D5]">
                                                            Protected
                                                        </span>

                                                    </div>

                                                </div>

                                            </div>

                                        </div>

                                    </div>

                                </div>

                            </div>

                        </div>

                    </motion.div>

                    {/* =================================================
                        RIGHT INFORMATION
                    ================================================= */}

                    <motion.div
                        initial={
                            reduceMotion
                                ? false
                                : {
                                    opacity: 0,
                                    x: 30,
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
                            delay: 0.12,
                            ease: [
                                0.22,
                                1,
                                0.36,
                                1,
                            ],
                        }}
                        className="xl:pl-6"
                    >

                        <div className="inline-flex items-center gap-2 rounded-full border border-[#BBD0C7] bg-white/70 px-3.5 py-2">

                            <span className="relative flex size-2">

                                <span className="absolute inline-flex size-full animate-ping rounded-full bg-[#10B981] opacity-35" />

                                <span className="relative inline-flex size-2 rounded-full bg-[#10B981]" />

                            </span>

                            <span className="text-[9px] font-bold uppercase tracking-[0.12em] text-[#496058]">
                                Live System View
                            </span>

                        </div>

                        <h3 className="mt-6 max-w-[490px] text-[30px] font-semibold leading-[1.05] tracking-[-0.04em] text-[#17211D] sm:text-[36px]">

                            Designed to make complex electrical data easier to understand.

                        </h3>

                        <p className="mt-5 max-w-[500px] text-[13px] leading-7 text-[#66736E]">

                            Instead of spreading critical information across
                            multiple screens, SmartGuard places the most important
                            device data in one clear workspace.

                        </p>

                        {/* =================================================
                            FEATURE POINTS
                        ================================================= */}

                        <div className="mt-8 space-y-3">

                            <MonitoringPoint
                                icon={
                                    <Activity className="size-[16px]" />
                                }
                                title="Realtime telemetry"
                                description="See changing electrical measurements without leaving the dashboard."
                            />

                            <MonitoringPoint
                                icon={
                                    <ShieldCheck className="size-[16px]" />
                                }
                                title="Safety state visibility"
                                description="Immediately see whether the selected SmartGuard device is normal, offline or requires attention."
                            />

                            <MonitoringPoint
                                icon={
                                    <BarChart3 className="size-[16px]" />
                                }
                                title="Energy and history"
                                description="Move from current values to historical data and longer-term usage analysis."
                            />

                            <MonitoringPoint
                                icon={
                                    <AlertTriangle className="size-[16px]" />
                                }
                                title="Alerts and command status"
                                description="Keep important events and remote-request results visible and traceable."
                            />

                        </div>

                        {/* =================================================
                            CTA
                        ================================================= */}

                        <div className="mt-9 flex flex-col gap-3 sm:flex-row xl:flex-col 2xl:flex-row">

                            <Link
                                href={
                                    signedIn
                                        ? "/dashboard"
                                        : "/login"
                                }
                                className="group inline-flex h-[50px] items-center justify-center gap-3 rounded-full bg-[#007A58] px-6 text-[10px] font-bold text-white shadow-[0_12px_30px_rgba(0,122,88,0.18)] transition hover:-translate-y-[1px] hover:bg-[#00664A]"
                            >
                                {signedIn
                                    ? "Open Dashboard"
                                    : "View SmartGuard Dashboard"}

                                <ArrowRight className="size-[15px] transition-transform duration-200 group-hover:translate-x-1" />

                            </Link>

                            <Link
                                href="#about"
                                className="inline-flex h-[50px] items-center justify-center rounded-full border border-[#C6D1CD] bg-white px-6 text-[10px] font-semibold text-[#46544F] transition hover:border-[#9EB0A9] hover:bg-[#FAFBFA]"
                            >
                                Learn About SmartGuard
                            </Link>

                        </div>

                    </motion.div>

                </div>

                {/* =================================================
                    LOWER INFORMATION RAIL
                ================================================= */}

                <motion.div
                    initial={
                        reduceMotion
                            ? false
                            : {
                                opacity: 0,
                                y: 20,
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
                    className="mt-16 grid gap-px overflow-hidden rounded-[16px] border border-[#D6DFDB] bg-[#D6DFDB] sm:grid-cols-2 lg:grid-cols-4"
                >

                    <SystemStat
                        label="Telemetry"
                        value="Realtime"
                        description="Live measurements"
                    />

                    <SystemStat
                        label="Protection"
                        value="Hardware-first"
                        description="Local safety authority"
                    />

                    <SystemStat
                        label="Devices"
                        value="Multi-device"
                        description="One account workspace"
                    />

                    <SystemStat
                        label="Commands"
                        value="Auditable"
                        description="Request to acknowledgement"
                    />

                </motion.div>

            </div>

        </section>
    );
}

/* ============================================================
   PREVIEW NAV ICON
============================================================ */

function PreviewNavIcon({
    icon,
    active = false,
}: {
    icon:
    ReactNode;

    active?:
    boolean;
}) {
    return (
        <div
            className={[
                "flex size-9 items-center justify-center rounded-[9px]",
                active
                    ? "bg-[#2C594C] text-[#86F0C5]"
                    : "text-white/40",
            ].join(" ")}
        >
            {icon}
        </div>
    );
}

/* ============================================================
   DASHBOARD METRIC
============================================================ */

function DashboardMetric({
    icon,
    label,
    value,
}: {
    icon:
    ReactNode;

    label:
    string;

    value:
    string;
}) {
    return (
        <div className="rounded-[13px] border border-[#DDE5E2] bg-white p-3">

            <div className="flex items-center gap-2 text-[#007A58]">

                {icon}

                <span className="text-[7.5px] font-medium text-[#89948F]">
                    {label}
                </span>

            </div>

            <p className="mt-3 text-[11px] font-semibold tracking-[-0.015em] text-[#26342F]">
                {value}
            </p>

        </div>
    );
}

/* ============================================================
   CONDITION ROW
============================================================ */

function ConditionRow({
    label,
    value,
    good = false,
}: {
    label:
    string;

    value:
    string;

    good?:
    boolean;
}) {
    return (
        <div className="flex items-center justify-between">

            <span className="text-[8px] text-[#7E8A85]">
                {label}
            </span>

            <div className="flex items-center gap-1.5">

                {good ? (
                    <span className="size-1.5 rounded-full bg-[#10B981]" />
                ) : null}

                <span className="text-[8px] font-semibold text-[#3F4E48]">
                    {value}
                </span>

            </div>

        </div>
    );
}

/* ============================================================
   MONITORING POINT
============================================================ */

function MonitoringPoint({
    icon,
    title,
    description,
}: {
    icon:
    ReactNode;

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
                        x: 4,
                    }
            }
            transition={{
                type: "spring",
                stiffness: 280,
                damping: 22,
            }}
            className="group flex items-start gap-4 rounded-[14px] border border-transparent p-3 transition-colors hover:border-[#D7E1DD] hover:bg-white/65"
        >

            <div className="flex size-10 shrink-0 items-center justify-center rounded-[10px] border border-[#CDE0D8] bg-[#E8F5F0] text-[#007A58]">
                {icon}
            </div>

            <div>

                <p className="text-[11px] font-semibold text-[#26342F]">
                    {title}
                </p>

                <p className="mt-1 text-[10px] leading-5 text-[#74817C]">
                    {description}
                </p>

            </div>

        </motion.div>
    );
}

/* ============================================================
   SYSTEM STAT
============================================================ */

function SystemStat({
    label,
    value,
    description,
}: {
    label:
    string;

    value:
    string;

    description:
    string;
}) {
    return (
        <div className="bg-white px-5 py-5">

            <p className="text-[8px] font-bold uppercase tracking-[0.12em] text-[#8B9692]">
                {label}
            </p>

            <p className="mt-2 text-[14px] font-semibold tracking-[-0.02em] text-[#26342F]">
                {value}
            </p>

            <p className="mt-1 text-[8.5px] text-[#8B9692]">
                {description}
            </p>

        </div>
    );
}
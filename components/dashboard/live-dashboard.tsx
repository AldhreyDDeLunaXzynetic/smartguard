"use client";

import {
    Activity,
    BellRing,
    Gauge,
    PlugZap,
    Power,
    ShieldCheck,
    Thermometer,
    Wifi,
} from "lucide-react";

import {
    Area,
    AreaChart,
    CartesianGrid,
    ResponsiveContainer,
    Tooltip,
    XAxis,
    YAxis,
} from "recharts";

import {
    AnimatePresence,
    motion,
} from "motion/react";

import {
    useEffect,
    useMemo,
    useState,
} from "react";

import { createClient } from "@/lib/supabase/client";

/* ============================================================
   TYPES
============================================================ */

type Device = {
    id: string;
    device_code: string;
    name: string;
    location: string | null;
    remote_on_allowed: boolean;
    relay_on: boolean;
    safety_state: string;
    trip_reason: string | null;
    last_seen: string | null;
};

type TelemetryRow = {
    voltage_v: number | string | null;
    current_a: number | string | null;
    temp_c: number | string | null;
    power_w: number | string | null;
    energy_wh: number | string | null;
    relay_on: boolean;
    safety_state: string;
    uptime_s: number | null;
    ts: string;
};

type Props = {
    device: Device;
    initialTelemetry: TelemetryRow[];
    initialActiveAlerts: number;
};

/* ============================================================
   MAIN COMPONENT
============================================================ */

export function LiveDashboard({
    device: initialDevice,
    initialTelemetry,
    initialActiveAlerts,
}: Props) {
    const [device, setDevice] =
        useState<Device>(initialDevice);

    const [telemetry, setTelemetry] =
        useState<TelemetryRow[]>(
            normalizeTelemetry(initialTelemetry)
        );

    const [activeAlerts] =
        useState(initialActiveAlerts);

    const [realtimeStatus, setRealtimeStatus] =
        useState("CONNECTING");

    const [now, setNow] =
        useState(Date.now());

    /* ==========================================================
       CLOCK
  
       Re-evaluates the device heartbeat every second so an old
       telemetry timestamp automatically changes ONLINE → OFFLINE.
    ========================================================== */

    useEffect(() => {
        const timer = window.setInterval(() => {
            setNow(Date.now());
        }, 1000);

        return () => {
            window.clearInterval(timer);
        };
    }, []);

    /* ==========================================================
       SUPABASE REALTIME
    ========================================================== */

    useEffect(() => {
        const supabase = createClient();

        let cancelled = false;

        let channel:
            | ReturnType<typeof supabase.channel>
            | null = null;

        async function startRealtime() {
            setRealtimeStatus(
                "AUTHENTICATING"
            );

            const {
                data: { session },
                error: sessionError,
            } =
                await supabase.auth.getSession();

            if (cancelled) {
                return;
            }

            if (
                sessionError ||
                !session?.access_token
            ) {
                console.warn(
                    "[SmartGuard] Realtime authentication unavailable:",
                    sessionError
                );

                setRealtimeStatus(
                    "AUTH_MISSING"
                );

                return;
            }

            /*
             * Give Supabase Realtime the authenticated
             * user's JWT so RLS works for Postgres Changes.
             */
            try {
                await supabase.realtime.setAuth(
                    session.access_token
                );
            } catch (error) {
                console.warn(
                    "[SmartGuard] Unable to authenticate Realtime:",
                    error
                );

                setRealtimeStatus(
                    "AUTH_MISSING"
                );

                return;
            }

            if (cancelled) {
                return;
            }

            setRealtimeStatus(
                "CONNECTING"
            );

            channel = supabase
                .channel(
                    `smartguard-device-${device.id}`
                )

                /* ----------------------------------------------------
                   TELEMETRY INSERT
                ---------------------------------------------------- */

                .on(
                    "postgres_changes",
                    {
                        event: "INSERT",
                        schema: "public",
                        table: "telemetry",
                        filter: `device_id=eq.${device.id}`,
                    },
                    (payload) => {
                        console.log(
                            "[SmartGuard] Realtime telemetry received",
                            payload.new
                        );

                        const next =
                            normalizeTelemetryRow(
                                payload.new as TelemetryRow
                            );

                        applyTelemetry(
                            next,
                            setTelemetry,
                            setDevice
                        );

                        setNow(Date.now());
                    }
                )

                /* ----------------------------------------------------
                   DEVICE UPDATE
                ---------------------------------------------------- */

                .on(
                    "postgres_changes",
                    {
                        event: "UPDATE",
                        schema: "public",
                        table: "devices",
                        filter: `id=eq.${device.id}`,
                    },
                    (payload) => {
                        console.log(
                            "[SmartGuard] Device state updated",
                            payload.new
                        );

                        const updated =
                            payload.new as Device;

                        setDevice((current) => ({
                            ...current,
                            ...updated,
                        }));

                        setNow(Date.now());
                    }
                )

                /* ----------------------------------------------------
                   CONNECTION STATUS
                ---------------------------------------------------- */

                .subscribe(
                    (
                        status,
                        error
                    ) => {
                        console.log(
                            "[SmartGuard Realtime]",
                            status
                        );

                        setRealtimeStatus(
                            status
                        );

                        /*
                         * IMPORTANT:
                         *
                         * Do not use console.error here.
                         *
                         * Next.js development mode can display a large red
                         * overlay for recoverable WebSocket transport
                         * interruptions.
                         */
                        if (
                            status ===
                            "CHANNEL_ERROR" ||
                            status ===
                            "TIMED_OUT"
                        ) {
                            console.warn(
                                "[SmartGuard] Realtime transport temporarily unavailable. Fallback synchronization remains active.",
                                error
                            );
                        }

                        if (
                            status ===
                            "SUBSCRIBED"
                        ) {
                            console.log(
                                "[SmartGuard] Realtime connected."
                            );
                        }
                    }
                );
        }

        void startRealtime();

        return () => {
            cancelled = true;

            if (channel) {
                void supabase.removeChannel(
                    channel
                );
            }
        };
    }, [device.id]);

    /* ==========================================================
       FALLBACK DATABASE SYNCHRONIZATION
  
       Realtime remains the primary mechanism.
  
       Every 5 seconds we also check the latest telemetry/device
       record.
  
       This means a temporary WebSocket failure does not make the
       SmartGuard dashboard unusable.
    ========================================================== */

    useEffect(() => {
        const supabase = createClient();

        let cancelled = false;
        let running = false;

        async function fallbackSync() {
            /*
             * Prevent overlapping requests.
             */
            if (
                cancelled ||
                running
            ) {
                return;
            }

            running = true;

            try {
                /* ----------------------------------------
                   Latest telemetry
                ---------------------------------------- */

                const {
                    data: latestTelemetry,
                    error: telemetryError,
                } = await supabase
                    .from("telemetry")
                    .select(`
            voltage_v,
            current_a,
            temp_c,
            power_w,
            energy_wh,
            relay_on,
            safety_state,
            uptime_s,
            ts
          `)
                    .eq(
                        "device_id",
                        device.id
                    )
                    .order("ts", {
                        ascending: false,
                    })
                    .limit(1)
                    .maybeSingle();

                if (
                    telemetryError
                ) {
                    console.warn(
                        "[SmartGuard] Fallback telemetry synchronization failed:",
                        telemetryError
                    );
                }

                if (
                    !cancelled &&
                    latestTelemetry
                ) {
                    const next =
                        normalizeTelemetryRow(
                            latestTelemetry as TelemetryRow
                        );

                    applyTelemetry(
                        next,
                        setTelemetry,
                        setDevice
                    );

                    setNow(Date.now());
                }

                /* ----------------------------------------
                   Latest device state
                ---------------------------------------- */

                const {
                    data: latestDevice,
                    error: deviceError,
                } = await supabase
                    .from("devices")
                    .select(`
            id,
            device_code,
            name,
            location,
            remote_on_allowed,
            relay_on,
            safety_state,
            trip_reason,
            last_seen
          `)
                    .eq(
                        "id",
                        device.id
                    )
                    .maybeSingle();

                if (
                    deviceError
                ) {
                    console.warn(
                        "[SmartGuard] Fallback device synchronization failed:",
                        deviceError
                    );
                }

                if (
                    !cancelled &&
                    latestDevice
                ) {
                    setDevice(
                        (current) => ({
                            ...current,
                            ...(latestDevice as Device),
                        })
                    );
                }
            } catch (error) {
                console.warn(
                    "[SmartGuard] Temporary fallback synchronization problem:",
                    error
                );
            } finally {
                running = false;
            }
        }

        /*
         * Run once shortly after component starts.
         */
        const initialTimer =
            window.setTimeout(() => {
                void fallbackSync();
            }, 1000);

        /*
         * Continue every 5 seconds.
         */
        const interval =
            window.setInterval(() => {
                void fallbackSync();
            }, 5000);

        return () => {
            cancelled = true;

            window.clearTimeout(
                initialTimer
            );

            window.clearInterval(
                interval
            );
        };
    }, [device.id]);

    /* ==========================================================
       CURRENT TELEMETRY
    ========================================================== */

    const latest =
        telemetry.length > 0
            ? telemetry[
            telemetry.length - 1
            ]
            : null;

    /*
     * Telemetry itself acts as heartbeat.
     *
     * If no telemetry exists, device.last_seen is fallback.
     */
    const heartbeatTimestamp =
        latest?.ts ??
        device.last_seen;

    /* ==========================================================
       ONLINE / OFFLINE
    ========================================================== */

    const isOnline =
        useMemo(() => {
            if (
                !heartbeatTimestamp
            ) {
                return false;
            }

            const lastSeen =
                new Date(
                    heartbeatTimestamp
                ).getTime();

            if (
                Number.isNaN(
                    lastSeen
                )
            ) {
                return false;
            }

            /*
             * Development threshold:
             * 30 seconds without telemetry = OFFLINE.
             */
            return (
                now -
                lastSeen <
                30_000
            );
        }, [
            heartbeatTimestamp,
            now,
        ]);

    /* ==========================================================
       SAFETY DISPLAY STATE
    ========================================================== */

    const visibleSafetyState =
        !isOnline
            ? "OFFLINE"
            : latest?.safety_state ??
            device.safety_state ??
            "OFFLINE";

    /* ==========================================================
       CHART DATA
    ========================================================== */

    const chartData =
        telemetry.map(
            (row) => ({
                time:
                    formatChartTime(
                        row.ts
                    ),

                power:
                    row.power_w != null
                        ? Number(
                            row.power_w
                        )
                        : 0,

                voltage:
                    row.voltage_v != null
                        ? Number(
                            row.voltage_v
                        )
                        : 0,

                current:
                    row.current_a != null
                        ? Number(
                            row.current_a
                        )
                        : 0,

                temperature:
                    row.temp_c != null
                        ? Number(
                            row.temp_c
                        )
                        : 0,
            })
        );

    const lastUpdated =
        latest?.ts ??
        device.last_seen;

    const realtimeConnected =
        realtimeStatus ===
        "SUBSCRIBED";

    /* ==========================================================
       UI
    ========================================================== */

    return (
        <>
            {/* =====================================================
          PAGE HEADING
      ===================================================== */}

            <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
                <div>
                    <p className="text-sm font-bold text-emerald-600">
                        System Overview
                    </p>

                    <h1 className="mt-1 text-3xl font-bold tracking-tight text-slate-950">
                        SmartGuard Dashboard
                    </h1>

                    <p className="mt-2 text-sm text-slate-500">
                        Live monitoring and
                        electrical safety control.
                    </p>
                </div>

                <SystemStatus
                    online={isOnline}
                    lastSeen={
                        lastUpdated
                    }
                />
            </div>

            {/* =====================================================
          TOP STATUS CARDS
      ===================================================== */}

            <section className="mt-8 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <StatusCard
                    label="Devices"
                    value="1"
                    helper="Assigned device"
                    icon={
                        <PlugZap className="h-5 w-5" />
                    }
                />

                <StatusCard
                    label="Online"
                    value={
                        isOnline
                            ? "1"
                            : "0"
                    }
                    helper={
                        isOnline
                            ? "Receiving telemetry"
                            : "No recent telemetry"
                    }
                    icon={
                        <Wifi className="h-5 w-5" />
                    }
                />

                <StatusCard
                    label="Live Power"
                    value={formatReading(
                        latest?.power_w,
                        "W",
                        1
                    )}
                    helper={
                        lastUpdated
                            ? `Updated ${formatLastSeen(
                                lastUpdated,
                                now
                            )}`
                            : "Waiting for telemetry"
                    }
                    icon={
                        <Power className="h-5 w-5" />
                    }
                />

                <StatusCard
                    label="Active Alerts"
                    value={String(
                        activeAlerts
                    )}
                    helper={
                        activeAlerts === 0
                            ? "No active faults"
                            : "Requires attention"
                    }
                    icon={
                        <BellRing className="h-5 w-5" />
                    }
                />
            </section>

            {/* =====================================================
          MAIN GRID
      ===================================================== */}

            <section className="mt-6 grid gap-6 xl:grid-cols-[1.4fr_0.6fr]">
                {/* ===================================================
            LEFT PANEL
        =================================================== */}

                <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                    <div className="flex flex-wrap items-center justify-between gap-4">
                        <div>
                            <h2 className="font-bold text-slate-950">
                                Live Electrical Status
                            </h2>

                            <p className="mt-1 text-sm text-slate-500">
                                {device.device_code}
                                {" · "}
                                {device.name}
                            </p>
                        </div>

                        <SafetyBadge
                            state={
                                visibleSafetyState
                            }
                        />
                    </div>

                    {/* ===============================================
              MEASUREMENTS
          =============================================== */}

                    <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                        <Measurement
                            icon={
                                <Gauge className="h-5 w-5" />
                            }
                            label="Voltage"
                            value={formatReading(
                                latest?.voltage_v,
                                "V",
                                1
                            )}
                        />

                        <Measurement
                            icon={
                                <Activity className="h-5 w-5" />
                            }
                            label="Current"
                            value={formatReading(
                                latest?.current_a,
                                "A",
                                2
                            )}
                        />

                        <Measurement
                            icon={
                                <Power className="h-5 w-5" />
                            }
                            label="Power"
                            value={formatReading(
                                latest?.power_w,
                                "W",
                                1
                            )}
                        />

                        <Measurement
                            icon={
                                <Thermometer className="h-5 w-5" />
                            }
                            label="Temperature"
                            value={formatReading(
                                latest?.temp_c,
                                "°C",
                                1
                            )}
                        />
                    </div>

                    {/* ===============================================
              LIVE POWER CHART
          =============================================== */}

                    <div className="mt-6 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
                        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
                            <div>
                                <h3 className="text-sm font-bold text-slate-900">
                                    Live Power
                                </h3>

                                <p className="mt-1 text-xs text-slate-400">
                                    Latest 60 telemetry
                                    samples
                                </p>
                            </div>

                            <RealtimeIndicator
                                status={
                                    realtimeStatus
                                }
                                online={
                                    isOnline
                                }
                            />
                        </div>

                        {chartData.length >
                            1 ? (
                            <div className="h-72 w-full">
                                <ResponsiveContainer
                                    width="100%"
                                    height="100%"
                                >
                                    <AreaChart
                                        data={
                                            chartData
                                        }
                                        margin={{
                                            top: 8,
                                            right: 8,
                                            left: -20,
                                            bottom: 0,
                                        }}
                                    >
                                        <defs>
                                            <linearGradient
                                                id="powerGradient"
                                                x1="0"
                                                y1="0"
                                                x2="0"
                                                y2="1"
                                            >
                                                <stop
                                                    offset="5%"
                                                    stopColor="#10b981"
                                                    stopOpacity={
                                                        0.25
                                                    }
                                                />

                                                <stop
                                                    offset="95%"
                                                    stopColor="#10b981"
                                                    stopOpacity={
                                                        0
                                                    }
                                                />
                                            </linearGradient>
                                        </defs>

                                        <CartesianGrid
                                            strokeDasharray="3 3"
                                            stroke="#e2e8f0"
                                            vertical={
                                                false
                                            }
                                        />

                                        <XAxis
                                            dataKey="time"
                                            tick={{
                                                fontSize: 11,
                                                fill:
                                                    "#94a3b8",
                                            }}
                                            tickLine={
                                                false
                                            }
                                            axisLine={
                                                false
                                            }
                                            minTickGap={
                                                24
                                            }
                                        />

                                        <YAxis
                                            tick={{
                                                fontSize: 11,
                                                fill:
                                                    "#94a3b8",
                                            }}
                                            tickLine={
                                                false
                                            }
                                            axisLine={
                                                false
                                            }
                                            width={58}
                                            unit=" W"
                                        />

                                        <Tooltip
                                            contentStyle={{
                                                borderRadius:
                                                    "12px",
                                                border:
                                                    "1px solid #e2e8f0",
                                                boxShadow:
                                                    "0 10px 30px rgba(15,23,42,0.08)",
                                            }}
                                            formatter={(
                                                value
                                            ) => [
                                                    `${Number(
                                                        value
                                                    ).toFixed(
                                                        1
                                                    )} W`,
                                                    "Power",
                                                ]}
                                        />

                                        <Area
                                            type="monotone"
                                            dataKey="power"
                                            stroke="#10b981"
                                            strokeWidth={
                                                2.5
                                            }
                                            fill="url(#powerGradient)"
                                            isAnimationActive
                                            animationDuration={
                                                350
                                            }
                                        />
                                    </AreaChart>
                                </ResponsiveContainer>
                            </div>
                        ) : (
                            <div className="flex h-72 items-center justify-center rounded-xl bg-slate-50">
                                <div className="text-center">
                                    <Activity className="mx-auto h-8 w-8 text-slate-300" />

                                    <p className="mt-3 text-sm font-semibold text-slate-600">
                                        Waiting for more
                                        telemetry
                                    </p>

                                    <p className="mt-1 text-xs text-slate-400">
                                        Two or more samples
                                        are required for the
                                        chart.
                                    </p>
                                </div>
                            </div>
                        )}
                    </div>
                </div>

                {/* ===================================================
            RIGHT SAFETY PANEL
        =================================================== */}

                <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                    <h2 className="font-bold text-slate-950">
                        Safety Status
                    </h2>

                    <p className="mt-1 text-sm text-slate-500">
                        Current local protection
                        state
                    </p>

                    <div className="flex min-h-80 items-center justify-center">
                        <AnimatePresence mode="wait">
                            <motion.div
                                key={
                                    visibleSafetyState
                                }
                                initial={{
                                    opacity: 0,
                                    scale: 0.96,
                                }}
                                animate={{
                                    opacity: 1,
                                    scale: 1,
                                }}
                                exit={{
                                    opacity: 0,
                                    scale: 0.96,
                                }}
                                transition={{
                                    duration: 0.2,
                                }}
                            >
                                <SafetyState
                                    state={
                                        visibleSafetyState
                                    }
                                />
                            </motion.div>
                        </AnimatePresence>
                    </div>

                    <div className="border-t border-slate-100 pt-5">
                        <InfoRow
                            label="Relay"
                            value={
                                (
                                    latest?.relay_on ??
                                    device.relay_on
                                )
                                    ? "ON"
                                    : "OFF"
                            }
                        />

                        <InfoRow
                            label="Remote ON"
                            value={
                                device.remote_on_allowed
                                    ? "Allowed"
                                    : "Disabled"
                            }
                        />

                        <InfoRow
                            label="Realtime"
                            value={
                                realtimeConnected
                                    ? "Connected"
                                    : realtimeStatus
                            }
                        />

                        <InfoRow
                            label="Last telemetry"
                            value={
                                lastUpdated
                                    ? formatLastSeen(
                                        lastUpdated,
                                        now
                                    )
                                    : "Never"
                            }
                        />
                    </div>
                </div>
            </section>
        </>
    );
}

/* ============================================================
   TELEMETRY APPLY HELPER
============================================================ */

function applyTelemetry(
    next: TelemetryRow,
    setTelemetry: React.Dispatch<
        React.SetStateAction<
            TelemetryRow[]
        >
    >,
    setDevice: React.Dispatch<
        React.SetStateAction<Device>
    >
) {
    setTelemetry(
        (current) => {
            const exists =
                current.some(
                    (row) =>
                        row.ts ===
                        next.ts
                );

            if (exists) {
                return current;
            }

            return [
                ...current,
                next,
            ]
                .sort(
                    (a, b) =>
                        new Date(
                            a.ts
                        ).getTime() -
                        new Date(
                            b.ts
                        ).getTime()
                )
                .slice(-60);
        }
    );

    setDevice(
        (current) => ({
            ...current,

            last_seen:
                next.ts,

            relay_on:
                next.relay_on,

            safety_state:
                next.safety_state,
        })
    );
}

/* ============================================================
   NORMALIZATION
============================================================ */

function normalizeTelemetry(
    rows: TelemetryRow[]
) {
    return rows
        .map(
            normalizeTelemetryRow
        )
        .sort(
            (a, b) =>
                new Date(
                    a.ts
                ).getTime() -
                new Date(
                    b.ts
                ).getTime()
        );
}

function normalizeTelemetryRow(
    row: TelemetryRow
): TelemetryRow {
    return {
        ...row,

        voltage_v:
            row.voltage_v != null
                ? Number(
                    row.voltage_v
                )
                : null,

        current_a:
            row.current_a != null
                ? Number(
                    row.current_a
                )
                : null,

        temp_c:
            row.temp_c != null
                ? Number(
                    row.temp_c
                )
                : null,

        power_w:
            row.power_w != null
                ? Number(
                    row.power_w
                )
                : null,

        energy_wh:
            row.energy_wh != null
                ? Number(
                    row.energy_wh
                )
                : null,
    };
}

/* ============================================================
   FORMATTING
============================================================ */

function formatReading(
    value:
        | number
        | string
        | null
        | undefined,
    unit: string,
    decimals: number
) {
    if (value == null) {
        return `-- ${unit}`;
    }

    return `${Number(
        value
    ).toFixed(
        decimals
    )} ${unit}`;
}

function formatChartTime(
    value: string
) {
    return new Intl.DateTimeFormat(
        undefined,
        {
            hour: "2-digit",
            minute: "2-digit",
            second: "2-digit",
        }
    ).format(
        new Date(value)
    );
}

function formatLastSeen(
    value: string,
    now: number
) {
    const timestamp =
        new Date(
            value
        ).getTime();

    if (
        Number.isNaN(
            timestamp
        )
    ) {
        return "Unknown";
    }

    const seconds =
        Math.max(
            0,
            Math.floor(
                (now -
                    timestamp) /
                1000
            )
        );

    if (seconds < 5) {
        return "just now";
    }

    if (seconds < 60) {
        return `${seconds}s ago`;
    }

    const minutes =
        Math.floor(
            seconds / 60
        );

    if (minutes < 60) {
        return `${minutes}m ago`;
    }

    const hours =
        Math.floor(
            minutes / 60
        );

    if (hours < 24) {
        return `${hours}h ago`;
    }

    return new Intl.DateTimeFormat(
        undefined,
        {
            month: "short",
            day: "numeric",
            hour: "numeric",
            minute: "2-digit",
        }
    ).format(
        new Date(value)
    );
}

/* ============================================================
   REALTIME STATUS
============================================================ */

function RealtimeIndicator({
    status,
    online,
}: {
    status: string;
    online: boolean;
}) {
    if (
        status ===
        "AUTH_MISSING"
    ) {
        return (
            <div className="flex items-center gap-2 text-xs font-semibold text-red-600">
                <span className="h-2 w-2 rounded-full bg-red-500" />

                Authentication missing
            </div>
        );
    }

    if (
        status ===
        "AUTHENTICATING"
    ) {
        return (
            <div className="flex items-center gap-2 text-xs font-medium text-amber-600">
                <span className="h-2 w-2 animate-pulse rounded-full bg-amber-400" />

                Authenticating...
            </div>
        );
    }

    if (
        status ===
        "SUBSCRIBED"
    ) {
        return (
            <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
                <span className="relative flex h-2 w-2">
                    {online && (
                        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-500 opacity-50" />
                    )}

                    <span
                        className={`relative inline-flex h-2 w-2 rounded-full ${online
                            ? "bg-emerald-500"
                            : "bg-amber-400"
                            }`}
                    />
                </span>

                {online
                    ? "Live"
                    : "Connected · awaiting telemetry"}
            </div>
        );
    }

    if (
        status ===
        "CHANNEL_ERROR" ||
        status ===
        "TIMED_OUT"
    ) {
        return (
            <div className="flex items-center gap-2 text-xs font-medium text-amber-600">
                <span className="h-2 w-2 animate-pulse rounded-full bg-amber-400" />

                Realtime interrupted · fallback active
            </div>
        );
    }

    if (
        status ===
        "CLOSED"
    ) {
        return (
            <div className="flex items-center gap-2 text-xs font-medium text-amber-600">
                <span className="h-2 w-2 rounded-full bg-amber-400" />

                Reconnecting · fallback active
            </div>
        );
    }

    return (
        <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
            <span className="h-2 w-2 animate-pulse rounded-full bg-amber-400" />

            Connecting Realtime...
        </div>
    );
}

/* ============================================================
   SYSTEM STATUS
============================================================ */

function SystemStatus({
    online,
    lastSeen,
}: {
    online: boolean;
    lastSeen: string | null;
}) {
    return (
        <motion.div
            layout
            className={`inline-flex self-start items-center gap-2 rounded-full border px-3 py-2 text-xs font-bold ${online
                ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                : "border-slate-200 bg-slate-100 text-slate-500"
                }`}
        >
            <span className="relative flex h-2 w-2">
                {online && (
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-500 opacity-50" />
                )}

                <span
                    className={`relative inline-flex h-2 w-2 rounded-full ${online
                        ? "bg-emerald-500"
                        : "bg-slate-400"
                        }`}
                />
            </span>

            {online
                ? "Device online"
                : lastSeen
                    ? "Device offline"
                    : "Awaiting device"}
        </motion.div>
    );
}

/* ============================================================
   STATUS CARD
============================================================ */

function StatusCard({
    label,
    value,
    helper,
    icon,
}: {
    label: string;
    value: string;
    helper: string;
    icon: React.ReactNode;
}) {
    return (
        <motion.article
            layout
            whileHover={{
                y: -3,
            }}
            transition={{
                duration: 0.18,
            }}
            className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
        >
            <div className="flex items-start justify-between">
                <div>
                    <p className="text-sm font-semibold text-slate-500">
                        {label}
                    </p>

                    <AnimatePresence
                        mode="popLayout"
                    >
                        <motion.p
                            key={value}
                            initial={{
                                opacity: 0,
                                y: 5,
                            }}
                            animate={{
                                opacity: 1,
                                y: 0,
                            }}
                            exit={{
                                opacity: 0,
                                y: -5,
                            }}
                            transition={{
                                duration: 0.16,
                            }}
                            className="mt-3 text-3xl font-bold tracking-tight text-slate-950"
                        >
                            {value}
                        </motion.p>
                    </AnimatePresence>

                    <p className="mt-2 text-xs text-slate-400">
                        {helper}
                    </p>
                </div>

                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
                    {icon}
                </div>
            </div>
        </motion.article>
    );
}

/* ============================================================
   MEASUREMENT
============================================================ */

function Measurement({
    icon,
    label,
    value,
}: {
    icon: React.ReactNode;
    label: string;
    value: string;
}) {
    return (
        <motion.div
            layout
            className="rounded-xl border border-slate-100 bg-slate-50 p-4"
        >
            <div className="text-emerald-600">
                {icon}
            </div>

            <p className="mt-4 text-xs font-semibold text-slate-400">
                {label}
            </p>

            <AnimatePresence
                mode="popLayout"
            >
                <motion.p
                    key={value}
                    initial={{
                        opacity: 0,
                        y: 4,
                    }}
                    animate={{
                        opacity: 1,
                        y: 0,
                    }}
                    exit={{
                        opacity: 0,
                        y: -4,
                    }}
                    transition={{
                        duration: 0.16,
                    }}
                    className="mt-1 text-xl font-bold text-slate-950"
                >
                    {value}
                </motion.p>
            </AnimatePresence>
        </motion.div>
    );
}

/* ============================================================
   SAFETY BADGE
============================================================ */

function SafetyBadge({
    state,
}: {
    state: string;
}) {
    const styles: Record<
        string,
        string
    > = {
        NORMAL:
            "bg-emerald-50 text-emerald-700",

        WARNING:
            "bg-amber-50 text-amber-700",

        TRIPPED:
            "bg-red-50 text-red-700",

        OFFLINE:
            "bg-slate-100 text-slate-600",
    };

    return (
        <span
            className={`rounded-full px-3 py-1 text-xs font-bold ${styles[state] ??
                styles.OFFLINE
                }`}
        >
            {state}
        </span>
    );
}

/* ============================================================
   SAFETY STATE
============================================================ */

function SafetyState({
    state,
}: {
    state: string;
}) {
    if (
        state ===
        "TRIPPED"
    ) {
        return (
            <div className="text-center">
                <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-red-50">
                    <ShieldCheck className="h-10 w-10 text-red-600" />
                </div>

                <p className="mt-5 text-xl font-bold text-red-700">
                    Tripped
                </p>

                <p className="mt-2 max-w-xs text-sm leading-6 text-slate-500">
                    SmartGuard forced the
                    outlet OFF because a
                    critical condition was
                    detected.
                </p>
            </div>
        );
    }

    if (
        state ===
        "WARNING"
    ) {
        return (
            <div className="text-center">
                <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-amber-50">
                    <ShieldCheck className="h-10 w-10 text-amber-600" />
                </div>

                <p className="mt-5 text-xl font-bold text-amber-700">
                    Warning
                </p>

                <p className="mt-2 max-w-xs text-sm leading-6 text-slate-500">
                    One or more electrical
                    readings are approaching
                    a configured safety
                    limit.
                </p>
            </div>
        );
    }

    if (
        state ===
        "OFFLINE"
    ) {
        return (
            <div className="text-center">
                <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-slate-100">
                    <Wifi className="h-10 w-10 text-slate-400" />
                </div>

                <p className="mt-5 text-xl font-bold text-slate-700">
                    Offline
                </p>

                <p className="mt-2 max-w-xs text-sm leading-6 text-slate-500">
                    Remote status cannot
                    currently be verified.
                    Local SmartGuard
                    protection may still be
                    operating.
                </p>
            </div>
        );
    }

    return (
        <div className="text-center">
            <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-emerald-50">
                <ShieldCheck className="h-10 w-10 text-emerald-600" />
            </div>

            <p className="mt-5 text-xl font-bold text-slate-950">
                Normal
            </p>

            <p className="mt-2 max-w-xs text-sm leading-6 text-slate-500">
                Electrical conditions are
                currently within the
                configured safety limits.
            </p>
        </div>
    );
}

/* ============================================================
   INFO ROW
============================================================ */

function InfoRow({
    label,
    value,
}: {
    label: string;
    value: string;
}) {
    return (
        <div className="flex items-center justify-between py-2 text-sm">
            <span className="text-slate-500">
                {label}
            </span>

            <span className="font-semibold text-slate-800">
                {value}
            </span>
        </div>
    );
}
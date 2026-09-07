"use client";

import {
    useCallback,
    useEffect,
    useMemo,
    useState,
} from "react";

import {
    Activity,
    AlertTriangle,
    Bolt,
    ChevronDown,
    CirclePower,
    Gauge,
    PlugZap,
    RefreshCw,
    ShieldCheck,
    Thermometer,
    Wifi,
    WifiOff,
    Zap,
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
    createClient,
} from "@/lib/supabase/client";

export type MonitoringDevice = {
    id: string;
    device_code: string;
    name: string;
    location: string | null;
    relay_on: boolean;
    safety_state: string;
    trip_reason: string | null;
    last_seen: string | null;
    remote_on_allowed: boolean;
};

export type MonitoringTelemetry = {
    id?: string | number;

    device_id: string;

    voltage_v?:
    number | string | null;

    voltage?:
    number | string | null;

    current_a?:
    number | string | null;

    current?:
    number | string | null;

    power_w?:
    number | string | null;

    power?:
    number | string | null;

    temperature_c?:
    number | string | null;

    temp_c?:
    number | string | null;

    temperature?:
    number | string | null;

    energy_wh?:
    number | string | null;

    energy_kwh?:
    number | string | null;

    relay_on?:
    boolean | null;

    safety_state?:
    string | null;

    ts: string;

    [key: string]:
    unknown;
};

type Props = {
    initialDevices:
    MonitoringDevice[];

    initialTelemetry:
    MonitoringTelemetry[];
};

const ONLINE_THRESHOLD_MS =
    30_000;

export default function LiveMonitoringClient({
    initialDevices,
    initialTelemetry,
}: Props) {
    const supabase =
        useMemo(
            () =>
                createClient(),
            [],
        );

    const [
        devices,
        setDevices,
    ] =
        useState(
            initialDevices,
        );

    const [
        selectedDeviceId,
        setSelectedDeviceId,
    ] =
        useState(
            initialDevices[0]
                ?.id ??
            "",
        );

    const [
        telemetry,
        setTelemetry,
    ] =
        useState(
            initialTelemetry,
        );

    const [
        refreshing,
        setRefreshing,
    ] =
        useState(false);

    const [
        realtimeConnected,
        setRealtimeConnected,
    ] =
        useState(false);

    const [
        now,
        setNow,
    ] =
        useState(0);

    useEffect(() => {
        setNow(
            Date.now(),
        );

        const timer =
            window.setInterval(
                () =>
                    setNow(
                        Date.now(),
                    ),
                1000,
            );

        return () =>
            window.clearInterval(
                timer,
            );
    }, []);

    const selectedDevice =
        useMemo(
            () =>
                devices.find(
                    (device) =>
                        device.id ===
                        selectedDeviceId,
                ) ??
                devices[0] ??
                null,
            [
                devices,
                selectedDeviceId,
            ],
        );

    const loadTelemetry =
        useCallback(
            async (
                deviceId:
                    string,
            ) => {
                const {
                    data,
                    error,
                } =
                    await supabase
                        .from(
                            "telemetry",
                        )
                        .select("*")
                        .eq(
                            "device_id",
                            deviceId,
                        )
                        .order(
                            "ts",
                            {
                                ascending:
                                    false,
                            },
                        )
                        .limit(60);

                if (!error) {
                    setTelemetry(
                        (data ??
                            []) as MonitoringTelemetry[],
                    );
                }
            },
            [supabase],
        );

    const loadDevices =
        useCallback(
            async () => {
                const ids =
                    devices.map(
                        (device) =>
                            device.id,
                    );

                if (
                    ids.length ===
                    0
                ) {
                    return;
                }

                const {
                    data,
                } =
                    await supabase
                        .from(
                            "devices",
                        )
                        .select(
                            `
                            id,
                            device_code,
                            name,
                            location,
                            relay_on,
                            safety_state,
                            trip_reason,
                            last_seen,
                            remote_on_allowed
                            `,
                        )
                        .in(
                            "id",
                            ids,
                        );

                if (data) {
                    setDevices(
                        data as MonitoringDevice[],
                    );
                }
            },
            [
                devices,
                supabase,
            ],
        );

    const refresh =
        useCallback(
            async () => {
                if (
                    !selectedDeviceId
                ) {
                    return;
                }

                setRefreshing(
                    true,
                );

                try {
                    await Promise.all([
                        loadTelemetry(
                            selectedDeviceId,
                        ),
                        loadDevices(),
                    ]);
                } finally {
                    setRefreshing(
                        false,
                    );
                }
            },
            [
                selectedDeviceId,
                loadTelemetry,
                loadDevices,
            ],
        );

    useEffect(() => {
        if (
            !selectedDeviceId
        ) {
            return;
        }

        void loadTelemetry(
            selectedDeviceId,
        );
    }, [
        selectedDeviceId,
        loadTelemetry,
    ]);

    useEffect(() => {
        if (
            !selectedDeviceId
        ) {
            return;
        }

        const channel =
            supabase
                .channel(
                    `monitoring-${selectedDeviceId}`,
                )
                .on(
                    "postgres_changes",
                    {
                        event:
                            "INSERT",

                        schema:
                            "public",

                        table:
                            "telemetry",

                        filter:
                            `device_id=eq.${selectedDeviceId}`,
                    },
                    (payload) => {
                        const row =
                            payload.new as MonitoringTelemetry;

                        setTelemetry(
                            (
                                current,
                            ) => [
                                row,
                                ...current,
                            ].slice(
                                0,
                                60,
                            ),
                        );
                    },
                )
                .on(
                    "postgres_changes",
                    {
                        event:
                            "UPDATE",

                        schema:
                            "public",

                        table:
                            "devices",

                        filter:
                            `id=eq.${selectedDeviceId}`,
                    },
                    (payload) => {
                        const updated =
                            payload.new as MonitoringDevice;

                        setDevices(
                            (
                                current,
                            ) =>
                                current.map(
                                    (
                                        device,
                                    ) =>
                                        device.id ===
                                            updated.id
                                            ? {
                                                ...device,
                                                ...updated,
                                            }
                                            : device,
                                ),
                        );
                    },
                )
                .subscribe(
                    (status) =>
                        setRealtimeConnected(
                            status ===
                            "SUBSCRIBED",
                        ),
                );

        return () => {
            void supabase.removeChannel(
                channel,
            );
        };
    }, [
        selectedDeviceId,
        supabase,
    ]);

    useEffect(() => {
        const timer =
            window.setInterval(
                () => {
                    void refresh();
                },
                5000,
            );

        return () =>
            window.clearInterval(
                timer,
            );
    }, [
        refresh,
    ]);

    if (
        devices.length ===
        0
    ) {
        return (
            <EmptyMonitoring />
        );
    }

    if (
        !selectedDevice
    ) {
        return null;
    }

    const latest =
        telemetry[0] ??
        null;

    const voltage =
        readNumber(
            latest,
            [
                "voltage_v",
                "voltage",
            ],
        );

    const current =
        readNumber(
            latest,
            [
                "current_a",
                "current",
            ],
        );

    const power =
        readNumber(
            latest,
            [
                "power_w",
                "power",
            ],
        );

    const temperature =
        readNumber(
            latest,
            [
                "temperature_c",
                "temp_c",
                "temperature",
            ],
        );

    const energyWh =
        getEnergyWh(
            latest,
        );

    const lastTimestamp =
        latest?.ts ??
        selectedDevice.last_seen;

    const online =
        now > 0 &&
        isFresh(
            lastTimestamp,
            now,
        );

    const safety =
        (
            latest?.safety_state ??
            selectedDevice.safety_state ??
            "UNKNOWN"
        ).toUpperCase();

    const relay =
        latest?.relay_on ??
        selectedDevice.relay_on;

    const chartData =
        [...telemetry]
            .reverse()
            .map(
                (row) => ({
                    time:
                        new Date(
                            row.ts,
                        ).toLocaleTimeString(
                            [],
                            {
                                hour:
                                    "2-digit",
                                minute:
                                    "2-digit",
                                second:
                                    "2-digit",
                            },
                        ),

                    power:
                        readNumber(
                            row,
                            [
                                "power_w",
                                "power",
                            ],
                        ),
                }),
            );

    return (
        <div className="space-y-6 pb-8">

            <header className="rounded-[16px] border border-[#D9E1DE] bg-white px-5 py-5 sm:px-6">

                <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">

                    <div>
                        <div className="flex items-center gap-2 text-[9px] font-semibold uppercase tracking-[0.09em] text-[#007A58]">
                            <Activity className="size-3.5" />

                            Live telemetry
                        </div>

                        <h1 className="mt-2 text-[28px] font-semibold tracking-[-0.035em] text-[#17211D]">
                            Live Monitoring
                        </h1>

                        <p className="mt-1 text-[11px] text-[#66736E]">
                            Realtime electrical measurements and hardware state.
                        </p>
                    </div>

                    <div className="flex flex-col gap-2 sm:flex-row">

                        <div className="relative min-w-[260px]">

                            <select
                                value={
                                    selectedDeviceId
                                }
                                onChange={(
                                    event,
                                ) =>
                                    setSelectedDeviceId(
                                        event
                                            .target
                                            .value,
                                    )
                                }
                                className="h-10 w-full appearance-none rounded-[8px] border border-[#D9E1DE] bg-white pl-3 pr-9 text-[10px] font-semibold text-[#33413C] outline-none focus:border-[#007A58]"
                            >
                                {devices.map(
                                    (
                                        device,
                                    ) => (
                                        <option
                                            key={
                                                device.id
                                            }
                                            value={
                                                device.id
                                            }
                                        >
                                            {
                                                device.device_code
                                            }{" "}
                                            —{" "}
                                            {
                                                device.name
                                            }
                                        </option>
                                    ),
                                )}
                            </select>

                            <ChevronDown className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-[#82938C]" />
                        </div>

                        <button
                            type="button"
                            onClick={() =>
                                void refresh()
                            }
                            disabled={
                                refreshing
                            }
                            className="flex h-10 items-center justify-center gap-2 rounded-[8px] border border-[#D9E1DE] px-4 text-[10px] font-semibold text-[#33413C] hover:bg-[#F2F5F4]"
                        >
                            <RefreshCw
                                className={`size-4 ${refreshing
                                        ? "animate-spin"
                                        : ""
                                    }`}
                            />

                            Refresh
                        </button>
                    </div>
                </div>
            </header>

            <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">

                <MetricCard
                    icon={
                        <Bolt className="size-5" />
                    }
                    label="Voltage"
                    value={`${formatNumber(
                        voltage,
                        1,
                    )} V`}
                />

                <MetricCard
                    icon={
                        <Gauge className="size-5" />
                    }
                    label="Current"
                    value={`${formatNumber(
                        current,
                        2,
                    )} A`}
                />

                <MetricCard
                    icon={
                        <Zap className="size-5" />
                    }
                    label="Power"
                    value={`${formatNumber(
                        power,
                        1,
                    )} W`}
                />

                <MetricCard
                    icon={
                        <Thermometer className="size-5" />
                    }
                    label="Temperature"
                    value={`${formatNumber(
                        temperature,
                        1,
                    )} °C`}
                />

            </section>

            <section className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">

                <div className="rounded-[16px] border border-[#D9E1DE] bg-white p-5 sm:p-6">

                    <div className="flex items-start justify-between gap-4">

                        <div>
                            <p className="text-[9px] font-semibold uppercase tracking-[0.08em] text-[#82938C]">
                                Live power trend
                            </p>

                            <h2 className="mt-1 text-[15px] font-semibold text-[#17211D]">
                                {selectedDevice.name}
                            </h2>
                        </div>

                        <span className="flex items-center gap-1.5 text-[9px] text-[#66736E]">

                            <span
                                className={`size-1.5 rounded-full ${realtimeConnected
                                        ? "bg-[#10B981]"
                                        : "bg-[#F59E0B]"
                                    }`}
                            />

                            {realtimeConnected
                                ? "Realtime"
                                : "Fallback sync"}
                        </span>

                    </div>

                    <div className="mt-5 h-[300px]">

                        <ResponsiveContainer
                            width="100%"
                            height="100%"
                        >
                            <AreaChart
                                data={
                                    chartData
                                }
                            >
                                <CartesianGrid
                                    strokeDasharray="3 3"
                                    vertical={
                                        false
                                    }
                                />

                                <XAxis
                                    dataKey="time"
                                    tick={{
                                        fontSize:
                                            9,
                                    }}
                                />

                                <YAxis
                                    tick={{
                                        fontSize:
                                            9,
                                    }}
                                />

                                <Tooltip />

                                <Area
                                    type="monotone"
                                    dataKey="power"
                                    stroke="#007A58"
                                    fill="#D1FAE9"
                                    strokeWidth={
                                        2
                                    }
                                    isAnimationActive={
                                        false
                                    }
                                />
                            </AreaChart>
                        </ResponsiveContainer>

                    </div>
                </div>

                <div className="rounded-[16px] border border-[#D9E1DE] bg-white p-5">

                    <p className="text-[9px] font-semibold uppercase tracking-[0.08em] text-[#82938C]">
                        Device state
                    </p>

                    <div className="mt-4 space-y-3">

                        <StatusRow
                            icon={
                                online ? (
                                    <Wifi className="size-4" />
                                ) : (
                                    <WifiOff className="size-4" />
                                )
                            }
                            label="Connection"
                            value={
                                online
                                    ? "ONLINE"
                                    : "OFFLINE"
                            }
                        />

                        <StatusRow
                            icon={
                                <CirclePower className="size-4" />
                            }
                            label="Relay"
                            value={
                                relay
                                    ? "ON"
                                    : "OFF"
                            }
                        />

                        <StatusRow
                            icon={
                                safety ===
                                    "NORMAL" ? (
                                    <ShieldCheck className="size-4" />
                                ) : (
                                    <AlertTriangle className="size-4" />
                                )
                            }
                            label="Safety"
                            value={
                                safety
                            }
                        />

                        <StatusRow
                            icon={
                                <PlugZap className="size-4" />
                            }
                            label="Energy"
                            value={`${formatNumber(
                                energyWh /
                                1000,
                                3,
                            )} kWh`}
                        />

                    </div>

                    <div className="mt-5 border-t border-[#E6ECE9] pt-4">

                        <p className="text-[9px] text-[#82938C]">
                            Latest telemetry
                        </p>

                        <p className="mt-1 text-[10px] font-semibold text-[#33413C]">
                            {lastTimestamp
                                ? new Date(
                                    lastTimestamp,
                                ).toLocaleString()
                                : "No telemetry yet"}
                        </p>
                    </div>

                    {selectedDevice.trip_reason ? (
                        <div className="mt-4 rounded-[8px] bg-[#FFF4F4] px-3 py-3 text-[10px] text-[#9B3030]">
                            {
                                selectedDevice.trip_reason
                            }
                        </div>
                    ) : null}

                </div>

            </section>

        </div>
    );
}

function MetricCard({
    icon,
    label,
    value,
}: {
    icon: React.ReactNode;
    label: string;
    value: string;
}) {
    return (
        <div className="rounded-[14px] border border-[#D9E1DE] bg-white p-5">

            <div className="flex size-9 items-center justify-center rounded-[9px] bg-[#ECFDF7] text-[#007A58]">
                {icon}
            </div>

            <p className="mt-4 text-[9px] font-semibold uppercase tracking-[0.08em] text-[#82938C]">
                {label}
            </p>

            <p className="mt-1 text-[25px] font-semibold tracking-[-0.03em] text-[#17211D]">
                {value}
            </p>

        </div>
    );
}

function StatusRow({
    icon,
    label,
    value,
}: {
    icon: React.ReactNode;
    label: string;
    value: string;
}) {
    return (
        <div className="flex items-center justify-between rounded-[9px] bg-[#F7F9F8] px-3 py-3">

            <div className="flex items-center gap-2 text-[#66736E]">
                {icon}

                <span className="text-[10px]">
                    {label}
                </span>
            </div>

            <span className="text-[10px] font-semibold text-[#17211D]">
                {value}
            </span>

        </div>
    );
}

function EmptyMonitoring() {
    return (
        <div className="rounded-[16px] border border-[#D9E1DE] bg-white py-16 text-center">

            <Activity className="mx-auto size-7 text-[#82938C]" />

            <h1 className="mt-4 text-[15px] font-semibold text-[#17211D]">
                No devices available
            </h1>

            <p className="mt-2 text-[11px] text-[#66736E]">
                Pair a SmartGuard device to begin live monitoring.
            </p>

        </div>
    );
}

function readNumber(
    row:
        MonitoringTelemetry |
        null,
    keys:
        string[],
) {
    if (!row) {
        return 0;
    }

    for (const key of keys) {
        const value =
            row[key];

        if (
            value !==
            null &&
            value !==
            undefined
        ) {
            const number =
                Number(
                    value,
                );

            if (
                Number.isFinite(
                    number,
                )
            ) {
                return number;
            }
        }
    }

    return 0;
}

function getEnergyWh(
    row:
        MonitoringTelemetry |
        null,
) {
    if (!row) {
        return 0;
    }

    if (
        row.energy_wh !==
        undefined &&
        row.energy_wh !==
        null
    ) {
        return Number(
            row.energy_wh,
        ) || 0;
    }

    if (
        row.energy_kwh !==
        undefined &&
        row.energy_kwh !==
        null
    ) {
        return (
            (Number(
                row.energy_kwh,
            ) || 0) *
            1000
        );
    }

    return 0;
}

function isFresh(
    value:
        string | null,
    now:
        number,
) {
    if (!value) {
        return false;
    }

    const time =
        new Date(
            value,
        ).getTime();

    return (
        Number.isFinite(
            time,
        ) &&
        now - time <=
        ONLINE_THRESHOLD_MS
    );
}

function formatNumber(
    value:
        number,
    digits:
        number,
) {
    return value.toFixed(
        digits,
    );
}
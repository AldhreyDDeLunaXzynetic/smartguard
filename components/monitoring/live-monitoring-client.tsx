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
    Legend,
    Line,
    LineChart,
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
    created_at?: string;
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

const COMPARE_DEVICE_LIMIT =
    3;

const COMPARE_COLORS = [
    "#007A58",
    "#2563EB",
    "#D97706",
] as const;

type CompareMetric =
    | "power"
    | "voltage"
    | "current"
    | "temperature";

const COMPARE_METRICS: Record<
    CompareMetric,
    {
        label: string;
        unit: string;
        keys: readonly string[];
    }
> = {
    power: {
        label: "Power",
        unit: "W",
        keys: [
            "power_w",
            "power",
        ],
    },

    voltage: {
        label: "Voltage",
        unit: "V",
        keys: [
            "voltage_v",
            "voltage",
        ],
    },

    current: {
        label: "Current",
        unit: "A",
        keys: [
            "current_a",
            "current",
        ],
    },

    temperature: {
        label: "Temperature",
        unit: "°C",
        keys: [
            "temperature_c",
            "temp_c",
            "temperature",
        ],
    },
};

const memoryMonitoringTelemetryByDevice = new Map<string, MonitoringTelemetry[]>();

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
        useState<MonitoringTelemetry[]>(() => {
            const firstId = initialDevices[0]?.id;
            if (firstId) {
                const cached = memoryMonitoringTelemetryByDevice.get(firstId);
                if (cached && cached.length > 0) {
                    return cached;
                }
            }
            return initialTelemetry;
        });

    const [prevInitialTelemetry, setPrevInitialTelemetry] = useState(initialTelemetry);
    if (prevInitialTelemetry !== initialTelemetry) {
        setPrevInitialTelemetry(initialTelemetry);
        if (initialTelemetry && initialTelemetry.length > 0) {
            setTelemetry(initialTelemetry);
        }
    }

    useEffect(() => {
        if (selectedDeviceId && telemetry.length > 0) {
            memoryMonitoringTelemetryByDevice.set(selectedDeviceId, telemetry);
        }
    }, [selectedDeviceId, telemetry]);

    const [
        compareMode,
        setCompareMode,
    ] =
        useState(false);

    const [
        compareDeviceIds,
        setCompareDeviceIds,
    ] =
        useState<string[]>([]);

    const [
        compareMetric,
        setCompareMetric,
    ] =
        useState<CompareMetric>(
            "power",
        );

    const [
        compareTelemetry,
        setCompareTelemetry,
    ] =
        useState<
            Record<
                string,
                MonitoringTelemetry[]
            >
        >({});

    const [
        compareLoading,
        setCompareLoading,
    ] =
        useState(false);

    const [
        compareRealtimeConnected,
        setCompareRealtimeConnected,
    ] =
        useState(false);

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
        const updateNow =
            () => {
                setNow(
                    Date.now(),
                );
            };

        const initialTimer =
            window.setTimeout(
                updateNow,
                0,
            );

        const interval =
            window.setInterval(
                updateNow,
                1000,
            );

        return () => {
            window.clearTimeout(
                initialTimer,
            );

            window.clearInterval(
                interval,
            );
        };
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

    const fetchTelemetry =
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

                if (error) {
                    console.warn(
                        "SmartGuard telemetry refresh:",
                        error,
                    );

                    return [];
                }

                return (
                    data ??
                    []
                ) as MonitoringTelemetry[];
            },
            [supabase],
        );

    const loadCompareTelemetry =
        useCallback(
            async (
                ids:
                    string[],
            ) => {
                const entries =
                    await Promise.all(
                        ids.map(
                            async (
                                deviceId,
                            ) => [
                                deviceId,
                                await fetchTelemetry(
                                    deviceId,
                                ),
                            ] as const,
                        ),
                    );

                return Object.fromEntries(
                    entries,
                ) as Record<
                    string,
                    MonitoringTelemetry[]
                >;
            },
            [fetchTelemetry],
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
                    const [
                        selectedRows,
                        compareRows,
                    ] =
                        await Promise.all([
                            fetchTelemetry(
                                selectedDeviceId,
                            ),

                            compareMode &&
                                compareDeviceIds.length >
                                0
                                ? loadCompareTelemetry(
                                    compareDeviceIds,
                                )
                                : Promise.resolve(
                                    null,
                                ),

                            loadDevices(),
                        ]);

                    setTelemetry(
                        selectedRows,
                    );

                    if (
                        compareRows
                    ) {
                        setCompareTelemetry(
                            compareRows,
                        );
                    }
                } finally {
                    setRefreshing(
                        false,
                    );
                }
            },
            [
                selectedDeviceId,
                compareMode,
                compareDeviceIds,
                fetchTelemetry,
                loadCompareTelemetry,
                loadDevices,
            ],
        );

    useEffect(() => {
        if (
            !selectedDeviceId
        ) {
            return;
        }

        let active =
            true;

        const timer =
            window.setTimeout(
                () => {
                    void fetchTelemetry(
                        selectedDeviceId,
                    ).then(
                        (rows) => {
                            if (active) {
                                setTelemetry(
                                    rows,
                                );
                            }
                        },
                    );
                },
                0,
            );

        return () => {
            active =
                false;

            window.clearTimeout(
                timer,
            );
        };
    }, [
        selectedDeviceId,
        fetchTelemetry,
    ]);

    useEffect(() => {
        if (
            !compareMode ||
            compareDeviceIds.length ===
            0
        ) {
            return;
        }

        let active =
            true;

        const timer =
            window.setTimeout(
                () => {
                    setCompareLoading(
                        true,
                    );

                    void loadCompareTelemetry(
                        compareDeviceIds,
                    )
                        .then(
                            (rows) => {
                                if (active) {
                                    setCompareTelemetry(
                                        rows,
                                    );
                                }
                            },
                        )
                        .finally(
                            () => {
                                if (active) {
                                    setCompareLoading(
                                        false,
                                    );
                                }
                            },
                        );
                },
                0,
            );

        return () => {
            active =
                false;

            window.clearTimeout(
                timer,
            );
        };
    }, [
        compareMode,
        compareDeviceIds,
        loadCompareTelemetry,
    ]);

    const compareOtherDeviceIds =
        useMemo(
            () =>
                compareDeviceIds.filter(
                    (deviceId) =>
                        deviceId !==
                        selectedDeviceId,
                ),
            [
                compareDeviceIds,
                selectedDeviceId,
            ],
        );

    const compareUsesSelectedDevice =
        compareDeviceIds.includes(
            selectedDeviceId,
        );

    const compareRealtimeReady =
        (
            !compareUsesSelectedDevice ||
            realtimeConnected
        ) &&
        (
            compareOtherDeviceIds.length ===
            0 ||
            compareRealtimeConnected
        );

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
        if (
            !compareMode ||
            compareOtherDeviceIds.length ===
            0
        ) {
            return;
        }

        let channel =
            supabase.channel(
                `monitoring-compare-${compareOtherDeviceIds
                    .slice()
                    .sort()
                    .join("-")}`,
            );

        for (
            const deviceId of
            compareOtherDeviceIds
        ) {
            channel =
                channel.on(
                    "postgres_changes",
                    {
                        event:
                            "INSERT",

                        schema:
                            "public",

                        table:
                            "telemetry",

                        filter:
                            `device_id=eq.${deviceId}`,
                    },
                    (payload) => {
                        const row =
                            payload.new as MonitoringTelemetry;

                        setCompareTelemetry(
                            (current) => ({
                                ...current,
                                [deviceId]: [
                                    row,
                                    ...(
                                        current[
                                        deviceId
                                        ] ??
                                        []
                                    ),
                                ].slice(
                                    0,
                                    60,
                                ),
                            }),
                        );
                    },
                );
        }

        channel.subscribe(
            (status) =>
                setCompareRealtimeConnected(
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
        compareMode,
        compareOtherDeviceIds,
        supabase,
    ]);

    useEffect(() => {
        const liveReady =
            compareMode
                ? compareRealtimeReady
                : realtimeConnected;

        if (liveReady) {
            return;
        }

        const timer =
            window.setInterval(
                () => {
                    void refresh();
                },
                15_000,
            );

        return () =>
            window.clearInterval(
                timer,
            );
    }, [
        compareMode,
        compareRealtimeReady,
        realtimeConnected,
        refresh,
    ]);

    function handleCompareToggle() {
        if (compareMode) {
            setCompareMode(
                false,
            );

            return;
        }

        const defaultIds =
            [
                selectedDeviceId,
                ...devices
                    .filter(
                        (device) =>
                            device.id !==
                            selectedDeviceId,
                    )
                    .map(
                        (device) =>
                            device.id,
                    ),
            ]
                .filter(
                    Boolean,
                )
                .slice(
                    0,
                    COMPARE_DEVICE_LIMIT,
                );

        setCompareDeviceIds(
            defaultIds,
        );

        setCompareRealtimeConnected(
            false,
        );

        setCompareMode(
            true,
        );
    }

    function toggleCompareDevice(
        deviceId:
            string,
    ) {
        setCompareRealtimeConnected(
            false,
        );

        setCompareDeviceIds(
            (current) => {
                if (
                    current.includes(
                        deviceId,
                    )
                ) {
                    return current.filter(
                        (id) =>
                            id !==
                            deviceId,
                    );
                }

                if (
                    current.length >=
                    COMPARE_DEVICE_LIMIT
                ) {
                    return current;
                }

                return [
                    ...current,
                    deviceId,
                ];
            },
        );
    }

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

    const compareMetricConfig =
        COMPARE_METRICS[
        compareMetric
        ];

    const compareDevices =
        compareDeviceIds
            .map(
                (deviceId) =>
                    devices.find(
                        (device) =>
                            device.id ===
                            deviceId,
                    ),
            )
            .filter(
                (device): device is MonitoringDevice =>
                    Boolean(
                        device,
                    ),
            );

    const compareChartData =
        buildCompareChartData(
            compareDevices,
            selectedDeviceId,
            telemetry,
            compareTelemetry,
            compareMetricConfig.keys,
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
                            onClick={
                                handleCompareToggle
                            }
                            disabled={
                                devices.length <
                                2
                            }
                            className={`flex h-10 items-center justify-center gap-2 rounded-[8px] border px-4 text-[10px] font-semibold transition disabled:cursor-not-allowed disabled:opacity-40 ${compareMode
                                ? "border-[#007A58] bg-[#ECFDF7] text-[#007A58]"
                                : "border-[#D9E1DE] text-[#33413C] hover:bg-[#F2F5F4]"
                                }`}
                        >
                            <Activity className="size-4" />

                            {compareMode
                                ? "Close compare"
                                : "Compare"}
                        </button>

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

            {compareMode ? (
                <section className="rounded-[16px] border border-[#D9E1DE] bg-white p-5 sm:p-6">
                    <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                        <div>
                            <p className="text-[9px] font-semibold uppercase tracking-[0.08em] text-[#007A58]">
                                Device comparison
                            </p>

                            <h2 className="mt-1 text-[15px] font-semibold text-[#17211D]">
                                Compare up to 3 devices
                            </h2>

                            <p className="mt-1 text-[10px] text-[#66736E]">
                                Select the SmartGuard devices and telemetry metric to overlay on the same live chart.
                            </p>
                        </div>

                        <div className="relative min-w-[180px]">
                            <select
                                value={
                                    compareMetric
                                }
                                onChange={(
                                    event,
                                ) =>
                                    setCompareMetric(
                                        event.target.value as CompareMetric,
                                    )
                                }
                                className="h-10 w-full appearance-none rounded-[8px] border border-[#D9E1DE] bg-white pl-3 pr-9 text-[10px] font-semibold text-[#33413C] outline-none focus:border-[#007A58]"
                            >
                                {Object.entries(
                                    COMPARE_METRICS,
                                ).map(
                                    ([
                                        value,
                                        config,
                                    ]) => (
                                        <option
                                            key={
                                                value
                                            }
                                            value={
                                                value
                                            }
                                        >
                                            {config.label}
                                        </option>
                                    ),
                                )}
                            </select>

                            <ChevronDown className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-[#82938C]" />
                        </div>
                    </div>

                    <div className="mt-5 grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
                        {devices.map(
                            (device) => {
                                const checked =
                                    compareDeviceIds.includes(
                                        device.id,
                                    );

                                const disabled =
                                    !checked &&
                                    compareDeviceIds.length >=
                                    COMPARE_DEVICE_LIMIT;

                                return (
                                    <label
                                        key={
                                            device.id
                                        }
                                        className={`flex cursor-pointer items-center gap-3 rounded-[10px] border px-3.5 py-3 transition ${checked
                                            ? "border-[#A7E4CF] bg-[#ECFDF7]"
                                            : "border-[#D9E1DE] bg-white"
                                            } ${disabled
                                                ? "cursor-not-allowed opacity-45"
                                                : "hover:border-[#C7D2CE]"
                                            }`}
                                    >
                                        <input
                                            type="checkbox"
                                            checked={
                                                checked
                                            }
                                            disabled={
                                                disabled
                                            }
                                            onChange={() =>
                                                toggleCompareDevice(
                                                    device.id,
                                                )
                                            }
                                            className="size-4 accent-[#007A58]"
                                        />

                                        <div className="min-w-0">
                                            <p className="truncate text-[10px] font-semibold text-[#17211D]">
                                                {device.device_code}{" "}
                                                —{" "}
                                                {device.name}
                                            </p>

                                            <p className="mt-0.5 truncate text-[9px] text-[#82938C]">
                                                {device.location ??
                                                    "No location"}
                                            </p>
                                        </div>
                                    </label>
                                );
                            },
                        )}
                    </div>

                    <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-[9px] text-[#66736E]">
                        <span>
                            {compareDeviceIds.length}{" "}
                            / {COMPARE_DEVICE_LIMIT}{" "}
                            selected
                        </span>

                        <span>
                            {compareLoading
                                ? "Loading comparison…"
                                : compareRealtimeReady
                                    ? "Realtime comparison connected"
                                    : "Comparison fallback available"}
                        </span>
                    </div>
                </section>
            ) : null}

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
                                {compareMode
                                    ? `${compareMetricConfig.label} comparison`
                                    : "Live power trend"}
                            </p>

                            <h2 className="mt-1 text-[15px] font-semibold text-[#17211D]">
                                {compareMode
                                    ? `${compareDevices.length} device${compareDevices.length === 1
                                        ? ""
                                        : "s"}`
                                    : selectedDevice.name}
                            </h2>
                        </div>

                        <span className="flex items-center gap-1.5 text-[9px] text-[#66736E]">

                            <span
                                className={`size-1.5 rounded-full ${realtimeConnected
                                    ? "bg-[#10B981]"
                                    : "bg-[#F59E0B]"
                                    }`}
                            />

                            {compareMode
                                ? compareRealtimeReady
                                    ? "Compare realtime"
                                    : "Compare fallback"
                                : realtimeConnected
                                    ? "Realtime"
                                    : "Fallback sync"}
                        </span>

                    </div>

                    <div className="mt-5 h-[300px]">

                        <ResponsiveContainer
                            width="100%"
                            height="100%"
                        >
                            {compareMode ? (
                                <LineChart
                                    data={
                                        compareChartData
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
                                        minTickGap={
                                            24
                                        }
                                    />

                                    <YAxis
                                        tick={{
                                            fontSize:
                                                9,
                                        }}
                                        unit={
                                            compareMetricConfig.unit
                                        }
                                    />

                                    <Tooltip
                                        formatter={(
                                            value,
                                        ) => [
                                                `${Number(
                                                    value,
                                                ).toFixed(
                                                    compareMetric ===
                                                        "current"
                                                        ? 2
                                                        : 1,
                                                )} ${compareMetricConfig.unit}`,
                                            ]
                                        }
                                    />

                                    <Legend />

                                    {compareDevices.map(
                                        (device, index) => (
                                            <Line
                                                key={
                                                    device.id
                                                }
                                                type="monotone"
                                                dataKey={
                                                    compareSeriesKey(
                                                        device.id,
                                                    )
                                                }
                                                name={`${device.device_code} — ${device.name}`}
                                                stroke={
                                                    COMPARE_COLORS[
                                                    index %
                                                    COMPARE_COLORS.length
                                                    ]
                                                }
                                                strokeWidth={
                                                    2
                                                }
                                                dot={
                                                    false
                                                }
                                                connectNulls
                                                isAnimationActive={
                                                    false
                                                }
                                            />
                                        ),
                                    )}
                                </LineChart>
                            ) : (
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
                            )}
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
        readonly string[],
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

function buildCompareChartData(
    compareDevices:
        MonitoringDevice[],
    selectedDeviceId:
        string,
    telemetry:
        MonitoringTelemetry[],
    compareTelemetry:
        Record<
            string,
            MonitoringTelemetry[]
        >,
    metricKeys:
        readonly string[],
) {
    const points =
        new Map<
            number,
            Record<
                string,
                string | number
            >
        >();

    for (
        const device of
        compareDevices
    ) {
        const rows =
            device.id ===
                selectedDeviceId
                ? telemetry
                : compareTelemetry[
                device.id
                ] ??
                [];

        for (
            const row of
            rows
        ) {
            const timestamp =
                new Date(
                    row.ts,
                ).getTime();

            if (
                !Number.isFinite(
                    timestamp,
                )
            ) {
                continue;
            }

            const bucket =
                Math.round(
                    timestamp /
                    1000,
                ) *
                1000;

            const existing =
                points.get(
                    bucket,
                ) ?? {
                    timestamp:
                        bucket,

                    time:
                        new Date(
                            bucket,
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
                };

            existing[
                compareSeriesKey(
                    device.id,
                )
            ] =
                readNumber(
                    row,
                    metricKeys,
                );

            points.set(
                bucket,
                existing,
            );
        }
    }

    return Array.from(
        points.values(),
    ).sort(
        (a, b) =>
            Number(
                a.timestamp,
            ) -
            Number(
                b.timestamp,
            ),
    );
}

function compareSeriesKey(
    deviceId:
        string,
) {
    return `device_${deviceId.replace(
        /-/g,
        "_",
    )}`;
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
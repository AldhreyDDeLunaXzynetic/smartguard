"use client";

import {
    useCallback,
    useEffect,
    useMemo,
    useRef,
    useState,
} from "react";

import {
    Activity,
    AlertTriangle,
    Bolt,
    ChevronDown,
    CirclePower,
    Clock3,
    Cpu,
    Gauge,
    Info,
    Moon,
    PlugZap,
    RefreshCw,
    ShieldCheck,
    Thermometer,
    Wifi,
    WifiOff,
    Wrench,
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
import {
    evaluateDeviceSensorHealth,
    normalizeCurrentReading,
    normalizePowerReading,
    normalizeTempReading,
    normalizeVoltageReading,
} from "@/lib/sensor-health";

export type MonitoringDevice = {
    id: string;
    device_code: string;
    name: string;
    location: string | null;
    relay_on: boolean;
    operating_mode?: string | null;
    mode_changed_at?: string | null;
    is_sleeping?: boolean | null;
    sleep_state_changed_at?: string | null;
    led_state?: string | null;
    led_brightness?: number | null;
    buzzer_on?: boolean | null;
    sensors_powered?: boolean | null;
    log_interval_s?: number | null;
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

    operating_mode?:
    string | null;

    led_state?:
    string | null;

    is_scheduled_log?:
    boolean | null;

    sync_source?:
    string | null;

    client_record_id?:
    string | null;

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

    initialScheduledTelemetry?:
    MonitoringTelemetry[];
};

const ONLINE_THRESHOLD_MS =
    30_000;

const SLEEP_ONLINE_THRESHOLD_MS =
    240_000;

const FALLBACK_SYNC_MS =
    4_000;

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
        decimals: number;
        stroke: string;
        fill: string;
        keys: readonly string[];
    }
> = {
    voltage: {
        label: "Voltage",
        unit: "V",
        decimals: 1,
        stroke: "#2563EB",
        fill: "#DBEAFE",
        keys: [
            "voltage_v",
            "voltage",
        ],
    },

    current: {
        label: "Current",
        unit: "A",
        decimals: 3,
        stroke: "#0D9488",
        fill: "#CCFBF1",
        keys: [
            "current_a",
            "current",
        ],
    },

    power: {
        label: "Power",
        unit: "W",
        decimals: 1,
        stroke: "#007A58",
        fill: "#D1FAE9",
        keys: [
            "power_w",
            "power",
        ],
    },

    temperature: {
        label: "Temperature",
        unit: "°C",
        decimals: 1,
        stroke: "#D97706",
        fill: "#FEF3C7",
        keys: [
            "temperature_c",
            "temp_c",
            "temperature",
        ],
    },
};

const METRIC_ORDER: readonly CompareMetric[] = [
    "voltage",
    "current",
    "power",
    "temperature",
];

const memoryMonitoringTelemetryByDevice = new Map<string, MonitoringTelemetry[]>();
const memoryScheduledTelemetryByDevice = new Map<string, MonitoringTelemetry[]>();

export default function LiveMonitoringClient({
    initialDevices,
    initialTelemetry,
    initialScheduledTelemetry = [],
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

    const selectedDeviceIdRef = useRef(selectedDeviceId);
    useEffect(() => {
        selectedDeviceIdRef.current = selectedDeviceId;
    }, [selectedDeviceId]);

    const syncStartedAtRef = useRef<number>(0);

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

    const [
        scheduledTelemetry,
        setScheduledTelemetry,
    ] =
        useState<MonitoringTelemetry[]>(() => {
            const firstId = initialDevices[0]?.id;
            if (firstId) {
                const cached = memoryScheduledTelemetryByDevice.get(firstId);
                if (cached && cached.length > 0) {
                    return cached;
                }
            }
            return initialScheduledTelemetry;
        });

    const [prevInitialTelemetry, setPrevInitialTelemetry] = useState(initialTelemetry);
    if (prevInitialTelemetry !== initialTelemetry) {
        setPrevInitialTelemetry(initialTelemetry);
        if (initialTelemetry && initialTelemetry.length > 0) {
            setTelemetry(initialTelemetry);
        }
    }

    const [prevInitialScheduled, setPrevInitialScheduled] = useState(initialScheduledTelemetry);
    if (prevInitialScheduled !== initialScheduledTelemetry) {
        setPrevInitialScheduled(initialScheduledTelemetry);
        if (initialScheduledTelemetry && initialScheduledTelemetry.length > 0) {
            setScheduledTelemetry(initialScheduledTelemetry);
        }
    }

    useEffect(() => {
        if (selectedDeviceId && telemetry.length > 0) {
            memoryMonitoringTelemetryByDevice.set(selectedDeviceId, telemetry);
        }
    }, [selectedDeviceId, telemetry]);

    useEffect(() => {
        if (selectedDeviceId && scheduledTelemetry.length > 0) {
            memoryScheduledTelemetryByDevice.set(selectedDeviceId, scheduledTelemetry);
        }
    }, [selectedDeviceId, scheduledTelemetry]);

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
        realtimeRetryCount,
        setRealtimeRetryCount,
    ] =
        useState(0);

    const [
        now,
        setNow,
    ] =
        useState(0);

    const [
        mountedAtMs,
        setMountedAtMs,
    ] =
        useState(0);

    useEffect(() => {
        const updateNow =
            () => {
                const current = Date.now();
                setNow(current);
                setMountedAtMs((prev) => (prev === 0 ? current : prev));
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

                    try {
                        const fallbackRes = await fetch(
                            `/api/devices/${deviceId}/operations`,
                            { cache: "no-store" },
                        );
                        if (fallbackRes.ok) {
                            const payload = await fallbackRes.json();
                            if (Array.isArray(payload.telemetryLogs)) {
                                return (payload.telemetryLogs as MonitoringTelemetry[]).map(
                                    (row) => ({
                                        ...row,
                                        device_id: row.device_id ?? deviceId,
                                    }),
                                );
                            }
                        }
                    } catch {
                        // Ignore fallback error when offline
                    }

                    return [];
                }

                return (
                    data ??
                    []
                ) as MonitoringTelemetry[];
            },
            [supabase],
        );

    const fetchScheduledTelemetry =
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
                        .or(
                            "is_scheduled_log.eq.true,operating_mode.eq.SLEEP",
                        )
                        .order(
                            "ts",
                            {
                                ascending:
                                    false,
                            },
                        )
                        .limit(25);

                if (error) {
                    console.warn(
                        "SmartGuard scheduled telemetry refresh:",
                        error,
                    );
                    return null;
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

    const deviceIdsKey = useMemo(
        () => devices.map((device) => device.id).join(","),
        [devices],
    );

    const loadDevices =
        useCallback(
            async () => {
                const ids = deviceIdsKey
                    ? deviceIdsKey.split(",")
                    : [];

                if (
                    ids.length ===
                    0
                ) {
                    return;
                }

                let {
                    data,
                    error,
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
                            operating_mode,
                            mode_changed_at,
                            is_sleeping,
                            sleep_state_changed_at,
                            led_state,
                            led_brightness,
                            buzzer_on,
                            sensors_powered,
                            log_interval_s,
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

                if (
                    error &&
                    (error.code === "42703" ||
                        String(error.message).includes("column"))
                ) {
                    const legacyRes = await supabase
                        .from("devices")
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
                        .in("id", ids);

                    data = legacyRes.data as typeof data;
                    error = legacyRes.error;
                }

                if (data) {
                    setDevices(
                        data as MonitoringDevice[],
                    );
                }
            },
            [
                deviceIdsKey,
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

                const nowMs = Date.now();
                if (
                    syncStartedAtRef.current > 0 &&
                    nowMs - syncStartedAtRef.current < 12_000
                ) {
                    return;
                }
                syncStartedAtRef.current = nowMs;

                setRefreshing(
                    true,
                );

                try {
                    const targetDeviceId = selectedDeviceId;
                    const [
                        selectedRows,
                        scheduledRows,
                        compareRows,
                    ] =
                        await Promise.all([
                            fetchTelemetry(
                                targetDeviceId,
                            ),

                            fetchScheduledTelemetry(
                                targetDeviceId,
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

                    if (selectedDeviceIdRef.current !== targetDeviceId) {
                        return;
                    }

                    setTelemetry((current) =>
                        mergeTelemetryDesc(
                            current.filter((row) => row.device_id === targetDeviceId),
                            selectedRows,
                            60,
                        ),
                    );

                    const derivedScheduled = selectedRows.filter(isThreeMinRecord);
                    if (scheduledRows !== null || derivedScheduled.length > 0) {
                        setScheduledTelemetry((current) =>
                            mergeTelemetryDesc(
                                current.filter((row) => row.device_id === targetDeviceId),
                                [...(scheduledRows ?? []), ...derivedScheduled],
                                25,
                            ),
                        );
                    }

                    if (
                        compareRows
                    ) {
                        setCompareTelemetry(
                            compareRows,
                        );
                    }
                } finally {
                    syncStartedAtRef.current = 0;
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
                fetchScheduledTelemetry,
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
        const targetId = selectedDeviceId;

        const timer =
            window.setTimeout(
                () => {
                    void Promise.all([
                        fetchTelemetry(targetId),
                        fetchScheduledTelemetry(targetId),
                    ]).then(
                        ([rows, schedRows]) => {
                            if (active && selectedDeviceIdRef.current === targetId) {
                                setTelemetry(rows);
                                setScheduledTelemetry(
                                    mergeTelemetryDesc(
                                        [],
                                        [
                                            ...(schedRows ?? []),
                                            ...rows.filter(isThreeMinRecord),
                                        ],
                                        25,
                                    ),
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
        fetchScheduledTelemetry,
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

        let cancelled = false;

        const channel =
            supabase
                .channel(
                    `monitoring-${selectedDeviceId}`,
                );

        async function startRealtime() {
            const {
                data: { session },
            } = await supabase.auth.getSession();

            if (session?.access_token) {
                supabase.realtime.setAuth(session.access_token);
            }

            if (cancelled) {
                return;
            }

            channel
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
                            (current) =>
                                mergeTelemetryDesc(current, [row], 60),
                        );

                        if (isThreeMinRecord(row)) {
                            setScheduledTelemetry(
                                (current) =>
                                    mergeTelemetryDesc(current, [row], 25),
                            );
                        }

                        setDevices((current) =>
                            current.map((device) =>
                                device.id === selectedDeviceId
                                    ? {
                                        ...device,
                                        last_seen:
                                            String(row.operating_mode ?? device.operating_mode ?? "").toUpperCase() !== "SLEEP" ||
                                            isThreeMinRecord(row)
                                                ? (row.ts ?? device.last_seen)
                                                : device.last_seen,
                                        relay_on:
                                            typeof row.relay_on === "boolean"
                                                ? row.relay_on
                                                : device.relay_on,
                                        operating_mode:
                                            typeof row.operating_mode === "string"
                                                ? row.operating_mode
                                                : device.operating_mode,
                                        is_sleeping:
                                            typeof row.operating_mode === "string"
                                                ? row.operating_mode.toUpperCase() === "SLEEP"
                                                : device.is_sleeping,
                                        led_state:
                                            typeof row.led_state === "string"
                                                ? row.led_state
                                                : device.led_state,
                                        safety_state:
                                            typeof row.safety_state === "string"
                                                ? row.safety_state
                                                : device.safety_state,
                                    }
                                    : device,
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
                .subscribe((status) => {
                    if (status === "SUBSCRIBED") {
                        setRealtimeConnected(true);
                        return;
                    }
                    if (
                        status === "CHANNEL_ERROR" ||
                        status === "TIMED_OUT" ||
                        status === "CLOSED"
                    ) {
                        setRealtimeConnected(false);
                    }
                });
        }

        const {
            data: { subscription: authSubscription },
        } = supabase.auth.onAuthStateChange((_event, session) => {
            if (session?.access_token) {
                supabase.realtime.setAuth(session.access_token);
            }
        });

        void startRealtime();

        return () => {
            cancelled = true;
            authSubscription.unsubscribe();
            void supabase.removeChannel(
                channel,
            );
        };
    }, [
        selectedDeviceId,
        supabase,
        realtimeRetryCount,
    ]);

    useEffect(() => {
        if (!selectedDeviceId || typeof EventSource === "undefined") {
            return;
        }

        const es = new EventSource(`/api/devices/${selectedDeviceId}/stream`);

        es.onmessage = (event) => {
            if (!event.data || event.data.startsWith(":")) return;
            try {
                const parsed = JSON.parse(event.data) as {
                    deviceId?: string;
                    telemetryRows?: MonitoringTelemetry[];
                    deviceState?: Partial<MonitoringDevice> | null;
                };
                if (!parsed.deviceId || parsed.deviceId !== selectedDeviceId) {
                    return;
                }
                const rows = Array.isArray(parsed.telemetryRows) ? parsed.telemetryRows : [];
                if (rows.length > 0) {
                    setTelemetry((current) => mergeTelemetryDesc(current, rows, 60));
                    const sched = rows.filter(isThreeMinRecord);
                    if (sched.length > 0) {
                        setScheduledTelemetry((current) =>
                            mergeTelemetryDesc(current, sched, 25),
                        );
                    }
                }
                if (parsed.deviceState) {
                    const ds = parsed.deviceState;
                    setDevices((current) =>
                        current.map((device) =>
                            device.id === selectedDeviceId
                                ? {
                                      ...device,
                                      ...(ds.relay_on !== undefined ? { relay_on: ds.relay_on } : {}),
                                      ...(ds.operating_mode ? { operating_mode: ds.operating_mode } : {}),
                                      ...(ds.is_sleeping !== undefined ? { is_sleeping: ds.is_sleeping } : {}),
                                      ...(ds.led_state ? { led_state: ds.led_state } : {}),
                                      ...(ds.safety_state ? { safety_state: ds.safety_state } : {}),
                                      ...(ds.trip_reason !== undefined ? { trip_reason: ds.trip_reason } : {}),
                                      ...(ds.last_seen ? { last_seen: ds.last_seen } : {}),
                                  }
                                : device,
                        ),
                    );
                }
                setRealtimeConnected(true);
            } catch {
                // Ignore malformed events
            }
        };

        return () => {
            es.close();
        };
    }, [selectedDeviceId]);

    useEffect(() => {
        if (realtimeConnected) {
            return;
        }
        const timer = window.setTimeout(() => {
            setRealtimeRetryCount((current) => current + 1);
        }, 5_000);
        return () => window.clearTimeout(timer);
    }, [realtimeConnected]);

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
        // Always keep lightweight 4s fallback + focus/visibility sync active even if
        // Realtime WebSocket says SUBSCRIBED, so live/3-min data never silently stalls.
        const timer =
            window.setInterval(
                () => {
                    void refresh();
                },
                FALLBACK_SYNC_MS,
            );

        function handleResumeSync() {
            if (typeof document !== "undefined" && document.hidden) {
                return;
            }
            void refresh();
        }

        window.addEventListener("focus", handleResumeSync);
        window.addEventListener("online", handleResumeSync);
        document.addEventListener("visibilitychange", handleResumeSync);

        return () => {
            window.clearInterval(
                timer,
            );
            window.removeEventListener("focus", handleResumeSync);
            window.removeEventListener("online", handleResumeSync);
            document.removeEventListener("visibilitychange", handleResumeSync);
        };
    }, [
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

    const deviceTelemetry = telemetry.filter(
        (row) => row.device_id === selectedDevice.id,
    );

    const visibleScheduledLogs = mergeTelemetryDesc(
        scheduledTelemetry.filter(
            (row) => row.device_id === selectedDevice.id,
        ),
        deviceTelemetry.filter(isThreeMinRecord),
        25,
    );

    const latest =
        deviceTelemetry[0] ??
        visibleScheduledLogs[0] ??
        null;

    const rawOperatingMode =
        String(
            selectedDevice.operating_mode ??
            latest?.operating_mode ??
            (selectedDevice.is_sleeping ? "SLEEP" : "AUTO"),
        ).toUpperCase();

    const isSleeping =
        rawOperatingMode === "SLEEP" ||
        Boolean(selectedDevice.is_sleeping);

    const sensorHealth = evaluateDeviceSensorHealth({
        rows: deviceTelemetry.length > 0 ? deviceTelemetry : visibleScheduledLogs,
        nowMs: now,
        mountedAtMs,
        isSleeping,
        isMaintenance: rawOperatingMode === "MAINTENANCE",
        relayOn: selectedDevice.relay_on,
    });

    const voltage = sensorHealth.voltage.value;
    const voltageNoResponse = sensorHealth.voltage.noResponse;

    const current = sensorHealth.current.value;
    const currentNoResponse = sensorHealth.current.noResponse;

    const power = sensorHealth.power.value;
    const powerNoResponse = sensorHealth.power.noResponse;

    const temperature = sensorHealth.temperature.value;
    const tempNoResponse = sensorHealth.temperature.noResponse;

    const energyWh =
        getEnergyWh(
            latest,
        );

    const lastTimestamp = isSleeping
        ? (visibleScheduledLogs[0]?.ts ??
            selectedDevice.last_seen ??
            null)
        : getNewerIsoTimestamp(
            latest?.ts ?? null,
            selectedDevice.last_seen ?? null,
        );

    const operatingMode: "AUTO" | "MAINTENANCE" | "SLEEP" =
        isSleeping
            ? "SLEEP"
            : rawOperatingMode === "MAINTENANCE"
                ? "MAINTENANCE"
                : "AUTO";

    const online =
        now > 0 &&
        isFresh(
            lastTimestamp,
            now,
            isSleeping ? SLEEP_ONLINE_THRESHOLD_MS : ONLINE_THRESHOLD_MS,
        );

    const connectionLabel =
        online
            ? isSleeping
                ? "SLEEPING"
                : "ONLINE"
            : "OFFLINE";

    const safety =
        (
            latest?.safety_state ??
            selectedDevice.safety_state ??
            "UNKNOWN"
        ).toUpperCase();

    const relay =
        latest?.relay_on ??
        selectedDevice.relay_on;

    const ledState =
        String(
            selectedDevice.led_state ??
            latest?.led_state ??
            (isSleeping ? "OFF" : operatingMode === "MAINTENANCE" ? "YELLOW" : "GREEN"),
        ).toUpperCase();

    const chartSourceTelemetry = mergeTelemetryDesc(
        deviceTelemetry,
        isSleeping ? visibleScheduledLogs.slice(0, 20) : [],
        60,
    );

    const chartData =
        [...chartSourceTelemetry]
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

                    voltage:
                        normalizeVoltageReading(
                            row,
                        ),

                    current:
                        normalizeCurrentReading(
                            row,
                        ),

                    power:
                        normalizePowerReading(
                            row,
                        ),

                    temperature:
                        normalizeTempReading(
                            row,
                        ),

                    mode:
                        String(row.operating_mode ?? "AUTO").toUpperCase(),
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

                        <div className="mt-3 flex flex-wrap items-center gap-2 text-[10px] font-semibold">
                            <span
                                className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 ${online
                                    ? isSleeping
                                        ? "bg-[#EEF2FF] text-[#3730A3]"
                                        : "bg-[#ECFDF7] text-[#007A58]"
                                    : "bg-[#F2F5F4] text-[#66736E]"
                                    }`}
                            >
                                {online ? (
                                    isSleeping ? (
                                        <Moon className="size-3.5" />
                                    ) : (
                                        <Wifi className="size-3.5" />
                                    )
                                ) : (
                                    <WifiOff className="size-3.5" />
                                )}
                                {connectionLabel}
                            </span>

                            <span
                                className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 ${operatingMode === "SLEEP"
                                    ? "bg-[#EEF2FF] text-[#3730A3]"
                                    : operatingMode === "MAINTENANCE"
                                        ? "bg-[#FEF3C7] text-[#92400E]"
                                        : "bg-[#ECFDF7] text-[#007A58]"
                                    }`}
                            >
                                {operatingMode === "SLEEP" ? (
                                    <Moon className="size-3.5" />
                                ) : operatingMode === "MAINTENANCE" ? (
                                    <Wrench className="size-3.5" />
                                ) : (
                                    <Cpu className="size-3.5" />
                                )}
                                {operatingMode === "SLEEP"
                                    ? "Deep Sleep Mode"
                                    : operatingMode === "MAINTENANCE"
                                        ? "Maintenance Mode"
                                        : "Auto Mode"}
                            </span>

                            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#F7F9F8] px-2.5 py-1 text-[#33413C]">
                                <CirclePower className="size-3.5" />
                                Relay {relay ? "ON" : "OFF"}
                            </span>

                            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#F7F9F8] px-2.5 py-1 text-[#33413C]">
                                LED {ledState}
                            </span>
                        </div>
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
                    value={
                        voltage !== null
                            ? `${formatNumber(
                                voltage,
                                1,
                            )} V`
                            : "— V"
                    }
                    statusBadge={
                        voltageNoResponse
                            ? "No response"
                            : undefined
                    }
                    tone={
                        voltageNoResponse
                            ? "danger"
                            : "default"
                    }
                    active={compareMetric === "voltage"}
                    onClick={() => setCompareMetric("voltage")}
                />

                <MetricCard
                    icon={
                        <Gauge className="size-5" />
                    }
                    label="Current"
                    value={
                        current !== null
                            ? `${formatNumber(
                                current,
                                3,
                            )} A`
                            : "— A"
                    }
                    statusBadge={
                        currentNoResponse
                            ? "No response"
                            : undefined
                    }
                    tone={
                        currentNoResponse
                            ? "danger"
                            : "default"
                    }
                    active={compareMetric === "current"}
                    onClick={() => setCompareMetric("current")}
                />

                <MetricCard
                    icon={
                        <Zap className="size-5" />
                    }
                    label="Power"
                    value={
                        power !== null
                            ? `${formatNumber(
                                power,
                                1,
                            )} W`
                            : "— W"
                    }
                    statusBadge={
                        powerNoResponse
                            ? "No response"
                            : undefined
                    }
                    tone={
                        powerNoResponse
                            ? "danger"
                            : "default"
                    }
                    active={compareMetric === "power"}
                    onClick={() => setCompareMetric("power")}
                />

                <MetricCard
                    icon={
                        <Thermometer className="size-5" />
                    }
                    label="Temperature"
                    value={
                        temperature !== null
                            ? `${formatNumber(
                                temperature,
                                1,
                            )} °C`
                            : "— °C"
                    }
                    statusBadge={
                        tempNoResponse
                            ? "No response"
                            : undefined
                    }
                    tone={
                        tempNoResponse
                            ? "danger"
                            : "default"
                    }
                    active={compareMetric === "temperature"}
                    onClick={() => setCompareMetric("temperature")}
                />

            </section>

            <section className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">

                <div className="rounded-[16px] border border-[#D9E1DE] bg-white p-5 sm:p-6">

                    <div className="flex flex-wrap items-start justify-between gap-4">

                        <div>
                            <p className="text-[9px] font-semibold uppercase tracking-[0.08em] text-[#82938C]">
                                {compareMode
                                    ? `${compareMetricConfig.label} comparison`
                                    : `Live ${compareMetricConfig.label.toLowerCase()} trend`}
                            </p>

                            <h2 className="mt-1 text-[15px] font-semibold text-[#17211D]">
                                {compareMode
                                    ? `${compareDevices.length} device${compareDevices.length === 1
                                        ? ""
                                        : "s"}`
                                    : selectedDevice.name}
                            </h2>
                        </div>

                        <div className="flex flex-wrap items-center gap-3">
                            <div
                                role="tablist"
                                aria-label="Select graph metric"
                                className="inline-flex rounded-[9px] border border-[#D9E1DE] bg-[#F7F9F8] p-0.5"
                            >
                                {METRIC_ORDER.map((metricKey) => {
                                    const cfg = COMPARE_METRICS[metricKey];
                                    const isActive = compareMetric === metricKey;
                                    return (
                                        <button
                                            key={metricKey}
                                            type="button"
                                            role="tab"
                                            aria-selected={isActive}
                                            onClick={() => setCompareMetric(metricKey)}
                                            className={`rounded-[7px] px-2.5 py-1 text-[10px] font-semibold transition ${isActive
                                                ? "bg-white text-[#17211D] shadow-sm"
                                                : "text-[#66736E] hover:text-[#17211D]"
                                                }`}
                                        >
                                            {cfg.label}
                                        </button>
                                    );
                                })}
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
                                        unit={` ${compareMetricConfig.unit}`}
                                    />

                                    <Tooltip
                                        formatter={(value, _name, item) => {
                                            if (
                                                value === null ||
                                                value === undefined
                                            ) {
                                                return [
                                                    "No response",
                                                    compareMetricConfig.label,
                                                ];
                                            }
                                            const modeTag =
                                                item?.payload &&
                                                typeof item.payload.mode === "string"
                                                    ? ` (${item.payload.mode})`
                                                    : "";
                                            return [
                                                `${Number(value).toFixed(
                                                    compareMetricConfig.decimals,
                                                )} ${compareMetricConfig.unit}${modeTag}`,
                                                compareMetricConfig.label,
                                            ];
                                        }}
                                    />

                                    <Area
                                        type="monotone"
                                        dataKey={compareMetric}
                                        name={compareMetricConfig.label}
                                        stroke={compareMetricConfig.stroke}
                                        fill={compareMetricConfig.fill}
                                        strokeWidth={
                                            2
                                        }
                                        connectNulls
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
                                    isSleeping ? (
                                        <Moon className="size-4 text-[#3730A3]" />
                                    ) : (
                                        <Wifi className="size-4 text-[#007A58]" />
                                    )
                                ) : (
                                    <WifiOff className="size-4 text-[#66736E]" />
                                )
                            }
                            label="Connection"
                            value={connectionLabel}
                        />

                        <StatusRow
                            icon={
                                operatingMode === "SLEEP" ? (
                                    <Moon className="size-4 text-[#3730A3]" />
                                ) : operatingMode === "MAINTENANCE" ? (
                                    <Wrench className="size-4 text-[#92400E]" />
                                ) : (
                                    <Cpu className="size-4 text-[#007A58]" />
                                )
                            }
                            label="Operating mode"
                            value={
                                operatingMode === "SLEEP"
                                    ? "SLEEP (Deep Sleep)"
                                    : operatingMode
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
                                <Activity className="size-4" />
                            }
                            label="LED state"
                            value={ledState}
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

                    {isSleeping ? (
                        <div className="mt-4 rounded-[8px] border border-[#C7D2FE] bg-[#EEF2FF] px-3 py-2.5 text-[10px] leading-4 text-[#3730A3]">
                            Device is in Deep Sleep Mode — wakes every ~3 min to measure sensors and publish scheduled telemetry.
                        </div>
                    ) : operatingMode === "MAINTENANCE" ? (
                        <div className="mt-4 rounded-[8px] border border-[#FDE68A] bg-[#FEF3C7] px-3 py-2.5 text-[10px] leading-4 text-[#92400E]">
                            Maintenance Mode active — auto-protection trip is paused for testing while live telemetry streams.
                        </div>
                    ) : null}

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

            <section className="rounded-[16px] border border-[#D9E1DE] bg-white p-5 sm:p-6">
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                        <p className="text-[9px] font-semibold uppercase tracking-[0.08em] text-[#82938C]">
                            Periodic 3-minute history
                        </p>
                        <h2 className="mt-1 flex items-center gap-2 text-[15px] font-semibold text-[#17211D]">
                            <Clock3 className="size-4 text-[#007A58]" />
                            3-Minute Scheduled &amp; Sleep Telemetry
                        </h2>
                    </div>
                    <span className="rounded-full bg-[#F7F9F8] px-3 py-1 text-[10px] font-semibold text-[#33413C]">
                        {visibleScheduledLogs.length} record{visibleScheduledLogs.length === 1 ? "" : "s"}
                    </span>
                </div>

                {visibleScheduledLogs.length === 0 ? (
                    <p className="mt-4 rounded-[10px] bg-[#F7F9F8] px-4 py-5 text-[11px] text-[#66736E]">
                        No 3-minute scheduled or deep sleep telemetry logs recorded yet for this device.
                    </p>
                ) : (
                    <div className="mt-4 overflow-x-auto">
                        <table className="w-full min-w-[680px] border-collapse text-left text-[11px]">
                            <thead>
                                <tr className="border-b border-[#E6ECE9] text-[9px] font-semibold uppercase tracking-[0.08em] text-[#82938C]">
                                    <th className="py-2 pr-3">Timestamp</th>
                                    <th className="py-2 pr-3">Mode</th>
                                    <th className="py-2 pr-3">Voltage</th>
                                    <th className="py-2 pr-3">Current</th>
                                    <th className="py-2 pr-3">Power</th>
                                    <th className="py-2 pr-3">Temp</th>
                                    <th className="py-2 pr-3">Relay</th>
                                    <th className="py-2">Log type</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-[#EEF2F0]">
                                {visibleScheduledLogs.map((row, idx) => {
                                    const rowMode = String(
                                        row.operating_mode ?? "AUTO",
                                    ).toUpperCase();
                                    const rowVoltage = normalizeVoltageReading(row);
                                    const rowCurrent = normalizeCurrentReading(row);
                                    const rowPower = normalizePowerReading(row);
                                    const rowTemp = normalizeTempReading(row);
                                    return (
                                        <tr
                                            key={String(row.id ?? `${row.ts}-${idx}`)}
                                            className="text-[#17211D]"
                                        >
                                            <td className="py-2.5 pr-3 font-medium text-[#33413C]">
                                                {new Date(row.ts).toLocaleString()}
                                            </td>
                                            <td className="py-2.5 pr-3">
                                                <span
                                                    className={`inline-flex rounded-full px-2 py-0.5 text-[9px] font-semibold ${rowMode === "SLEEP"
                                                        ? "bg-[#EEF2FF] text-[#3730A3]"
                                                        : rowMode === "MAINTENANCE"
                                                            ? "bg-[#FEF3C7] text-[#92400E]"
                                                            : "bg-[#ECFDF7] text-[#007A58]"
                                                        }`}
                                                >
                                                    {rowMode}
                                                </span>
                                            </td>
                                            <td className="py-2.5 pr-3 tabular-nums">
                                                {rowVoltage !== null ? (
                                                    `${formatNumber(rowVoltage, 1)} V`
                                                ) : (
                                                    <span className="font-semibold text-[#DC2626]">
                                                        No response
                                                    </span>
                                                )}
                                            </td>
                                            <td className="py-2.5 pr-3 tabular-nums">
                                                {rowCurrent !== null ? (
                                                    `${formatNumber(rowCurrent, 3)} A`
                                                ) : (
                                                    <span className="font-semibold text-[#DC2626]">
                                                        No response
                                                    </span>
                                                )}
                                            </td>
                                            <td className="py-2.5 pr-3 tabular-nums">
                                                {rowPower !== null ? (
                                                    `${formatNumber(rowPower, 1)} W`
                                                ) : (
                                                    <span className="font-semibold text-[#DC2626]">
                                                        No response
                                                    </span>
                                                )}
                                            </td>
                                            <td className="py-2.5 pr-3 tabular-nums">
                                                {rowTemp !== null ? (
                                                    `${formatNumber(rowTemp, 1)} °C`
                                                ) : (
                                                    <span className="font-semibold text-[#DC2626]">
                                                        No response
                                                    </span>
                                                )}
                                            </td>
                                            <td className="py-2.5 pr-3">
                                                {row.relay_on ? "ON" : "OFF"}
                                            </td>
                                            <td className="py-2.5 text-[#66736E]">
                                                {rowMode === "SLEEP"
                                                    ? "3-Min Sleep Wake"
                                                    : "3-Min Scheduled"}
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                )}
            </section>

        </div>
    );
}

function MetricCard({
    icon,
    label,
    value,
    statusBadge,
    tone = "default",
    active = false,
    onClick,
}: {
    icon: React.ReactNode;
    label: string;
    value: string;
    statusBadge?: string;
    tone?: "default" | "danger";
    active?: boolean;
    onClick?: () => void;
}) {
    const isDanger = tone === "danger";
    const [infoOpen, setInfoOpen] = useState(false);

    return (
        <button
            type="button"
            onClick={onClick}
            onBlur={() => setInfoOpen(false)}
            className={`relative w-full rounded-[14px] border p-5 text-left transition ${isDanger
                ? active
                    ? "border-[#DC2626] bg-[#FFF6F6] ring-1 ring-[#DC2626]/25"
                    : "border-[#FCA5A5] bg-[#FFF6F6] hover:border-[#DC2626]"
                : active
                    ? "border-[#007A58] bg-white ring-1 ring-[#007A58]/25"
                    : "border-[#D9E1DE] bg-white hover:border-[#9EB5AD]"
                }`}
        >

            <div className="flex items-center justify-between gap-2">
                <div
                    className={`flex size-9 items-center justify-center rounded-[9px] ${isDanger
                        ? "bg-[#FEE2E2] text-[#DC2626]"
                        : "bg-[#ECFDF7] text-[#007A58]"
                        }`}
                >
                    {icon}
                </div>
                <div className="flex flex-wrap items-center justify-end gap-1">
                    {statusBadge ? (
                        <>
                            <span className="rounded-full bg-[#FEE2E2] px-2 py-0.5 text-[9px] font-semibold text-[#DC2626]">
                                {statusBadge}
                            </span>
                            <span
                                role="button"
                                tabIndex={0}
                                aria-label="Check the sensor hardware"
                                title="Check the sensor hardware — no valid reading or DB update within 30s."
                                onClick={(e) => {
                                    e.stopPropagation();
                                    setInfoOpen((prev) => !prev);
                                }}
                                onKeyDown={(e) => {
                                    if (e.key === "Enter" || e.key === " ") {
                                        e.preventDefault();
                                        e.stopPropagation();
                                        setInfoOpen((prev) => !prev);
                                    }
                                }}
                                className="group/info relative inline-flex size-5 items-center justify-center rounded-full border border-[#FCA5A5] bg-[#FEE2E2] text-[#DC2626]"
                            >
                                <Info className="size-3" />
                                <span
                                    className={`pointer-events-none absolute right-0 top-6 z-20 w-44 rounded-[8px] border border-[#FCA5A5] bg-[#FFFBFB] px-2.5 py-2 text-[10px] font-medium leading-4 text-[#991B1B] shadow-md transition ${
                                        infoOpen
                                            ? "opacity-100"
                                            : "opacity-0 group-hover/info:opacity-100"
                                    }`}
                                >
                                    Check the sensor hardware — no reading or DB update in 30s.
                                </span>
                            </span>
                        </>
                    ) : null}
                    {active ? (
                        <span className="rounded-full bg-[#ECFDF7] px-2 py-0.5 text-[9px] font-semibold text-[#007A58]">
                            Graph active
                        </span>
                    ) : null}
                </div>
            </div>

            <p className="mt-4 text-[9px] font-semibold uppercase tracking-[0.08em] text-[#82938C]">
                {label}
            </p>

            <p
                className={`mt-1 text-[25px] font-semibold tracking-[-0.03em] ${isDanger
                    ? "text-[#B91C1C]"
                    : "text-[#17211D]"
                    }`}
            >
                {value}
            </p>

            {isDanger ? (
                <p className="mt-1 text-[10px] font-medium text-[#B91C1C]">
                    Check the sensor hardware
                </p>
            ) : null}

        </button>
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

function readValidNonNegativeOrNull(
    row:
        MonitoringTelemetry |
        null,
    keys:
        readonly string[],
): number | null {
    if (keys.includes("current_a")) return normalizeCurrentReading(row);
    if (keys.includes("power_w")) return normalizePowerReading(row);
    if (keys.includes("voltage_v")) return normalizeVoltageReading(row);
    if (!row) {
        return null;
    }

    for (const key of keys) {
        const value = row[key];

        if (
            value !== null &&
            value !== undefined &&
            value !== ""
        ) {
            const number = Number(value);

            if (Number.isFinite(number) && number >= 0) {
                return number;
            }
        }
    }

    return null;
}

function readValidTempOrNull(
    row:
        MonitoringTelemetry |
        null,
): number | null {
    return normalizeTempReading(row);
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

            const isTempCompare =
                metricKeys.includes(
                    "temperature_c",
                );
            const metricValue = isTempCompare
                ? readValidTempOrNull(row)
                : readValidNonNegativeOrNull(row, metricKeys);

            if (metricValue !== null) {
                existing[
                    compareSeriesKey(
                        device.id,
                    )
                ] = metricValue;
            }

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

function parseMonitoringTs(value: string | null | undefined) {
    if (!value) {
        return 0;
    }
    const time = new Date(value).getTime();
    return Number.isFinite(time) ? time : 0;
}

function getNewerIsoTimestamp(a: string | null, b: string | null): string | null {
    const tA = parseMonitoringTs(a);
    const tB = parseMonitoringTs(b);
    if (tA === 0 && tB === 0) {
        return null;
    }
    return tA >= tB ? a : b;
}

function isThreeMinRecord(row: MonitoringTelemetry): boolean {
    return (
        Boolean(row.is_scheduled_log) ||
        String(row.operating_mode ?? "").toUpperCase() === "SLEEP"
    );
}

function mergeTelemetryDesc(
    existing: MonitoringTelemetry[],
    incoming: MonitoringTelemetry[],
    limit: number,
): MonitoringTelemetry[] {
    const merged = new Map<string, MonitoringTelemetry>();
    for (const item of existing) {
        const key = String(
            item.client_record_id ??
                (item.id !== undefined && item.id !== null ? item.id : item.ts),
        );
        merged.set(key, item);
    }
    for (const item of incoming) {
        const key = String(
            item.client_record_id ??
                (item.id !== undefined && item.id !== null ? item.id : item.ts),
        );
        merged.set(key, item);
    }
    return Array.from(merged.values())
        .sort((a, b) => parseMonitoringTs(b.ts) - parseMonitoringTs(a.ts))
        .slice(0, limit);
}

function isFresh(
    value:
        string | null,
    now:
        number,
    thresholdMs:
        number = ONLINE_THRESHOLD_MS,
) {
    const time = parseMonitoringTs(value);
    return (
        time > 0 &&
        now - time <= thresholdMs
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
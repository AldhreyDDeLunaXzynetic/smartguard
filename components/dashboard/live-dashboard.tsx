"use client";

import type { ReactNode } from "react";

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
    MapPin,
    Plug,
    PlugZap,
    RefreshCw,
    RotateCcw,
    Server,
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

import { evaluateDeviceSensorHealth } from "@/lib/sensor-health";

import ModeControlHub, {
    type OperationsLiveSyncPayload,
    type SensorCheckSnapshot,
} from "@/components/dashboard/mode-control-hub";

/*
 * ============================================================
 * TYPES
 * ============================================================
 */

export type SmartGuardDevice = {
    id: string;

    device_code: string;

    name: string;

    location:
    | string
    | null;

    remote_on_allowed:
    boolean;

    rated_current:
    | number
    | string
    | null;

    relay_on:
    boolean;

    operating_mode?:
    | string
    | null;

    is_sleeping?:
    | boolean
    | null;

    sleep_state_changed_at?:
    | string
    | null;

    led_state?:
    | string
    | null;

    led_brightness?:
    | number
    | null;

    buzzer_on?:
    | boolean
    | null;

    sensors_powered?:
    | boolean
    | null;

    log_interval_s?:
    | number
    | null;

    safety_state:
    string;

    trip_reason:
    | string
    | null;

    last_seen:
    | string
    | null;

    firmware_version:
    | string
    | null;

    created_at?:
    | string
    | null;

    updated_at?:
    | string
    | null;
};

export type TelemetryRow = {
    id?:
    | string
    | number;

    device_id:
    string;

    voltage_v?:
    | number
    | string
    | null;

    voltage?:
    | number
    | string
    | null;

    current_a?:
    | number
    | string
    | null;

    current?:
    | number
    | string
    | null;

    power_w?:
    | number
    | string
    | null;

    power?:
    | number
    | string
    | null;

    temperature_c?:
    | number
    | string
    | null;

    temperature?:
    | number
    | string
    | null;

    energy_wh?:
    | number
    | string
    | null;

    energy_kwh?:
    | number
    | string
    | null;

    relay_on?:
    | boolean
    | null;

    safety_state?:
    | string
    | null;

    operating_mode?:
    | string
    | null;

    is_scheduled_log?:
    | boolean
    | null;

    client_record_id?:
    | string
    | null;

    uptime_s?:
    | number
    | string
    | null;

    ts:
    string;

    [key: string]:
    unknown;
};

type LiveDashboardProps = {
    initialDevices:
    SmartGuardDevice[];

    initialAccessRoles?:
    Record<string, string>;

    initialSelectedDeviceId:
    string;

    initialTelemetry:
    TelemetryRow[];

    initialActiveAlerts:
    number;

    accountEmail:
    string;

    accountName:
    string;
};

const ONLINE_THRESHOLD_MS =
    30_000;

const SLEEP_ONLINE_THRESHOLD_MS =
    240_000;

const FALLBACK_SYNC_MS =
    4_000;

/*
 * ============================================================
 * DASHBOARD
 * ============================================================
 */

const memoryCachedTelemetryByDevice = new Map<string, TelemetryRow[]>();

export default function LiveDashboard({
    initialDevices,
    initialAccessRoles,
    initialSelectedDeviceId,
    initialTelemetry,
    initialActiveAlerts,
    accountEmail,
    accountName,
}: LiveDashboardProps) {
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
        useState<
            SmartGuardDevice[]
        >(
            initialDevices,
        );

    const [
        selectedDeviceId,
        setSelectedDeviceId,
    ] =
        useState(
            initialSelectedDeviceId,
        );

    const [
        telemetry,
        setTelemetry,
    ] =
        useState<
            TelemetryRow[]
        >(() => {
            const cached = memoryCachedTelemetryByDevice.get(initialSelectedDeviceId);
            if (cached && cached.length > 0) {
                return cached;
            }
            if (initialTelemetry && initialTelemetry.length > 0) {
                return initialTelemetry;
            }
            return [];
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
            memoryCachedTelemetryByDevice.set(selectedDeviceId, telemetry);
        }
    }, [selectedDeviceId, telemetry]);

    const [
        activeAlerts,
        setActiveAlerts,
    ] =
        useState(
            initialActiveAlerts,
        );

    const [
        nowMs,
        setNowMs,
    ] =
        useState(0);

    const [
        mountedAtMs,
        setMountedAtMs,
    ] =
        useState(0);

    const [
        realtimeState,
        setRealtimeState,
    ] =
        useState<
            | "CONNECTING"
            | "CONNECTED"
            | "DISCONNECTED"
        >(
            "CONNECTING",
        );

    const [
        realtimeRetryCount,
        setRealtimeRetryCount,
    ] =
        useState(0);

    const [
        syncing,
        setSyncing,
    ] =
        useState(false);

    const [
        resettingTrip,
        setResettingTrip,
    ] =
        useState(false);

    const [
        tripResetNotice,
        setTripResetNotice,
    ] =
        useState<{
            deviceId: string;
            tone: "info" | "success" | "error";
            text: string;
            expiresAt: number;
        } | null>(null);

    const [latestSseEvent, setLatestSseEvent] =
        useState<OperationsLiveSyncPayload | null>(null);

    const [
        sensorCheckSnapshot,
        setSensorCheckSnapshot,
    ] =
        useState<{
            deviceId: string;
            snapshot: SensorCheckSnapshot;
        } | null>(null);

    const selectedDeviceIdRef = useRef(selectedDeviceId);
    useEffect(() => {
        selectedDeviceIdRef.current = selectedDeviceId;
    }, [selectedDeviceId]);

    const syncStartedAtRef = useRef<number>(0);

    const handleSensorCheckSnapshot =
        useCallback(
            (
                snap: SensorCheckSnapshot | null,
            ) => {
                if (!snap || !selectedDeviceId) {
                    setSensorCheckSnapshot(null);
                    return;
                }
                setSensorCheckSnapshot({
                    deviceId: selectedDeviceId,
                    snapshot: snap,
                });
            },
            [selectedDeviceId],
        );

    /*
     * =========================================================
     * SELECTED DEVICE
     * =========================================================
     */

    const selectedDevice =
        useMemo(
            () =>
                devices.find(
                    (
                        device,
                    ) =>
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

    /*
     * =========================================================
     * CLOCK
     * =========================================================
     */

    useEffect(() => {
        /*
         * Run the first clock update from a browser callback rather
         * than synchronously inside the effect. Subsequent updates
         * remain on the one-second interval.
         */
        const initialTimer =
            window.setTimeout(
                () => {
                    const current = Date.now();
                    setNowMs(current);
                    setMountedAtMs((prev) => (prev === 0 ? current : prev));
                },
                0,
            );

        const timer =
            window.setInterval(
                () => {
                    setNowMs(
                        Date.now(),
                    );
                },
                1000,
            );

        return () => {
            window.clearTimeout(
                initialTimer,
            );

            window.clearInterval(
                timer,
            );
        };
    }, []);

    /*
     * =========================================================
     * TELEMETRY LOADER
     * =========================================================
     */

    const loadSelectedTelemetry =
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
                        .select(
                            "*",
                        )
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
                        .limit(
                            60,
                        );

                if (
                    error
                ) {
                    console.warn(
                        "SmartGuard telemetry sync:",
                        error,
                    );

                    try {
                        const fallbackRes = await fetch(
                            `/api/devices/${deviceId}/operations`,
                            { cache: "no-store" },
                        );
                        if (fallbackRes.ok) {
                            const payload = await fallbackRes.json();
                            const fallbackRows = [
                                ...(Array.isArray(payload.telemetryLogs)
                                    ? payload.telemetryLogs
                                    : []),
                                ...(Array.isArray(payload.scheduledTelemetryLogs)
                                    ? payload.scheduledTelemetryLogs
                                    : []),
                            ] as TelemetryRow[];
                            if (
                                fallbackRows.length > 0 &&
                                selectedDeviceIdRef.current === deviceId
                            ) {
                                setTelemetry((current) => {
                                    const merged = new Map<string, TelemetryRow>();
                                    for (const item of current) {
                                        if (item.device_id !== deviceId) continue;
                                        const key = String(
                                            item.client_record_id ??
                                                (item.id !== undefined && item.id !== null
                                                    ? item.id
                                                    : item.ts),
                                        );
                                        merged.set(key, item);
                                    }
                                    for (const item of fallbackRows) {
                                        const normalized: TelemetryRow = {
                                            ...item,
                                            device_id: item.device_id ?? deviceId,
                                        };
                                        const key = String(
                                            normalized.client_record_id ??
                                                (normalized.id !== undefined &&
                                                normalized.id !== null
                                                    ? normalized.id
                                                    : normalized.ts),
                                        );
                                        merged.set(key, normalized);
                                    }
                                    return Array.from(merged.values())
                                        .sort((a, b) => parseTimestamp(a.ts) - parseTimestamp(b.ts))
                                        .slice(-60);
                                });
                            }
                        }
                    } catch {
                        // Ignore fallback error when completely offline
                    }

                    return;
                }

                const rows =
                    (
                        (
                            data ??
                            []
                        ) as unknown as TelemetryRow[]
                    ).reverse();

                if (selectedDeviceIdRef.current !== deviceId) {
                    return;
                }

                setTelemetry((current) => {
                    const merged = new Map<string, TelemetryRow>();
                    for (const item of current) {
                        if (item.device_id !== deviceId) continue;
                        const key = String(
                            item.client_record_id ??
                                (item.id !== undefined && item.id !== null
                                    ? item.id
                                    : item.ts),
                        );
                        merged.set(key, item);
                    }
                    for (const item of rows) {
                        const key = String(
                            item.client_record_id ??
                                (item.id !== undefined && item.id !== null
                                    ? item.id
                                    : item.ts),
                        );
                        merged.set(key, item);
                    }
                    return Array.from(merged.values())
                        .sort((a, b) => parseTimestamp(a.ts) - parseTimestamp(b.ts))
                        .slice(-60);
                });
            },
            [
                supabase,
            ],
        );

    /*
     * =========================================================
     * DEVICE REFRESH
     * =========================================================
     */

    const deviceIdsKey = useMemo(
        () => devices.map((d) => d.id).join(","),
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
                            remote_on_allowed,
                            rated_current,
                            relay_on,
                            operating_mode,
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
                            firmware_version,
                            created_at,
                            updated_at
                            `,
                        )
                        .in(
                            "id",
                            ids,
                        )
                        .order(
                            "created_at",
                            {
                                ascending:
                                    true,
                            },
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
                            remote_on_allowed,
                            rated_current,
                            relay_on,
                            safety_state,
                            trip_reason,
                            last_seen,
                            firmware_version,
                            created_at,
                            updated_at
                            `,
                        )
                        .in("id", ids)
                        .order("created_at", { ascending: true });

                    data = legacyRes.data as typeof data;
                    error = legacyRes.error;
                }

                if (
                    error
                ) {
                    console.warn(
                        "SmartGuard device sync:",
                        error,
                    );

                    return;
                }

                setDevices(
                    (
                        data ??
                        []
                    ) as unknown as SmartGuardDevice[],
                );
            },
            [
                deviceIdsKey,
                supabase,
            ],
        );

    /*
     * =========================================================
     * ALERT COUNT
     * =========================================================
     */

    const loadActiveAlerts =
        useCallback(
            async () => {
                const ids = deviceIdsKey
                    ? deviceIdsKey.split(",")
                    : [];

                if (
                    ids.length ===
                    0
                ) {
                    setActiveAlerts(
                        0,
                    );

                    return;
                }

                const {
                    count,
                    error,
                } =
                    await supabase
                        .from(
                            "alerts",
                        )
                        .select(
                            "id",
                            {
                                count:
                                    "exact",

                                head:
                                    true,
                            },
                        )
                        .in(
                            "device_id",
                            ids,
                        )
                        .is(
                            "acknowledged_at",
                            null,
                        )
                        .in(
                            "severity",
                            [
                                "WARNING",
                                "CRITICAL",
                            ],
                        );

                if (
                    error
                ) {
                    console.warn(
                        "SmartGuard alert sync:",
                        error,
                    );

                    return;
                }

                setActiveAlerts(
                    count ??
                    0,
                );
            },
            [
                deviceIdsKey,
                supabase,
            ],
        );

    /*
     * =========================================================
     * FULL SYNC
     * =========================================================
     */

    const syncDashboard =
        useCallback(
            async () => {
                if (
                    !selectedDeviceId
                ) {
                    return;
                }

                const now = Date.now();
                if (
                    syncStartedAtRef.current > 0 &&
                    now - syncStartedAtRef.current < 12_000
                ) {
                    return;
                }
                syncStartedAtRef.current = now;

                setSyncing(
                    true,
                );

                try {
                    await Promise.all(
                        [
                            loadSelectedTelemetry(
                                selectedDeviceId,
                            ),

                            loadDevices(),

                            loadActiveAlerts(),
                        ],
                    );
                } finally {
                    syncStartedAtRef.current = 0;
                    setSyncing(
                        false,
                    );
                }
            },
            [
                selectedDeviceId,
                loadSelectedTelemetry,
                loadDevices,
                loadActiveAlerts,
            ],
        );

    const handleHardwareStateChanged =
        useCallback(() => {
            void loadDevices();
            if (selectedDeviceId) {
                void loadSelectedTelemetry(
                    selectedDeviceId,
                );
            }
        }, [loadDevices, loadSelectedTelemetry, selectedDeviceId]);

    const handleOperationsLiveSync =
        useCallback((payload: OperationsLiveSyncPayload) => {
            if (!payload.deviceId || payload.deviceId !== selectedDeviceIdRef.current) {
                return;
            }
            const incomingRows = (payload.telemetryRows ?? []).filter(
                (row) => Boolean(row && row.ts),
            );
            if (incomingRows.length > 0) {
                setTelemetry((current) => {
                    const merged = new Map<string, TelemetryRow>();
                    for (const item of current) {
                        if (item.device_id !== payload.deviceId) continue;
                        const key = String(
                            item.client_record_id ??
                                (item.id !== undefined && item.id !== null
                                    ? item.id
                                    : item.ts),
                        );
                        merged.set(key, item);
                    }
                    for (const item of incomingRows) {
                        const normalized: TelemetryRow = {
                            ...item,
                            device_id: payload.deviceId,
                        };
                        const key = String(
                            normalized.client_record_id ??
                                (normalized.id !== undefined && normalized.id !== null
                                    ? normalized.id
                                    : normalized.ts),
                        );
                        merged.set(key, normalized);
                    }
                    return Array.from(merged.values())
                        .sort((a, b) => parseTimestamp(a.ts) - parseTimestamp(b.ts))
                        .slice(-60);
                });
            }

            if (payload.deviceState) {
                const ds = payload.deviceState;
                setDevices((current) =>
                    current.map((device) => {
                        if (device.id !== payload.deviceId) return device;
                        const prevLastSeenMs = parseTimestamp(device.last_seen);
                        const nextLastSeenMs = parseTimestamp(ds.last_seen);
                        return {
                            ...device,
                            operating_mode: ds.operating_mode ?? device.operating_mode,
                            is_sleeping:
                                typeof ds.is_sleeping === "boolean"
                                    ? ds.is_sleeping
                                    : device.is_sleeping,
                            sleep_state_changed_at:
                                ds.sleep_state_changed_at ?? device.sleep_state_changed_at,
                            relay_on:
                                typeof ds.relay_on === "boolean"
                                    ? ds.relay_on
                                    : device.relay_on,
                            buzzer_on:
                                typeof ds.buzzer_on === "boolean"
                                    ? ds.buzzer_on
                                    : device.buzzer_on,
                            led_state: ds.led_state ?? device.led_state,
                            led_brightness:
                                typeof ds.led_brightness === "number"
                                    ? ds.led_brightness
                                    : device.led_brightness,
                            sensors_powered:
                                typeof ds.sensors_powered === "boolean"
                                    ? ds.sensors_powered
                                    : device.sensors_powered,
                            log_interval_s:
                                typeof ds.log_interval_s === "number"
                                    ? ds.log_interval_s
                                    : device.log_interval_s,
                            safety_state: ds.safety_state || device.safety_state,
                            trip_reason: (() => {
                                const nextSafety = String(
                                    ds.safety_state || device.safety_state || "",
                                ).toUpperCase();
                                if (nextSafety !== "TRIPPED" && nextSafety !== "FAULT") {
                                    return null;
                                }
                                return ds.trip_reason !== undefined
                                    ? ds.trip_reason
                                    : device.trip_reason;
                            })(),
                            last_seen:
                                nextLastSeenMs >= prevLastSeenMs
                                    ? ds.last_seen
                                    : device.last_seen,
                        };
                    }),
                );
            }
        }, []);

    /*
     * =========================================================
     * DEVICE SWITCHING
     * =========================================================
     */

    function handleDeviceChange(
        deviceId:
            string,
    ) {
        setSelectedDeviceId(
            deviceId,
        );

        setTelemetry(
            [],
        );

        /*
         * Device changes originate from the selector event, so load
         * the newly selected device here instead of using an effect
         * whose only purpose is to trigger a state-updating fetch.
         */
        void loadSelectedTelemetry(
            deviceId,
        );
    }

    /*
     * =========================================================
     * REALTIME
     * =========================================================
     */

    useEffect(() => {
        if (
            !selectedDeviceId
        ) {
            return;
        }

        let cancelled =
            false;

        const channel =
            supabase.channel(
                `smartguard-dashboard-${selectedDeviceId}`,
            );

        async function startRealtime() {
            setRealtimeState(
                "CONNECTING",
            );

            const {
                data: {
                    session,
                },
            } =
                await supabase.auth.getSession();

            if (
                session?.access_token
            ) {
                supabase.realtime.setAuth(
                    session.access_token,
                );
            }

            if (
                cancelled
            ) {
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
                    (
                        payload,
                    ) => {
                        const row =
                            payload.new as unknown as TelemetryRow;

                        setTelemetry(
                            (
                                current,
                            ) => {
                                const rowKey = String(
                                    row.client_record_id ??
                                        (row.id !== undefined && row.id !== null
                                            ? row.id
                                            : row.ts),
                                );
                                const next = [
                                    ...current.filter(
                                        (item) =>
                                            String(
                                                item.client_record_id ??
                                                    (item.id !== undefined && item.id !== null
                                                        ? item.id
                                                        : item.ts),
                                            ) !== rowKey,
                                    ),
                                    row,
                                ].sort(
                                    (a, b) =>
                                        parseTimestamp(a.ts) -
                                        parseTimestamp(b.ts),
                                );

                                return next.slice(
                                    -60,
                                );
                            },
                        );

                        setDevices(
                            (
                                current,
                            ) =>
                                current.map(
                                    (
                                        device,
                                    ) =>
                                        device.id ===
                                            selectedDeviceId
                                            ? {
                                                ...device,

                                                last_seen:
                                                    String(row.operating_mode ?? device.operating_mode ?? "").toUpperCase() !== "SLEEP" ||
                                                    row.is_scheduled_log === true
                                                        ? (row.ts ?? device.last_seen)
                                                        : device.last_seen,

                                                relay_on:
                                                    typeof row.relay_on ===
                                                        "boolean"
                                                        ? row.relay_on
                                                        : device.relay_on,

                                                operating_mode:
                                                    typeof row.operating_mode ===
                                                        "string"
                                                        ? row.operating_mode
                                                        : device.operating_mode,

                                                is_sleeping:
                                                    typeof row.operating_mode ===
                                                        "string"
                                                        ? row.operating_mode.toUpperCase() === "SLEEP"
                                                        : device.is_sleeping,

                                                led_state:
                                                    typeof row.led_state ===
                                                        "string"
                                                        ? row.led_state
                                                        : device.led_state,

                                                safety_state:
                                                    typeof row.safety_state ===
                                                        "string"
                                                        ? row.safety_state
                                                        : device.safety_state,

                                                trip_reason:
                                                    typeof row.safety_state === "string" &&
                                                    row.safety_state.toUpperCase() !== "TRIPPED" &&
                                                    row.safety_state.toUpperCase() !== "FAULT"
                                                        ? null
                                                        : device.trip_reason,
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
                    (
                        payload,
                    ) => {
                        const updated =
                            payload.new as unknown as SmartGuardDevice;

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

                .on(
                    "postgres_changes",
                    {
                        event:
                            "*",

                        schema:
                            "public",

                        table:
                            "alerts",
                    },
                    () => {
                        void loadActiveAlerts();
                    },
                )

                .subscribe(
                    (
                        status,
                    ) => {
                        if (
                            status ===
                            "SUBSCRIBED"
                        ) {
                            setRealtimeState(
                                "CONNECTED",
                            );

                            return;
                        }

                        if (
                            status ===
                            "CHANNEL_ERROR" ||
                            status ===
                            "TIMED_OUT" ||
                            status ===
                            "CLOSED"
                        ) {
                            setRealtimeState(
                                "DISCONNECTED",
                            );
                        }
                    },
                );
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
            cancelled =
                true;

            authSubscription.unsubscribe();

            void supabase.removeChannel(
                channel,
            );
        };
    }, [
        selectedDeviceId,
        supabase,
        loadActiveAlerts,
        realtimeRetryCount,
    ]);

    /*
     * Auto-reconnect Realtime channel with backoff when disconnected
     */
    useEffect(() => {
        if (realtimeState !== "DISCONNECTED") {
            return;
        }

        const timer = window.setTimeout(() => {
            setRealtimeRetryCount((current) => current + 1);
            setRealtimeState("CONNECTING");
        }, 5000);

        return () => {
            window.clearTimeout(timer);
        };
    }, [realtimeState]);

    /*
     * =========================================================
     * INSTANT LIVE SSE STREAM (DISPLAY-FIRST, ZERO DB LAG)
     * =========================================================
     */

    useEffect(() => {
        if (!selectedDeviceId || typeof EventSource === "undefined") {
            return;
        }

        const es = new EventSource(`/api/devices/${selectedDeviceId}/stream`);

        es.onmessage = (event) => {
            if (!event.data || event.data.startsWith(":")) return;
            try {
                const parsed = JSON.parse(event.data) as {
                    type?: string;
                    deviceId?: string;
                    telemetryRows?: TelemetryRow[];
                    deviceState?: OperationsLiveSyncPayload["deviceState"];
                };
                if (!parsed.deviceId || parsed.deviceId !== selectedDeviceIdRef.current) {
                    return;
                }
                const syncPayload: OperationsLiveSyncPayload = {
                    deviceId: parsed.deviceId,
                    telemetryRows: Array.isArray(parsed.telemetryRows)
                        ? (parsed.telemetryRows as OperationsLiveSyncPayload["telemetryRows"])
                        : undefined,
                    deviceState: parsed.deviceState ?? undefined,
                };
                handleOperationsLiveSync(syncPayload);
                setLatestSseEvent(syncPayload);
                setRealtimeState((prev) => (prev === "CONNECTING" ? "CONNECTED" : prev));
            } catch {
                // Ignore malformed keepalive frames
            }
        };

        return () => {
            es.close();
        };
    }, [selectedDeviceId, handleOperationsLiveSync]);

    /*
     * =========================================================
     * FALLBACK POLLING + VISIBILITY RECOVERY
     * =========================================================
     */

    useEffect(() => {
        const timer =
            window.setInterval(
                () => {
                    void syncDashboard();
                },
                FALLBACK_SYNC_MS,
            );

        function handleResumeSync() {
            if (
                typeof document !== "undefined" &&
                document.hidden
            ) {
                return;
            }
            void syncDashboard();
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
        syncDashboard,
    ]);

    /*
     * =========================================================
     * CURRENT DATA
     * =========================================================
     */

    const latestTelemetry =
        telemetry.length >
            0
            ? telemetry[
            telemetry.length -
            1
            ]
            : null;

    const activeSnapshot =
        sensorCheckSnapshot &&
        selectedDevice &&
        sensorCheckSnapshot.deviceId === selectedDevice.id
            ? sensorCheckSnapshot.snapshot
            : null;

    const isSelectedSleeping =
        String(selectedDevice?.operating_mode ?? "").toUpperCase() === "SLEEP" ||
        Boolean(selectedDevice?.is_sleeping);

    const isSelectedMaintenance =
        String(selectedDevice?.operating_mode ?? "").toUpperCase() === "MAINTENANCE";

    const sensorHealth = evaluateDeviceSensorHealth({
        rows: telemetry,
        nowMs,
        mountedAtMs,
        isSleeping: isSelectedSleeping,
        isMaintenance: isSelectedMaintenance,
        relayOn: selectedDevice?.relay_on ?? true,
        snapshot: activeSnapshot,
    });

    const voltageNoResponse = sensorHealth.voltage.noResponse;
    const voltage = sensorHealth.voltage.value ?? 0;
    const hasAnyVoltageReading = sensorHealth.voltage.value !== null;

    const currentNoResponse = sensorHealth.current.noResponse;
    const current = sensorHealth.current.value ?? 0;
    const hasAnyCurrentReading = sensorHealth.current.value !== null;

    const powerNoResponse = sensorHealth.power.noResponse;
    const power = sensorHealth.power.value ?? 0;
    const hasAnyPowerReading = sensorHealth.power.value !== null;

    const tempNoResponse = sensorHealth.temperature.noResponse;
    const temperature = sensorHealth.temperature.value ?? 0;
    const hasAnyTemperatureReading = sensorHealth.temperature.value !== null;

    const energyWh =
        getEnergyWh(
            latestTelemetry,
        );

    /*
     * =========================================================
     * ONLINE STATE
     * =========================================================
     */

    const latestHeartbeat =
        getLatestHeartbeat(
            selectedDevice,
            latestTelemetry,
        );

    const latestSleepScheduledTelemetry = (() => {
        for (let i = telemetry.length - 1; i >= 0; i--) {
            const row = telemetry[i];
            if (
                row.is_scheduled_log === true ||
                String(row.operating_mode ?? "").toUpperCase() === "SLEEP"
            ) {
                return row;
            }
        }
        return null;
    })();

    const displayedLastSeen = isSelectedSleeping
        ? (latestSleepScheduledTelemetry?.ts ??
            selectedDevice?.sleep_state_changed_at ??
            selectedDevice?.last_seen)
        : selectedDevice?.last_seen;

    const displayedLastTelemetry = isSelectedSleeping
        ? (latestSleepScheduledTelemetry?.ts ??
            selectedDevice?.sleep_state_changed_at ??
            latestTelemetry?.ts ??
            null)
        : (latestTelemetry?.ts ?? null);

    const selectedOnline =
        nowMs > 0 &&
        latestHeartbeat >
        0 &&
        nowMs -
        latestHeartbeat <=
        (isSelectedSleeping ? SLEEP_ONLINE_THRESHOLD_MS : ONLINE_THRESHOLD_MS);

    const onlineDeviceCount =
        nowMs > 0
            ? devices.filter(
                (
                    device,
                ) => {
                    const timestamp =
                        parseTimestamp(
                            device.last_seen,
                        );
                    const devSleeping =
                        String(device.operating_mode ?? "").toUpperCase() === "SLEEP" ||
                        Boolean(device.is_sleeping);

                    return (
                        timestamp >
                        0 &&
                        nowMs -
                        timestamp <=
                        (devSleeping ? SLEEP_ONLINE_THRESHOLD_MS : ONLINE_THRESHOLD_MS)
                    );
                },
            ).length
            : 0;

    /*
     * =========================================================
     * CHART
     * =========================================================
     */

    const chartData =
        telemetry.map(
            (
                row,
            ) => ({
                time:
                    formatChartTime(
                        row.ts,
                    ),

                power:
                    getNumber(
                        row,
                        [
                            "power_w",
                            "power",
                        ],
                    ),
            }),
        );

    if (
        !selectedDevice
    ) {
        return (
            <div className="rounded-[14px] border border-[#D9E1DE] bg-white p-8 text-center">
                No SmartGuard device is available.
            </div>
        );
    }

    const displaySafetyState =
        selectedOnline
            ? selectedDevice.safety_state ||
            "UNKNOWN"
            : "OFFLINE";

    const safetyTone =
        getSafetyTone(
            displaySafetyState,
        );

    const isSelectedTripped =
        displaySafetyState.toUpperCase() === "TRIPPED" ||
        displaySafetyState.toUpperCase() === "FAULT";

    const activeTripResetNotice =
        tripResetNotice &&
        tripResetNotice.deviceId === selectedDevice.id &&
        (nowMs === 0 || nowMs < tripResetNotice.expiresAt)
            ? tripResetNotice
            : null;

    async function handleQuickResetTrip() {
        if (!selectedDevice || resettingTrip) {
            return;
        }
        setResettingTrip(true);
        try {
            const res = await fetch("/api/commands", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    deviceId: selectedDevice.id,
                    command: "RESET_TRIP",
                }),
            });
            const data = await res.json();
            if (!res.ok) {
                throw new Error(data.error || "Failed to queue Reset Trip command.");
            }
            setTripResetNotice({
                deviceId: selectedDevice.id,
                tone: "info",
                text: "Reset Trip queued — re-closing relay and waiting 5s for readings to stabilize (220–240 V)...",
                expiresAt: Date.now() + 12_000,
            });
            void syncDashboard();
        } catch (err) {
            setTripResetNotice({
                deviceId: selectedDevice.id,
                tone: "error",
                text:
                    err instanceof Error
                        ? err.message
                        : "Unable to queue Reset Trip command.",
                expiresAt: Date.now() + 8_000,
            });
        } finally {
            setResettingTrip(false);
        }
    }

    /*
     * =========================================================
     * UI
     * =========================================================
     */

    return (
        <div className="space-y-6 pb-8">

            {/* ==================================================
                PAGE HEADER
            ================================================== */}

            <header className="rounded-[16px] border border-[#D9E1DE] bg-white px-5 py-5 sm:px-6 lg:px-7">

                <div className="flex flex-col gap-5 xl:flex-row xl:items-center xl:justify-between">

                    <div className="min-w-0">

                        <div className="mb-2 flex flex-wrap items-center gap-2">

                            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#ECFDF7] px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.1em] text-[#007A58]">
                                <ShieldCheck className="size-3.5" />

                                System Overview
                            </span>

                            <ConnectionBadge
                                connected={
                                    realtimeState ===
                                    "CONNECTED"
                                }
                            />

                        </div>

                        <h1 className="text-[26px] font-semibold tracking-[-0.035em] text-[#17211D] sm:text-[30px]">

                            {accountName
                                ? `Welcome back, ${getFirstName(
                                    accountName,
                                )}`
                                : "SmartGuard Dashboard"}

                        </h1>

                        <p className="mt-2 max-w-2xl text-[13px] leading-6 text-[#66736E]">
                            Monitor your connected SmartGuard devices, electrical measurements and protection status.
                        </p>

                    </div>

                    <div className="flex flex-col gap-3 sm:flex-row sm:items-end">

                        {/* DEVICE SELECTOR */}

                        <div className="min-w-0 sm:min-w-[280px]">

                            <label
                                htmlFor="dashboard-device"
                                className="mb-1.5 block text-[10px] font-semibold uppercase tracking-[0.1em] text-[#82938C]"
                            >
                                Active device
                            </label>

                            <div className="relative">

                                <select
                                    id="dashboard-device"
                                    value={
                                        selectedDeviceId
                                    }
                                    onChange={(
                                        event,
                                    ) =>
                                        handleDeviceChange(
                                            event
                                                .target
                                                .value,
                                        )
                                    }
                                    className="h-[44px] w-full appearance-none rounded-[9px] border border-[#D9E1DE] bg-[#F9FBFA] pl-3.5 pr-10 text-[13px] font-medium text-[#17211D] outline-none transition hover:border-[#B8C3BF] focus:border-[#007A58] focus:ring-4 focus:ring-[#007A58]/10"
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

                                <ChevronDown className="pointer-events-none absolute right-3.5 top-1/2 size-4 -translate-y-1/2 text-[#66736E]" />

                            </div>

                        </div>

                        <button
                            type="button"
                            onClick={() =>
                                void syncDashboard()
                            }
                            disabled={
                                syncing
                            }
                            className="flex h-[44px] items-center justify-center gap-2 rounded-[9px] border border-[#D9E1DE] bg-white px-4 text-[12px] font-semibold text-[#33413C] transition hover:bg-[#F2F5F4] disabled:cursor-not-allowed disabled:opacity-50"
                        >
                            <RefreshCw
                                className={`size-4 ${syncing
                                    ? "animate-spin"
                                    : ""
                                    }`}
                            />

                            Refresh
                        </button>

                    </div>

                </div>

            </header>

            {/* ==================================================
                TOP SUMMARY
            ================================================== */}

            <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">

                <SummaryCard
                    icon={
                        <PlugZap className="size-[19px]" />
                    }
                    label="Total Devices"
                    value={
                        String(
                            devices.length,
                        )
                    }
                    description="Assigned to your account"
                    tone="green"
                />

                <SummaryCard
                    icon={
                        selectedOnline ? (
                            <Wifi className="size-[19px]" />
                        ) : (
                            <WifiOff className="size-[19px]" />
                        )
                    }
                    label="Online Devices"
                    value={
                        String(
                            onlineDeviceCount,
                        )
                    }
                    description={`${devices.length - onlineDeviceCount} currently offline`}
                    tone={
                        onlineDeviceCount >
                            0
                            ? "green"
                            : "neutral"
                    }
                />

                <SummaryCard
                    icon={
                        <AlertTriangle className="size-[19px]" />
                    }
                    label="Active Alerts"
                    value={
                        String(
                            activeAlerts,
                        )
                    }
                    description={
                        activeAlerts >
                            0
                            ? "Requires attention"
                            : "No active warnings"
                    }
                    tone={
                        activeAlerts >
                            0
                            ? "amber"
                            : "green"
                    }
                />

                <SummaryCard
                    icon={
                        <ShieldCheck className="size-[19px]" />
                    }
                    label="Protection State"
                    value={
                        displaySafetyState
                    }
                    description={
                        selectedDevice.device_code
                    }
                    tone={
                        safetyTone
                    }
                    compactValue
                />

            </section>

            {/* ==================================================
                SELECTED DEVICE OVERVIEW
            ================================================== */}

            <section className="overflow-hidden rounded-[16px] border border-[#D9E1DE] bg-white">

                <div className="flex flex-col gap-5 border-b border-[#E6ECE9] px-5 py-5 sm:px-6 lg:flex-row lg:items-center lg:justify-between">

                    <div className="flex min-w-0 items-start gap-4">

                        <div className="flex size-11 shrink-0 items-center justify-center rounded-[11px] bg-[#ECFDF7] text-[#007A58]">
                            <Plug className="size-5" />
                        </div>

                        <div className="min-w-0">

                            <div className="flex flex-wrap items-center gap-2">

                                <h2 className="truncate text-[17px] font-semibold text-[#17211D]">
                                    {
                                        selectedDevice.name
                                    }
                                </h2>

                                <StatusBadge
                                    online={
                                        selectedOnline
                                    }
                                    sleeping={
                                        isSelectedSleeping
                                    }
                                />

                            </div>

                            <p className="mt-1 font-mono text-[11px] font-medium text-[#66736E]">
                                {
                                    selectedDevice.device_code
                                }
                            </p>

                        </div>

                    </div>

                    <div className="flex flex-wrap gap-2">

                        <MiniStatus
                            label="Mode"
                            value={
                                String(
                                    selectedDevice.operating_mode ??
                                        "AUTO",
                                ).toUpperCase()
                            }
                            active={
                                String(
                                    selectedDevice.operating_mode ??
                                        "AUTO",
                                ).toUpperCase() !== "SLEEP"
                            }
                        />

                        <MiniStatus
                            label="Status LED"
                            value={
                                String(
                                    selectedDevice.led_state ??
                                        (String(
                                            selectedDevice.operating_mode ??
                                                "AUTO",
                                        ).toUpperCase() === "MAINTENANCE"
                                            ? "YELLOW"
                                            : String(
                                                    selectedDevice.operating_mode ??
                                                        "AUTO",
                                                ).toUpperCase() === "SLEEP"
                                                ? "OFF"
                                                : "GREEN"),
                                ).toUpperCase()
                            }
                            active={
                                String(
                                    selectedDevice.led_state ?? "GREEN",
                                ).toUpperCase() !== "OFF"
                            }
                            ledColor={
                                String(
                                    selectedDevice.led_state ??
                                        (String(
                                            selectedDevice.operating_mode ??
                                                "AUTO",
                                        ).toUpperCase() === "MAINTENANCE"
                                            ? "YELLOW"
                                            : String(
                                                    selectedDevice.operating_mode ??
                                                        "AUTO",
                                                ).toUpperCase() === "SLEEP"
                                                ? "OFF"
                                                : "GREEN"),
                                ).toUpperCase()
                            }
                        />

                        <MiniStatus
                            label="Relay"
                            value={
                                selectedDevice.relay_on
                                    ? "ON"
                                    : "OFF"
                            }
                            active={
                                selectedDevice.relay_on
                            }
                        />

                        <MiniStatus
                            label="Remote ON"
                            value={
                                selectedDevice.remote_on_allowed
                                    ? "Enabled"
                                    : "Disabled"
                            }
                            active={
                                selectedDevice.remote_on_allowed
                            }
                        />

                    </div>

                </div>

                <div className="grid divide-y divide-[#E6ECE9] sm:grid-cols-2 sm:divide-x sm:divide-y-0 lg:grid-cols-4">

                    <DeviceDetail
                        icon={
                            <MapPin className="size-4" />
                        }
                        label="Location"
                        value={
                            selectedDevice.location ||
                            "Not configured"
                        }
                    />

                    <DeviceDetail
                        icon={
                            <Cpu className="size-4" />
                        }
                        label="Firmware"
                        value={
                            selectedDevice.firmware_version ||
                            "Not reported"
                        }
                    />

                    <DeviceDetail
                        icon={
                            <Gauge className="size-4" />
                        }
                        label="Rated Current"
                        value={
                            selectedDevice.rated_current
                                ? `${selectedDevice.rated_current} A`
                                : "Not configured"
                        }
                    />

                    <DeviceDetail
                        icon={
                            <Clock3 className="size-4" />
                        }
                        label="Last Seen"
                        value={
                            formatLastSeen(
                                displayedLastSeen,
                            )
                        }
                    />

                </div>

                {isSelectedTripped ? (
                    <div className="border-t border-[#F2CECE] bg-[#FFF6F6] px-5 py-3.5 sm:px-6">

                        <div className="flex flex-wrap items-center justify-between gap-3">

                            <div className="flex items-start gap-2.5 text-[#8B2020]">

                                <AlertTriangle className="mt-0.5 size-4 shrink-0" />

                                <p className="text-[12px] leading-5">
                                    <span className="font-semibold">
                                        Protection trip:
                                    </span>{" "}
                                    {selectedDevice.trip_reason ||
                                        "Automatic cutoff triggered (relay OFF, output cut). Reset Trip to re-close relay and wait 5s for readings to stabilize."}
                                </p>

                            </div>

                            <button
                                type="button"
                                disabled={resettingTrip || !selectedOnline}
                                onClick={() => void handleQuickResetTrip()}
                                className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-[8px] bg-[#9D3030] px-3 text-[11px] font-semibold text-white transition hover:bg-[#842626] disabled:cursor-not-allowed disabled:opacity-50"
                            >
                                <RotateCcw
                                    className={`size-3.5 ${resettingTrip ? "animate-spin" : ""}`}
                                />
                                {resettingTrip ? "Resetting..." : "Reset Trip"}
                            </button>

                        </div>

                    </div>
                ) : null}

                {activeTripResetNotice ? (
                    <div
                        className={`border-t px-5 py-3 text-[12px] sm:px-6 ${
                            activeTripResetNotice.tone === "error"
                                ? "border-[#F2CECE] bg-[#FFF6F6] text-[#8B2020]"
                                : "border-[#A7E4CF] bg-[#ECFDF7] text-[#00664A]"
                        }`}
                    >
                        {activeTripResetNotice.text}
                    </div>
                ) : null}

            </section>

            {/* ==================================================
                MEASUREMENT CARDS
            ================================================== */}

            <section>

                <div className="mb-3 flex flex-wrap items-end justify-between gap-3">

                    <div>

                        <h2 className="text-[16px] font-semibold text-[#17211D]">
                            Live Electrical Measurements
                        </h2>

                        <p className="mt-1 text-[12px] text-[#66736E]">
                            Latest reported readings from{" "}
                            {
                                selectedDevice.device_code
                            }
                            {latestTelemetry?.ts
                                ? ` · Updated ${formatChartTime(latestTelemetry.ts)}`
                                : ""}
                        </p>

                    </div>

                    {!selectedOnline ? (
                        <span className="rounded-full bg-[#F2F5F4] px-2.5 py-1 text-[10px] font-semibold text-[#66736E]">
                            Showing last known values
                        </span>
                    ) : isSelectedSleeping ? (
                        <span className="rounded-full bg-[#EEF2FF] px-2.5 py-1 text-[10px] font-semibold text-[#3730A3]">
                            Sleep mode — sampling every 3 min
                        </span>
                    ) : null}

                </div>

                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">

                    <MeasurementCard
                        icon={
                            <Bolt className="size-5" />
                        }
                        label="Voltage"
                        value={
                            hasAnyVoltageReading
                                ? formatNumber(
                                      voltage,
                                      1,
                                  )
                                : "—"
                        }
                        unit={hasAnyVoltageReading ? "V" : ""}
                        hint={voltageNoResponse ? "Check the sensor hardware" : "Line voltage"}
                        noResponse={voltageNoResponse}
                    />

                    <MeasurementCard
                        icon={
                            <Gauge className="size-5" />
                        }
                        label="Current"
                        value={
                            hasAnyCurrentReading
                                ? formatNumber(
                                      current,
                                      3,
                                  )
                                : "—"
                        }
                        unit={hasAnyCurrentReading ? "A" : ""}
                        hint={currentNoResponse ? "Check the sensor hardware" : "Load current"}
                        noResponse={currentNoResponse}
                    />

                    <MeasurementCard
                        icon={
                            <Zap className="size-5" />
                        }
                        label="Power"
                        value={
                            hasAnyPowerReading
                                ? formatNumber(
                                      power,
                                      1,
                                  )
                                : "—"
                        }
                        unit={hasAnyPowerReading ? "W" : ""}
                        hint={powerNoResponse ? "Check the sensor hardware" : "Active power"}
                        emphasized
                        noResponse={powerNoResponse}
                    />

                    <MeasurementCard
                        icon={
                            <Thermometer className="size-5" />
                        }
                        label="Temperature"
                        value={
                            hasAnyTemperatureReading
                                ? formatNumber(
                                      temperature,
                                      1,
                                  )
                                : "—"
                        }
                        unit={hasAnyTemperatureReading ? "°C" : ""}
                        hint={tempNoResponse ? "Check the sensor hardware" : "Device temperature"}
                        noResponse={tempNoResponse}
                    />

                    <MeasurementCard
                        icon={
                            <CirclePower className="size-5" />
                        }
                        label="Energy"
                        value={
                            formatNumber(
                                energyWh,
                                2,
                            )
                        }
                        unit="Wh"
                        hint="Accumulated energy"
                    />

                </div>

            </section>

            {/* ==================================================
                OPERATING MODES (AUTO / MAINTENANCE / SLEEP)
                + OUTPUT DEVICES + RECOMMENDATIONS + LOGS + SYNC
            ================================================== */}

            <ModeControlHub
                deviceId={selectedDevice.id}
                deviceCode={selectedDevice.device_code}
                deviceName={selectedDevice.name}
                initialAccessRole={initialAccessRoles?.[selectedDevice.id]}
                ratedCurrentA={
                    selectedDevice.rated_current !== null &&
                    selectedDevice.rated_current !== undefined &&
                    Number.isFinite(Number(selectedDevice.rated_current))
                        ? Number(selectedDevice.rated_current)
                        : null
                }
                liveVoltage={hasAnyVoltageReading ? voltage : null}
                liveCurrent={hasAnyCurrentReading ? current : null}
                livePower={hasAnyPowerReading ? power : null}
                liveTemp={hasAnyTemperatureReading ? temperature : null}
                nowMs={nowMs}
                mountedAtMs={mountedAtMs}
                liveRelayOn={selectedDevice.relay_on}
                liveSafetyState={displaySafetyState}
                onHardwareStateChanged={handleHardwareStateChanged}
                onSensorCheckSnapshot={handleSensorCheckSnapshot}
                onLiveDataSync={handleOperationsLiveSync}
                sseEvent={latestSseEvent}
            />

            {/* ==================================================
                CHART + SYSTEM HEALTH
            ================================================== */}

            <section className="grid gap-4 xl:grid-cols-[minmax(0,1.65fr)_minmax(300px,0.75fr)]">

                {/* GRAPH */}

                <div className="overflow-hidden rounded-[16px] border border-[#D9E1DE] bg-white">

                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E6ECE9] px-5 py-4 sm:px-6">

                        <div>

                            <h2 className="text-[15px] font-semibold text-[#17211D]">
                                Power Consumption
                            </h2>

                            <p className="mt-1 text-[11px] text-[#82938C]">
                                Latest 60 telemetry samples
                            </p>

                        </div>

                        <div className="flex items-center gap-2 rounded-full bg-[#F7F9F8] px-2.5 py-1.5">

                            <span
                                className={`size-2 rounded-full ${realtimeState ===
                                    "CONNECTED"
                                    ? "bg-[#10B981]"
                                    : realtimeState ===
                                        "CONNECTING"
                                        ? "bg-[#F59E0B]"
                                        : "bg-[#9CA3AF]"
                                    }`}
                            />

                            <span className="text-[10px] font-semibold text-[#66736E]">
                                {realtimeState ===
                                    "CONNECTED"
                                    ? "Live"
                                    : realtimeState ===
                                        "CONNECTING"
                                        ? "Connecting"
                                        : "Fallback sync"}
                            </span>

                        </div>

                    </div>

                    <div className="h-[330px] p-4 sm:p-5">

                        {chartData.length >
                            0 ? (
                            <ResponsiveContainer
                                width="100%"
                                height="100%"
                            >
                                <AreaChart
                                    data={
                                        chartData
                                    }
                                    margin={{
                                        top: 10,
                                        right: 8,
                                        left: -10,
                                        bottom: 0,
                                    }}
                                >
                                    <defs>
                                        <linearGradient
                                            id="powerFill"
                                            x1="0"
                                            y1="0"
                                            x2="0"
                                            y2="1"
                                        >
                                            <stop
                                                offset="0%"
                                                stopColor="#10B981"
                                                stopOpacity={
                                                    0.24
                                                }
                                            />

                                            <stop
                                                offset="100%"
                                                stopColor="#10B981"
                                                stopOpacity={
                                                    0.01
                                                }
                                            />
                                        </linearGradient>
                                    </defs>

                                    <CartesianGrid
                                        vertical={
                                            false
                                        }
                                        stroke="#E8EEEB"
                                        strokeDasharray="3 3"
                                    />

                                    <XAxis
                                        dataKey="time"
                                        axisLine={
                                            false
                                        }
                                        tickLine={
                                            false
                                        }
                                        tick={{
                                            fontSize: 10,
                                            fill: "#82938C",
                                        }}
                                        minTickGap={
                                            28
                                        }
                                    />

                                    <YAxis
                                        axisLine={
                                            false
                                        }
                                        tickLine={
                                            false
                                        }
                                        tick={{
                                            fontSize: 10,
                                            fill: "#82938C",
                                        }}
                                        width={
                                            48
                                        }
                                        unit="W"
                                    />

                                    <Tooltip
                                        content={
                                            <PowerTooltip />
                                        }
                                    />

                                    <Area
                                        type="monotone"
                                        dataKey="power"
                                        stroke="#007A58"
                                        fill="url(#powerFill)"
                                        strokeWidth={
                                            2.2
                                        }
                                        dot={
                                            false
                                        }
                                        activeDot={{
                                            r: 4,
                                            fill: "#007A58",
                                        }}
                                    />

                                </AreaChart>
                            </ResponsiveContainer>
                        ) : (
                            <div className="flex h-full flex-col items-center justify-center text-center">

                                <div className="flex size-11 items-center justify-center rounded-full bg-[#F2F5F4] text-[#82938C]">
                                    <Activity className="size-5" />
                                </div>

                                <p className="mt-3 text-[13px] font-semibold text-[#33413C]">
                                    No telemetry yet
                                </p>

                                <p className="mt-1 max-w-[260px] text-[11px] leading-5 text-[#82938C]">
                                    Power history will appear when this SmartGuard begins sending telemetry.
                                </p>

                            </div>
                        )}

                    </div>

                </div>

                {/* HEALTH */}

                <div className="rounded-[16px] border border-[#D9E1DE] bg-white">

                    <div className="border-b border-[#E6ECE9] px-5 py-4">

                        <h2 className="text-[15px] font-semibold text-[#17211D]">
                            System Health
                        </h2>

                        <p className="mt-1 text-[11px] text-[#82938C]">
                            Current device and cloud status
                        </p>

                    </div>

                    <div className="space-y-1 p-3">

                        <HealthRow
                            icon={
                                selectedOnline ? (
                                    <Wifi className="size-4" />
                                ) : (
                                    <WifiOff className="size-4" />
                                )
                            }
                            label="Device Connection"
                            value={
                                selectedOnline
                                    ? "Online"
                                    : "Offline"
                            }
                            state={
                                selectedOnline
                                    ? "good"
                                    : "neutral"
                            }
                        />

                        <HealthRow
                            icon={
                                <Server className="size-4" />
                            }
                            label="Realtime Service"
                            value={
                                realtimeState
                            }
                            state={
                                realtimeState ===
                                    "CONNECTED"
                                    ? "good"
                                    : realtimeState ===
                                        "CONNECTING"
                                        ? "warning"
                                        : "neutral"
                            }
                        />

                        <HealthRow
                            icon={
                                <ShieldCheck className="size-4" />
                            }
                            label="Protection"
                            value={
                                displaySafetyState
                            }
                            state={
                                getHealthState(
                                    displaySafetyState,
                                )
                            }
                        />

                        <HealthRow
                            icon={
                                <Plug className="size-4" />
                            }
                            label="Relay Output"
                            value={
                                selectedDevice.relay_on
                                    ? "ON"
                                    : "OFF"
                            }
                            state={
                                selectedDevice.relay_on
                                    ? "good"
                                    : "neutral"
                            }
                        />

                        <HealthRow
                            icon={
                                <AlertTriangle className="size-4" />
                            }
                            label="Active Alerts"
                            value={
                                String(
                                    activeAlerts,
                                )
                            }
                            state={
                                activeAlerts >
                                    0
                                    ? "warning"
                                    : "good"
                            }
                        />

                    </div>

                </div>

            </section>

            {/* ==================================================
                BOTTOM INFORMATION
            ================================================== */}

            <section className="grid gap-4 md:grid-cols-3">

                <CompactInfoCard
                    icon={
                        <Wifi className="size-4" />
                    }
                    title="Connectivity"
                    rows={[
                        [
                            "Status",
                            selectedOnline
                                ? "Online"
                                : "Offline",
                        ],

                        [
                            "Realtime",
                            realtimeState,
                        ],

                        [
                            "Last telemetry",
                            displayedLastTelemetry
                                ? formatLastSeen(
                                    displayedLastTelemetry,
                                )
                                : "Never",
                        ],
                    ]}
                />

                <CompactInfoCard
                    icon={
                        <ShieldCheck className="size-4" />
                    }
                    title="Protection"
                    rows={[
                        [
                            "Safety",
                            displaySafetyState,
                        ],

                        [
                            "Trip reason",
                            isSelectedTripped
                                ? selectedDevice.trip_reason ||
                                  "Automatic protection trip triggered (relay disconnected)."
                                : "None",
                        ],

                        [
                            "Remote ON",
                            selectedDevice.remote_on_allowed
                                ? "Allowed"
                                : "Disabled",
                        ],
                    ]}
                />

                <CompactInfoCard
                    icon={
                        <Cpu className="size-4" />
                    }
                    title="Device Information"
                    rows={[
                        [
                            "Device ID",
                            selectedDevice.device_code,
                        ],

                        [
                            "Firmware",
                            selectedDevice.firmware_version ||
                            "Unknown",
                        ],

                        [
                            "Location",
                            selectedDevice.location ||
                            "Not set",
                        ],
                    ]}
                />

            </section>

            <footer className="flex flex-col gap-1 border-t border-[#E3E9E6] pt-4 text-[10px] text-[#9AA5A0] sm:flex-row sm:items-center sm:justify-between">

                <span>
                    SmartGuard / Xzynetic
                </span>

                <span>
                    Signed in as{" "}
                    {
                        accountEmail
                    }
                </span>

            </footer>

        </div>
    );
}

/*
 * ============================================================
 * SUMMARY CARD
 * ============================================================
 */

function SummaryCard({
    icon,
    label,
    value,
    description,
    tone,
    compactValue = false,
}: {
    icon:
    ReactNode;

    label:
    string;

    value:
    string;

    description:
    string;

    tone:
    | "green"
    | "amber"
    | "red"
    | "neutral";

    compactValue?:
    boolean;
}) {
    const toneClasses = {
        green:
            "bg-[#ECFDF7] text-[#007A58]",

        amber:
            "bg-[#FFF8E8] text-[#A36200]",

        red:
            "bg-[#FFF1F1] text-[#A12A2A]",

        neutral:
            "bg-[#F2F5F4] text-[#66736E]",
    };

    return (
        <div className="rounded-[14px] border border-[#D9E1DE] bg-white p-5 transition hover:border-[#C7D2CE]">

            <div className="flex items-start justify-between gap-3">

                <div
                    className={`flex size-10 items-center justify-center rounded-[10px] ${toneClasses[tone]}`}
                >
                    {
                        icon
                    }
                </div>

                <span className="mt-1 size-2 rounded-full bg-[#D8E2DE]" />

            </div>

            <p className="mt-4 text-[11px] font-semibold uppercase tracking-[0.08em] text-[#82938C]">
                {
                    label
                }
            </p>

            <p
                className={`mt-1 font-semibold tracking-[-0.035em] text-[#17211D] ${compactValue
                    ? "text-[22px]"
                    : "text-[30px]"
                    }`}
            >
                {
                    value
                }
            </p>

            <p className="mt-1 text-[11px] text-[#82938C]">
                {
                    description
                }
            </p>

        </div>
    );
}

/*
 * ============================================================
 * MEASUREMENT CARD
 * ============================================================
 */

function MeasurementCard({
    icon,
    label,
    value,
    unit,
    hint,
    emphasized = false,
    noResponse = false,
}: {
    icon:
    ReactNode;

    label:
    string;

    value:
    string;

    unit:
    string;

    hint:
    string;

    emphasized?:
    boolean;

    noResponse?:
    boolean;
}) {
    const [infoOpen, setInfoOpen] = useState(false);

    return (
        <div
            className={`relative rounded-[14px] border p-5 ${noResponse
                ? "border-[#FCA5A5] bg-[#FFF6F6]"
                : emphasized
                    ? "border-[#A7E4CF] bg-[#FBFFFD]"
                    : "border-[#D9E1DE] bg-white"
                }`}
        >

            <div className="flex items-center justify-between gap-2">

                <div
                    className={`flex size-9 items-center justify-center rounded-[9px] ${noResponse
                        ? "bg-[#FEE2E2] text-[#DC2626]"
                        : "bg-[#ECFDF7] text-[#007A58]"
                        }`}
                >
                    {
                        icon
                    }
                </div>

                {noResponse ? (
                    <div className="flex items-center gap-1">
                        <span className="rounded-full bg-[#FEE2E2] px-2 py-0.5 text-[9px] font-bold uppercase tracking-[0.05em] text-[#B91C1C]">
                            No response
                        </span>
                        <div className="group/info relative">
                            <button
                                type="button"
                                onClick={() => setInfoOpen((prev) => !prev)}
                                onBlur={() => setInfoOpen(false)}
                                aria-label="Check the sensor hardware"
                                title="Check the sensor hardware — no valid reading or DB update within 30s."
                                className="flex size-5 items-center justify-center rounded-full border border-[#FCA5A5] bg-[#FEE2E2] text-[#B91C1C] transition hover:bg-[#FECACA]"
                            >
                                <Info className="size-3" />
                            </button>
                            <div
                                className={`pointer-events-none absolute right-0 top-6 z-20 w-48 rounded-[8px] border border-[#FCA5A5] bg-[#FFFBFB] px-2.5 py-2 text-[10px] font-medium leading-4 text-[#991B1B] shadow-md transition ${
                                    infoOpen
                                        ? "opacity-100"
                                        : "opacity-0 group-hover/info:opacity-100 group-focus-within/info:opacity-100"
                                }`}
                            >
                                Check the sensor hardware — no reading or DB update in 30s.
                            </div>
                        </div>
                    </div>
                ) : (
                    <span className="text-[10px] font-medium text-[#9AA5A0]">
                        {
                            hint
                        }
                    </span>
                )}

            </div>

            <p className="mt-4 text-[11px] font-semibold uppercase tracking-[0.08em] text-[#82938C]">
                {
                    label
                }
            </p>

            <div className="mt-1 flex items-baseline gap-1.5">

                <span className="text-[25px] font-semibold tracking-[-0.035em] text-[#17211D]">
                    {
                        value
                    }
                </span>

                <span className="text-[11px] font-medium text-[#66736E]">
                    {
                        unit
                    }
                </span>

            </div>

            {noResponse ? (
                <p className="mt-1 text-[10px] font-medium text-[#B91C1C]">
                    Check the sensor hardware
                </p>
            ) : null}

        </div>
    );
}

/*
 * ============================================================
 * DEVICE DETAIL
 * ============================================================
 */

function DeviceDetail({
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
        <div className="px-5 py-4 sm:px-6">

            <div className="flex items-center gap-2 text-[#82938C]">

                {
                    icon
                }

                <span className="text-[10px] font-semibold uppercase tracking-[0.08em]">
                    {
                        label
                    }
                </span>

            </div>

            <p className="mt-2 truncate text-[12px] font-semibold text-[#33413C]">
                {
                    value
                }
            </p>

        </div>
    );
}

/*
 * ============================================================
 * STATUS BADGES
 * ============================================================
 */

function StatusBadge({
    online,
    sleeping = false,
}: {
    online: boolean;
    sleeping?: boolean;
}) {
    const label = online
        ? sleeping
            ? "Sleeping"
            : "Online"
        : "Offline";

    return (
        <span
            className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[10px] font-semibold ${
                online
                    ? sleeping
                        ? "bg-[#EEF2FF] text-[#3730A3]"
                        : "bg-[#ECFDF7] text-[#007A58]"
                    : "bg-[#F2F5F4] text-[#66736E]"
            }`}
        >
            <span
                className={`size-1.5 rounded-full ${
                    online
                        ? sleeping
                            ? "bg-[#6366F1]"
                            : "bg-[#10B981]"
                        : "bg-[#9CA3AF]"
                }`}
            />

            {label}
        </span>
    );
}

function ConnectionBadge({
    connected,
}: {
    connected:
    boolean;
}) {
    return (
        <span className="inline-flex items-center gap-1.5 text-[10px] font-medium text-[#82938C]">

            <span
                className={`size-1.5 rounded-full ${connected
                    ? "bg-[#10B981]"
                    : "bg-[#F59E0B]"
                    }`}
            />

            {connected
                ? "Realtime connected"
                : "Realtime reconnecting"}

        </span>
    );
}

function MiniStatus({
    label,
    value,
    active,
    ledColor,
}: {
    label:
    string;

    value:
    string;

    active:
    boolean;

    ledColor?:
    string;
}) {
    const ledDotClass = ledColor
        ? ledColor === "RED"
            ? "bg-[#EF4444] shadow-[0_0_8px_rgba(239,68,68,0.85)]"
            : ledColor === "YELLOW"
                ? "bg-[#F59E0B] shadow-[0_0_8px_rgba(245,158,11,0.9)]"
                : ledColor === "GREEN"
                    ? "bg-[#10B981] shadow-[0_0_8px_rgba(16,185,129,0.85)]"
                    : "bg-[#9CA3AF]"
        : active
            ? "bg-[#10B981]"
            : "bg-[#AAB3AF]";

    const ledBoxClass = ledColor
        ? ledColor === "RED"
            ? "border-[#FCA5A5] bg-[#FFFBFB]"
            : ledColor === "YELLOW"
                ? "border-[#FCD34D] bg-[#FFFDF2]"
                : ledColor === "GREEN"
                    ? "border-[#A7E4CF] bg-[#F4FBF8]"
                    : "border-[#E0E7E4] bg-[#F9FBFA]"
        : "border-[#E0E7E4] bg-[#F9FBFA]";

    return (
        <div className={`rounded-[9px] border px-3 py-2 transition-colors ${ledBoxClass}`}>

            <p className="text-[9px] font-semibold uppercase tracking-[0.08em] text-[#8B9692]">
                {
                    label
                }
            </p>

            <div className="mt-1 flex items-center gap-1.5">

                <span
                    className={`size-2 rounded-full transition-all ${ledDotClass}`}
                />

                <span className="text-[11px] font-semibold text-[#33413C]">
                    {
                        value
                    }
                </span>

            </div>

        </div>
    );
}

/*
 * ============================================================
 * SYSTEM HEALTH
 * ============================================================
 */

function HealthRow({
    icon,
    label,
    value,
    state,
}: {
    icon:
    ReactNode;

    label:
    string;

    value:
    string;

    state:
    | "good"
    | "warning"
    | "danger"
    | "neutral";
}) {
    const stateClass = {
        good:
            "bg-[#ECFDF7] text-[#007A58]",

        warning:
            "bg-[#FFF8E8] text-[#9A6200]",

        danger:
            "bg-[#FFF1F1] text-[#A12A2A]",

        neutral:
            "bg-[#F2F5F4] text-[#66736E]",
    };

    return (
        <div className="flex items-center justify-between gap-3 rounded-[9px] px-3 py-3 transition hover:bg-[#F7F9F8]">

            <div className="flex min-w-0 items-center gap-3">

                <div className="flex size-8 shrink-0 items-center justify-center rounded-[8px] bg-[#F2F5F4] text-[#66736E]">
                    {
                        icon
                    }
                </div>

                <span className="truncate text-[11px] font-medium text-[#66736E]">
                    {
                        label
                    }
                </span>

            </div>

            <span
                className={`shrink-0 rounded-full px-2 py-1 text-[9px] font-semibold uppercase tracking-[0.05em] ${stateClass[state]}`}
            >
                {
                    value
                }
            </span>

        </div>
    );
}

/*
 * ============================================================
 * BOTTOM CARD
 * ============================================================
 */

function CompactInfoCard({
    icon,
    title,
    rows,
}: {
    icon:
    ReactNode;

    title:
    string;

    rows:
    Array<
        [
            string,
            string,
        ]
    >;
}) {
    return (
        <div className="rounded-[14px] border border-[#D9E1DE] bg-white p-5">

            <div className="flex items-center gap-2.5">

                <div className="flex size-8 items-center justify-center rounded-[8px] bg-[#ECFDF7] text-[#007A58]">
                    {
                        icon
                    }
                </div>

                <h3 className="text-[13px] font-semibold text-[#17211D]">
                    {
                        title
                    }
                </h3>

            </div>

            <div className="mt-4 divide-y divide-[#EDF1EF]">

                {rows.map(
                    (
                        [
                            label,
                            value,
                        ],
                    ) => (
                        <div
                            key={
                                label
                            }
                            className="flex items-center justify-between gap-4 py-2.5 first:pt-0 last:pb-0"
                        >
                            <span className="text-[10px] text-[#82938C]">
                                {
                                    label
                                }
                            </span>

                            <span className="max-w-[60%] truncate text-right text-[11px] font-semibold text-[#33413C]">
                                {
                                    value
                                }
                            </span>

                        </div>
                    ),
                )}

            </div>

        </div>
    );
}

/*
 * ============================================================
 * CUSTOM TOOLTIP
 * ============================================================
 */

function PowerTooltip({
    active,
    payload,
    label,
}: {
    active?:
    boolean;

    payload?:
    Array<{
        value?:
        number;
    }>;

    label?:
    string;
}) {
    if (
        !active ||
        !payload ||
        payload.length ===
        0
    ) {
        return null;
    }

    return (
        <div className="rounded-[9px] border border-[#D9E1DE] bg-white px-3 py-2 shadow-lg">

            <p className="text-[9px] font-medium text-[#82938C]">
                {
                    label
                }
            </p>

            <p className="mt-1 text-[12px] font-semibold text-[#17211D]">
                {Number(
                    payload[0]
                        ?.value ??
                    0,
                ).toFixed(
                    1,
                )}{" "}
                W
            </p>

        </div>
    );
}

/*
 * ============================================================
 * HELPERS
 * ============================================================
 */

function getNumber(
    row:
        | TelemetryRow
        | null,
    keys:
        string[],
) {
    if (!row) {
        return 0;
    }

    for (
        const key of keys
    ) {
        const value =
            row[key];

        if (
            typeof value ===
            "number"
        ) {
            return Number.isFinite(
                value,
            )
                ? value
                : 0;
        }

        if (
            typeof value ===
            "string"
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
        | TelemetryRow
        | null,
) {
    if (!row) {
        return 0;
    }

    const directWh =
        getNumber(
            row,
            [
                "energy_wh",
            ],
        );

    if (
        directWh !==
        0
    ) {
        return directWh;
    }

    const kwh =
        getNumber(
            row,
            [
                "energy_kwh",
            ],
        );

    return (
        kwh *
        1000
    );
}

function formatNumber(
    value:
        number,
    decimals:
        number,
) {
    if (
        !Number.isFinite(
            value,
        )
    ) {
        return "0";
    }

    return value.toFixed(
        decimals,
    );
}

function parseTimestamp(
    value:
        | string
        | null
        | undefined,
) {
    if (!value) {
        return 0;
    }

    const timestamp =
        new Date(
            value,
        ).getTime();

    return Number.isFinite(
        timestamp,
    )
        ? timestamp
        : 0;
}

function getLatestHeartbeat(
    device:
        | SmartGuardDevice
        | null,
    telemetry:
        | TelemetryRow
        | null,
) {
    const deviceTime =
        parseTimestamp(
            device?.last_seen,
        );

    const telemetryTime =
        parseTimestamp(
            telemetry?.ts,
        );

    return Math.max(
        deviceTime,
        telemetryTime,
    );
}

function formatLastSeen(
    value:
        | string
        | null
        | undefined,
) {
    if (!value) {
        return "Never";
    }

    const date =
        new Date(
            value,
        );

    if (
        Number.isNaN(
            date.getTime(),
        )
    ) {
        return "Unknown";
    }

    return date.toLocaleString();
}

function formatChartTime(
    value:
        string,
) {
    const date =
        new Date(
            value,
        );

    if (
        Number.isNaN(
            date.getTime(),
        )
    ) {
        return "";
    }

    return date.toLocaleTimeString(
        [],
        {
            hour:
                "2-digit",

            minute:
                "2-digit",

            second:
                "2-digit",
        },
    );
}

function getFirstName(
    name:
        string,
) {
    const trimmed =
        name.trim();

    if (!trimmed) {
        return "";
    }

    return (
        trimmed.split(
            /\s+/,
        )[0] ??
        trimmed
    );
}

function getSafetyTone(
    safetyState:
        string,
):
    | "green"
    | "amber"
    | "red"
    | "neutral" {
    const state =
        safetyState.toUpperCase();

    if (
        state ===
        "NORMAL"
    ) {
        return "green";
    }

    if (
        state ===
        "WARNING"
    ) {
        return "amber";
    }

    if (
        state ===
        "TRIPPED" ||
        state ===
        "FAULT"
    ) {
        return "red";
    }

    return "neutral";
}

function getHealthState(
    safetyState:
        string,
):
    | "good"
    | "warning"
    | "danger"
    | "neutral" {
    const state =
        safetyState.toUpperCase();

    if (
        state ===
        "NORMAL"
    ) {
        return "good";
    }

    if (
        state ===
        "WARNING"
    ) {
        return "warning";
    }

    if (
        state ===
        "TRIPPED" ||
        state ===
        "FAULT"
    ) {
        return "danger";
    }

    return "neutral";
}
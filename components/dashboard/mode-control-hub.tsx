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
    BellRing,
    CheckCircle2,
    Clock3,
    Cloud,
    CloudOff,
    Cpu,
    Database,
    FileDown,
    HardDrive,
    Info,
    Lightbulb,
    Moon,
    Power,
    RefreshCw,
    RotateCcw,
    ShieldAlert,
    ShieldCheck,
    Sliders,
    Sun,
    Trash2,
    Volume2,
    VolumeX,
    Wrench,
    Zap,
} from "lucide-react";

import { downloadSmartGuardPdf } from "@/lib/pdf-report";
import {
    evaluateRecommendations,
    type OperatingMode,
} from "@/lib/recommendations";
import { createClient } from "@/lib/supabase/client";

export type OperationsDeviceState = {
    operating_mode: OperatingMode;
    mode_changed_at: string | null;
    is_sleeping: boolean;
    sleep_state_changed_at: string | null;
    relay_on: boolean;
    buzzer_on: boolean;
    led_state: string;
    led_brightness: number;
    sensors_powered: boolean;
    log_interval_s: number;
    safety_state: string;
    trip_reason: string | null;
    last_seen: string | null;
};

export type SleepLogEntry = {
    id: string;
    device_id: string;
    started_at: string;
    woke_at: string | null;
    duration_s: number | null;
    trigger_source: string;
    wake_source: string | null;
    status: "SLEEPING" | "COMPLETED" | string;
    sync_source?: string;
    _offlinePending?: boolean;
};

export type DataLogEntry = {
    id?: string | number;
    device_id: string;
    ts: string;
    voltage_v?: number | string | null;
    current_a?: number | string | null;
    power_w?: number | string | null;
    temp_c?: number | string | null;
    temperature_c?: number | string | null;
    relay_on?: boolean | null;
    buzzer_on?: boolean | null;
    led_state?: string | null;
    operating_mode?: string | null;
    safety_state?: string | null;
    is_scheduled_log?: boolean | null;
    sync_source?: string | null;
    _offlinePending?: boolean;
};

type SyncStatusInfo = {
    storageEngine: string;
    fileSizeBytes: number;
    capacityTelemetryRows: number;
    totalLocalTelemetry: number;
    totalLocalSleepLogs: number;
    totalLocalAlerts: number;
    totalLocalTestingSessions?: number;
    pendingTelemetry: number;
    pendingSleepLogs: number;
    pendingAlerts: number;
    pendingTestingSessions?: number;
    pendingTotal: number;
    meta: {
        online_reachable: boolean;
        simulated_offline: boolean;
        last_sync_attempt_at: string | null;
        last_sync_success_at: string | null;
        last_error: string | null;
        total_synced_count: number;
    };
};

type CommandItem = {
    id: string;
    command: string;
    value?: string | null;
    status: string;
    created_at: string;
    executed_at?: string | null;
    hardware_message?: string | null;
    ack_payload?: {
        sensorSnapshot?: {
            voltage_v?: number;
            current_a?: number;
            power_w?: number;
            temp_c?: number;
            sensors_powered?: boolean;
        };
        message?: string | null;
    } | null;
};

export type SensorCheckSnapshot = {
    ts: string;
    voltage_v?: number;
    current_a?: number;
    power_w?: number;
    temp_c?: number;
};

type ModeControlHubProps = {
    deviceId: string;
    deviceCode: string;
    deviceName: string;
    ratedCurrentA: number | null;
    liveVoltage: number | null;
    liveCurrent: number | null;
    livePower: number | null;
    liveTemp: number | null;
    liveRelayOn: boolean;
    liveSafetyState: string;
    nowMs: number;
    onHardwareStateChanged?: () => void;
    onSensorCheckSnapshot?: (snapshot: SensorCheckSnapshot | null) => void;
};

export default function ModeControlHub({
    deviceId,
    deviceCode,
    deviceName,
    ratedCurrentA,
    liveVoltage,
    liveCurrent,
    livePower,
    liveTemp,
    liveRelayOn,
    liveSafetyState,
    nowMs,
    onHardwareStateChanged,
    onSensorCheckSnapshot,
}: ModeControlHubProps) {
    const supabase = useMemo(() => createClient(), []);
    const lastHwModeRef = useRef<OperatingMode | null>(null);
    const lastHwLedRef = useRef<string | null>(null);
    const pendingNoticeCmdRef = useRef<{ id?: string; command: string } | null>(null);

    const [activeTab, setActiveTab] = useState<OperatingMode>("AUTO");
    const [userSelectedTab, setUserSelectedTab] = useState(false);

    const [accessRole, setAccessRole] = useState<string>("owner");
    const [onlineReachable, setOnlineReachable] = useState(true);
    const [deviceState, setDeviceState] = useState<OperationsDeviceState>({
        operating_mode: "AUTO",
        mode_changed_at: null,
        is_sleeping: false,
        sleep_state_changed_at: null,
        relay_on: liveRelayOn,
        buzzer_on: false,
        led_state: "GREEN",
        led_brightness: 100,
        sensors_powered: true,
        log_interval_s: 180,
        safety_state: liveSafetyState,
        trip_reason: null,
        last_seen: null,
    });

    const [telemetryLogs, setTelemetryLogs] = useState<DataLogEntry[]>([]);
    const [sleepLogs, setSleepLogs] = useState<SleepLogEntry[]>([]);
    const [latestSensorCheck, setLatestSensorCheck] = useState<CommandItem | null>(null);
    const [recentCommands, setRecentCommands] = useState<CommandItem[]>([]);
    const [syncStatus, setSyncStatus] = useState<SyncStatusInfo | null>(null);

    const [loadingOps, setLoadingOps] = useState(false);
    const [sendingCommand, setSendingCommand] = useState<string | null>(null);
    const [deletingCommandId, setDeletingCommandId] = useState<string | null>(null);
    const [syncingDb, setSyncingDb] = useState(false);
    const [notice, setNotice] = useState<{
        tone: "info" | "success" | "error";
        text: string;
    } | null>(null);

    const [ledBrightnessDraft, setLedBrightnessDraft] = useState(100);
    const [logFilterScheduledOnly, setLogFilterScheduledOnly] = useState(false);

    const isOwner = accessRole === "owner";

    const loadOperations = useCallback(async () => {
        if (!deviceId) return;
        setLoadingOps(true);
        try {
            const res = await fetch(`/api/devices/${deviceId}/operations`, {
                cache: "no-store",
            });
            if (!res.ok) return;
            const data = await res.json();

            if (typeof data.accessRole === "string") {
                setAccessRole(data.accessRole);
            }
            if (typeof data.onlineReachable === "boolean") {
                setOnlineReachable(data.onlineReachable);
            }
            if (data.deviceState) {
                const mode = normalizeMode(data.deviceState.operating_mode);
                const nextLed = String(data.deviceState.led_state ?? "GREEN").toUpperCase();
                const hwModeChanged =
                    lastHwModeRef.current !== null && lastHwModeRef.current !== mode;
                const hwLedChanged =
                    lastHwLedRef.current !== null && lastHwLedRef.current !== nextLed;
                lastHwModeRef.current = mode;
                lastHwLedRef.current = nextLed;

                setDeviceState({
                    ...data.deviceState,
                    operating_mode: mode,
                    led_state: nextLed,
                });
                setLedBrightnessDraft(
                    typeof data.deviceState.led_brightness === "number"
                        ? data.deviceState.led_brightness
                        : 100,
                );
                // Always follow real hardware mode transitions (e.g. SW1 physical press)
                if (!userSelectedTab || hwModeChanged) {
                    setActiveTab(mode);
                    if (hwModeChanged) {
                        setUserSelectedTab(false);
                    }
                }
                if (hwModeChanged || hwLedChanged) {
                    onHardwareStateChanged?.();
                }
            }
            if (Array.isArray(data.telemetryLogs)) {
                setTelemetryLogs(data.telemetryLogs);
            }
            if (Array.isArray(data.sleepLogs)) {
                setSleepLogs(data.sleepLogs);
            }
            const checkCmd = (data.latestSensorCheck ?? null) as CommandItem | null;
            setLatestSensorCheck(checkCmd);
            if (onSensorCheckSnapshot) {
                const snap = checkCmd?.ack_payload?.sensorSnapshot;
                const snapTs = checkCmd?.executed_at ?? checkCmd?.created_at;
                if (snap && snapTs) {
                    onSensorCheckSnapshot({
                        ts: snapTs,
                        voltage_v: snap.voltage_v,
                        current_a: snap.current_a,
                        power_w: snap.power_w,
                        temp_c: snap.temp_c,
                    });
                } else {
                    onSensorCheckSnapshot(null);
                }
            }
            if (Array.isArray(data.recentCommands)) {
                const cmds = data.recentCommands as CommandItem[];
                setRecentCommands(cmds);
                const tracked = pendingNoticeCmdRef.current;
                if (tracked) {
                    const match = cmds.find((c) =>
                        tracked.id ? c.id === tracked.id : c.command === tracked.command,
                    );
                    if (match && (match.status === "ACKNOWLEDGED" || match.status === "REJECTED")) {
                        pendingNoticeCmdRef.current = null;
                        setNotice({
                            tone: match.status === "ACKNOWLEDGED" ? "success" : "error",
                            text:
                                match.status === "ACKNOWLEDGED"
                                    ? `Hardware acknowledged ${match.command}${match.hardware_message ? ` — ${match.hardware_message}` : "."}`
                                    : `Hardware rejected ${match.command}${match.hardware_message ? ` — ${match.hardware_message}` : "."}`,
                        });
                    }
                }
            }
            if (data.syncStatus) {
                setSyncStatus(data.syncStatus);
            }
        } catch {
            // Retain last known local UI state if offline
        } finally {
            setLoadingOps(false);
        }
    }, [deviceId, userSelectedTab, onSensorCheckSnapshot, onHardwareStateChanged]);

    const [prevDeviceId, setPrevDeviceId] = useState(deviceId);
    if (prevDeviceId !== deviceId) {
        setPrevDeviceId(deviceId);
        setUserSelectedTab(false);
    }

    useEffect(() => {
        lastHwModeRef.current = null;
        lastHwLedRef.current = null;
    }, [deviceId]);

    // Instant live sync for hardware LED, Relay, Buzzer & Operating Mode changes (no refresh needed!)
    useEffect(() => {
        if (!deviceId) return;
        const channel = supabase
            .channel(`mode-hub-device-${deviceId}`)
            .on(
                "postgres_changes",
                {
                    event: "UPDATE",
                    schema: "public",
                    table: "devices",
                    filter: `id=eq.${deviceId}`,
                },
                (payload) => {
                    const row = payload.new as Record<string, unknown> | undefined;
                    if (!row) return;
                    const mode = normalizeMode(row.operating_mode);
                    const nextLed = String(row.led_state ?? "GREEN").toUpperCase();
                    const hwModeChanged =
                        lastHwModeRef.current !== null && lastHwModeRef.current !== mode;
                    lastHwModeRef.current = mode;
                    lastHwLedRef.current = nextLed;

                    setDeviceState((prev) => ({
                        ...prev,
                        operating_mode: mode,
                        mode_changed_at:
                            typeof row.mode_changed_at === "string"
                                ? row.mode_changed_at
                                : prev.mode_changed_at,
                        is_sleeping:
                            typeof row.is_sleeping === "boolean"
                                ? row.is_sleeping
                                : mode === "SLEEP",
                        sleep_state_changed_at:
                            typeof row.sleep_state_changed_at === "string"
                                ? row.sleep_state_changed_at
                                : prev.sleep_state_changed_at,
                        relay_on:
                            typeof row.relay_on === "boolean" ? row.relay_on : prev.relay_on,
                        buzzer_on:
                            typeof row.buzzer_on === "boolean"
                                ? row.buzzer_on
                                : prev.buzzer_on,
                        led_state: nextLed,
                        led_brightness:
                            typeof row.led_brightness === "number"
                                ? row.led_brightness
                                : prev.led_brightness,
                        sensors_powered:
                            typeof row.sensors_powered === "boolean"
                                ? row.sensors_powered
                                : mode !== "SLEEP",
                        safety_state:
                            typeof row.safety_state === "string"
                                ? row.safety_state
                                : prev.safety_state,
                        trip_reason:
                            typeof row.trip_reason === "string" || row.trip_reason === null
                                ? (row.trip_reason as string | null)
                                : prev.trip_reason,
                        last_seen:
                            typeof row.last_seen === "string"
                                ? row.last_seen
                                : prev.last_seen,
                    }));

                    if (hwModeChanged) {
                        setActiveTab(mode);
                        setUserSelectedTab(false);
                    }
                    onHardwareStateChanged?.();
                },
            )
            .subscribe();

        return () => {
            void supabase.removeChannel(channel);
        };
    }, [deviceId, supabase, onHardwareStateChanged]);

    useEffect(() => {
        const initTimer = window.setTimeout(() => {
            void loadOperations();
        }, 0);
        const timer = window.setInterval(() => {
            void loadOperations();
        }, 2000);
        return () => {
            window.clearTimeout(initTimer);
            window.clearInterval(timer);
        };
    }, [loadOperations]);

    const triggerSyncAction = useCallback(
        async (
            action: "sync" | "toggle-offline" | "record-offline-sample",
            extra?: Record<string, unknown>,
        ) => {
            setSyncingDb(true);
            try {
                const res = await fetch("/api/sync", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ action, deviceId, ...extra }),
                });
                const data = await res.json();
                if (!res.ok) {
                    throw new Error(data.error || "Database sync action failed.");
                }
                if (data.status) {
                    setSyncStatus(data.status);
                }
                if (action === "sync" && data.syncResult) {
                    const total =
                        (data.syncResult.syncedTelemetry ?? 0) +
                        (data.syncResult.syncedSleepLogs ?? 0) +
                        (data.syncResult.syncedAlerts ?? 0) +
                        (data.syncResult.syncedTestingSessions ?? 0);
                    setNotice({
                        tone: data.syncResult.online ? "success" : "error",
                        text: data.syncResult.online
                            ? total > 0
                                ? `Auto-sync complete: ${total} offline record(s) uploaded to Supabase online database.`
                                : "Online Supabase & Local Offline databases are fully in sync."
                            : `Online database unreachable (${data.syncResult.error || "offline"}). Data remains safe in local offline database.`,
                    });
                } else if (action === "toggle-offline") {
                    const enabled = Boolean(extra?.enabled);
                    setNotice({
                        tone: enabled ? "info" : "success",
                        text: enabled
                            ? "Offline failover mode active: incoming records save to the local offline database."
                            : "Online mode restored: queued local offline records automatically synced to Supabase.",
                    });
                } else if (action === "record-offline-sample") {
                    setNotice({
                        tone: "info",
                        text: "Saved a local offline sensor log entry (pending sync to online Supabase).",
                    });
                }
                await loadOperations();
            } catch (err) {
                setNotice({
                    tone: "error",
                    text:
                        err instanceof Error
                            ? err.message
                            : "Unable to complete sync action.",
                });
            } finally {
                setSyncingDb(false);
            }
        },
        [deviceId, loadOperations],
    );

    // Auto-trigger cloud sync whenever browser regains internet connectivity
    useEffect(() => {
        function handleOnline() {
            void triggerSyncAction("sync");
        }
        window.addEventListener("online", handleOnline);
        return () => window.removeEventListener("online", handleOnline);
    }, [triggerSyncAction]);

    async function sendHardwareCommand(command: string, value?: string | number) {
        if (!isOwner) {
            setNotice({
                tone: "error",
                text: "Only a device Owner can send mode, sleep, or actuator test commands.",
            });
            return;
        }

        setSendingCommand(command);
        setNotice(null);

        try {
            const res = await fetch("/api/commands", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    deviceId,
                    command,
                    value,
                }),
            });
            const data = await res.json();
            if (!res.ok) {
                throw new Error(data.error || "Failed to queue command.");
            }
            pendingNoticeCmdRef.current = {
                id: typeof data.command?.id === "string" ? data.command.id : undefined,
                command,
            };
            setNotice({
                tone: "info",
                text: data.message || `${command} queued for hardware acknowledgement.`,
            });
            await loadOperations();
            onHardwareStateChanged?.();
        } catch (err) {
            setNotice({
                tone: "error",
                text:
                    err instanceof Error
                        ? err.message
                        : "Unable to queue hardware command.",
            });
        } finally {
            setSendingCommand(null);
        }
    }

    async function deletePendingCommand(commandId?: string) {
        if (!isOwner) {
            setNotice({
                tone: "error",
                text: "Only a device Owner can delete pending commands.",
            });
            return;
        }

        const key = commandId ?? "ALL";
        setDeletingCommandId(key);
        try {
            const res = await fetch("/api/commands", {
                method: "DELETE",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    deviceId,
                    ...(commandId ? { commandId } : {}),
                }),
            });
            const data = await res.json();
            if (!res.ok) {
                throw new Error(data.error || "Failed to delete pending command.");
            }
            if (
                !commandId ||
                pendingNoticeCmdRef.current?.id === commandId
            ) {
                pendingNoticeCmdRef.current = null;
            }
            setNotice({
                tone: "success",
                text: data.message || "Pending command deleted.",
            });
            await loadOperations();
            onHardwareStateChanged?.();
        } catch (err) {
            setNotice({
                tone: "error",
                text:
                    err instanceof Error
                        ? err.message
                        : "Unable to delete pending command.",
            });
        } finally {
            setDeletingCommandId(null);
        }
    }

    const pendingCommands = useMemo(
        () => recentCommands.filter((c) => c.status === "PENDING"),
        [recentCommands],
    );

    const recommendationsEval = useMemo(
        () =>
            evaluateRecommendations({
                voltageV: liveVoltage,
                currentA: liveCurrent,
                powerW: livePower,
                tempC: liveTemp,
                relayOn: deviceState.relay_on ?? liveRelayOn,
                ratedCurrentA,
                operatingMode: deviceState.operating_mode,
                isSleeping: deviceState.is_sleeping,
                safetyState: deviceState.safety_state || liveSafetyState,
            }),
        [
            liveVoltage,
            liveCurrent,
            livePower,
            liveTemp,
            deviceState,
            liveRelayOn,
            ratedCurrentA,
            liveSafetyState,
        ],
    );

    const visibleTelemetryLogs = useMemo(() => {
        if (!logFilterScheduledOnly) return telemetryLogs.slice(0, 25);
        const scheduled = telemetryLogs.filter((r) => Boolean(r.is_scheduled_log));
        return (scheduled.length > 0 ? scheduled : telemetryLogs).slice(0, 25);
    }, [telemetryLogs, logFilterScheduledOnly]);

    const activeSleepSession = useMemo(
        () => sleepLogs.find((s) => s.status === "SLEEPING") ?? null,
        [sleepLogs],
    );

    const liveSleepElapsedLabel = useMemo(() => {
        if (!deviceState.is_sleeping) return "—";
        const startStr =
            activeSleepSession?.started_at ?? deviceState.sleep_state_changed_at;
        if (!startStr || nowMs <= 0) return "Sleeping...";
        const elapsedS = Math.max(
            0,
            Math.floor((nowMs - new Date(startStr).getTime()) / 1000),
        );
        return formatDuration(elapsedS);
    }, [deviceState.is_sleeping, deviceState.sleep_state_changed_at, activeSleepSession, nowMs]);

    function handleExportPdf() {
        downloadSmartGuardPdf(
            {
                title: `${deviceCode} — ${deviceName} (${activeTab} Mode Report)`,
                subtitle: `Operating Mode: ${deviceState.operating_mode} | Sleep State: ${deviceState.is_sleeping ? "ASLEEP" : "AWAKE"} | Log Interval: ${Math.round(deviceState.log_interval_s / 60)} min`,
                deviceLabel: `${deviceCode} - ${deviceName}`,
                timeRangeLabel: `Latest ${telemetryLogs.length} telemetry & ${sleepLogs.length} sleep logs`,
                generatedAt: new Date().toLocaleString(),
                summaryStats: [
                    {
                        label: "Current Voltage",
                        value: liveVoltage !== null ? `${liveVoltage.toFixed(1)} V` : "N/A",
                    },
                    {
                        label: "Current Load",
                        value: liveCurrent !== null ? `${liveCurrent.toFixed(3)} A` : "N/A",
                    },
                    {
                        label: "Temperature",
                        value: liveTemp !== null ? `${liveTemp.toFixed(1)} C` : "N/A",
                    },
                    {
                        label: "Sleep Sessions",
                        value: String(sleepLogs.length),
                    },
                ],
                telemetryRows: telemetryLogs.slice(0, 100).map((row) => ({
                    timestamp: formatShortDateTime(row.ts),
                    deviceCode,
                    voltage: fmtNum(row.voltage_v, 1, "V"),
                    current: fmtNum(row.current_a, 3, "A"),
                    power: fmtNum(row.power_w, 1, "W"),
                    temp: fmtNum(row.temp_c ?? row.temperature_c, 1, "C"),
                    relay: row.relay_on ? "ON" : "OFF",
                    mode: String(row.operating_mode ?? "AUTO"),
                    safety: String(row.safety_state ?? "NORMAL"),
                })),
                sleepRows: sleepLogs.slice(0, 50).map((s) => ({
                    startedAt: formatShortDateTime(s.started_at),
                    wokeAt: s.woke_at ? formatShortDateTime(s.woke_at) : "Still asleep",
                    duration:
                        typeof s.duration_s === "number"
                            ? formatDuration(s.duration_s)
                            : "Active",
                    trigger: s.trigger_source,
                    wakeSource: s.wake_source ?? "-",
                    status: s.status,
                })),
            },
            `smartguard-${deviceCode.toLowerCase()}-logs-${new Date().toISOString().slice(0, 10)}.pdf`,
        );
    }

    const simulatedOffline = Boolean(syncStatus?.meta?.simulated_offline);
    const pendingSync = syncStatus?.pendingTotal ?? 0;

    return (
        <section className="space-y-5">
            {/* ==================================================
                1. OPERATING MODE SWITCHER + DUAL-DB SYNC BAR
            ================================================== */}
            <div className="overflow-hidden rounded-[16px] border border-[#D9E1DE] bg-white">
                <div className="flex flex-col gap-4 border-b border-[#E6ECE9] px-5 py-4 sm:px-6 lg:flex-row lg:items-center lg:justify-between">
                    <div>
                        <div className="flex flex-wrap items-center gap-2">
                            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#ECFDF7] px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.09em] text-[#007A58]">
                                <Cpu className="size-3.5" />
                                Operating Modes
                            </span>

                            <span
                                className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[10px] font-semibold ${
                                    deviceState.is_sleeping
                                        ? "bg-[#EEF2FF] text-[#3730A3]"
                                        : "bg-[#ECFDF7] text-[#007A58]"
                                }`}
                            >
                                <span
                                    className={`size-1.5 rounded-full ${
                                        deviceState.is_sleeping
                                            ? "bg-[#6366F1]"
                                            : "bg-[#10B981]"
                                    }`}
                                />
                                Controller: {deviceState.is_sleeping ? "ASLEEP" : "AWAKE"}
                            </span>

                            <span className="rounded-full bg-[#F2F5F4] px-2.5 py-1 text-[10px] font-semibold text-[#53615C]">
                                Active Mode: {deviceState.operating_mode}
                            </span>
                        </div>

                        <p className="mt-1.5 text-[11px] text-[#66736E]">
                            Manage autonomous protection (AUTO), manual hardware diagnostics (MAINTENANCE), and low-power deep sleep (SLEEP).
                        </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                        <button
                            type="button"
                            onClick={handleExportPdf}
                            className="inline-flex h-9 items-center gap-1.5 rounded-[8px] border border-[#D9E1DE] bg-white px-3 text-[11px] font-semibold text-[#33413C] transition hover:bg-[#F2F5F4]"
                        >
                            <FileDown className="size-3.5 text-[#007A58]" />
                            Export PDF Report
                        </button>

                        <button
                            type="button"
                            onClick={() => void loadOperations()}
                            disabled={loadingOps}
                            className="inline-flex h-9 items-center gap-1.5 rounded-[8px] border border-[#D9E1DE] bg-white px-3 text-[11px] font-semibold text-[#33413C] transition hover:bg-[#F2F5F4] disabled:opacity-50"
                        >
                            <RefreshCw
                                className={`size-3.5 ${loadingOps ? "animate-spin" : ""}`}
                            />
                            Sync View
                        </button>
                    </div>
                </div>

                {/* 3 MAIN MODE TABS */}
                <div className="grid gap-3 p-4 sm:grid-cols-3 sm:px-6">
                    {(
                        [
                            {
                                id: "AUTO" as OperatingMode,
                                title: "AUTO Mode",
                                desc: "Live readings, smart recommendations & 3–5 min DB logging",
                                icon: ShieldCheck,
                            },
                            {
                                id: "MAINTENANCE" as OperatingMode,
                                title: "MAINTENANCE Mode",
                                desc: "Pause auto protection; test sensors, relay, buzzer & RGB LED",
                                icon: Wrench,
                            },
                            {
                                id: "SLEEP" as OperatingMode,
                                title: "SLEEP Mode",
                                desc: "Low-power deep sleep with instant remote wake & session logs",
                                icon: Moon,
                            },
                        ] as const
                    ).map((item) => {
                        const Icon = item.icon;
                        const selected = activeTab === item.id;
                        const isHardwareActive = deviceState.operating_mode === item.id;
                        return (
                            <button
                                key={item.id}
                                type="button"
                                onClick={() => {
                                    setActiveTab(item.id);
                                    setUserSelectedTab(true);
                                }}
                                className={`flex flex-col items-start rounded-[12px] border p-4 text-left transition ${
                                    selected
                                        ? "border-[#007A58] bg-[#ECFDF7]/70 ring-2 ring-[#007A58]/15"
                                        : "border-[#E0E7E4] bg-[#F9FBFA] hover:border-[#B8C3BF]"
                                }`}
                            >
                                <div className="flex w-full items-center justify-between gap-2">
                                    <div
                                        className={`flex size-9 items-center justify-center rounded-[9px] ${
                                            selected
                                                ? "bg-[#007A58] text-white"
                                                : "bg-white text-[#007A58] border border-[#E0E7E4]"
                                        }`}
                                    >
                                        <Icon className="size-4" />
                                    </div>

                                    {isHardwareActive ? (
                                        <span className="rounded-full bg-[#007A58] px-2 py-0.5 text-[9px] font-semibold uppercase tracking-[0.06em] text-white">
                                            Active
                                        </span>
                                    ) : null}
                                </div>

                                <p className="mt-3 text-[13px] font-semibold text-[#17211D]">
                                    {item.title}
                                </p>
                                <p className="mt-1 text-[11px] leading-4 text-[#66736E]">
                                    {item.desc}
                                </p>
                            </button>
                        );
                    })}
                </div>

                {/* OUTPUT DEVICES LIVE STATUS STRIP */}
                <div className="grid gap-3 border-t border-[#E6ECE9] bg-[#F9FBFA] px-5 py-3.5 sm:grid-cols-2 lg:grid-cols-4 sm:px-6">
                    <OutputStatusPill
                        icon={<Power className="size-4" />}
                        label="Power Relay"
                        value={deviceState.relay_on ? "ENERGIZED (ON)" : "OPEN (OFF)"}
                        active={deviceState.relay_on}
                    />
                    <OutputStatusPill
                        icon={
                            deviceState.buzzer_on ? (
                                <Volume2 className="size-4" />
                            ) : (
                                <VolumeX className="size-4" />
                            )
                        }
                        label="Audible Alarm"
                        value={deviceState.buzzer_on ? "ACTIVE / SOUNDING" : "SILENT (OFF)"}
                        active={deviceState.buzzer_on}
                        tone={deviceState.buzzer_on ? "amber" : "neutral"}
                    />
                    <OutputStatusPill
                        icon={<Lightbulb className="size-4" />}
                        label="Status Indicator LED"
                        value={`${deviceState.led_state} (${deviceState.led_brightness}%)`}
                        active={deviceState.led_state !== "OFF"}
                        ledColor={deviceState.led_state}
                    />
                    <OutputStatusPill
                        icon={<Zap className="size-4" />}
                        label="Sensor Power Rail"
                        value={deviceState.sensors_powered ? "POWERED (ON)" : "STANDBY (OFF)"}
                        active={deviceState.sensors_powered}
                    />
                </div>

                {/* DUAL DATABASE (OFFLINE + ONLINE AUTO-SYNC) BAR */}
                <div className="flex flex-col gap-3 border-t border-[#E6ECE9] px-5 py-3.5 sm:px-6 xl:flex-row xl:items-center xl:justify-between">
                    <div className="flex flex-wrap items-center gap-3 text-[11px]">
                        <span
                            className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 font-semibold ${
                                onlineReachable && !simulatedOffline
                                    ? "bg-[#ECFDF7] text-[#007A58]"
                                    : "bg-[#FFF8E8] text-[#9A6200]"
                            }`}
                        >
                            {onlineReachable && !simulatedOffline ? (
                                <Cloud className="size-3.5" />
                            ) : (
                                <CloudOff className="size-3.5" />
                            )}
                            Online DB (Supabase):{" "}
                            {onlineReachable && !simulatedOffline
                                ? "Connected"
                                : "Offline Failover"}
                        </span>

                        <span className="inline-flex items-center gap-1.5 rounded-full bg-[#F2F5F4] px-2.5 py-1 font-semibold text-[#43504B]">
                            <HardDrive className="size-3.5 text-[#007A58]" />
                            Local Offline DB:{" "}
                            {(syncStatus?.totalLocalTelemetry ?? 0) +
                                (syncStatus?.totalLocalSleepLogs ?? 0) +
                                (syncStatus?.totalLocalTestingSessions ?? 0)}{" "}
                            stored
                        </span>

                        <span
                            className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 font-semibold ${
                                pendingSync > 0
                                    ? "bg-[#FFF8E8] text-[#9A6200]"
                                    : "bg-[#ECFDF7] text-[#007A58]"
                            }`}
                        >
                            <Database className="size-3.5" />
                            Pending Sync: {pendingSync}
                        </span>

                        {syncStatus?.meta?.last_sync_success_at ? (
                            <span className="text-[10px] text-[#82938C]">
                                Last synced:{" "}
                                {formatShortDateTime(syncStatus.meta.last_sync_success_at)}
                            </span>
                        ) : null}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                        <button
                            type="button"
                            disabled={syncingDb}
                            onClick={() =>
                                void triggerSyncAction("toggle-offline", {
                                    enabled: !simulatedOffline,
                                })
                            }
                            className={`inline-flex h-8 items-center gap-1.5 rounded-[7px] border px-2.5 text-[10px] font-semibold transition ${
                                simulatedOffline
                                    ? "border-[#D97706] bg-[#FFF8E8] text-[#9A6200]"
                                    : "border-[#D9E1DE] bg-white text-[#43504B] hover:bg-[#F2F5F4]"
                            }`}
                        >
                            {simulatedOffline ? "Reconnect Cloud Sync" : "Offline Mode"}
                        </button>

                        {simulatedOffline ? (
                            <button
                                type="button"
                                disabled={syncingDb}
                                onClick={() =>
                                    void triggerSyncAction("record-offline-sample")
                                }
                                className="inline-flex h-8 items-center gap-1.5 rounded-[7px] border border-[#D9E1DE] bg-white px-2.5 text-[10px] font-semibold text-[#33413C] hover:bg-[#F2F5F4]"
                            >
                                + Log Local Reading
                            </button>
                        ) : null}

                        <button
                            type="button"
                            disabled={syncingDb}
                            onClick={() => void triggerSyncAction("sync")}
                            className="inline-flex h-8 items-center gap-1.5 rounded-[7px] bg-[#007A58] px-3 text-[10px] font-semibold text-white transition hover:bg-[#00664A] disabled:opacity-50"
                        >
                            <RefreshCw
                                className={`size-3 ${syncingDb ? "animate-spin" : ""}`}
                            />
                            Sync Now
                        </button>
                    </div>
                </div>
            </div>

            {notice ? (
                <div
                    className={`flex items-center justify-between gap-3 rounded-[10px] border px-4 py-3 text-[12px] ${
                        notice.tone === "error"
                            ? "border-[#F1CCCC] bg-[#FFF6F6] text-[#8B2020]"
                            : notice.tone === "success"
                                ? "border-[#A7E4CF] bg-[#ECFDF7] text-[#00664A]"
                                : "border-[#D6E6E0] bg-[#F7FBF9] text-[#33413C]"
                    }`}
                >
                    <span>{notice.text}</span>
                    <button
                        type="button"
                        onClick={() => setNotice(null)}
                        className="text-[11px] font-semibold underline opacity-80 hover:opacity-100"
                    >
                        Dismiss
                    </button>
                </div>
            ) : null}

            {pendingCommands.length > 0 ? (
                <div className="rounded-[12px] border border-[#F5D799] bg-[#FFFBEB] px-4 py-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2 text-[12px] font-semibold text-[#92400E]">
                            <Clock3 className="size-4 shrink-0" />
                            <span>
                                Pending Commands Queue ({pendingCommands.length})
                            </span>
                        </div>
                        {isOwner ? (
                            <button
                                type="button"
                                disabled={deletingCommandId !== null}
                                onClick={() => void deletePendingCommand()}
                                className="inline-flex h-7 items-center gap-1 rounded-[7px] border border-[#F1CCCC] bg-white px-2.5 text-[10px] font-semibold text-[#A12A2A] transition hover:bg-[#FFF1F1] disabled:opacity-50"
                            >
                                <Trash2 className="size-3" />
                                {deletingCommandId === "ALL"
                                    ? "Clearing..."
                                    : "Delete All Pending"}
                            </button>
                        ) : null}
                    </div>
                    <div className="mt-2.5 flex flex-wrap gap-2">
                        {pendingCommands.map((cmd) => (
                            <div
                                key={cmd.id}
                                className="inline-flex items-center gap-2 rounded-[8px] border border-[#F3DFB1] bg-white px-2.5 py-1.5 text-[11px]"
                            >
                                <span className="font-mono font-semibold text-[#17211D]">
                                    {cmd.command}
                                </span>
                                <span className="text-[10px] text-[#82938C]">
                                    {formatShortDateTime(cmd.created_at)}
                                </span>
                                {isOwner ? (
                                    <button
                                        type="button"
                                        title={`Delete pending ${cmd.command}`}
                                        disabled={deletingCommandId !== null}
                                        onClick={() =>
                                            void deletePendingCommand(cmd.id)
                                        }
                                        className="inline-flex items-center gap-1 rounded-[6px] bg-[#FFF1F1] px-2 py-0.5 text-[10px] font-semibold text-[#A12A2A] transition hover:bg-[#FEE2E2] disabled:opacity-50"
                                    >
                                        <Trash2 className="size-3" />
                                        {deletingCommandId === cmd.id
                                            ? "..."
                                            : "Delete"}
                                    </button>
                                ) : null}
                            </div>
                        ))}
                    </div>
                </div>
            ) : null}

            {/* ==================================================
                TAB 1: AUTO MODE — RECOMMENDATIONS & DATA LOG TABLE
            ================================================== */}
            {activeTab === "AUTO" ? (
                <div className="space-y-5">
                    {/* Action bar if hardware is not currently in AUTO */}
                    {deviceState.operating_mode !== "AUTO" ? (
                        <div className="flex flex-wrap items-center justify-between gap-3 rounded-[12px] border border-[#F5D799] bg-[#FFF8E8] px-4 py-3 text-[#8A5300]">
                            <div className="flex items-center gap-2 text-[12px]">
                                <AlertTriangle className="size-4 shrink-0" />
                                <span>
                                    Hardware is currently in{" "}
                                    <strong>{deviceState.operating_mode}</strong> mode. Switch back to AUTO to resume autonomous monitoring and protection.
                                </span>
                            </div>
                            <button
                                type="button"
                                disabled={!isOwner || sendingCommand !== null}
                                onClick={() =>
                                    void sendHardwareCommand(
                                        deviceState.is_sleeping
                                            ? "WAKE_CMD"
                                            : "SET_MODE_AUTO",
                                    )
                                }
                                className="inline-flex h-8 items-center gap-1.5 rounded-[8px] bg-[#007A58] px-3 text-[11px] font-semibold text-white hover:bg-[#00664A] disabled:opacity-50"
                            >
                                Activate AUTO Mode
                            </button>
                        </div>
                    ) : null}

                    {/* RECOMMENDATIONS PANEL */}
                    <div className="overflow-hidden rounded-[16px] border border-[#D9E1DE] bg-white">
                        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E6ECE9] px-5 py-4 sm:px-6">
                            <div>
                                <h3 className="text-[15px] font-semibold text-[#17211D]">
                                    Smart Recommendations & Threshold Diagnostics
                                </h3>
                                <p className="mt-0.5 text-[11px] text-[#82938C]">
                                    Automated safety suggestions based on live ZMPT101B voltage, ACS712 current, and DS18B20 temperature readings
                                </p>
                            </div>
                            <span
                                className={`rounded-full px-2.5 py-1 text-[10px] font-semibold uppercase ${
                                    recommendationsEval.overallSeverity === "CRITICAL"
                                        ? "bg-[#FFF1F1] text-[#A12A2A]"
                                        : recommendationsEval.overallSeverity === "WARNING"
                                            ? "bg-[#FFF8E8] text-[#9A6200]"
                                            : "bg-[#ECFDF7] text-[#007A58]"
                                }`}
                            >
                                Status: {recommendationsEval.overallSeverity}
                            </span>
                        </div>

                        <div className="grid gap-3 p-5 sm:grid-cols-2 sm:px-6">
                            {recommendationsEval.recommendations.map((rec) => {
                                const toneStyle =
                                    rec.severity === "CRITICAL"
                                        ? "border-[#F1CCCC] bg-[#FFF6F6] text-[#8B2020]"
                                        : rec.severity === "WARNING"
                                            ? "border-[#F3DFB1] bg-[#FFF8E8] text-[#8A5300]"
                                            : rec.severity === "INFO"
                                                ? "border-[#D6E6E0] bg-[#F7FBF9] text-[#33413C]"
                                                : "border-[#A7E4CF] bg-[#ECFDF7]/60 text-[#00664A]";

                                return (
                                    <div
                                        key={rec.id}
                                        className={`rounded-[12px] border p-4 ${toneStyle}`}
                                    >
                                        <div className="flex items-start justify-between gap-2">
                                            <div className="flex items-center gap-2">
                                                {rec.severity === "CRITICAL" ? (
                                                    <ShieldAlert className="size-4 shrink-0" />
                                                ) : rec.severity === "WARNING" ? (
                                                    <AlertTriangle className="size-4 shrink-0" />
                                                ) : rec.severity === "INFO" ? (
                                                    <Info className="size-4 shrink-0" />
                                                ) : (
                                                    <CheckCircle2 className="size-4 shrink-0" />
                                                )}
                                                <p className="text-[12px] font-semibold">
                                                    {rec.title}
                                                </p>
                                            </div>
                                            <span className="shrink-0 rounded-full bg-white/80 px-2 py-0.5 font-mono text-[10px] font-semibold text-[#33413C]">
                                                {rec.readingLabel}
                                            </span>
                                        </div>
                                        <p className="mt-2 text-[11px] leading-5 opacity-90">
                                            {rec.suggestion}
                                        </p>
                                        <p className="mt-2 text-[10px] font-medium opacity-75">
                                            Threshold rule: {rec.thresholdLabel}
                                        </p>
                                    </div>
                                );
                            })}
                        </div>
                    </div>

                    {/* DATABASE SENSOR LOG TABLE (3-5 MIN LOG INTERVAL) */}
                    <SensorLogTableCard
                        deviceCode={deviceCode}
                        logs={visibleTelemetryLogs}
                        logIntervalS={deviceState.log_interval_s}
                        scheduledOnly={logFilterScheduledOnly}
                        onToggleScheduledOnly={setLogFilterScheduledOnly}
                        isOwner={isOwner}
                        sendingCommand={sendingCommand}
                        onChangeInterval={(sec) =>
                            void sendHardwareCommand("SET_LOG_INTERVAL", sec)
                        }
                    />
                </div>
            ) : null}

            {/* ==================================================
                TAB 2: MAINTENANCE MODE — SENSOR CHECK & ACTUATOR CONTROL
            ================================================== */}
            {activeTab === "MAINTENANCE" ? (
                <div className="space-y-5">
                    <div className="flex flex-wrap items-center justify-between gap-4 rounded-[14px] border border-[#BFD8FF] bg-[#F2F7FF] px-5 py-4 text-[#1E3A8A]">
                        <div className="flex items-start gap-3">
                            <Wrench className="mt-0.5 size-5 shrink-0" />
                            <div>
                                <p className="text-[13px] font-semibold">
                                    Maintenance & Hardware Diagnostic Mode
                                </p>
                                <p className="mt-1 text-[11px] leading-5">
                                    Automatic safety polling and scheduled logging pause while MAINTENANCE mode is active on the controller. Use the controls below to inspect sensors and verify each actuator.
                                </p>
                            </div>
                        </div>

                        <div className="flex flex-wrap gap-2">
                            {deviceState.operating_mode !== "MAINTENANCE" ? (
                                <button
                                    type="button"
                                    disabled={!isOwner || sendingCommand !== null}
                                    onClick={() =>
                                        void sendHardwareCommand("SET_MODE_MAINTENANCE")
                                    }
                                    className="inline-flex h-9 items-center gap-1.5 rounded-[8px] bg-[#1D4ED8] px-3.5 text-[11px] font-semibold text-white hover:bg-[#1E40AF] disabled:opacity-50"
                                >
                                    Enter MAINTENANCE Mode
                                </button>
                            ) : (
                                <button
                                    type="button"
                                    disabled={!isOwner || sendingCommand !== null}
                                    onClick={() =>
                                        void sendHardwareCommand("SET_MODE_AUTO")
                                    }
                                    className="inline-flex h-9 items-center gap-1.5 rounded-[8px] bg-[#007A58] px-3.5 text-[11px] font-semibold text-white hover:bg-[#00664A] disabled:opacity-50"
                                >
                                    Resume AUTO Mode
                                </button>
                            )}
                        </div>
                    </div>

                    <div className="grid gap-5 lg:grid-cols-2">
                        {/* SENSOR CHECK PANEL */}
                        <div className="overflow-hidden rounded-[16px] border border-[#D9E1DE] bg-white">
                            <div className="flex items-center justify-between gap-3 border-b border-[#E6ECE9] px-5 py-4">
                                <div>
                                    <h3 className="text-[14px] font-semibold text-[#17211D]">
                                        On-Demand Sensor Check
                                    </h3>
                                    <p className="mt-0.5 text-[11px] text-[#82938C]">
                                        Request live readings directly from ZMPT101B, ACS712, and DS18B20
                                    </p>
                                </div>
                                <button
                                    type="button"
                                    disabled={!isOwner || sendingCommand !== null}
                                    onClick={() =>
                                        void sendHardwareCommand("READ_SENSORS")
                                    }
                                    className="inline-flex h-9 items-center gap-1.5 rounded-[8px] bg-[#007A58] px-3.5 text-[11px] font-semibold text-white hover:bg-[#00664A] disabled:opacity-50"
                                >
                                    <Activity className="size-3.5" />
                                    {sendingCommand === "READ_SENSORS"
                                        ? "Requesting..."
                                        : "Read Sensors Now"}
                                </button>
                            </div>

                            <div className="space-y-3 p-5">
                                {(() => {
                                    const snap =
                                        latestSensorCheck?.ack_payload?.sensorSnapshot;
                                    const checkV =
                                        typeof snap?.voltage_v === "number"
                                            ? snap.voltage_v
                                            : liveVoltage;
                                    const checkA =
                                        typeof snap?.current_a === "number"
                                            ? snap.current_a
                                            : liveCurrent;
                                    const checkT =
                                        typeof snap?.temp_c === "number"
                                            ? snap.temp_c
                                            : liveTemp;
                                    const checkP =
                                        typeof snap?.power_w === "number"
                                            ? snap.power_w
                                            : livePower;

                                    return (
                                        <>
                                            <SensorCheckRow
                                                name="AC Voltage Sensor (ZMPT101B)"
                                                pin="Line Voltage Channel"
                                                value={
                                                    checkV !== null
                                                        ? `${checkV.toFixed(2)} V`
                                                        : "No reading"
                                                }
                                                ok={checkV !== null && checkV >= 0}
                                            />
                                            <SensorCheckRow
                                                name="AC Current Sensor (ACS712)"
                                                pin="Load Current Channel"
                                                value={
                                                    checkA !== null
                                                        ? `${checkA.toFixed(3)} A`
                                                        : "No reading"
                                                }
                                                ok={checkA !== null && checkA >= 0}
                                            />
                                            <SensorCheckRow
                                                name="Thermal Sensor (DS18B20)"
                                                pin="Enclosure Temperature"
                                                value={
                                                    checkT !== null
                                                        ? `${checkT.toFixed(2)} °C`
                                                        : "No reading"
                                                }
                                                ok={
                                                    checkT !== null &&
                                                    checkT > -40 &&
                                                    checkT < 125
                                                }
                                            />
                                            <SensorCheckRow
                                                name="Computed Active Power"
                                                pin="Vrms × Irms"
                                                value={
                                                    checkP !== null
                                                        ? `${checkP.toFixed(1)} W`
                                                        : "No reading"
                                                }
                                                ok={checkP !== null}
                                            />

                                            <div className="rounded-[9px] bg-[#F7F9F8] px-3.5 py-2.5 text-[11px] text-[#66736E]">
                                                {latestSensorCheck?.executed_at
                                                    ? `Last on-demand check acknowledged: ${formatShortDateTime(latestSensorCheck.executed_at)}`
                                                    : "Showing latest received sensor readings. Click 'Read Sensors Now' to request a fresh on-demand check."}
                                            </div>
                                        </>
                                    );
                                })()}
                            </div>
                        </div>

                        {/* ACTUATOR CONTROL PANEL */}
                        <div className="overflow-hidden rounded-[16px] border border-[#D9E1DE] bg-white">
                            <div className="border-b border-[#E6ECE9] px-5 py-4">
                                <h3 className="text-[14px] font-semibold text-[#17211D]">
                                    Actuator Control & Verification
                                </h3>
                                <p className="mt-0.5 text-[11px] text-[#82938C]">
                                    Send direct test commands to every output device wired on the SmartGuard PCB
                                </p>
                            </div>

                            <div className="space-y-4 p-5">
                                {/* 1. Relay Control */}
                                <div className="rounded-[12px] border border-[#E0E7E4] p-4">
                                    <div className="flex items-center justify-between gap-2">
                                        <div>
                                            <p className="text-[12px] font-semibold text-[#17211D]">
                                                1. Power Relay Switch
                                            </p>
                                            <p className="text-[10px] text-[#82938C]">
                                                Current state: {deviceState.relay_on ? "ON" : "OFF"}
                                            </p>
                                        </div>
                                        <div className="flex flex-wrap gap-1.5">
                                            <button
                                                type="button"
                                                disabled={!isOwner || sendingCommand !== null}
                                                onClick={() =>
                                                    void sendHardwareCommand("TURN_ON")
                                                }
                                                className="h-8 rounded-[7px] bg-[#007A58] px-3 text-[11px] font-semibold text-white hover:bg-[#00664A] disabled:opacity-50"
                                            >
                                                Relay ON
                                            </button>
                                            <button
                                                type="button"
                                                disabled={!isOwner || sendingCommand !== null}
                                                onClick={() =>
                                                    void sendHardwareCommand("TURN_OFF")
                                                }
                                                className="h-8 rounded-[7px] bg-[#9D3030] px-3 text-[11px] font-semibold text-white hover:bg-[#842626] disabled:opacity-50"
                                            >
                                                Relay OFF
                                            </button>
                                            <button
                                                type="button"
                                                disabled={!isOwner || sendingCommand !== null}
                                                onClick={() =>
                                                    void sendHardwareCommand("RESET_TRIP")
                                                }
                                                className="inline-flex h-8 items-center gap-1 rounded-[7px] border border-[#D9E1DE] bg-white px-2.5 text-[11px] font-semibold text-[#33413C] hover:bg-[#F2F5F4] disabled:opacity-50"
                                            >
                                                <RotateCcw className="size-3" />
                                                Reset Trip
                                            </button>
                                        </div>
                                    </div>
                                </div>

                                {/* 2. Buzzer Control */}
                                <div className="rounded-[12px] border border-[#E0E7E4] p-4">
                                    <div className="flex items-center justify-between gap-2">
                                        <div>
                                            <p className="text-[12px] font-semibold text-[#17211D]">
                                                2. Audible Alarm Buzzer
                                            </p>
                                            <p className="text-[10px] text-[#82938C]">
                                                Current state:{" "}
                                                {deviceState.buzzer_on ? "SOUNDING" : "SILENT"}
                                            </p>
                                        </div>
                                        <div className="flex flex-wrap gap-1.5">
                                            <button
                                                type="button"
                                                disabled={!isOwner || sendingCommand !== null}
                                                onClick={() =>
                                                    void sendHardwareCommand("TEST_BUZZER_BEEP")
                                                }
                                                className="inline-flex h-8 items-center gap-1 rounded-[7px] bg-[#007A58] px-3 text-[11px] font-semibold text-white hover:bg-[#00664A] disabled:opacity-50"
                                            >
                                                <BellRing className="size-3" />
                                                3x Beep Test
                                            </button>
                                            <button
                                                type="button"
                                                disabled={!isOwner || sendingCommand !== null}
                                                onClick={() =>
                                                    void sendHardwareCommand("TEST_BUZZER_ON")
                                                }
                                                className="h-8 rounded-[7px] border border-[#D9E1DE] bg-white px-2.5 text-[11px] font-semibold text-[#33413C] hover:bg-[#F2F5F4] disabled:opacity-50"
                                            >
                                                ON
                                            </button>
                                            <button
                                                type="button"
                                                disabled={!isOwner || sendingCommand !== null}
                                                onClick={() =>
                                                    void sendHardwareCommand("TEST_BUZZER_OFF")
                                                }
                                                className="h-8 rounded-[7px] border border-[#D9E1DE] bg-white px-2.5 text-[11px] font-semibold text-[#33413C] hover:bg-[#F2F5F4] disabled:opacity-50"
                                            >
                                                OFF
                                            </button>
                                        </div>
                                    </div>
                                </div>

                                {/* 3. RGB Status LED Control + PWM Brightness */}
                                <div className="rounded-[12px] border border-[#E0E7E4] p-4">
                                    <div className="flex items-center justify-between gap-2">
                                        <div>
                                            <p className="text-[12px] font-semibold text-[#17211D]">
                                                3. RGB Status Indicator LED
                                            </p>
                                            <p className="text-[10px] text-[#82938C]">
                                                Current: {deviceState.led_state} · Brightness{" "}
                                                {deviceState.led_brightness}%
                                            </p>
                                        </div>
                                    </div>

                                    <div className="mt-3 flex flex-wrap gap-1.5">
                                        {(
                                            [
                                                ["TEST_LED_RED", "RED", "Red", "bg-[#DC2626] text-white"],
                                                ["TEST_LED_GREEN", "GREEN", "Green", "bg-[#059669] text-white"],
                                                ["TEST_LED_BLUE", "BLUE", "Blue", "bg-[#2563EB] text-white"],
                                                ["TEST_LED_YELLOW", "YELLOW", "Yellow", "bg-[#D97706] text-white"],
                                                ["TEST_LED_OFF", "OFF", "OFF", "bg-[#33413C] text-white"],
                                            ] as const
                                        ).map(([cmd, colorKey, label, cls]) => {
                                            const isLit =
                                                deviceState.led_state.toUpperCase() === colorKey;
                                            return (
                                                <button
                                                    key={cmd}
                                                    type="button"
                                                    disabled={!isOwner || sendingCommand !== null}
                                                    onClick={() => void sendHardwareCommand(cmd)}
                                                    className={`h-8 rounded-[7px] px-3 text-[11px] font-semibold transition hover:opacity-90 disabled:opacity-50 ${cls} ${
                                                        isLit
                                                            ? "ring-2 ring-[#17211D] ring-offset-2"
                                                            : "opacity-80"
                                                    }`}
                                                >
                                                    {label}
                                                    {isLit ? " ●" : ""}
                                                </button>
                                            );
                                        })}
                                    </div>

                                    <div className="mt-3 flex flex-wrap items-center gap-3 rounded-[9px] bg-[#F7F9F8] p-3">
                                        <Sliders className="size-4 text-[#007A58]" />
                                        <label
                                            htmlFor="led-pwm-slider"
                                            className="text-[11px] font-medium text-[#33413C]"
                                        >
                                            PWM Level: <strong>{ledBrightnessDraft}%</strong>
                                        </label>
                                        <input
                                            id="led-pwm-slider"
                                            type="range"
                                            min={0}
                                            max={100}
                                            step={5}
                                            value={ledBrightnessDraft}
                                            onChange={(e) =>
                                                setLedBrightnessDraft(Number(e.target.value))
                                            }
                                            className="flex-1 accent-[#007A58]"
                                        />
                                        <button
                                            type="button"
                                            disabled={!isOwner || sendingCommand !== null}
                                            onClick={() =>
                                                void sendHardwareCommand(
                                                    "TEST_LED_PWM",
                                                    ledBrightnessDraft,
                                                )
                                            }
                                            className="h-8 rounded-[7px] bg-[#007A58] px-3 text-[11px] font-semibold text-white hover:bg-[#00664A] disabled:opacity-50"
                                        >
                                            Apply Level
                                        </button>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* Recent Maintenance Commands Log */}
                    {recentCommands.length > 0 ? (
                        <div className="overflow-hidden rounded-[16px] border border-[#D9E1DE] bg-white">
                            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E6ECE9] px-5 py-3.5">
                                <h3 className="text-[13px] font-semibold text-[#17211D]">
                                    Recent Command & Hardware Test Acknowledgements
                                </h3>
                                {isOwner && pendingCommands.length > 0 ? (
                                    <button
                                        type="button"
                                        disabled={deletingCommandId !== null}
                                        onClick={() => void deletePendingCommand()}
                                        className="inline-flex h-7 items-center gap-1 rounded-[7px] border border-[#F1CCCC] bg-[#FFF6F6] px-2.5 text-[10px] font-semibold text-[#A12A2A] hover:bg-[#FEE2E2] disabled:opacity-50"
                                    >
                                        <Trash2 className="size-3" />
                                        Clear Pending ({pendingCommands.length})
                                    </button>
                                ) : null}
                            </div>
                            <div className="divide-y divide-[#EDF1EF]">
                                {recentCommands.slice(0, 6).map((cmd) => (
                                    <div
                                        key={cmd.id}
                                        className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 text-[11px]"
                                    >
                                        <div className="flex items-center gap-2">
                                            <span className="font-mono font-semibold text-[#17211D]">
                                                {cmd.command}
                                            </span>
                                            {cmd.value ? (
                                                <span className="rounded bg-[#F2F5F4] px-1.5 py-0.5 font-mono text-[10px] text-[#53615C]">
                                                    val={cmd.value}
                                                </span>
                                            ) : null}
                                            {cmd.hardware_message ? (
                                                <span className="text-[#66736E]">
                                                    — {cmd.hardware_message}
                                                </span>
                                            ) : null}
                                        </div>
                                        <div className="flex items-center gap-2">
                                            <span className="text-[10px] text-[#82938C]">
                                                {formatShortDateTime(cmd.created_at)}
                                            </span>
                                            <span
                                                className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                                                    cmd.status === "ACKNOWLEDGED"
                                                        ? "bg-[#ECFDF7] text-[#007A58]"
                                                        : cmd.status === "REJECTED"
                                                            ? "bg-[#FFF1F1] text-[#A12A2A]"
                                                            : "bg-[#FFF8E8] text-[#9A6200]"
                                                }`}
                                            >
                                                {cmd.status}
                                            </span>
                                            {isOwner && cmd.status === "PENDING" ? (
                                                <button
                                                    type="button"
                                                    disabled={deletingCommandId !== null}
                                                    onClick={() =>
                                                        void deletePendingCommand(cmd.id)
                                                    }
                                                    className="inline-flex h-6 items-center gap-1 rounded-[6px] border border-[#F1CCCC] bg-[#FFF6F6] px-2 text-[10px] font-semibold text-[#A12A2A] hover:bg-[#FEE2E2] disabled:opacity-50"
                                                >
                                                    <Trash2 className="size-3" />
                                                    {deletingCommandId === cmd.id
                                                        ? "..."
                                                        : "Delete"}
                                                </button>
                                            ) : null}
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>
                    ) : null}
                </div>
            ) : null}

            {/* ==================================================
                TAB 3: SLEEP MODE — SLEEP/WAKE COMMANDS, STATUS & SLEEP LOGS
            ================================================== */}
            {activeTab === "SLEEP" ? (
                <div className="space-y-5">
                    {/* STATUS DISPLAY + SLEEP / WAKE CONTROLS */}
                    <div className="overflow-hidden rounded-[16px] border border-[#D9E1DE] bg-white">
                        <div className="grid gap-0 lg:grid-cols-[minmax(0,1fr)_340px]">
                            <div className="p-5 sm:p-6">
                                <div className="flex flex-wrap items-center gap-2">
                                    <span
                                        className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-semibold ${
                                            deviceState.is_sleeping
                                                ? "bg-[#EEF2FF] text-[#3730A3]"
                                                : "bg-[#ECFDF7] text-[#007A58]"
                                        }`}
                                    >
                                        {deviceState.is_sleeping ? (
                                            <Moon className="size-3.5" />
                                        ) : (
                                            <Sun className="size-3.5" />
                                        )}
                                        Microcontroller State:{" "}
                                        {deviceState.is_sleeping ? "ASLEEP" : "AWAKE"}
                                    </span>

                                    <span className="rounded-full bg-[#F2F5F4] px-2.5 py-1 text-[10px] font-semibold text-[#53615C]">
                                        Wi-Fi Bridge: Listening
                                    </span>
                                </div>

                                <h3 className="mt-3 text-[18px] font-semibold text-[#17211D]">
                                    {deviceState.is_sleeping
                                        ? "Controller is in Deep Sleep Mode"
                                        : "Controller is Currently Awake"}
                                </h3>

                                <p className="mt-1.5 text-[12px] leading-5 text-[#66736E]">
                                    {deviceState.is_sleeping
                                        ? "Relay stays ON while the controller sleeps in low-power Power-Down mode. Every 3 minutes it briefly wakes to sample Voltage, Current, Power, and Temperature, updates the dashboard automatically, and returns to sleep."
                                        : "Place the controller into deep Power-Down sleep while keeping the outlet relay ON. The controller wakes every 3 minutes to publish a fresh sensor reading, or immediately on physical button press."}
                                </p>

                                <div className="mt-4 grid gap-3 sm:grid-cols-4">
                                    <div className="rounded-[10px] border border-[#E0E7E4] bg-[#F9FBFA] p-3">
                                        <p className="text-[10px] font-semibold uppercase tracking-[0.07em] text-[#82938C]">
                                            Last 3-Min Voltage
                                        </p>
                                        <p className="mt-1 font-mono text-[13px] font-semibold text-[#17211D]">
                                            {liveVoltage !== null ? `${liveVoltage.toFixed(1)} V` : "—"}
                                        </p>
                                    </div>
                                    <div className="rounded-[10px] border border-[#E0E7E4] bg-[#F9FBFA] p-3">
                                        <p className="text-[10px] font-semibold uppercase tracking-[0.07em] text-[#82938C]">
                                            Last 3-Min Current
                                        </p>
                                        <p className="mt-1 font-mono text-[13px] font-semibold text-[#17211D]">
                                            {liveCurrent !== null ? `${liveCurrent.toFixed(3)} A` : "—"}
                                        </p>
                                    </div>
                                    <div className="rounded-[10px] border border-[#E0E7E4] bg-[#F9FBFA] p-3">
                                        <p className="text-[10px] font-semibold uppercase tracking-[0.07em] text-[#82938C]">
                                            Last 3-Min Power
                                        </p>
                                        <p className="mt-1 font-mono text-[13px] font-semibold text-[#17211D]">
                                            {livePower !== null ? `${livePower.toFixed(1)} W` : "—"}
                                        </p>
                                    </div>
                                    <div className="rounded-[10px] border border-[#E0E7E4] bg-[#F9FBFA] p-3">
                                        <p className="text-[10px] font-semibold uppercase tracking-[0.07em] text-[#82938C]">
                                            Last 3-Min Temp
                                        </p>
                                        <p className="mt-1 font-mono text-[13px] font-semibold text-[#17211D]">
                                            {liveTemp !== null ? `${liveTemp.toFixed(1)} °C` : "—"}
                                        </p>
                                    </div>
                                </div>

                                <div className="mt-4 grid gap-3 sm:grid-cols-3">
                                    <div className="rounded-[10px] border border-[#E0E7E4] bg-[#F9FBFA] p-3">
                                        <p className="text-[10px] font-semibold uppercase tracking-[0.07em] text-[#82938C]">
                                            Last State Change
                                        </p>
                                        <p className="mt-1 text-[12px] font-semibold text-[#17211D]">
                                            {deviceState.sleep_state_changed_at
                                                ? formatShortDateTime(
                                                      deviceState.sleep_state_changed_at,
                                                  )
                                                : "Not recorded yet"}
                                        </p>
                                    </div>

                                    <div className="rounded-[10px] border border-[#E0E7E4] bg-[#F9FBFA] p-3">
                                        <p className="text-[10px] font-semibold uppercase tracking-[0.07em] text-[#82938C]">
                                            Current Sleep Timer
                                        </p>
                                        <p className="mt-1 font-mono text-[13px] font-semibold text-[#17211D]">
                                            {liveSleepElapsedLabel}
                                        </p>
                                    </div>

                                    <div className="rounded-[10px] border border-[#E0E7E4] bg-[#F9FBFA] p-3">
                                        <p className="text-[10px] font-semibold uppercase tracking-[0.07em] text-[#82938C]">
                                            Wake Mechanism
                                        </p>
                                        <p className="mt-1 text-[12px] font-semibold text-[#17211D]">
                                            Remote Interrupt / Device Button
                                        </p>
                                    </div>
                                </div>
                            </div>

                            <div className="flex flex-col justify-center gap-3 border-t border-[#E6ECE9] bg-[#F9FBFA] p-5 lg:border-l lg:border-t-0">
                                <button
                                    type="button"
                                    disabled={
                                        !isOwner ||
                                        sendingCommand !== null ||
                                        deviceState.is_sleeping
                                    }
                                    onClick={() => void sendHardwareCommand("SLEEP_CMD")}
                                    className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-[10px] bg-[#312E81] px-4 text-[12px] font-semibold text-white transition hover:bg-[#3730A3] disabled:cursor-not-allowed disabled:opacity-45"
                                >
                                    <Moon className="size-4" />
                                    {sendingCommand === "SLEEP_CMD"
                                        ? "Sending Sleep Command..."
                                        : "Put Microcontroller to Sleep"}
                                </button>

                                <button
                                    type="button"
                                    disabled={!isOwner || sendingCommand !== null}
                                    onClick={() => void sendHardwareCommand("WAKE_CMD")}
                                    className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-[10px] bg-[#007A58] px-4 text-[12px] font-semibold text-white transition hover:bg-[#00664A] disabled:cursor-not-allowed disabled:opacity-45"
                                >
                                    <Sun className="size-4" />
                                    {sendingCommand === "WAKE_CMD"
                                        ? "Triggering Wake Interrupt..."
                                        : "Wake Microcontroller (Return to AUTO)"}
                                </button>

                                {!isOwner ? (
                                    <p className="text-center text-[10px] text-[#82938C]">
                                        Owner access required to issue Sleep/Wake commands.
                                    </p>
                                ) : null}
                            </div>
                        </div>
                    </div>

                    {/* SLEEP LOG TABLE (FROM DATABASE) */}
                    <div className="overflow-hidden rounded-[16px] border border-[#D9E1DE] bg-white">
                        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E6ECE9] px-5 py-4 sm:px-6">
                            <div>
                                <h3 className="text-[15px] font-semibold text-[#17211D]">
                                    Sleep Session Log (Database)
                                </h3>
                                <p className="mt-0.5 text-[11px] text-[#82938C]">
                                    Records every controller sleep start time, wake time, interrupt source, and total sleep duration
                                </p>
                            </div>
                            <span className="rounded-full bg-[#F2F5F4] px-2.5 py-1 text-[10px] font-semibold text-[#53615C]">
                                {sleepLogs.length} session(s)
                            </span>
                        </div>

                        <div className="overflow-x-auto">
                            <table className="min-w-[780px] w-full text-left">
                                <thead className="bg-[#F7F9F8] text-[10px] font-semibold uppercase tracking-[0.07em] text-[#82938C]">
                                    <tr>
                                        <th className="px-5 py-3">Sleep Start Time</th>
                                        <th className="px-4 py-3">Wake Time</th>
                                        <th className="px-4 py-3">Total Duration</th>
                                        <th className="px-4 py-3">Sleep Trigger</th>
                                        <th className="px-4 py-3">Wake Interrupt</th>
                                        <th className="px-4 py-3">Status</th>
                                        <th className="px-4 py-3">DB Sync</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-[#EDF1EF] text-[12px] text-[#33413C]">
                                    {sleepLogs.length === 0 ? (
                                        <tr>
                                            <td
                                                colSpan={7}
                                                className="px-5 py-10 text-center text-[#82938C]"
                                            >
                                                No sleep sessions recorded yet. Use &quot;Put Microcontroller to Sleep&quot; or press physical button SW1 to log a sleep cycle.
                                            </td>
                                        </tr>
                                    ) : (
                                        sleepLogs.map((log) => {
                                            const isActiveRow =
                                                deviceState.is_sleeping &&
                                                log.status === "SLEEPING" &&
                                                log.id === activeSleepSession?.id;
                                            return (
                                            <tr key={log.id} className="hover:bg-[#F9FBFA]">
                                                <td className="px-5 py-3 font-mono text-[11px]">
                                                    {formatShortDateTime(log.started_at)}
                                                </td>
                                                <td className="px-4 py-3 font-mono text-[11px]">
                                                    {log.woke_at
                                                        ? formatShortDateTime(log.woke_at)
                                                        : isActiveRow
                                                            ? "Still sleeping..."
                                                            : "—"}
                                                </td>
                                                <td className="px-4 py-3 font-semibold">
                                                    {typeof log.duration_s === "number"
                                                        ? formatDuration(log.duration_s)
                                                        : isActiveRow
                                                            ? liveSleepElapsedLabel
                                                            : "—"}
                                                </td>
                                                <td className="px-4 py-3 text-[11px]">
                                                    {log.trigger_source}
                                                </td>
                                                <td className="px-4 py-3 text-[11px]">
                                                    {log.wake_source ?? "—"}
                                                </td>
                                                <td className="px-4 py-3">
                                                    <span
                                                        className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                                                            isActiveRow
                                                                ? "bg-[#EEF2FF] text-[#3730A3]"
                                                                : "bg-[#ECFDF7] text-[#007A58]"
                                                        }`}
                                                    >
                                                        {isActiveRow ? "SLEEPING" : "COMPLETED"}
                                                    </span>
                                                </td>
                                                <td className="px-4 py-3">
                                                    <span
                                                        className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                                                            log._offlinePending
                                                                ? "bg-[#FFF8E8] text-[#9A6200]"
                                                                : "bg-[#F2F5F4] text-[#53615C]"
                                                        }`}
                                                    >
                                                        {log._offlinePending
                                                            ? "Offline Pending"
                                                            : log.sync_source || "Synced"}
                                                    </span>
                                                </td>
                                            </tr>
                                            );
                                        })
                                    )}
                                </tbody>
                            </table>
                        </div>
                    </div>

                    {/* Same Sensor Data Log Table as AUTO (Frozen while asleep) */}
                    <SensorLogTableCard
                        deviceCode={deviceCode}
                        logs={visibleTelemetryLogs}
                        logIntervalS={deviceState.log_interval_s}
                        scheduledOnly={logFilterScheduledOnly}
                        onToggleScheduledOnly={setLogFilterScheduledOnly}
                        isOwner={isOwner}
                        sendingCommand={sendingCommand}
                        onChangeInterval={(sec) =>
                            void sendHardwareCommand("SET_LOG_INTERVAL", sec)
                        }
                        sleepNotice={deviceState.is_sleeping}
                    />
                </div>
            ) : null}
        </section>
    );
}

/* ============================================================
   SUBCOMPONENTS
============================================================ */

function OutputStatusPill({
    icon,
    label,
    value,
    active,
    tone,
    ledColor,
}: {
    icon: React.ReactNode;
    label: string;
    value: string;
    active: boolean;
    tone?: "amber" | "neutral";
    ledColor?: string;
}) {
    const normalizedLed = ledColor ? ledColor.toUpperCase() : undefined;
    const dotColor = normalizedLed
        ? normalizedLed === "RED"
            ? "bg-[#EF4444] shadow-[0_0_8px_rgba(239,68,68,0.85)]"
            : normalizedLed === "YELLOW"
                ? "bg-[#F59E0B] shadow-[0_0_8px_rgba(245,158,11,0.9)]"
                : normalizedLed === "BLUE"
                    ? "bg-[#3B82F6] shadow-[0_0_8px_rgba(59,130,246,0.85)]"
                    : normalizedLed === "GREEN"
                        ? "bg-[#10B981] shadow-[0_0_8px_rgba(16,185,129,0.85)]"
                        : "bg-[#9CA3AF]"
        : tone === "amber"
            ? "bg-[#F59E0B]"
            : active
                ? "bg-[#10B981]"
                : "bg-[#9CA3AF]";

    const iconBoxClass = normalizedLed
        ? normalizedLed === "RED"
            ? "bg-[#FEE2E2] text-[#DC2626]"
            : normalizedLed === "YELLOW"
                ? "bg-[#FEF3C7] text-[#D97706]"
                : normalizedLed === "BLUE"
                    ? "bg-[#DBEAFE] text-[#2563EB]"
                    : normalizedLed === "GREEN"
                        ? "bg-[#ECFDF7] text-[#059669]"
                        : "bg-[#F1F5F9] text-[#64748B]"
        : tone === "amber"
            ? "bg-[#FEF3C7] text-[#D97706]"
            : active
                ? "bg-[#ECFDF7] text-[#007A58]"
                : "bg-[#F1F5F9] text-[#64748B]";

    const cardBorderClass = normalizedLed
        ? normalizedLed === "RED"
            ? "border-[#FCA5A5] bg-[#FFFBFB]"
            : normalizedLed === "YELLOW"
                ? "border-[#FCD34D] bg-[#FFFDF2]"
                : normalizedLed === "BLUE"
                    ? "border-[#93C5FD] bg-[#F8FBFF]"
                    : normalizedLed === "GREEN"
                        ? "border-[#A7E4CF] bg-white"
                        : "border-[#E0E7E4] bg-[#F9FBFA]"
        : "border-[#E0E7E4] bg-white";

    return (
        <div className={`flex items-center gap-3 rounded-[10px] border px-3.5 py-2.5 transition-colors ${cardBorderClass}`}>
            <div className={`flex size-8 shrink-0 items-center justify-center rounded-[8px] transition-colors ${iconBoxClass}`}>
                {icon}
            </div>
            <div className="min-w-0">
                <p className="truncate text-[9px] font-semibold uppercase tracking-[0.07em] text-[#82938C]">
                    {label}
                </p>
                <div className="mt-0.5 flex items-center gap-1.5">
                    <span className={`size-2.5 shrink-0 rounded-full transition-all ${dotColor}`} />
                    <p className="truncate text-[11px] font-semibold text-[#17211D]">
                        {value}
                    </p>
                </div>
            </div>
        </div>
    );
}

function SensorCheckRow({
    name,
    pin,
    value,
    ok,
}: {
    name: string;
    pin: string;
    value: string;
    ok: boolean;
}) {
    return (
        <div className="flex items-center justify-between gap-3 rounded-[10px] border border-[#E6ECE9] bg-[#F9FBFA] px-4 py-3">
            <div>
                <p className="text-[12px] font-semibold text-[#17211D]">{name}</p>
                <p className="text-[10px] text-[#82938C]">{pin}</p>
            </div>
            <div className="flex items-center gap-2.5">
                <span className="font-mono text-[13px] font-semibold text-[#17211D]">
                    {value}
                </span>
                <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                        ok
                            ? "bg-[#ECFDF7] text-[#007A58]"
                            : "bg-[#FFF8E8] text-[#9A6200]"
                    }`}
                >
                    {ok ? "OK" : "WAIT"}
                </span>
            </div>
        </div>
    );
}

function SensorLogTableCard({
    deviceCode,
    logs,
    logIntervalS,
    scheduledOnly,
    onToggleScheduledOnly,
    isOwner,
    sendingCommand,
    onChangeInterval,
    sleepNotice = false,
}: {
    deviceCode: string;
    logs: DataLogEntry[];
    logIntervalS: number;
    scheduledOnly: boolean;
    onToggleScheduledOnly: (val: boolean) => void;
    isOwner: boolean;
    sendingCommand: string | null;
    onChangeInterval: (seconds: number) => void;
    sleepNotice?: boolean;
}) {
    return (
        <div className="overflow-hidden rounded-[16px] border border-[#D9E1DE] bg-white">
            <div className="flex flex-col gap-3 border-b border-[#E6ECE9] px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
                <div>
                    <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-[15px] font-semibold text-[#17211D]">
                            Sensor Data Logs ({deviceCode})
                        </h3>
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#ECFDF7] px-2.5 py-0.5 text-[10px] font-semibold text-[#007A58]">
                            <Clock3 className="size-3" />
                            Log Interval: {Math.round(logIntervalS / 60)} min ({logIntervalS}s)
                        </span>
                        {sleepNotice ? (
                            <span className="rounded-full bg-[#EEF2FF] px-2.5 py-0.5 text-[10px] font-semibold text-[#3730A3]">
                                Relay ON · 3-min Wake Logging
                            </span>
                        ) : null}
                    </div>
                    <p className="mt-0.5 text-[11px] text-[#82938C]">
                        Database log table with date &amp; time (includes offline-queued entries awaiting cloud sync)
                    </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                    <div className="flex items-center gap-1 rounded-[8px] border border-[#D9E1DE] bg-[#F9FBFA] p-1">
                        {[180, 240, 300].map((sec) => (
                            <button
                                key={sec}
                                type="button"
                                disabled={!isOwner || sendingCommand !== null}
                                onClick={() => onChangeInterval(sec)}
                                className={`rounded-[6px] px-2 py-1 text-[10px] font-semibold transition ${
                                    logIntervalS === sec
                                        ? "bg-[#007A58] text-white"
                                        : "text-[#53615C] hover:bg-white"
                                }`}
                            >
                                {sec / 60}m
                            </button>
                        ))}
                    </div>

                    <button
                        type="button"
                        onClick={() => onToggleScheduledOnly(!scheduledOnly)}
                        className={`h-8 rounded-[8px] border px-2.5 text-[10px] font-semibold transition ${
                            scheduledOnly
                                ? "border-[#007A58] bg-[#ECFDF7] text-[#007A58]"
                                : "border-[#D9E1DE] bg-white text-[#53615C]"
                        }`}
                    >
                        {scheduledOnly ? "Scheduled Logs Only" : "All DB Readings"}
                    </button>
                </div>
            </div>

            <div className="overflow-x-auto">
                <table className="min-w-[860px] w-full text-left">
                    <thead className="bg-[#F7F9F8] text-[10px] font-semibold uppercase tracking-[0.07em] text-[#82938C]">
                        <tr>
                            <th className="px-5 py-3">Date &amp; Time</th>
                            <th className="px-4 py-3 text-right">Voltage</th>
                            <th className="px-4 py-3 text-right">Current</th>
                            <th className="px-4 py-3 text-right">Power</th>
                            <th className="px-4 py-3 text-right">Temp</th>
                            <th className="px-4 py-3">Outputs</th>
                            <th className="px-4 py-3">Mode</th>
                            <th className="px-4 py-3">Safety</th>
                            <th className="px-4 py-3">DB Source</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-[#EDF1EF] text-[12px] text-[#33413C]">
                        {logs.length === 0 ? (
                            <tr>
                                <td
                                    colSpan={9}
                                    className="px-5 py-10 text-center text-[#82938C]"
                                >
                                    No database telemetry logs available yet.
                                </td>
                            </tr>
                        ) : (
                            logs.map((row, idx) => (
                                <tr
                                    key={String(row.id ?? `${row.ts}-${idx}`)}
                                    className="hover:bg-[#F9FBFA]"
                                >
                                    <td className="px-5 py-2.5 font-mono text-[11px]">
                                        {formatShortDateTime(row.ts)}
                                    </td>
                                    <td className="px-4 py-2.5 text-right font-mono text-[11px]">
                                        {fmtNum(row.voltage_v, 1, "V")}
                                    </td>
                                    <td className="px-4 py-2.5 text-right font-mono text-[11px]">
                                        {fmtNum(row.current_a, 3, "A")}
                                    </td>
                                    <td className="px-4 py-2.5 text-right font-mono text-[11px]">
                                        {fmtNum(row.power_w, 1, "W")}
                                    </td>
                                    <td className="px-4 py-2.5 text-right font-mono text-[11px]">
                                        {fmtNum(row.temp_c ?? row.temperature_c, 1, "°C")}
                                    </td>
                                    <td className="px-4 py-2.5 text-[11px]">
                                        Relay:{row.relay_on ? "ON" : "OFF"} · LED:
                                        {row.led_state ?? "GREEN"}
                                    </td>
                                    <td className="px-4 py-2.5 text-[11px] font-semibold">
                                        {row.operating_mode ?? "AUTO"}
                                    </td>
                                    <td className="px-4 py-2.5">
                                        <span
                                            className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                                                row.safety_state === "TRIPPED"
                                                    ? "bg-[#FFF1F1] text-[#A12A2A]"
                                                    : row.safety_state === "WARNING"
                                                        ? "bg-[#FFF8E8] text-[#9A6200]"
                                                        : "bg-[#ECFDF7] text-[#007A58]"
                                            }`}
                                        >
                                            {row.safety_state ?? "NORMAL"}
                                        </span>
                                    </td>
                                    <td className="px-4 py-2.5">
                                        <span
                                            className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                                                row._offlinePending
                                                    ? "bg-[#FFF8E8] text-[#9A6200]"
                                                    : "bg-[#F2F5F4] text-[#53615C]"
                                            }`}
                                        >
                                            {row._offlinePending
                                                ? "Offline Pending"
                                                : row.sync_source || "Online"}
                                        </span>
                                    </td>
                                </tr>
                            ))
                        )}
                    </tbody>
                </table>
            </div>
        </div>
    );
}

/* ============================================================
   HELPERS
============================================================ */

function normalizeMode(v: unknown): OperatingMode {
    const s = typeof v === "string" ? v.trim().toUpperCase() : "";
    if (s === "MAINTENANCE" || s === "SLEEP" || s === "AUTO") return s;
    return "AUTO";
}

function fmtNum(v: unknown, decimals: number, unit: string): string {
    if (typeof v === "number" && Number.isFinite(v)) {
        return `${v.toFixed(decimals)} ${unit}`;
    }
    if (typeof v === "string" && v.trim() !== "") {
        const n = Number(v);
        if (Number.isFinite(n)) return `${n.toFixed(decimals)} ${unit}`;
    }
    return "—";
}

function formatShortDateTime(iso: string): string {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    return d.toLocaleString(undefined, {
        year: "numeric",
        month: "short",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
    });
}

function formatDuration(totalSeconds: number): string {
    const s = Math.max(0, Math.floor(totalSeconds));
    const hrs = Math.floor(s / 3600);
    const mins = Math.floor((s % 3600) / 60);
    const secs = s % 60;
    if (hrs > 0) return `${hrs}h ${mins}m ${secs}s`;
    if (mins > 0) return `${mins}m ${secs}s`;
    return `${secs}s`;
}

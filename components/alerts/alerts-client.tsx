"use client";

import type {
    ReactNode,
} from "react";

import {
    useCallback,
    useEffect,
    useMemo,
    useState,
} from "react";

import {
    AlertCircle,
    AlertTriangle,
    Bell,
    BellOff,
    Check,
    CheckCircle2,
    ChevronDown,
    Clock3,
    Filter,
    RefreshCw,
    ShieldAlert,
    ShieldCheck,
} from "lucide-react";

import {
    createClient,
} from "@/lib/supabase/client";

/*
 * ============================================================
 * TYPES
 * ============================================================
 */

export type AlertRow = {
    id: string;

    device_id: string;

    severity?:
    | string
    | null;

    acknowledged_at?:
    | string
    | null;

    created_at?:
    | string
    | null;

    ts?:
    | string
    | null;

    triggered_at?:
    | string
    | null;

    occurred_at?:
    | string
    | null;

    title?:
    | string
    | null;

    message?:
    | string
    | null;

    alert_type?:
    | string
    | null;

    type?:
    | string
    | null;

    code?:
    | string
    | null;

    trip_reason?:
    | string
    | null;

    details?:
    unknown;

    [key: string]:
    unknown;
};

export type AlertDevice = {
    id: string;

    device_code:
    string;

    name:
    string;
};

type Props = {
    initialAlerts:
    AlertRow[];

    devices:
    AlertDevice[];

    accessRoles:
    Record<
        string,
        string
    >;
};

type StatusFilter =
    | "all"
    | "active"
    | "acknowledged";

type SeverityFilter =
    | "all"
    | "critical"
    | "warning";

/*
 * ============================================================
 * COMPONENT
 * ============================================================
 */

let memoryCachedAlerts: AlertRow[] | null = null;

export default function AlertsClient({
    initialAlerts,
    devices,
    accessRoles,
}: Props) {
    const supabase =
        useMemo(
            () =>
                createClient(),
            [],
        );

    const [
        alerts,
        setAlerts,
    ] =
        useState<
            AlertRow[]
        >(() => {
            if (initialAlerts && initialAlerts.length > 0) {
                return initialAlerts;
            }
            return memoryCachedAlerts ?? [];
        });

    const [prevInitialAlerts, setPrevInitialAlerts] = useState(initialAlerts);
    if (prevInitialAlerts !== initialAlerts) {
        setPrevInitialAlerts(initialAlerts);
        setAlerts(initialAlerts);
    }

    useEffect(() => {
        memoryCachedAlerts = alerts;
    }, [alerts]);

    const [
        statusFilter,
        setStatusFilter,
    ] =
        useState<StatusFilter>(
            "active",
        );

    const [
        severityFilter,
        setSeverityFilter,
    ] =
        useState<SeverityFilter>(
            "all",
        );

    const [
        deviceFilter,
        setDeviceFilter,
    ] =
        useState(
            "all",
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
        acknowledgingId,
        setAcknowledgingId,
    ] =
        useState<
            string | null
        >(
            null,
        );

    const [
        message,
        setMessage,
    ] =
        useState<
            string | null
        >(
            null,
        );

    const deviceIds =
        useMemo(
            () =>
                devices.map(
                    (
                        device,
                    ) =>
                        device.id,
                ),
            [
                devices,
            ],
        );

    const deviceMap =
        useMemo(
            () =>
                new Map(
                    devices.map(
                        (
                            device,
                        ) => [
                                device.id,
                                device,
                            ],
                    ),
                ),
            [
                devices,
            ],
        );

    /*
     * =========================================================
     * LOAD ALERTS
     * =========================================================
     */

    const loadAlerts =
        useCallback(
            async () => {
                if (
                    deviceIds.length ===
                    0
                ) {
                    setAlerts(
                        [],
                    );

                    return;
                }

                const {
                    data,
                    error,
                } =
                    await supabase
                        .from(
                            "alerts",
                        )
                        .select("*")
                        .in(
                            "device_id",
                            deviceIds,
                        )
                        .limit(
                            200,
                        );

                if (
                    error
                ) {
                    console.warn(
                        "SmartGuard alerts refresh:",
                        error,
                    );

                    return;
                }

                setAlerts(
                    (
                        data ??
                        []
                    ) as AlertRow[],
                );
            },
            [
                supabase,
                deviceIds,
            ],
        );

    /*
     * =========================================================
     * MANUAL REFRESH
     * =========================================================
     */

    async function refresh() {
        setRefreshing(
            true,
        );

        try {
            await loadAlerts();
        } finally {
            setRefreshing(
                false,
            );
        }
    }

    /*
     * =========================================================
     * REALTIME
     * =========================================================
     */

    useEffect(() => {
        if (
            deviceIds.length ===
            0
        ) {
            return;
        }

        const channel =
            supabase
                .channel(
                    "smartguard-alerts-page",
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
                        void loadAlerts();
                    },
                )
                .subscribe(
                    (
                        status,
                    ) => {
                        setRealtimeConnected(
                            status ===
                            "SUBSCRIBED",
                        );
                    },
                );

        return () => {
            void supabase.removeChannel(
                channel,
            );
        };
    }, [
        supabase,
        deviceIds,
        loadAlerts,
    ]);

    /*
     * Fallback sync.
     */
    useEffect(() => {
        const timer =
            window.setInterval(
                () => {
                    void loadAlerts();
                },
                10_000,
            );

        return () => {
            window.clearInterval(
                timer,
            );
        };
    }, [
        loadAlerts,
    ]);

    /*
     * =========================================================
     * COUNTS
     * =========================================================
     */

    const activeAlerts =
        alerts.filter(
            (
                alert,
            ) =>
                !alert.acknowledged_at,
        );

    const criticalCount =
        activeAlerts.filter(
            (
                alert,
            ) =>
                normalizeSeverity(
                    alert.severity,
                ) ===
                "CRITICAL",
        ).length;

    const warningCount =
        activeAlerts.filter(
            (
                alert,
            ) =>
                normalizeSeverity(
                    alert.severity,
                ) ===
                "WARNING",
        ).length;

    const acknowledgedCount =
        alerts.filter(
            (
                alert,
            ) =>
                Boolean(
                    alert.acknowledged_at,
                ),
        ).length;

    /*
     * =========================================================
     * FILTERED ALERTS
     * =========================================================
     */

    const filteredAlerts =
        useMemo(
            () => {
                let result =
                    [
                        ...alerts,
                    ];

                if (
                    statusFilter ===
                    "active"
                ) {
                    result =
                        result.filter(
                            (
                                alert,
                            ) =>
                                !alert.acknowledged_at,
                        );
                }

                if (
                    statusFilter ===
                    "acknowledged"
                ) {
                    result =
                        result.filter(
                            (
                                alert,
                            ) =>
                                Boolean(
                                    alert.acknowledged_at,
                                ),
                        );
                }

                if (
                    severityFilter !==
                    "all"
                ) {
                    result =
                        result.filter(
                            (
                                alert,
                            ) =>
                                normalizeSeverity(
                                    alert.severity,
                                ) ===
                                severityFilter.toUpperCase(),
                        );
                }

                if (
                    deviceFilter !==
                    "all"
                ) {
                    result =
                        result.filter(
                            (
                                alert,
                            ) =>
                                alert.device_id ===
                                deviceFilter,
                        );
                }

                return result.sort(
                    (
                        a,
                        b,
                    ) =>
                        getAlertTimestamp(
                            b,
                        ) -
                        getAlertTimestamp(
                            a,
                        ),
                );
            },
            [
                alerts,
                statusFilter,
                severityFilter,
                deviceFilter,
            ],
        );

    /*
     * =========================================================
     * ACKNOWLEDGE
     * =========================================================
     */

    async function acknowledgeAlert(
        alert:
            AlertRow,
    ) {
        if (
            accessRoles[
            alert.device_id
            ] !==
            "owner"
        ) {
            setMessage(
                "Only the device owner can acknowledge this alert.",
            );

            return;
        }

        setMessage(
            null,
        );

        setAcknowledgingId(
            alert.id,
        );

        try {
            const response =
                await fetch(
                    `/api/alerts/${encodeURIComponent(
                        alert.id,
                    )}/acknowledge`,
                    {
                        method:
                            "POST",

                        headers: {
                            "Content-Type":
                                "application/json",
                        },
                    },
                );

            const result =
                await response.json();

            if (
                !response.ok
            ) {
                throw new Error(
                    result.error ??
                    "Unable to acknowledge this alert.",
                );
            }

            const timestamp =
                result.acknowledgedAt ??
                new Date().toISOString();

            setAlerts(
                (
                    current,
                ) =>
                    current.map(
                        (
                            item,
                        ) =>
                            item.id ===
                                alert.id
                                ? {
                                    ...item,

                                    acknowledged_at:
                                        timestamp,
                                }
                                : item,
                    ),
            );

            setMessage(
                "Alert acknowledged.",
            );

            await loadAlerts();
        } catch (
        error
        ) {
            setMessage(
                error instanceof
                    Error
                    ? error.message
                    : "Unable to acknowledge this alert.",
            );
        } finally {
            setAcknowledgingId(
                null,
            );
        }
    }

    /*
     * =========================================================
     * NO DEVICES
     * =========================================================
     */

    if (
        devices.length ===
        0
    ) {
        return (
            <div className="space-y-6">

                <AlertsHeader
                    connected={
                        false
                    }
                    refreshing={
                        refreshing
                    }
                    onRefresh={
                        refresh
                    }
                />

                <div className="rounded-[16px] border border-[#D9E1DE] bg-white px-6 py-14 text-center">

                    <div className="mx-auto flex size-12 items-center justify-center rounded-full bg-[#F2F5F4] text-[#82938C]">
                        <BellOff className="size-5" />
                    </div>

                    <h2 className="mt-4 text-[15px] font-semibold text-[#17211D]">
                        No SmartGuard devices
                    </h2>

                    <p className="mx-auto mt-2 max-w-md text-[12px] leading-5 text-[#66736E]">
                        Pair a SmartGuard device before viewing protection alerts.
                    </p>

                </div>

            </div>
        );
    }

    return (
        <div className="space-y-6 pb-8">

            <AlertsHeader
                connected={
                    realtimeConnected
                }
                refreshing={
                    refreshing
                }
                onRefresh={
                    refresh
                }
            />

            {/* ==================================================
                SUMMARY
            ================================================== */}

            <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">

                <AlertSummaryCard
                    icon={
                        <Bell className="size-[19px]" />
                    }
                    label="Active Alerts"
                    value={
                        activeAlerts.length
                    }
                    description="Unacknowledged events"
                    tone={
                        activeAlerts.length >
                            0
                            ? "amber"
                            : "green"
                    }
                />

                <AlertSummaryCard
                    icon={
                        <ShieldAlert className="size-[19px]" />
                    }
                    label="Critical"
                    value={
                        criticalCount
                    }
                    description="Immediate attention"
                    tone={
                        criticalCount >
                            0
                            ? "red"
                            : "neutral"
                    }
                />

                <AlertSummaryCard
                    icon={
                        <AlertTriangle className="size-[19px]" />
                    }
                    label="Warnings"
                    value={
                        warningCount
                    }
                    description="Warning conditions"
                    tone={
                        warningCount >
                            0
                            ? "amber"
                            : "neutral"
                    }
                />

                <AlertSummaryCard
                    icon={
                        <CheckCircle2 className="size-[19px]" />
                    }
                    label="Acknowledged"
                    value={
                        acknowledgedCount
                    }
                    description="Reviewed alerts"
                    tone="green"
                />

            </section>

            {/* ==================================================
                FILTERS
            ================================================== */}

            <section className="rounded-[14px] border border-[#D9E1DE] bg-white p-4">

                <div className="flex flex-col gap-4 xl:flex-row xl:items-end">

                    <div className="flex-1">

                        <p className="mb-2 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.09em] text-[#82938C]">
                            <Filter className="size-3.5" />

                            Status
                        </p>

                        <div className="flex flex-wrap gap-2">

                            <FilterButton
                                active={
                                    statusFilter ===
                                    "active"
                                }
                                onClick={() =>
                                    setStatusFilter(
                                        "active",
                                    )
                                }
                            >
                                Active
                            </FilterButton>

                            <FilterButton
                                active={
                                    statusFilter ===
                                    "all"
                                }
                                onClick={() =>
                                    setStatusFilter(
                                        "all",
                                    )
                                }
                            >
                                All
                            </FilterButton>

                            <FilterButton
                                active={
                                    statusFilter ===
                                    "acknowledged"
                                }
                                onClick={() =>
                                    setStatusFilter(
                                        "acknowledged",
                                    )
                                }
                            >
                                Acknowledged
                            </FilterButton>

                        </div>

                    </div>

                    <SelectFilter
                        label="Severity"
                        value={
                            severityFilter
                        }
                        onChange={(
                            value,
                        ) =>
                            setSeverityFilter(
                                value as SeverityFilter,
                            )
                        }
                        options={[
                            [
                                "all",
                                "All severities",
                            ],

                            [
                                "critical",
                                "Critical",
                            ],

                            [
                                "warning",
                                "Warning",
                            ],
                        ]}
                    />

                    <SelectFilter
                        label="Device"
                        value={
                            deviceFilter
                        }
                        onChange={
                            setDeviceFilter
                        }
                        options={[
                            [
                                "all",
                                "All devices",
                            ],

                            ...devices.map(
                                (
                                    device,
                                ): [
                                        string,
                                        string,
                                    ] => [
                                        device.id,

                                        `${device.device_code} — ${device.name}`,
                                    ],
                            ),
                        ]}
                    />

                </div>

            </section>

            {message ? (
                <div className="rounded-[10px] border border-[#D7E6E0] bg-[#F7FBF9] px-4 py-3 text-[12px] text-[#33413C]">
                    {
                        message
                    }
                </div>
            ) : null}

            {/* ==================================================
                ALERT LIST
            ================================================== */}

            <section className="overflow-hidden rounded-[16px] border border-[#D9E1DE] bg-white">

                <div className="flex items-center justify-between gap-4 border-b border-[#E6ECE9] px-5 py-4 sm:px-6">

                    <div>

                        <h2 className="text-[15px] font-semibold text-[#17211D]">
                            Alert Events
                        </h2>

                        <p className="mt-1 text-[11px] text-[#82938C]">
                            {
                                filteredAlerts.length
                            }{" "}
                            {filteredAlerts.length ===
                                1
                                ? "event"
                                : "events"}
                        </p>

                    </div>

                    <span
                        className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[9px] font-semibold ${realtimeConnected
                                ? "bg-[#ECFDF7] text-[#007A58]"
                                : "bg-[#F2F5F4] text-[#66736E]"
                            }`}
                    >
                        <span
                            className={`size-1.5 rounded-full ${realtimeConnected
                                    ? "bg-[#10B981]"
                                    : "bg-[#9CA3AF]"
                                }`}
                        />

                        {realtimeConnected
                            ? "Live"
                            : "Fallback sync"}
                    </span>

                </div>

                {filteredAlerts.length ===
                    0 ? (
                    <EmptyAlerts
                        statusFilter={
                            statusFilter
                        }
                    />
                ) : (
                    <div className="divide-y divide-[#E9EEEC]">

                        {filteredAlerts.map(
                            (
                                alert,
                            ) => {
                                const device =
                                    deviceMap.get(
                                        alert.device_id,
                                    );

                                const isOwner =
                                    accessRoles[
                                    alert.device_id
                                    ] ===
                                    "owner";

                                return (
                                    <AlertItem
                                        key={
                                            alert.id
                                        }
                                        alert={
                                            alert
                                        }
                                        device={
                                            device
                                        }
                                        isOwner={
                                            isOwner
                                        }
                                        acknowledging={
                                            acknowledgingId ===
                                            alert.id
                                        }
                                        onAcknowledge={() =>
                                            void acknowledgeAlert(
                                                alert,
                                            )
                                        }
                                    />
                                );
                            },
                        )}

                    </div>
                )}

            </section>

        </div>
    );
}

/*
 * ============================================================
 * HEADER
 * ============================================================
 */

function AlertsHeader({
    connected,
    refreshing,
    onRefresh,
}: {
    connected:
    boolean;

    refreshing:
    boolean;

    onRefresh:
    () => void;
}) {
    return (
        <header className="rounded-[16px] border border-[#D9E1DE] bg-white px-5 py-5 sm:px-6 lg:px-7">

            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">

                <div>

                    <div className="flex items-center gap-2">

                        <span className="inline-flex items-center gap-1.5 rounded-full bg-[#ECFDF7] px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.09em] text-[#007A58]">
                            <ShieldCheck className="size-3.5" />

                            Protection Events
                        </span>

                        <span className="flex items-center gap-1.5 text-[10px] text-[#82938C]">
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

                    </div>

                    <h1 className="mt-2 text-[28px] font-semibold tracking-[-0.035em] text-[#17211D]">
                        Alerts
                    </h1>

                    <p className="mt-1 text-[12px] leading-5 text-[#66736E]">
                        Review electrical warnings, protection trips and SmartGuard safety events.
                    </p>

                </div>

                <button
                    type="button"
                    disabled={
                        refreshing
                    }
                    onClick={
                        onRefresh
                    }
                    className="flex h-10 items-center justify-center gap-2 rounded-[9px] border border-[#D9E1DE] bg-white px-4 text-[11px] font-semibold text-[#33413C] transition hover:bg-[#F2F5F4] disabled:opacity-50"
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

        </header>
    );
}

/*
 * ============================================================
 * SUMMARY CARD
 * ============================================================
 */

function AlertSummaryCard({
    icon,
    label,
    value,
    description,
    tone,
}: {
    icon:
    ReactNode;

    label:
    string;

    value:
    number;

    description:
    string;

    tone:
    | "green"
    | "amber"
    | "red"
    | "neutral";
}) {
    const classes = {
        green:
            "bg-[#ECFDF7] text-[#007A58]",

        amber:
            "bg-[#FFF8E8] text-[#9A6200]",

        red:
            "bg-[#FFF1F1] text-[#A12A2A]",

        neutral:
            "bg-[#F2F5F4] text-[#66736E]",
    };

    return (
        <div className="rounded-[14px] border border-[#D9E1DE] bg-white p-5">

            <div
                className={`flex size-10 items-center justify-center rounded-[10px] ${classes[tone]}`}
            >
                {
                    icon
                }
            </div>

            <p className="mt-4 text-[10px] font-semibold uppercase tracking-[0.08em] text-[#82938C]">
                {
                    label
                }
            </p>

            <p className="mt-1 text-[30px] font-semibold tracking-[-0.04em] text-[#17211D]">
                {
                    value
                }
            </p>

            <p className="mt-1 text-[10px] text-[#82938C]">
                {
                    description
                }
            </p>

        </div>
    );
}

/*
 * ============================================================
 * ALERT ITEM
 * ============================================================
 */

function AlertItem({
    alert,
    device,
    isOwner,
    acknowledging,
    onAcknowledge,
}: {
    alert:
    AlertRow;

    device:
    | AlertDevice
    | undefined;

    isOwner:
    boolean;

    acknowledging:
    boolean;

    onAcknowledge:
    () => void;
}) {
    const severity =
        normalizeSeverity(
            alert.severity,
        );

    const acknowledged =
        Boolean(
            alert.acknowledged_at,
        );

    const appearance =
        getSeverityAppearance(
            severity,
        );

    return (
        <article className="px-5 py-5 transition hover:bg-[#FBFCFC] sm:px-6">

            <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">

                <div className="flex min-w-0 gap-4">

                    <div
                        className={`flex size-10 shrink-0 items-center justify-center rounded-[10px] ${appearance.icon}`}
                    >
                        {severity ===
                            "CRITICAL" ? (
                            <AlertCircle className="size-[18px]" />
                        ) : (
                            <AlertTriangle className="size-[18px]" />
                        )}
                    </div>

                    <div className="min-w-0">

                        <div className="flex flex-wrap items-center gap-2">

                            <SeverityBadge
                                severity={
                                    severity
                                }
                            />

                            {acknowledged ? (
                                <span className="inline-flex items-center gap-1 rounded-full bg-[#ECFDF7] px-2 py-1 text-[9px] font-semibold text-[#007A58]">
                                    <Check className="size-3" />

                                    Acknowledged
                                </span>
                            ) : (
                                <span className="rounded-full bg-[#FFF8E8] px-2 py-1 text-[9px] font-semibold text-[#946000]">
                                    Active
                                </span>
                            )}

                        </div>

                        <h3 className="mt-2 text-[14px] font-semibold text-[#17211D]">
                            {
                                getAlertTitle(
                                    alert,
                                )
                            }
                        </h3>

                        <p className="mt-1 max-w-3xl text-[12px] leading-5 text-[#66736E]">
                            {
                                getAlertDescription(
                                    alert,
                                )
                            }
                        </p>

                        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-[10px] text-[#82938C]">

                            <span className="font-medium text-[#53615C]">
                                {device
                                    ? `${device.device_code} — ${device.name}`
                                    : "Unknown device"}
                            </span>

                            <span className="flex items-center gap-1">
                                <Clock3 className="size-3.5" />

                                {
                                    formatTimestamp(
                                        getAlertDate(
                                            alert,
                                        ),
                                    )
                                }
                            </span>

                            <span>
                                Access:{" "}
                                <strong className="font-semibold text-[#53615C]">
                                    {isOwner
                                        ? "Owner"
                                        : "Viewer"}
                                </strong>
                            </span>

                        </div>

                    </div>

                </div>

                {!acknowledged ? (
                    <button
                        type="button"
                        disabled={
                            acknowledging ||
                            !isOwner
                        }
                        onClick={
                            onAcknowledge
                        }
                        title={
                            !isOwner
                                ? "Only the device owner can acknowledge alerts."
                                : undefined
                        }
                        className="inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-[8px] bg-[#007A58] px-3.5 text-[10px] font-semibold text-white transition hover:bg-[#00664A] disabled:cursor-not-allowed disabled:bg-[#CDD6D2] disabled:text-[#7B8782]"
                    >
                        {acknowledging ? (
                            <RefreshCw className="size-3.5 animate-spin" />
                        ) : (
                            <Check className="size-3.5" />
                        )}

                        {acknowledging
                            ? "Saving..."
                            : "Acknowledge"}
                    </button>
                ) : null}

            </div>

        </article>
    );
}

/*
 * ============================================================
 * FILTERS
 * ============================================================
 */

function FilterButton({
    active,
    onClick,
    children,
}: {
    active:
    boolean;

    onClick:
    () => void;

    children:
    ReactNode;
}) {
    return (
        <button
            type="button"
            onClick={
                onClick
            }
            className={`rounded-[8px] px-3 py-2 text-[10px] font-semibold transition ${active
                    ? "bg-[#007A58] text-white"
                    : "border border-[#D9E1DE] bg-white text-[#66736E] hover:bg-[#F2F5F4]"
                }`}
        >
            {
                children
            }
        </button>
    );
}

function SelectFilter({
    label,
    value,
    onChange,
    options,
}: {
    label:
    string;

    value:
    string;

    onChange:
    (
        value:
            string,
    ) => void;

    options:
    Array<
        [
            string,
            string,
        ]
    >;
}) {
    return (
        <div className="min-w-[180px]">

            <label className="mb-2 block text-[10px] font-semibold uppercase tracking-[0.09em] text-[#82938C]">
                {
                    label
                }
            </label>

            <div className="relative">

                <select
                    value={
                        value
                    }
                    onChange={(
                        event,
                    ) =>
                        onChange(
                            event.target
                                .value,
                        )
                    }
                    className="h-9 w-full appearance-none rounded-[8px] border border-[#D9E1DE] bg-[#F9FBFA] pl-3 pr-9 text-[10px] font-semibold text-[#33413C] outline-none focus:border-[#007A58]"
                >
                    {options.map(
                        (
                            [
                                optionValue,
                                optionLabel,
                            ],
                        ) => (
                            <option
                                key={
                                    optionValue
                                }
                                value={
                                    optionValue
                                }
                            >
                                {
                                    optionLabel
                                }
                            </option>
                        ),
                    )}
                </select>

                <ChevronDown className="pointer-events-none absolute right-3 top-1/2 size-3.5 -translate-y-1/2 text-[#82938C]" />

            </div>

        </div>
    );
}

/*
 * ============================================================
 * EMPTY
 * ============================================================
 */

function EmptyAlerts({
    statusFilter,
}: {
    statusFilter:
    StatusFilter;
}) {
    return (
        <div className="px-6 py-16 text-center">

            <div className="mx-auto flex size-12 items-center justify-center rounded-full bg-[#ECFDF7] text-[#007A58]">
                {statusFilter ===
                    "active" ? (
                    <ShieldCheck className="size-5" />
                ) : (
                    <BellOff className="size-5" />
                )}
            </div>

            <h3 className="mt-4 text-[14px] font-semibold text-[#17211D]">
                {statusFilter ===
                    "active"
                    ? "No active alerts"
                    : "No alerts found"}
            </h3>

            <p className="mx-auto mt-1 max-w-md text-[11px] leading-5 text-[#82938C]">
                {statusFilter ===
                    "active"
                    ? "No unacknowledged warning or critical SmartGuard events match the current filters."
                    : "Try changing the filters or selecting another device."}
            </p>

        </div>
    );
}

/*
 * ============================================================
 * BADGES
 * ============================================================
 */

function SeverityBadge({
    severity,
}: {
    severity:
    string;
}) {
    const appearance =
        getSeverityAppearance(
            severity,
        );

    return (
        <span
            className={`rounded-full px-2 py-1 text-[9px] font-bold uppercase tracking-[0.06em] ${appearance.badge}`}
        >
            {
                severity
            }
        </span>
    );
}

/*
 * ============================================================
 * HELPERS
 * ============================================================
 */

function normalizeSeverity(
    severity:
        | string
        | null
        | undefined,
) {
    if (!severity) {
        return "WARNING";
    }

    return severity
        .trim()
        .toUpperCase();
}

function getSeverityAppearance(
    severity:
        string,
) {
    if (
        severity ===
        "CRITICAL"
    ) {
        return {
            icon:
                "bg-[#FFF1F1] text-[#A12A2A]",

            badge:
                "bg-[#FFF1F1] text-[#A12A2A]",
        };
    }

    if (
        severity ===
        "WARNING"
    ) {
        return {
            icon:
                "bg-[#FFF8E8] text-[#9A6200]",

            badge:
                "bg-[#FFF8E8] text-[#946000]",
        };
    }

    return {
        icon:
            "bg-[#F2F5F4] text-[#66736E]",

        badge:
            "bg-[#F2F5F4] text-[#66736E]",
    };
}

function getAlertTitle(
    alert:
        AlertRow,
) {
    const candidates =
        [
            alert.title,
            alert.alert_type,
            alert.type,
            alert.code,
        ];

    for (
        const candidate of
        candidates
    ) {
        if (
            typeof candidate ===
            "string" &&
            candidate.trim()
        ) {
            return humanize(
                candidate,
            );
        }
    }

    return `${normalizeSeverity(
        alert.severity,
    )} SmartGuard Alert`;
}

function getAlertDescription(
    alert:
        AlertRow,
) {
    const candidates =
        [
            alert.message,
            alert.trip_reason,
        ];

    for (
        const candidate of
        candidates
    ) {
        if (
            typeof candidate ===
            "string" &&
            candidate.trim()
        ) {
            return candidate.trim();
        }
    }

    if (
        typeof alert.details ===
        "string"
    ) {
        return alert.details;
    }

    return "SmartGuard recorded an electrical or protection event for this device.";
}

function getAlertDate(
    alert:
        AlertRow,
) {
    return (
        alert.created_at ??
        alert.triggered_at ??
        alert.occurred_at ??
        alert.ts ??
        null
    );
}

function getAlertTimestamp(
    alert:
        AlertRow,
) {
    const value =
        getAlertDate(
            alert,
        );

    if (!value) {
        return 0;
    }

    const time =
        new Date(
            value,
        ).getTime();

    return Number.isFinite(
        time,
    )
        ? time
        : 0;
}

function formatTimestamp(
    value:
        | string
        | null,
) {
    if (!value) {
        return "Time unavailable";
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
        return value;
    }

    return date.toLocaleString();
}

function humanize(
    value:
        string,
) {
    return value
        .replace(
            /[_-]+/g,
            " ",
        )
        .replace(
            /\b\w/g,
            (
                letter,
            ) =>
                letter.toUpperCase(),
        );
}
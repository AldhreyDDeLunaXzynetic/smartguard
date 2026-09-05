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
    Activity,
    Bolt,
    CalendarDays,
    ChevronDown,
    ChevronLeft,
    ChevronRight,
    CirclePower,
    Download,
    Gauge,
    History,
    PlugZap,
    RefreshCw,
    Thermometer,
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

/*
 * ============================================================
 * TYPES
 * ============================================================
 */

export type HistoryDevice = {
    id:
    string;

    device_code:
    string;

    name:
    string;

    location:
    | string
    | null;
};

export type HistoryTelemetry = {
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

    uptime_s?:
    | number
    | string
    | null;

    ts:
    string;

    [key: string]:
    unknown;
};

type Props = {
    devices:
    HistoryDevice[];
};

type TimeRange =
    | "24h"
    | "7d"
    | "30d"
    | "all";

const PAGE_SIZE =
    25;

/*
 * ============================================================
 * HISTORY PAGE
 * ============================================================
 */

export default function HistoryClient({
    devices,
}: Props) {
    const supabase =
        useMemo(
            () =>
                createClient(),
            [],
        );

    const [
        selectedDevice,
        setSelectedDevice,
    ] =
        useState(
            "all",
        );

    const [
        timeRange,
        setTimeRange,
    ] =
        useState<TimeRange>(
            "24h",
        );

    const [
        rows,
        setRows,
    ] =
        useState<
            HistoryTelemetry[]
        >(
            [],
        );

    const [
        loading,
        setLoading,
    ] =
        useState(true);

    const [
        error,
        setError,
    ] =
        useState<
            string | null
        >(
            null,
        );

    const [
        page,
        setPage,
    ] =
        useState(1);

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
     * QUERY
     * =========================================================
     */

    const loadHistory =
        useCallback(
            async () => {
                if (
                    deviceIds.length ===
                    0
                ) {
                    setRows(
                        [],
                    );

                    setLoading(
                        false,
                    );

                    return;
                }

                setLoading(
                    true,
                );

                setError(
                    null,
                );

                try {
                    let query =
                        supabase
                            .from(
                                "telemetry",
                            )
                            .select(
                                "*",
                            )
                            .order(
                                "ts",
                                {
                                    ascending:
                                        false,
                                },
                            )
                            .limit(
                                1000,
                            );

                    /*
                     * Device filtering.
                     */
                    if (
                        selectedDevice ===
                        "all"
                    ) {
                        query =
                            query.in(
                                "device_id",
                                deviceIds,
                            );
                    } else {
                        query =
                            query.eq(
                                "device_id",
                                selectedDevice,
                            );
                    }

                    /*
                     * Date filtering.
                     */
                    const startTime =
                        getStartTime(
                            timeRange,
                        );

                    if (
                        startTime
                    ) {
                        query =
                            query.gte(
                                "ts",
                                startTime,
                            );
                    }

                    const {
                        data,
                        error:
                        queryError,
                    } =
                        await query;

                    if (
                        queryError
                    ) {
                        throw queryError;
                    }

                    setRows(
                        (
                            data ??
                            []
                        ) as HistoryTelemetry[],
                    );

                    setPage(
                        1,
                    );
                } catch (
                caught
                ) {
                    console.error(
                        "SmartGuard history query:",
                        caught,
                    );

                    setError(
                        "SmartGuard could not load historical telemetry.",
                    );
                } finally {
                    setLoading(
                        false,
                    );
                }
            },
            [
                supabase,
                deviceIds,
                selectedDevice,
                timeRange,
            ],
        );

    /*
     * Initial load + filter changes.
     */
    useEffect(() => {
        void loadHistory();
    }, [
        loadHistory,
    ]);

    /*
     * =========================================================
     * DATA METRICS
     * =========================================================
     */

    const metrics =
        useMemo(
            () => {
                if (
                    rows.length ===
                    0
                ) {
                    return {
                        avgVoltage:
                            0,

                        avgCurrent:
                            0,

                        avgPower:
                            0,

                        peakPower:
                            0,

                        avgTemperature:
                            0,

                        latestEnergy:
                            0,
                    };
                }

                const voltages =
                    rows.map(
                        (
                            row,
                        ) =>
                            getNumber(
                                row,
                                [
                                    "voltage_v",
                                    "voltage",
                                ],
                            ),
                    );

                const currents =
                    rows.map(
                        (
                            row,
                        ) =>
                            getNumber(
                                row,
                                [
                                    "current_a",
                                    "current",
                                ],
                            ),
                    );

                const powers =
                    rows.map(
                        (
                            row,
                        ) =>
                            getNumber(
                                row,
                                [
                                    "power_w",
                                    "power",
                                ],
                            ),
                    );

                const temperatures =
                    rows.map(
                        (
                            row,
                        ) =>
                            getNumber(
                                row,
                                [
                                    "temperature_c",
                                    "temperature",
                                ],
                            ),
                    );

                return {
                    avgVoltage:
                        average(
                            voltages,
                        ),

                    avgCurrent:
                        average(
                            currents,
                        ),

                    avgPower:
                        average(
                            powers,
                        ),

                    peakPower:
                        Math.max(
                            ...powers,
                            0,
                        ),

                    avgTemperature:
                        average(
                            temperatures,
                        ),

                    latestEnergy:
                        getEnergyWh(
                            rows[0] ??
                            null,
                        ),
                };
            },
            [
                rows,
            ],
        );

    /*
     * =========================================================
     * CHART
     * =========================================================
     */

    const chartData =
        useMemo(
            () =>
                [...rows]
                    .reverse()
                    .map(
                        (
                            row,
                        ) => ({
                            timestamp:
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

                            voltage:
                                getNumber(
                                    row,
                                    [
                                        "voltage_v",
                                        "voltage",
                                    ],
                                ),
                        }),
                    ),
            [
                rows,
            ],
        );

    /*
     * =========================================================
     * PAGINATION
     * =========================================================
     */

    const pageCount =
        Math.max(
            1,
            Math.ceil(
                rows.length /
                PAGE_SIZE,
            ),
        );

    const pageRows =
        rows.slice(
            (
                page -
                1
            ) *
            PAGE_SIZE,

            page *
            PAGE_SIZE,
        );

    /*
     * =========================================================
     * EXPORT
     * =========================================================
     */

    function exportCsv() {
        if (
            rows.length ===
            0
        ) {
            return;
        }

        const headers =
            [
                "Timestamp",
                "Device ID",
                "Device Name",
                "Voltage (V)",
                "Current (A)",
                "Power (W)",
                "Temperature (C)",
                "Energy (Wh)",
                "Relay",
                "Safety State",
            ];

        const lines =
            rows.map(
                (
                    row,
                ) => {
                    const device =
                        deviceMap.get(
                            row.device_id,
                        );

                    return [
                        escapeCsv(
                            row.ts,
                        ),

                        escapeCsv(
                            device?.device_code ??
                            row.device_id,
                        ),

                        escapeCsv(
                            device?.name ??
                            "",
                        ),

                        getNumber(
                            row,
                            [
                                "voltage_v",
                                "voltage",
                            ],
                        ),

                        getNumber(
                            row,
                            [
                                "current_a",
                                "current",
                            ],
                        ),

                        getNumber(
                            row,
                            [
                                "power_w",
                                "power",
                            ],
                        ),

                        getNumber(
                            row,
                            [
                                "temperature_c",
                                "temperature",
                            ],
                        ),

                        getEnergyWh(
                            row,
                        ),

                        row.relay_on
                            ? "ON"
                            : "OFF",

                        escapeCsv(
                            typeof row.safety_state ===
                                "string"
                                ? row.safety_state
                                : "",
                        ),
                    ].join(
                        ",",
                    );
                },
            );

        const csv =
            [
                headers.join(
                    ",",
                ),

                ...lines,
            ].join(
                "\n",
            );

        const blob =
            new Blob(
                [
                    csv,
                ],
                {
                    type:
                        "text/csv;charset=utf-8;",
                },
            );

        const url =
            URL.createObjectURL(
                blob,
            );

        const link =
            document.createElement(
                "a",
            );

        link.href =
            url;

        link.download =
            `smartguard-history-${new Date()
                .toISOString()
                .slice(
                    0,
                    10,
                )}.csv`;

        document.body.appendChild(
            link,
        );

        link.click();

        link.remove();

        URL.revokeObjectURL(
            url,
        );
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

                <HistoryHeader
                    loading={
                        false
                    }
                    onRefresh={() => { }}
                    onExport={() => { }}
                    exportDisabled
                />

                <div className="rounded-[16px] border border-[#D9E1DE] bg-white px-6 py-16 text-center">

                    <div className="mx-auto flex size-12 items-center justify-center rounded-full bg-[#F2F5F4] text-[#82938C]">
                        <History className="size-5" />
                    </div>

                    <h2 className="mt-4 text-[15px] font-semibold text-[#17211D]">
                        No devices available
                    </h2>

                    <p className="mx-auto mt-2 max-w-md text-[12px] leading-5 text-[#66736E]">
                        Pair a SmartGuard device before viewing telemetry history.
                    </p>

                </div>

            </div>
        );
    }

    return (
        <div className="space-y-6 pb-8">

            {/* ==================================================
                HEADER
            ================================================== */}

            <HistoryHeader
                loading={
                    loading
                }
                onRefresh={() =>
                    void loadHistory()
                }
                onExport={
                    exportCsv
                }
                exportDisabled={
                    rows.length ===
                    0
                }
            />

            {/* ==================================================
                FILTERS
            ================================================== */}

            <section className="rounded-[14px] border border-[#D9E1DE] bg-white p-4">

                <div className="flex flex-col gap-4 lg:flex-row lg:items-end">

                    <SelectBox
                        label="Device"
                        value={
                            selectedDevice
                        }
                        onChange={
                            setSelectedDevice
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

                    <div className="flex-1">

                        <label className="mb-2 block text-[10px] font-semibold uppercase tracking-[0.09em] text-[#82938C]">
                            Time range
                        </label>

                        <div className="flex flex-wrap gap-2">

                            <RangeButton
                                active={
                                    timeRange ===
                                    "24h"
                                }
                                onClick={() =>
                                    setTimeRange(
                                        "24h",
                                    )
                                }
                            >
                                24 Hours
                            </RangeButton>

                            <RangeButton
                                active={
                                    timeRange ===
                                    "7d"
                                }
                                onClick={() =>
                                    setTimeRange(
                                        "7d",
                                    )
                                }
                            >
                                7 Days
                            </RangeButton>

                            <RangeButton
                                active={
                                    timeRange ===
                                    "30d"
                                }
                                onClick={() =>
                                    setTimeRange(
                                        "30d",
                                    )
                                }
                            >
                                30 Days
                            </RangeButton>

                            <RangeButton
                                active={
                                    timeRange ===
                                    "all"
                                }
                                onClick={() =>
                                    setTimeRange(
                                        "all",
                                    )
                                }
                            >
                                All
                            </RangeButton>

                        </div>

                    </div>

                </div>

            </section>

            {/* ==================================================
                ERROR
            ================================================== */}

            {error ? (
                <div className="rounded-[10px] border border-[#F1CCCC] bg-[#FFF7F7] px-4 py-3 text-[12px] text-[#8B2020]">
                    {
                        error
                    }
                </div>
            ) : null}

            {/* ==================================================
                SUMMARY
            ================================================== */}

            <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">

                <MetricCard
                    icon={
                        <Bolt className="size-4" />
                    }
                    label="Avg Voltage"
                    value={
                        metrics.avgVoltage.toFixed(
                            1,
                        )
                    }
                    unit="V"
                />

                <MetricCard
                    icon={
                        <Gauge className="size-4" />
                    }
                    label="Avg Current"
                    value={
                        metrics.avgCurrent.toFixed(
                            3,
                        )
                    }
                    unit="A"
                />

                <MetricCard
                    icon={
                        <Zap className="size-4" />
                    }
                    label="Avg Power"
                    value={
                        metrics.avgPower.toFixed(
                            1,
                        )
                    }
                    unit="W"
                />

                <MetricCard
                    icon={
                        <Activity className="size-4" />
                    }
                    label="Peak Power"
                    value={
                        metrics.peakPower.toFixed(
                            1,
                        )
                    }
                    unit="W"
                />

                <MetricCard
                    icon={
                        <Thermometer className="size-4" />
                    }
                    label="Avg Temp"
                    value={
                        metrics.avgTemperature.toFixed(
                            1,
                        )
                    }
                    unit="°C"
                />

                <MetricCard
                    icon={
                        <CirclePower className="size-4" />
                    }
                    label="Energy Counter"
                    value={
                        metrics.latestEnergy.toFixed(
                            2,
                        )
                    }
                    unit="Wh"
                />

            </section>

            {/* ==================================================
                GRAPH
            ================================================== */}

            <section className="overflow-hidden rounded-[16px] border border-[#D9E1DE] bg-white">

                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E6ECE9] px-5 py-4 sm:px-6">

                    <div>

                        <h2 className="text-[15px] font-semibold text-[#17211D]">
                            Historical Power
                        </h2>

                        <p className="mt-1 text-[11px] text-[#82938C]">
                            {
                                rows.length
                            } telemetry samples loaded
                        </p>

                    </div>

                    <div className="flex items-center gap-2 rounded-full bg-[#ECFDF7] px-2.5 py-1 text-[9px] font-semibold text-[#007A58]">
                        <CalendarDays className="size-3.5" />

                        {
                            getRangeLabel(
                                timeRange,
                            )
                        }
                    </div>

                </div>

                <div className="h-[340px] p-4 sm:p-5">

                    {loading ? (
                        <LoadingState />
                    ) : chartData.length >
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
                                        id="historyPower"
                                        x1="0"
                                        y1="0"
                                        x2="0"
                                        y2="1"
                                    >
                                        <stop
                                            offset="0%"
                                            stopColor="#10B981"
                                            stopOpacity={
                                                0.25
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
                                    dataKey="timestamp"
                                    axisLine={
                                        false
                                    }
                                    tickLine={
                                        false
                                    }
                                    minTickGap={
                                        35
                                    }
                                    tick={{
                                        fontSize:
                                            10,

                                        fill:
                                            "#82938C",
                                    }}
                                />

                                <YAxis
                                    axisLine={
                                        false
                                    }
                                    tickLine={
                                        false
                                    }
                                    width={
                                        50
                                    }
                                    unit="W"
                                    tick={{
                                        fontSize:
                                            10,

                                        fill:
                                            "#82938C",
                                    }}
                                />

                                <Tooltip
                                    content={
                                        <HistoryTooltip />
                                    }
                                />

                                <Area
                                    type="monotone"
                                    dataKey="power"
                                    stroke="#007A58"
                                    strokeWidth={
                                        2.2
                                    }
                                    fill="url(#historyPower)"
                                    dot={
                                        false
                                    }
                                    activeDot={{
                                        r:
                                            4,

                                        fill:
                                            "#007A58",
                                    }}
                                />

                            </AreaChart>
                        </ResponsiveContainer>
                    ) : (
                        <EmptyHistory />
                    )}

                </div>

            </section>

            {/* ==================================================
                DATA TABLE
            ================================================== */}

            <section className="overflow-hidden rounded-[16px] border border-[#D9E1DE] bg-white">

                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E6ECE9] px-5 py-4 sm:px-6">

                    <div>

                        <h2 className="text-[15px] font-semibold text-[#17211D]">
                            Telemetry Records
                        </h2>

                        <p className="mt-1 text-[11px] text-[#82938C]">
                            Newest records shown first
                        </p>

                    </div>

                    <span className="rounded-full bg-[#F2F5F4] px-2.5 py-1 text-[9px] font-semibold text-[#66736E]">
                        {
                            rows.length
                        } records
                    </span>

                </div>

                <div className="overflow-x-auto">

                    <table className="min-w-[1050px] w-full">

                        <thead className="bg-[#F7F9F8]">

                            <tr>

                                <TableHeader>
                                    Timestamp
                                </TableHeader>

                                <TableHeader>
                                    Device
                                </TableHeader>

                                <TableHeader align="right">
                                    Voltage
                                </TableHeader>

                                <TableHeader align="right">
                                    Current
                                </TableHeader>

                                <TableHeader align="right">
                                    Power
                                </TableHeader>

                                <TableHeader align="right">
                                    Temp.
                                </TableHeader>

                                <TableHeader>
                                    Relay
                                </TableHeader>

                                <TableHeader>
                                    Safety
                                </TableHeader>

                            </tr>

                        </thead>

                        <tbody className="divide-y divide-[#EDF1EF]">

                            {loading ? (
                                <tr>

                                    <td
                                        colSpan={
                                            8
                                        }
                                        className="px-5 py-10 text-center text-[12px] text-[#82938C]"
                                    >
                                        Loading telemetry history...
                                    </td>

                                </tr>
                            ) : pageRows.length ===
                                0 ? (
                                <tr>

                                    <td
                                        colSpan={
                                            8
                                        }
                                        className="px-5 py-12 text-center text-[12px] text-[#82938C]"
                                    >
                                        No telemetry records match these filters.
                                    </td>

                                </tr>
                            ) : (
                                pageRows.map(
                                    (
                                        row,
                                        index,
                                    ) => {
                                        const device =
                                            deviceMap.get(
                                                row.device_id,
                                            );

                                        return (
                                            <tr
                                                key={
                                                    String(
                                                        row.id ??
                                                        `${row.device_id}-${row.ts}-${index}`,
                                                    )
                                                }
                                                className="transition hover:bg-[#FBFCFC]"
                                            >

                                                <TableCell>
                                                    {
                                                        formatDateTime(
                                                            row.ts,
                                                        )
                                                    }
                                                </TableCell>

                                                <TableCell>

                                                    <div className="flex items-center gap-2">

                                                        <div className="flex size-7 shrink-0 items-center justify-center rounded-[7px] bg-[#ECFDF7] text-[#007A58]">
                                                            <PlugZap className="size-3.5" />
                                                        </div>

                                                        <div>

                                                            <p className="font-medium text-[#33413C]">
                                                                {
                                                                    device?.device_code ??
                                                                    "Unknown"
                                                                }
                                                            </p>

                                                            <p className="mt-0.5 text-[9px] text-[#9AA5A0]">
                                                                {
                                                                    device?.name ??
                                                                    row.device_id
                                                                }
                                                            </p>

                                                        </div>

                                                    </div>

                                                </TableCell>

                                                <TableCell align="right">
                                                    {getNumber(
                                                        row,
                                                        [
                                                            "voltage_v",
                                                            "voltage",
                                                        ],
                                                    ).toFixed(
                                                        1,
                                                    )}{" "}
                                                    V
                                                </TableCell>

                                                <TableCell align="right">
                                                    {getNumber(
                                                        row,
                                                        [
                                                            "current_a",
                                                            "current",
                                                        ],
                                                    ).toFixed(
                                                        3,
                                                    )}{" "}
                                                    A
                                                </TableCell>

                                                <TableCell align="right">
                                                    <strong className="font-semibold text-[#17211D]">
                                                        {getNumber(
                                                            row,
                                                            [
                                                                "power_w",
                                                                "power",
                                                            ],
                                                        ).toFixed(
                                                            1,
                                                        )}{" "}
                                                        W
                                                    </strong>
                                                </TableCell>

                                                <TableCell align="right">
                                                    {getNumber(
                                                        row,
                                                        [
                                                            "temperature_c",
                                                            "temperature",
                                                        ],
                                                    ).toFixed(
                                                        1,
                                                    )}{" "}
                                                    °C
                                                </TableCell>

                                                <TableCell>
                                                    <RelayBadge
                                                        on={
                                                            Boolean(
                                                                row.relay_on,
                                                            )
                                                        }
                                                    />
                                                </TableCell>

                                                <TableCell>
                                                    <SafetyBadge
                                                        state={
                                                            typeof row.safety_state ===
                                                                "string"
                                                                ? row.safety_state
                                                                : "UNKNOWN"
                                                        }
                                                    />
                                                </TableCell>

                                            </tr>
                                        );
                                    },
                                )
                            )}

                        </tbody>

                    </table>

                </div>

                {/* PAGINATION */}

                <div className="flex flex-col gap-3 border-t border-[#E6ECE9] px-5 py-4 sm:flex-row sm:items-center sm:justify-between">

                    <p className="text-[10px] text-[#82938C]">
                        Page{" "}
                        <strong className="font-semibold text-[#53615C]">
                            {
                                page
                            }
                        </strong>{" "}
                        of{" "}
                        <strong className="font-semibold text-[#53615C]">
                            {
                                pageCount
                            }
                        </strong>
                    </p>

                    <div className="flex gap-2">

                        <button
                            type="button"
                            disabled={
                                page <=
                                1
                            }
                            onClick={() =>
                                setPage(
                                    (
                                        current,
                                    ) =>
                                        Math.max(
                                            1,
                                            current -
                                            1,
                                        ),
                                )
                            }
                            className="flex h-8 items-center gap-1 rounded-[8px] border border-[#D9E1DE] px-3 text-[10px] font-semibold text-[#53615C] hover:bg-[#F2F5F4] disabled:opacity-40"
                        >
                            <ChevronLeft className="size-3.5" />

                            Previous
                        </button>

                        <button
                            type="button"
                            disabled={
                                page >=
                                pageCount
                            }
                            onClick={() =>
                                setPage(
                                    (
                                        current,
                                    ) =>
                                        Math.min(
                                            pageCount,
                                            current +
                                            1,
                                        ),
                                )
                            }
                            className="flex h-8 items-center gap-1 rounded-[8px] border border-[#D9E1DE] px-3 text-[10px] font-semibold text-[#53615C] hover:bg-[#F2F5F4] disabled:opacity-40"
                        >
                            Next

                            <ChevronRight className="size-3.5" />
                        </button>

                    </div>

                </div>

            </section>

        </div>
    );
}

/*
 * ============================================================
 * HEADER
 * ============================================================
 */

function HistoryHeader({
    loading,
    onRefresh,
    onExport,
    exportDisabled,
}: {
    loading:
    boolean;

    onRefresh:
    () => void;

    onExport:
    () => void;

    exportDisabled:
    boolean;
}) {
    return (
        <header className="rounded-[16px] border border-[#D9E1DE] bg-white px-5 py-5 sm:px-6 lg:px-7">

            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">

                <div>

                    <span className="inline-flex items-center gap-1.5 rounded-full bg-[#ECFDF7] px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.09em] text-[#007A58]">
                        <History className="size-3.5" />

                        Telemetry Archive
                    </span>

                    <h1 className="mt-2 text-[28px] font-semibold tracking-[-0.035em] text-[#17211D]">
                        History
                    </h1>

                    <p className="mt-1 max-w-xl text-[12px] leading-5 text-[#66736E]">
                        Review stored electrical measurements and historical SmartGuard device activity.
                    </p>

                </div>

                <div className="flex flex-wrap gap-2">

                    <button
                        type="button"
                        disabled={
                            exportDisabled
                        }
                        onClick={
                            onExport
                        }
                        className="flex h-10 items-center gap-2 rounded-[9px] border border-[#D9E1DE] bg-white px-4 text-[11px] font-semibold text-[#33413C] transition hover:bg-[#F2F5F4] disabled:opacity-40"
                    >
                        <Download className="size-4" />

                        Export CSV
                    </button>

                    <button
                        type="button"
                        disabled={
                            loading
                        }
                        onClick={
                            onRefresh
                        }
                        className="flex h-10 items-center gap-2 rounded-[9px] bg-[#007A58] px-4 text-[11px] font-semibold text-white transition hover:bg-[#00664A] disabled:opacity-50"
                    >
                        <RefreshCw
                            className={`size-4 ${loading
                                    ? "animate-spin"
                                    : ""
                                }`}
                        />

                        Refresh
                    </button>

                </div>

            </div>

        </header>
    );
}

/*
 * ============================================================
 * COMPONENTS
 * ============================================================
 */

function MetricCard({
    icon,
    label,
    value,
    unit,
}: {
    icon:
    ReactNode;

    label:
    string;

    value:
    string;

    unit:
    string;
}) {
    return (
        <div className="rounded-[14px] border border-[#D9E1DE] bg-white p-4">

            <div className="flex size-8 items-center justify-center rounded-[8px] bg-[#ECFDF7] text-[#007A58]">
                {
                    icon
                }
            </div>

            <p className="mt-3 text-[9px] font-semibold uppercase tracking-[0.08em] text-[#82938C]">
                {
                    label
                }
            </p>

            <div className="mt-1 flex items-baseline gap-1">

                <span className="text-[21px] font-semibold tracking-[-0.035em] text-[#17211D]">
                    {
                        value
                    }
                </span>

                <span className="text-[10px] text-[#66736E]">
                    {
                        unit
                    }
                </span>

            </div>

        </div>
    );
}

function SelectBox({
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
        <div className="min-w-[260px]">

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
                    className="h-10 w-full appearance-none rounded-[8px] border border-[#D9E1DE] bg-[#F9FBFA] pl-3 pr-9 text-[11px] font-semibold text-[#33413C] outline-none focus:border-[#007A58]"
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

                <ChevronDown className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-[#82938C]" />

            </div>

        </div>
    );
}

function RangeButton({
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
            className={`h-10 rounded-[8px] px-3.5 text-[10px] font-semibold transition ${active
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

function TableHeader({
    children,
    align = "left",
}: {
    children:
    ReactNode;

    align?:
    "left"
    | "right";
}) {
    return (
        <th
            className={`px-5 py-3 text-[9px] font-semibold uppercase tracking-[0.08em] text-[#82938C] ${align ===
                    "right"
                    ? "text-right"
                    : "text-left"
                }`}
        >
            {
                children
            }
        </th>
    );
}

function TableCell({
    children,
    align = "left",
}: {
    children:
    ReactNode;

    align?:
    "left"
    | "right";
}) {
    return (
        <td
            className={`whitespace-nowrap px-5 py-3 text-[10px] text-[#53615C] ${align ===
                    "right"
                    ? "text-right"
                    : "text-left"
                }`}
        >
            {
                children
            }
        </td>
    );
}

function RelayBadge({
    on,
}: {
    on:
    boolean;
}) {
    return (
        <span
            className={`rounded-full px-2 py-1 text-[9px] font-semibold ${on
                    ? "bg-[#ECFDF7] text-[#007A58]"
                    : "bg-[#F2F5F4] text-[#66736E]"
                }`}
        >
            {on
                ? "ON"
                : "OFF"}
        </span>
    );
}

function SafetyBadge({
    state,
}: {
    state:
    string;
}) {
    const normalized =
        state.toUpperCase();

    let classes =
        "bg-[#F2F5F4] text-[#66736E]";

    if (
        normalized ===
        "NORMAL"
    ) {
        classes =
            "bg-[#ECFDF7] text-[#007A58]";
    }

    if (
        normalized ===
        "WARNING"
    ) {
        classes =
            "bg-[#FFF8E8] text-[#946000]";
    }

    if (
        normalized ===
        "TRIPPED" ||
        normalized ===
        "FAULT"
    ) {
        classes =
            "bg-[#FFF1F1] text-[#A12A2A]";
    }

    return (
        <span
            className={`rounded-full px-2 py-1 text-[9px] font-semibold ${classes}`}
        >
            {
                normalized
            }
        </span>
    );
}

function LoadingState() {
    return (
        <div className="flex h-full flex-col items-center justify-center">

            <RefreshCw className="size-5 animate-spin text-[#007A58]" />

            <p className="mt-3 text-[11px] text-[#82938C]">
                Loading telemetry history...
            </p>

        </div>
    );
}

function EmptyHistory() {
    return (
        <div className="flex h-full flex-col items-center justify-center text-center">

            <div className="flex size-11 items-center justify-center rounded-full bg-[#F2F5F4] text-[#82938C]">
                <Activity className="size-5" />
            </div>

            <p className="mt-3 text-[13px] font-semibold text-[#33413C]">
                No telemetry found
            </p>

            <p className="mt-1 max-w-[280px] text-[11px] leading-5 text-[#82938C]">
                Try selecting another device or a wider date range.
            </p>

        </div>
    );
}

function HistoryTooltip({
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

            <p className="text-[9px] text-[#82938C]">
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

function getStartTime(
    range:
        TimeRange,
) {
    if (
        range ===
        "all"
    ) {
        return null;
    }

    const now =
        Date.now();

    let duration =
        24 *
        60 *
        60 *
        1000;

    if (
        range ===
        "7d"
    ) {
        duration =
            7 *
            24 *
            60 *
            60 *
            1000;
    }

    if (
        range ===
        "30d"
    ) {
        duration =
            30 *
            24 *
            60 *
            60 *
            1000;
    }

    return new Date(
        now -
        duration,
    ).toISOString();
}

function getRangeLabel(
    range:
        TimeRange,
) {
    if (
        range ===
        "24h"
    ) {
        return "Last 24 hours";
    }

    if (
        range ===
        "7d"
    ) {
        return "Last 7 days";
    }

    if (
        range ===
        "30d"
    ) {
        return "Last 30 days";
    }

    return "All available";
}

function getNumber(
    row:
        | HistoryTelemetry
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
        | HistoryTelemetry
        | null,
) {
    if (!row) {
        return 0;
    }

    const wh =
        getNumber(
            row,
            [
                "energy_wh",
            ],
        );

    if (
        wh !==
        0
    ) {
        return wh;
    }

    return (
        getNumber(
            row,
            [
                "energy_kwh",
            ],
        ) *
        1000
    );
}

function average(
    values:
        number[],
) {
    if (
        values.length ===
        0
    ) {
        return 0;
    }

    return (
        values.reduce(
            (
                total,
                value,
            ) =>
                total +
                value,
            0,
        ) /
        values.length
    );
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

    return date.toLocaleString(
        [],
        {
            month:
                "short",

            day:
                "2-digit",

            hour:
                "2-digit",

            minute:
                "2-digit",
        },
    );
}

function formatDateTime(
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
        return value;
    }

    return date.toLocaleString();
}

function escapeCsv(
    value:
        string,
) {
    return `"${String(
        value,
    ).replace(
        /"/g,
        '""',
    )}"`;
}
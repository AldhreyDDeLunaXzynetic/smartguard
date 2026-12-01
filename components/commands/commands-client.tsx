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
    AlertTriangle,
    CheckCircle2,
    ChevronDown,
    CircleOff,
    Clock3,
    Cpu,
    History,
    LoaderCircle,
    Plug,
    Power,
    RefreshCcw,
    RefreshCw,
    RotateCcw,
    ShieldAlert,
    ShieldCheck,
    Trash2,
    Wifi,
    WifiOff,
    XCircle,
} from "lucide-react";

import {
    createClient,
} from "@/lib/supabase/client";

/*
 * ============================================================
 * TYPES
 * ============================================================
 */

export type CommandDevice = {
    id:
    string;

    device_code:
    string;

    name:
    string;

    location:
    | string
    | null;

    remote_on_allowed:
    boolean;

    relay_on:
    boolean;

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
};

export type CommandRow = {
    id:
    string;

    device_id:
    string;

    requested_by?:
    | string
    | null;

    command:
    string;

    value?:
    unknown;

    status:
    string;

    rejection_reason?:
    | string
    | null;

    created_at:
    string;

    updated_at?:
    | string
    | null;

    executed_at?:
    | string
    | null;

    [key: string]:
    unknown;
};

type Props = {
    initialDevices:
    CommandDevice[];

    initialCommands:
    CommandRow[];

    accessRoles:
    Record<
        string,
        string
    >;
};

type SmartGuardCommand =
    | "TURN_ON"
    | "TURN_OFF"
    | "RESET_TRIP";

const ONLINE_THRESHOLD_MS =
    30_000;

/*
 * ============================================================
 * PAGE
 * ============================================================
 */

let memoryCachedCommandDevices: CommandDevice[] | null = null;
let memoryCachedCommands: CommandRow[] | null = null;

export default function CommandsClient({
    initialDevices,
    initialCommands,
    accessRoles,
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
        useState<
            CommandDevice[]
        >(() => {
            if (initialDevices && initialDevices.length > 0) {
                return initialDevices;
            }
            return memoryCachedCommandDevices ?? [];
        });

    useEffect(() => {
        memoryCachedCommandDevices = devices;
    }, [devices]);

    const [
        commands,
        setCommands,
    ] =
        useState<
            CommandRow[]
        >(() => {
            if (initialCommands && initialCommands.length > 0) {
                return initialCommands;
            }
            return memoryCachedCommands ?? [];
        });

    useEffect(() => {
        memoryCachedCommands = commands;
    }, [commands]);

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
        nowMs,
        setNowMs,
    ] =
        useState(0);

    const [
        refreshing,
        setRefreshing,
    ] =
        useState(false);

    const [
        submitting,
        setSubmitting,
    ] =
        useState(false);

    const [
        realtimeConnected,
        setRealtimeConnected,
    ] =
        useState(false);

    const [
        confirmation,
        setConfirmation,
    ] =
        useState<
            SmartGuardCommand | null
        >(
            null,
        );

    const [
        notice,
        setNotice,
    ] =
        useState<
            string | null
        >(
            null,
        );

    /*
     * =========================================================
     * CLOCK
     * =========================================================
     */

    useEffect(() => {
        const updateNow =
            () => {
                setNowMs(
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

    const selectedRole =
        selectedDevice
            ? accessRoles[
            selectedDevice.id
            ] ??
            "viewer"
            : "viewer";

    const isOwner =
        selectedRole ===
        "owner";

    const online =
        selectedDevice &&
        nowMs > 0 &&
        isFresh(
            selectedDevice.last_seen,
            nowMs,
        );

    const safetyState =
        (
            selectedDevice
                ?.safety_state ??
            "UNKNOWN"
        ).toUpperCase();

    /*
     * =========================================================
     * PERMISSIONS / SAFETY (STATE-AWARE)
     * =========================================================
     */

    const selectedPendingTypes = useMemo(
        () =>
            new Set(
                commands
                    .filter(
                        (c) =>
                            c.device_id === selectedDeviceId &&
                            normalizeStatus(c.status) === "PENDING",
                    )
                    .map((c) => c.command.trim().toUpperCase()),
            ),
        [commands, selectedDeviceId],
    );

    const canTurnOff =
        Boolean(
            selectedDevice &&
            isOwner &&
            selectedDevice.relay_on &&
            !selectedPendingTypes.has("TURN_OFF"),
        );

    /*
     * TURN ON is intentionally more restrictive.
     * Also disabled whenever the relay is already ON.
     *
     * Browser-side checks are UX only.
     * The API repeats every security/safety check.
     */
    const canTurnOn =
        Boolean(
            selectedDevice &&
            isOwner &&
            !selectedDevice.relay_on &&
            !selectedPendingTypes.has("TURN_ON") &&
            selectedDevice
                .remote_on_allowed &&
            online &&
            safetyState ===
            "NORMAL",
        );

    const canResetTrip =
        Boolean(
            selectedDevice &&
            isOwner &&
            online &&
            !selectedPendingTypes.has("RESET_TRIP") &&
            (
                safetyState ===
                "TRIPPED" ||
                safetyState ===
                "FAULT"
            ),
        );

    /*
     * =========================================================
     * LOAD COMMANDS
     * =========================================================
     */

    const deviceIdsKey = useMemo(
        () => devices.map((d) => d.id).join(","),
        [devices],
    );

    const loadCommands =
        useCallback(
            async () => {
                const ids = deviceIdsKey
                    ? deviceIdsKey.split(",")
                    : [];

                if (
                    ids.length ===
                    0
                ) {
                    setCommands(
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
                            "commands",
                        )
                        .select(
                            "*",
                        )
                        .in(
                            "device_id",
                            ids,
                        )
                        .order(
                            "created_at",
                            {
                                ascending:
                                    false,
                            },
                        )
                        .limit(
                            100,
                        );

                if (
                    error
                ) {
                    console.warn(
                        "SmartGuard command refresh:",
                        error,
                    );

                    return;
                }

                setCommands(
                    (
                        data ??
                        []
                    ) as CommandRow[],
                );
            },
            [
                deviceIdsKey,
                supabase,
            ],
        );

    /*
     * =========================================================
     * LOAD DEVICE STATES
     * =========================================================
     */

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

                const {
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
                            relay_on,
                            safety_state,
                            trip_reason,
                            last_seen,
                            firmware_version
                            `,
                        )
                        .in(
                            "id",
                            ids,
                        );

                if (
                    error
                ) {
                    console.warn(
                        "SmartGuard command device refresh:",
                        error,
                    );

                    return;
                }

                setDevices(
                    (
                        data ??
                        []
                    ) as CommandDevice[],
                );
            },
            [
                deviceIdsKey,
                supabase,
            ],
        );

    /*
     * =========================================================
     * REFRESH
     * =========================================================
     */

    const refresh =
        useCallback(
            async () => {
                setRefreshing(
                    true,
                );

                try {
                    await Promise.all(
                        [
                            loadCommands(),
                            loadDevices(),
                        ],
                    );
                } finally {
                    setRefreshing(
                        false,
                    );
                }
            },
            [
                loadCommands,
                loadDevices,
            ],
        );

    /*
     * =========================================================
     * REALTIME
     * =========================================================
     */

    useEffect(() => {
        if (
            !deviceIdsKey
        ) {
            return;
        }
        const activeIds = new Set(deviceIdsKey.split(","));

        const channel =
            supabase
                .channel(
                    "smartguard-command-center",
                )

                .on(
                    "postgres_changes",
                    {
                        event:
                            "*",

                        schema:
                            "public",

                        table:
                            "commands",
                    },
                    (payload) => {
                        if (payload.eventType === "DELETE") {
                            const deletedId = (payload.old as { id?: string } | undefined)?.id;
                            if (deletedId) {
                                setCommands((current) =>
                                    current.filter((item) => item.id !== deletedId),
                                );
                            }
                            return;
                        }
                        const row = payload.new as CommandRow | undefined;
                        if (!row || !row.id) return;
                        if (!activeIds.has(row.device_id)) return;
                        setCommands((current) => {
                            const next = [
                                row,
                                ...current.filter((item) => item.id !== row.id),
                            ];
                            next.sort(
                                (a, b) =>
                                    new Date(b.created_at).getTime() -
                                    new Date(a.created_at).getTime(),
                            );
                            return next.slice(0, 100);
                        });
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
                    },
                    (
                        payload,
                    ) => {
                        const updated =
                            payload.new as unknown as CommandDevice;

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
        deviceIdsKey,
    ]);

    /*
     * =========================================================
     * FALLBACK SYNC
     * =========================================================
     */

    useEffect(() => {
        const timer =
            window.setInterval(
                () => {
                    void refresh();
                },
                8_000,
            );

        return () => {
            window.clearInterval(
                timer,
            );
        };
    }, [
        refresh,
    ]);

    /*
     * =========================================================
     * SEND COMMAND
     * =========================================================
     */

    async function submitCommand(
        command:
            SmartGuardCommand,
    ) {
        if (
            !selectedDevice
        ) {
            return;
        }

        setSubmitting(
            true,
        );

        setNotice(
            null,
        );

        try {
            const response =
                await fetch(
                    "/api/commands",
                    {
                        method:
                            "POST",

                        headers: {
                            "Content-Type":
                                "application/json",
                        },

                        body:
                            JSON.stringify({
                                deviceId:
                                    selectedDevice.id,

                                command,
                            }),
                    },
                );

            const result =
                await response.json();

            if (
                !response.ok
            ) {
                throw new Error(
                    result.error ??
                    "SmartGuard could not queue this command.",
                );
            }

            const createdCmd = result.command as CommandRow | undefined;
            if (createdCmd?.id) {
                setCommands((current) => [
                    createdCmd,
                    ...current.filter((item) => item.id !== createdCmd.id),
                ]);
            }

            setNotice(
                `${commandLabel(
                    command,
                )} request queued. Waiting for hardware acknowledgement.`,
            );

            setConfirmation(
                null,
            );
        } catch (
        error
        ) {
            setNotice(
                error instanceof
                    Error
                    ? error.message
                    : "SmartGuard could not queue this command.",
            );
        } finally {
            setSubmitting(
                false,
            );
        }
    }

    const [
        deletingCommandId,
        setDeletingCommandId,
    ] = useState<string | null>(null);

    async function deletePendingCommand(
        commandId?: string,
    ) {
        if (!selectedDevice) {
            return;
        }

        const key = commandId ?? "ALL";
        setDeletingCommandId(key);
        setNotice(null);

        try {
            const response = await fetch("/api/commands", {
                method: "DELETE",
                headers: {
                    "Content-Type": "application/json",
                },
                body: JSON.stringify({
                    deviceId: selectedDevice.id,
                    ...(commandId ? { commandId } : {}),
                }),
            });

            const result = await response.json();

            if (!response.ok) {
                throw new Error(
                    result.error ??
                    "SmartGuard could not delete pending command(s).",
                );
            }

            setCommands((current) =>
                current.filter((item) => {
                    if (item.device_id !== selectedDevice.id) return true;
                    if (normalizeStatus(item.status) !== "PENDING") return true;
                    return commandId ? item.id !== commandId : false;
                }),
            );

            setNotice(
                result.message ?? "Pending command deleted.",
            );
        } catch (error) {
            setNotice(
                error instanceof Error
                    ? error.message
                    : "SmartGuard could not delete pending command(s).",
            );
        } finally {
            setDeletingCommandId(null);
        }
    }

    /*
     * =========================================================
     * HISTORY FOR SELECTED DEVICE
     * =========================================================
     */

    const selectedCommands =
        useMemo(
            () =>
                commands.filter(
                    (
                        command,
                    ) =>
                        command.device_id ===
                        selectedDeviceId,
                ),
            [
                commands,
                selectedDeviceId,
            ],
        );

    const pendingCount =
        commands.filter(
            (
                command,
            ) =>
                normalizeStatus(
                    command.status,
                ) ===
                "PENDING",
        ).length;

    const acknowledgedCount =
        commands.filter(
            (
                command,
            ) =>
                isSuccessfulStatus(
                    command.status,
                ),
        ).length;

    const rejectedCount =
        commands.filter(
            (
                command,
            ) =>
                isRejectedStatus(
                    command.status,
                ),
        ).length;

    /*
     * =========================================================
     * NO DEVICE
     * =========================================================
     */

    if (
        devices.length ===
        0
    ) {
        return (
            <div className="space-y-6">

                <PageHeader
                    realtimeConnected={
                        false
                    }
                    refreshing={
                        false
                    }
                    onRefresh={() => { }}
                />

                <div className="rounded-[16px] border border-[#D9E1DE] bg-white px-6 py-16 text-center">

                    <div className="mx-auto flex size-12 items-center justify-center rounded-full bg-[#F2F5F4] text-[#82938C]">
                        <Power className="size-5" />
                    </div>

                    <h2 className="mt-4 text-[15px] font-semibold text-[#17211D]">
                        No SmartGuard devices
                    </h2>

                    <p className="mx-auto mt-2 max-w-md text-[12px] leading-5 text-[#66736E]">
                        Pair a device before using the SmartGuard command center.
                    </p>

                </div>

            </div>
        );
    }

    if (
        !selectedDevice
    ) {
        return null;
    }

    return (
        <div className="space-y-6 pb-8">

            {/* ==================================================
                HEADER
            ================================================== */}

            <PageHeader
                realtimeConnected={
                    realtimeConnected
                }
                refreshing={
                    refreshing
                }
                onRefresh={() =>
                    void refresh()
                }
            />

            {/* ==================================================
                WARNING
            ================================================== */}

            <div className="rounded-[12px] border border-[#D9E8E2] bg-[#F7FBF9] px-4 py-3.5">

                <div className="flex gap-3">

                    <ShieldCheck className="mt-0.5 size-[18px] shrink-0 text-[#007A58]" />

                    <div>

                        <p className="text-[11px] font-semibold text-[#17211D]">
                            Hardware-controlled safety
                        </p>

                        <p className="mt-1 text-[11px] leading-5 text-[#66736E]">
                            Commands from this page are requests only. SmartGuard does not report a relay change until the physical controller validates and acknowledges it.
                        </p>

                    </div>

                </div>

            </div>

            {/* ==================================================
                SUMMARY
            ================================================== */}

            <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">

                <SummaryCard
                    icon={
                        <Clock3 className="size-[18px]" />
                    }
                    label="Pending"
                    value={
                        pendingCount
                    }
                    tone="amber"
                />

                <SummaryCard
                    icon={
                        <CheckCircle2 className="size-[18px]" />
                    }
                    label="Acknowledged"
                    value={
                        acknowledgedCount
                    }
                    tone="green"
                />

                <SummaryCard
                    icon={
                        <XCircle className="size-[18px]" />
                    }
                    label="Rejected"
                    value={
                        rejectedCount
                    }
                    tone="red"
                />

                <SummaryCard
                    icon={
                        <History className="size-[18px]" />
                    }
                    label="Total Requests"
                    value={
                        commands.length
                    }
                    tone="neutral"
                />

            </section>

            {/* ==================================================
                DEVICE SELECTOR
            ================================================== */}

            <section className="rounded-[16px] border border-[#D9E1DE] bg-white">

                <div className="border-b border-[#E6ECE9] px-5 py-4 sm:px-6">

                    <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">

                        <div>

                            <h2 className="text-[15px] font-semibold text-[#17211D]">
                                Device Control
                            </h2>

                            <p className="mt-1 text-[11px] text-[#82938C]">
                                Select the SmartGuard unit you want to control.
                            </p>

                        </div>

                        <div className="w-full lg:w-[330px]">

                            <label
                                htmlFor="command-device"
                                className="mb-1.5 block text-[9px] font-semibold uppercase tracking-[0.09em] text-[#82938C]"
                            >
                                Device
                            </label>

                            <div className="relative">

                                <select
                                    id="command-device"
                                    value={
                                        selectedDeviceId
                                    }
                                    onChange={(
                                        event,
                                    ) => {
                                        setSelectedDeviceId(
                                            event.target
                                                .value,
                                        );

                                        setNotice(
                                            null,
                                        );
                                    }}
                                    className="h-10 w-full appearance-none rounded-[8px] border border-[#D9E1DE] bg-[#F9FBFA] pl-3 pr-9 text-[11px] font-semibold text-[#33413C] outline-none focus:border-[#007A58]"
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

                        </div>

                    </div>

                </div>

                {/* DEVICE STATE */}

                <div className="grid gap-0 lg:grid-cols-[minmax(0,1fr)_320px]">

                    <div className="p-5 sm:p-6">

                        <div className="flex flex-wrap items-start justify-between gap-4">

                            <div className="flex gap-3">

                                <div className="flex size-11 items-center justify-center rounded-[11px] bg-[#ECFDF7] text-[#007A58]">
                                    <Plug className="size-5" />
                                </div>

                                <div>

                                    <h3 className="text-[16px] font-semibold text-[#17211D]">
                                        {selectedDevice.name}
                                    </h3>

                                    <p className="mt-1 font-mono text-[10px] text-[#66736E]">
                                        {selectedDevice.device_code}
                                    </p>

                                </div>

                            </div>

                            <ConnectionBadge
                                online={
                                    Boolean(
                                        online,
                                    )
                                }
                            />

                        </div>

                        <div className="mt-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">

                            <DeviceState
                                label="Relay"
                                value={
                                    selectedDevice.relay_on
                                        ? "ON"
                                        : "OFF"
                                }
                            />

                            <DeviceState
                                label="Safety"
                                value={
                                    safetyState
                                }
                            />

                            <DeviceState
                                label="Remote ON"
                                value={
                                    selectedDevice.remote_on_allowed
                                        ? "Allowed"
                                        : "Disabled"
                                }
                            />

                            <DeviceState
                                label="Access"
                                value={
                                    selectedRole.toUpperCase()
                                }
                            />

                        </div>

                        {selectedDevice.trip_reason ? (
                            <div className="mt-4 flex gap-2.5 rounded-[9px] border border-[#F1CCCC] bg-[#FFF6F6] px-3.5 py-3 text-[#8B2020]">

                                <ShieldAlert className="mt-0.5 size-4 shrink-0" />

                                <p className="text-[10px] leading-5">
                                    <strong>
                                        Trip reason:
                                    </strong>{" "}
                                    {selectedDevice.trip_reason}
                                </p>

                            </div>
                        ) : null}

                    </div>

                    {/* HARDWARE INFO */}

                    <div className="border-t border-[#E6ECE9] bg-[#F9FBFA] p-5 lg:border-l lg:border-t-0">

                        <p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-[#82938C]">
                            Hardware status
                        </p>

                        <div className="mt-4 space-y-3">

                            <InfoRow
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
                                        ? "Online"
                                        : "Offline"
                                }
                            />

                            <InfoRow
                                icon={
                                    <Cpu className="size-4" />
                                }
                                label="Firmware"
                                value={
                                    selectedDevice.firmware_version ||
                                    "Unknown"
                                }
                            />

                            <InfoRow
                                icon={
                                    <Clock3 className="size-4" />
                                }
                                label="Last seen"
                                value={
                                    formatDate(
                                        selectedDevice.last_seen,
                                    )
                                }
                            />

                        </div>

                    </div>

                </div>

            </section>

            {/* ==================================================
                CONTROL BUTTONS
            ================================================== */}

            <section>

                <div className="mb-3">

                    <h2 className="text-[15px] font-semibold text-[#17211D]">
                        Remote Requests
                    </h2>

                    <p className="mt-1 text-[11px] text-[#82938C]">
                        Only device owners may issue remote commands.
                    </p>

                </div>

                <div className="grid gap-4 lg:grid-cols-3">

                    {/* OFF */}

                    <CommandCard
                        icon={
                            <CircleOff className="size-5" />
                        }
                        title="Turn Off"
                        description="Request that the physical controller switch the outlet OFF."
                        enabled={
                            canTurnOff
                        }
                        buttonLabel={
                            !selectedDevice.relay_on
                                ? "Relay Already OFF"
                                : selectedPendingTypes.has("TURN_OFF")
                                    ? "OFF Pending..."
                                    : "Request OFF"
                        }
                        buttonTone="danger"
                        reason={
                            !isOwner
                                ? "Owner access required."
                                : !selectedDevice.relay_on
                                    ? "Relay is already OFF."
                                    : selectedPendingTypes.has("TURN_OFF")
                                        ? "A Turn Off request is already pending."
                                        : null
                        }
                        onClick={() =>
                            setConfirmation(
                                "TURN_OFF",
                            )
                        }
                    />

                    {/* ON */}

                    <CommandCard
                        icon={
                            <Power className="size-5" />
                        }
                        title="Turn On"
                        description="Request that the controller energize the outlet after local safety validation."
                        enabled={
                            canTurnOn
                        }
                        buttonLabel={
                            selectedDevice.relay_on
                                ? "Relay Already ON"
                                : selectedPendingTypes.has("TURN_ON")
                                    ? "ON Pending..."
                                    : "Request ON"
                        }
                        buttonTone="green"
                        reason={
                            selectedPendingTypes.has("TURN_ON")
                                ? "A Turn On request is already pending."
                                : getTurnOnBlockReason(
                                      selectedDevice,
                                      isOwner,
                                      Boolean(online),
                                      safetyState,
                                  )
                        }
                        onClick={() =>
                            setConfirmation(
                                "TURN_ON",
                            )
                        }
                    />

                    {/* RESET */}

                    <CommandCard
                        icon={
                            <RotateCcw className="size-5" />
                        }
                        title="Reset Trip"
                        description="Request local protection to clear a trip only when the hardware considers reset safe."
                        enabled={
                            canResetTrip
                        }
                        buttonLabel="Request Reset"
                        buttonTone="neutral"
                        reason={
                            getResetBlockReason(
                                isOwner,
                                Boolean(
                                    online,
                                ),
                                safetyState,
                            )
                        }
                        onClick={() =>
                            setConfirmation(
                                "RESET_TRIP",
                            )
                        }
                    />

                </div>

            </section>

            {notice ? (
                <div className="rounded-[10px] border border-[#D6E6E0] bg-[#F7FBF9] px-4 py-3 text-[11px] leading-5 text-[#33413C]">
                    {notice}
                </div>
            ) : null}

            {/* ==================================================
                HISTORY
            ================================================== */}

            <section className="overflow-hidden rounded-[16px] border border-[#D9E1DE] bg-white">

                <div className="flex items-center justify-between gap-4 border-b border-[#E6ECE9] px-5 py-4 sm:px-6">

                    <div>

                        <h2 className="text-[15px] font-semibold text-[#17211D]">
                            Command History
                        </h2>

                        <p className="mt-1 text-[11px] text-[#82938C]">
                            {selectedDevice.device_code} ·{" "}
                            {selectedCommands.length} requests
                        </p>

                    </div>

                    <div className="flex flex-wrap items-center gap-2">

                        {selectedCommands.some(
                            (c) => normalizeStatus(c.status) === "PENDING",
                        ) ? (
                            <button
                                type="button"
                                disabled={deletingCommandId !== null}
                                onClick={() => void deletePendingCommand()}
                                className="inline-flex h-8 items-center gap-1.5 rounded-[8px] border border-[#F1CCCC] bg-[#FFF6F6] px-3 text-[10px] font-semibold text-[#A12A2A] transition hover:bg-[#FEE2E2] disabled:opacity-50"
                            >
                                <Trash2 className="size-3.5" />
                                {deletingCommandId === "ALL"
                                    ? "Deleting..."
                                    : "Delete All Pending"}
                            </button>
                        ) : null}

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

                </div>

                {selectedCommands.length ===
                    0 ? (
                    <div className="px-6 py-14 text-center">

                        <div className="mx-auto flex size-11 items-center justify-center rounded-full bg-[#F2F5F4] text-[#82938C]">
                            <History className="size-5" />
                        </div>

                        <h3 className="mt-3 text-[13px] font-semibold text-[#33413C]">
                            No command history
                        </h3>

                        <p className="mt-1 text-[10px] text-[#82938C]">
                            Remote command requests for this device will appear here.
                        </p>

                    </div>
                ) : (
                    <div className="divide-y divide-[#E9EEEC]">

                        {selectedCommands.map(
                            (
                                command,
                            ) => (
                                <CommandHistoryRow
                                    key={
                                        command.id
                                    }
                                    command={
                                        command
                                    }
                                    deleting={
                                        deletingCommandId === command.id ||
                                        deletingCommandId === "ALL"
                                    }
                                    onDeletePending={() =>
                                        void deletePendingCommand(command.id)
                                    }
                                />
                            ),
                        )}

                    </div>
                )}

            </section>

            {/* ==================================================
                CONFIRMATION
            ================================================== */}

            {confirmation ? (
                <ConfirmationDialog
                    command={
                        confirmation
                    }
                    device={
                        selectedDevice
                    }
                    submitting={
                        submitting
                    }
                    onCancel={() =>
                        setConfirmation(
                            null,
                        )
                    }
                    onConfirm={() =>
                        void submitCommand(
                            confirmation,
                        )
                    }
                />
            ) : null}

        </div>
    );
}

/*
 * ============================================================
 * HEADER
 * ============================================================
 */

function PageHeader({
    realtimeConnected,
    refreshing,
    onRefresh,
}: {
    realtimeConnected:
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

                    <div className="flex flex-wrap items-center gap-2">

                        <span className="inline-flex items-center gap-1.5 rounded-full bg-[#ECFDF7] px-2.5 py-1 text-[9px] font-semibold uppercase tracking-[0.09em] text-[#007A58]">
                            <ShieldCheck className="size-3.5" />

                            Controlled Operations
                        </span>

                        <span className="flex items-center gap-1.5 text-[9px] text-[#82938C]">

                            <span
                                className={`size-1.5 rounded-full ${realtimeConnected
                                    ? "bg-[#10B981]"
                                    : "bg-[#F59E0B]"
                                    }`}
                            />

                            {realtimeConnected
                                ? "Realtime connected"
                                : "Realtime reconnecting"}

                        </span>

                    </div>

                    <h1 className="mt-2 text-[28px] font-semibold tracking-[-0.035em] text-[#17211D]">
                        Commands
                    </h1>

                    <p className="mt-1 max-w-xl text-[12px] leading-5 text-[#66736E]">
                        Issue auditable remote requests without bypassing SmartGuard local protection.
                    </p>

                </div>

                <button
                    type="button"
                    onClick={
                        onRefresh
                    }
                    disabled={
                        refreshing
                    }
                    className="flex h-10 items-center justify-center gap-2 rounded-[9px] border border-[#D9E1DE] bg-white px-4 text-[10px] font-semibold text-[#33413C] transition hover:bg-[#F2F5F4] disabled:opacity-50"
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
 * COMMAND CARD
 * ============================================================
 */

function CommandCard({
    icon,
    title,
    description,
    enabled,
    buttonLabel,
    buttonTone,
    reason,
    onClick,
}: {
    icon:
    ReactNode;

    title:
    string;

    description:
    string;

    enabled:
    boolean;

    buttonLabel:
    string;

    buttonTone:
    "green"
    | "danger"
    | "neutral";

    reason:
    string | null;

    onClick:
    () => void;
}) {
    const buttonClasses = {
        green:
            "bg-[#007A58] text-white hover:bg-[#00664A]",

        danger:
            "bg-[#9D3030] text-white hover:bg-[#842626]",

        neutral:
            "bg-[#33413C] text-white hover:bg-[#26332E]",
    };

    return (
        <article className="rounded-[14px] border border-[#D9E1DE] bg-white p-5">

            <div className="flex size-10 items-center justify-center rounded-[10px] bg-[#ECFDF7] text-[#007A58]">
                {icon}
            </div>

            <h3 className="mt-4 text-[14px] font-semibold text-[#17211D]">
                {title}
            </h3>

            <p className="mt-1 min-h-[42px] text-[10px] leading-5 text-[#66736E]">
                {description}
            </p>

            {reason ? (
                <div className="mt-3 flex gap-2 rounded-[8px] bg-[#F7F9F8] px-3 py-2.5">

                    <AlertTriangle className="mt-0.5 size-3.5 shrink-0 text-[#82938C]" />

                    <p className="text-[9px] leading-4 text-[#66736E]">
                        {reason}
                    </p>

                </div>
            ) : null}

            <button
                type="button"
                disabled={
                    !enabled
                }
                onClick={
                    onClick
                }
                className={`mt-4 flex h-9 w-full items-center justify-center rounded-[8px] text-[10px] font-semibold transition ${enabled
                    ? buttonClasses[
                    buttonTone
                    ]
                    : "cursor-not-allowed bg-[#E3E8E6] text-[#89948F]"
                    }`}
            >
                {buttonLabel}
            </button>

        </article>
    );
}

/*
 * ============================================================
 * HISTORY
 * ============================================================
 */

function CommandHistoryRow({
    command,
    deleting,
    onDeletePending,
}: {
    command:
    CommandRow;

    deleting?:
    boolean;

    onDeletePending?:
    () => void;
}) {
    const status =
        normalizeStatus(
            command.status,
        );

    return (
        <div className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">

            <div className="flex min-w-0 gap-3">

                <div className="flex size-9 shrink-0 items-center justify-center rounded-[9px] bg-[#F2F5F4] text-[#53615C]">
                    {commandIcon(
                        command.command,
                    )}
                </div>

                <div className="min-w-0">

                    <div className="flex flex-wrap items-center gap-2">

                        <p className="text-[11px] font-semibold text-[#17211D]">
                            {commandLabel(
                                command.command,
                            )}
                        </p>

                        <CommandStatusBadge
                            status={
                                status
                            }
                        />

                    </div>

                    <p className="mt-1 flex items-center gap-1 text-[9px] text-[#82938C]">

                        <Clock3 className="size-3" />

                        {formatDate(
                            command.created_at,
                        )}

                    </p>

                    {command.rejection_reason ? (
                        <p className="mt-2 text-[9px] leading-4 text-[#9B3030]">
                            Rejection:{" "}
                            {command.rejection_reason}
                        </p>
                    ) : null}

                </div>

            </div>

            <div className="flex shrink-0 items-center gap-2">
                {status === "PENDING" && onDeletePending ? (
                    <button
                        type="button"
                        disabled={Boolean(deleting)}
                        onClick={onDeletePending}
                        className="inline-flex h-7 items-center gap-1 rounded-[7px] border border-[#F1CCCC] bg-[#FFF6F6] px-2.5 text-[10px] font-semibold text-[#A12A2A] transition hover:bg-[#FEE2E2] disabled:opacity-50"
                    >
                        <Trash2 className="size-3" />
                        {deleting ? "Deleting..." : "Delete"}
                    </button>
                ) : null}

                {command.executed_at ? (
                    <p className="shrink-0 text-[9px] text-[#82938C]">
                        Completed{" "}
                        {formatDate(
                            command.executed_at,
                        )}
                    </p>
                ) : null}
            </div>

        </div>
    );
}

function CommandStatusBadge({
    status,
}: {
    status:
    string;
}) {
    if (
        status ===
        "PENDING"
    ) {
        return (
            <span className="inline-flex items-center gap-1 rounded-full bg-[#FFF8E8] px-2 py-1 text-[8px] font-semibold text-[#946000]">
                <LoaderCircle className="size-2.5" />
                Pending
            </span>
        );
    }

    if (
        isSuccessfulStatus(
            status,
        )
    ) {
        return (
            <span className="inline-flex items-center gap-1 rounded-full bg-[#ECFDF7] px-2 py-1 text-[8px] font-semibold text-[#007A58]">
                <CheckCircle2 className="size-2.5" />
                Acknowledged
            </span>
        );
    }

    if (
        isRejectedStatus(
            status,
        )
    ) {
        return (
            <span className="inline-flex items-center gap-1 rounded-full bg-[#FFF1F1] px-2 py-1 text-[8px] font-semibold text-[#A12A2A]">
                <XCircle className="size-2.5" />
                Rejected
            </span>
        );
    }

    return (
        <span className="rounded-full bg-[#F2F5F4] px-2 py-1 text-[8px] font-semibold text-[#66736E]">
            {status}
        </span>
    );
}

/*
 * ============================================================
 * CONFIRMATION
 * ============================================================
 */

function ConfirmationDialog({
    command,
    device,
    submitting,
    onCancel,
    onConfirm,
}: {
    command:
    SmartGuardCommand;

    device:
    CommandDevice;

    submitting:
    boolean;

    onCancel:
    () => void;

    onConfirm:
    () => void;
}) {
    return (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/35 p-4">

            <div className="w-full max-w-[440px] rounded-[16px] border border-[#D9E1DE] bg-white p-5 shadow-2xl sm:p-6">

                <div className="flex size-10 items-center justify-center rounded-[10px] bg-[#ECFDF7] text-[#007A58]">
                    <ShieldCheck className="size-5" />
                </div>

                <h2 className="mt-4 text-[17px] font-semibold text-[#17211D]">
                    Confirm{" "}
                    {commandLabel(
                        command,
                    )}
                </h2>

                <p className="mt-2 text-[11px] leading-5 text-[#66736E]">
                    You are requesting{" "}
                    <strong>
                        {device.device_code}
                    </strong>{" "}
                    to perform{" "}
                    <strong>
                        {commandLabel(
                            command,
                        )}
                    </strong>
                    .
                </p>

                <div className="mt-4 rounded-[9px] bg-[#F7F9F8] px-3.5 py-3">

                    <p className="text-[10px] leading-5 text-[#53615C]">
                        This creates a{" "}
                        <strong>
                            PENDING
                        </strong>{" "}
                        command only. The website will not change the displayed relay state until the physical SmartGuard controller acknowledges execution.
                    </p>

                </div>

                <div className="mt-5 flex justify-end gap-2">

                    <button
                        type="button"
                        disabled={
                            submitting
                        }
                        onClick={
                            onCancel
                        }
                        className="h-9 rounded-[8px] border border-[#D9E1DE] px-4 text-[10px] font-semibold text-[#53615C] hover:bg-[#F2F5F4]"
                    >
                        Cancel
                    </button>

                    <button
                        type="button"
                        disabled={
                            submitting
                        }
                        onClick={
                            onConfirm
                        }
                        className="flex h-9 items-center gap-2 rounded-[8px] bg-[#007A58] px-4 text-[10px] font-semibold text-white hover:bg-[#00664A] disabled:opacity-50"
                    >
                        {submitting ? (
                            <RefreshCw className="size-3.5 animate-spin" />
                        ) : null}

                        {submitting
                            ? "Queuing..."
                            : "Confirm Request"}
                    </button>

                </div>

            </div>

        </div>
    );
}

/*
 * ============================================================
 * SMALL COMPONENTS
 * ============================================================
 */

function SummaryCard({
    icon,
    label,
    value,
    tone,
}: {
    icon:
    ReactNode;

    label:
    string;

    value:
    number;

    tone:
    "green"
    | "amber"
    | "red"
    | "neutral";
}) {
    const classes = {
        green:
            "bg-[#ECFDF7] text-[#007A58]",

        amber:
            "bg-[#FFF8E8] text-[#946000]",

        red:
            "bg-[#FFF1F1] text-[#A12A2A]",

        neutral:
            "bg-[#F2F5F4] text-[#66736E]",
    };

    return (
        <div className="rounded-[14px] border border-[#D9E1DE] bg-white p-5">

            <div
                className={`flex size-9 items-center justify-center rounded-[9px] ${classes[tone]}`}
            >
                {icon}
            </div>

            <p className="mt-4 text-[9px] font-semibold uppercase tracking-[0.08em] text-[#82938C]">
                {label}
            </p>

            <p className="mt-1 text-[28px] font-semibold tracking-[-0.04em] text-[#17211D]">
                {value}
            </p>

        </div>
    );
}

function DeviceState({
    label,
    value,
}: {
    label:
    string;

    value:
    string;
}) {
    return (
        <div className="rounded-[9px] border border-[#E1E7E4] bg-[#F9FBFA] px-3 py-3">

            <p className="text-[8px] font-semibold uppercase tracking-[0.08em] text-[#82938C]">
                {label}
            </p>

            <p className="mt-1.5 text-[10px] font-semibold text-[#33413C]">
                {value}
            </p>

        </div>
    );
}

function ConnectionBadge({
    online,
}: {
    online:
    boolean;
}) {
    return (
        <span
            className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[9px] font-semibold ${online
                ? "bg-[#ECFDF7] text-[#007A58]"
                : "bg-[#F2F5F4] text-[#66736E]"
                }`}
        >
            <span
                className={`size-1.5 rounded-full ${online
                    ? "bg-[#10B981]"
                    : "bg-[#9CA3AF]"
                    }`}
            />

            {online
                ? "Online"
                : "Offline"}
        </span>
    );
}

function InfoRow({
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
        <div className="flex items-center gap-3">

            <div className="flex size-8 items-center justify-center rounded-[8px] bg-white text-[#66736E]">
                {icon}
            </div>

            <div className="min-w-0">

                <p className="text-[8px] uppercase tracking-[0.07em] text-[#82938C]">
                    {label}
                </p>

                <p className="mt-0.5 truncate text-[10px] font-semibold text-[#33413C]">
                    {value}
                </p>

            </div>

        </div>
    );
}

/*
 * ============================================================
 * HELPERS
 * ============================================================
 */

function normalizeStatus(
    status:
        string,
) {
    return (
        status ||
        "UNKNOWN"
    )
        .trim()
        .toUpperCase();
}

function isSuccessfulStatus(
    status:
        string,
) {
    const value =
        normalizeStatus(
            status,
        );

    return (
        value ===
        "ACKNOWLEDGED" ||
        value ===
        "EXECUTED" ||
        value ===
        "COMPLETED" ||
        value ===
        "SUCCESS"
    );
}

function isRejectedStatus(
    status:
        string,
) {
    const value =
        normalizeStatus(
            status,
        );

    return (
        value ===
        "REJECTED" ||
        value ===
        "FAILED" ||
        value ===
        "DENIED"
    );
}

function commandLabel(
    command:
        string,
) {
    const normalized =
        command
            .trim()
            .toUpperCase();

    const labels: Record<string, string> = {
        TURN_ON: "Turn On Relay",
        TURN_OFF: "Turn Off Relay",
        RESET_TRIP: "Reset Protection Trip",
        SET_MODE_AUTO: "Switch to AUTO Mode",
        SET_MODE_MAINTENANCE: "Switch to MAINTENANCE Mode",
        SLEEP_CMD: "Enter Power-Down Sleep",
        WAKE_CMD: "Wake Microcontroller (Interrupt)",
        READ_SENSORS: "On-Demand Sensor Check",
        TEST_BUZZER_ON: "Buzzer ON Test",
        TEST_BUZZER_OFF: "Buzzer OFF Test",
        TEST_BUZZER_BEEP: "Buzzer 3x Beep Test",
        TEST_LED_OFF: "Status LED OFF",
        TEST_LED_RED: "Status LED Red Test",
        TEST_LED_GREEN: "Status LED Green Test",
        TEST_LED_YELLOW: "Status LED Yellow Test",
        TEST_LED_PWM: "Status LED PWM Brightness",
        SET_LOG_INTERVAL: "Set Data Log Interval",
    };

    return labels[normalized] ?? command.replace(/_/g, " ");
}

function commandIcon(
    command:
        string,
) {
    const normalized =
        command
            .trim()
            .toUpperCase();

    if (
        normalized ===
        "TURN_ON"
    ) {
        return (
            <Power className="size-4" />
        );
    }

    if (
        normalized ===
        "TURN_OFF"
    ) {
        return (
            <CircleOff className="size-4" />
        );
    }

    return (
        <RefreshCcw className="size-4" />
    );
}

function isFresh(
    value:
        | string
        | null,
    now:
        number,
) {
    if (!value) {
        return false;
    }

    const timestamp =
        new Date(
            value,
        ).getTime();

    if (
        !Number.isFinite(
            timestamp,
        )
    ) {
        return false;
    }

    return (
        now -
        timestamp <=
        ONLINE_THRESHOLD_MS
    );
}

function formatDate(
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

function getTurnOnBlockReason(
    device:
        CommandDevice,
    owner:
        boolean,
    online:
        boolean,
    safetyState:
        string,
) {
    if (!owner) {
        return "Owner access is required to request TURN ON.";
    }

    if (device.relay_on) {
        return "Relay is already ON.";
    }

    if (
        !device.remote_on_allowed
    ) {
        return "Remote ON is disabled by this device's policy.";
    }

    if (!online) {
        return "TURN ON is disabled while SmartGuard cannot verify the device is online.";
    }

    if (
        safetyState !==
        "NORMAL"
    ) {
        return `TURN ON requires NORMAL safety state. Current state: ${safetyState}.`;
    }

    return null;
}

function getResetBlockReason(
    owner:
        boolean,
    online:
        boolean,
    safetyState:
        string,
) {
    if (!owner) {
        return "Owner access is required to reset a protection trip.";
    }

    if (!online) {
        return "The device must be online before a trip reset can be requested.";
    }

    if (
        safetyState !==
        "TRIPPED" &&
        safetyState !==
        "FAULT"
    ) {
        return "Reset Trip becomes available when the device reports TRIPPED or FAULT.";
    }

    return null;
}
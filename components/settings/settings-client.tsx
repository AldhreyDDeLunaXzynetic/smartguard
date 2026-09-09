"use client";

import {
    useEffect,
    useState,
} from "react";

import {
    Bell,
    Gauge,
    Moon,
    Palette,
    RotateCcw,
    Save,
    ShieldCheck,
    Sun,
} from "lucide-react";

type Appearance =
    | "light"
    | "dark";

type Preferences = {
    appearance:
    Appearance;

    autoRefresh:
    boolean;

    refreshSeconds:
    number;

    chartSamples:
    number;

    showAcknowledgedAlerts:
    boolean;
};

const DEFAULTS:
    Preferences = {
    appearance:
        "light",

    autoRefresh:
        true,

    refreshSeconds:
        5,

    chartSamples:
        60,

    showAcknowledgedAlerts:
        true,
};

const STORAGE_KEY =
    "smartguard-ui-settings";

function normalizePreferences(
    value:
        unknown,
):
    Preferences {
    if (
        !value ||
        typeof value !==
        "object"
    ) {
        return {
            ...DEFAULTS,
        };
    }

    const stored =
        value as Partial<Preferences>;

    return {
        ...DEFAULTS,
        ...stored,

        appearance:
            stored.appearance ===
                "dark"
                ? "dark"
                : "light",
    };
}

function applyAppearance(
    appearance:
        Appearance,
) {
    document.documentElement.dataset.smartguardTheme =
        appearance;

    document.documentElement.style.colorScheme =
        appearance;

    window.dispatchEvent(
        new CustomEvent(
            "smartguard-theme-change",
            {
                detail:
                    appearance,
            },
        ),
    );
}

export default function SettingsClient() {
    const [
        settings,
        setSettings,
    ] =
        useState<Preferences>(
            DEFAULTS,
        );

    const [
        ready,
        setReady,
    ] =
        useState(false);

    const [
        saved,
        setSaved,
    ] =
        useState(false);

    useEffect(() => {
        /*
         * localStorage is an external browser system. Read it after
         * mount from a timer callback so client-only preference
         * hydration does not synchronously cascade state updates
         * from inside the effect body.
         */
        const timer =
            window.setTimeout(
                () => {
                    try {
                        const raw =
                            window.localStorage.getItem(
                                STORAGE_KEY,
                            );

                        const loaded =
                            raw
                                ? normalizePreferences(
                                    JSON.parse(
                                        raw,
                                    ),
                                )
                                : {
                                    ...DEFAULTS,
                                };

                        setSettings(
                            loaded,
                        );

                        applyAppearance(
                            loaded.appearance,
                        );
                    } catch {
                        setSettings({
                            ...DEFAULTS,
                        });

                        applyAppearance(
                            "light",
                        );
                    }

                    setReady(
                        true,
                    );
                },
                0,
            );

        return () => {
            window.clearTimeout(
                timer,
            );
        };
    }, []);

    function changeAppearance(
        appearance:
            Appearance,
    ) {
        setSettings(
            (
                current,
            ) => ({
                ...current,
                appearance,
            }),
        );

        /*
         * Appearance is applied and persisted immediately.
         * Other unsaved settings are not accidentally saved.
         */
        try {
            const raw =
                window.localStorage.getItem(
                    STORAGE_KEY,
                );

            const stored =
                raw
                    ? normalizePreferences(
                        JSON.parse(
                            raw,
                        ),
                    )
                    : {
                        ...DEFAULTS,
                    };

            window.localStorage.setItem(
                STORAGE_KEY,
                JSON.stringify({
                    ...stored,
                    appearance,
                }),
            );
        } catch {
            window.localStorage.setItem(
                STORAGE_KEY,
                JSON.stringify({
                    ...DEFAULTS,
                    appearance,
                }),
            );
        }

        applyAppearance(
            appearance,
        );

        setSaved(false);
    }

    function save() {
        window.localStorage.setItem(
            STORAGE_KEY,
            JSON.stringify(
                settings,
            ),
        );

        applyAppearance(
            settings.appearance,
        );

        setSaved(true);

        window.setTimeout(
            () =>
                setSaved(
                    false,
                ),
            2000,
        );
    }

    function reset() {
        setSettings({
            ...DEFAULTS,
        });

        window.localStorage.removeItem(
            STORAGE_KEY,
        );

        applyAppearance(
            "light",
        );

        setSaved(false);
    }

    if (!ready) {
        return null;
    }

    return (
        <div className="space-y-6 pb-8">

            <header>

                <p className="text-[10px] font-semibold uppercase tracking-[0.09em] text-[#007A58]">
                    Preferences
                </p>

                <h1 className="mt-1 text-[28px] font-semibold tracking-[-0.035em] text-[#17211D]">
                    Settings
                </h1>

                <p className="mt-1 text-[11px] text-[#66736E]">
                    Configure SmartGuard interface behaviour without changing hardware protection rules.
                </p>

            </header>

            {/* ==================================================
                APPEARANCE
            ================================================== */}

            <section className="rounded-[16px] border border-[#D9E1DE] bg-white p-6">

                <div className="flex items-center gap-3">

                    <div className="flex size-10 items-center justify-center rounded-[9px] bg-[#ECFDF7] text-[#007A58]">
                        <Palette className="size-5" />
                    </div>

                    <div>
                        <h2 className="text-[14px] font-semibold text-[#17211D]">
                            Appearance
                        </h2>

                        <p className="mt-1 text-[10px] text-[#82938C]">
                            Choose how the authenticated SmartGuard control panel looks.
                        </p>
                    </div>

                </div>

                <div className="mt-5 grid gap-3 sm:grid-cols-2">

                    <AppearanceOption
                        title="Light"
                        description="Clean white interface with restrained SmartGuard green accents."
                        icon={
                            <Sun className="size-5" />
                        }
                        selected={
                            settings.appearance ===
                            "light"
                        }
                        onClick={() =>
                            changeAppearance(
                                "light",
                            )
                        }
                    />

                    <AppearanceOption
                        title="Dark"
                        description="Deep charcoal glass surfaces with emerald highlights and softer contrast."
                        icon={
                            <Moon className="size-5" />
                        }
                        selected={
                            settings.appearance ===
                            "dark"
                        }
                        onClick={() =>
                            changeAppearance(
                                "dark",
                            )
                        }
                    />

                </div>

                <p className="mt-3 text-[9px] leading-5 text-[#82938C]">
                    Appearance changes immediately and is remembered on this browser. Light mode is the default for new users and cleared settings.
                </p>

            </section>

            {/* ==================================================
                MONITORING
            ================================================== */}

            <section className="rounded-[16px] border border-[#D9E1DE] bg-white p-6">

                <div className="flex items-center gap-3">

                    <div className="flex size-10 items-center justify-center rounded-[9px] bg-[#ECFDF7] text-[#007A58]">
                        <Gauge className="size-5" />
                    </div>

                    <div>
                        <h2 className="text-[14px] font-semibold text-[#17211D]">
                            Monitoring
                        </h2>

                        <p className="mt-1 text-[10px] text-[#82938C]">
                            Browser refresh and chart preferences.
                        </p>
                    </div>

                </div>

                <div className="mt-5 divide-y divide-[#E6ECE9]">

                    <SettingToggle
                        label="Automatic fallback refresh"
                        description="Refresh monitoring data periodically if Realtime is delayed."
                        value={
                            settings.autoRefresh
                        }
                        onChange={(
                            value,
                        ) =>
                            setSettings(
                                (
                                    current,
                                ) => ({
                                    ...current,
                                    autoRefresh:
                                        value,
                                }),
                            )
                        }
                    />

                    <div className="flex items-center justify-between gap-5 py-4">

                        <div>
                            <p className="text-[11px] font-semibold text-[#33413C]">
                                Refresh interval
                            </p>

                            <p className="mt-1 text-[9px] text-[#82938C]">
                                Fallback synchronization frequency.
                            </p>
                        </div>

                        <select
                            value={
                                settings.refreshSeconds
                            }
                            onChange={(
                                event,
                            ) =>
                                setSettings(
                                    (
                                        current,
                                    ) => ({
                                        ...current,

                                        refreshSeconds:
                                            Number(
                                                event
                                                    .target
                                                    .value,
                                            ),
                                    }),
                                )
                            }
                            className="h-9 rounded-[8px] border border-[#D9E1DE] bg-white px-3 text-[10px]"
                        >
                            <option value="5">
                                5 seconds
                            </option>

                            <option value="10">
                                10 seconds
                            </option>

                            <option value="30">
                                30 seconds
                            </option>
                        </select>

                    </div>

                    <div className="flex items-center justify-between gap-5 py-4">

                        <div>
                            <p className="text-[11px] font-semibold text-[#33413C]">
                                Live chart samples
                            </p>

                            <p className="mt-1 text-[9px] text-[#82938C]">
                                Number of recent telemetry samples retained in the chart.
                            </p>
                        </div>

                        <select
                            value={
                                settings.chartSamples
                            }
                            onChange={(
                                event,
                            ) =>
                                setSettings(
                                    (
                                        current,
                                    ) => ({
                                        ...current,

                                        chartSamples:
                                            Number(
                                                event
                                                    .target
                                                    .value,
                                            ),
                                    }),
                                )
                            }
                            className="h-9 rounded-[8px] border border-[#D9E1DE] bg-white px-3 text-[10px]"
                        >
                            <option value="30">
                                30
                            </option>

                            <option value="60">
                                60
                            </option>

                            <option value="120">
                                120
                            </option>
                        </select>

                    </div>

                </div>

            </section>

            {/* ==================================================
                ALERTS
            ================================================== */}

            <section className="rounded-[16px] border border-[#D9E1DE] bg-white p-6">

                <div className="flex items-center gap-3">

                    <div className="flex size-10 items-center justify-center rounded-[9px] bg-[#ECFDF7] text-[#007A58]">
                        <Bell className="size-5" />
                    </div>

                    <div>
                        <h2 className="text-[14px] font-semibold text-[#17211D]">
                            Alerts
                        </h2>

                        <p className="mt-1 text-[10px] text-[#82938C]">
                            Alert display preferences.
                        </p>
                    </div>

                </div>

                <div className="mt-4">

                    <SettingToggle
                        label="Show acknowledged alerts"
                        description="Keep acknowledged safety events visible in alert history."
                        value={
                            settings.showAcknowledgedAlerts
                        }
                        onChange={(
                            value,
                        ) =>
                            setSettings(
                                (
                                    current,
                                ) => ({
                                    ...current,

                                    showAcknowledgedAlerts:
                                        value,
                                }),
                            )
                        }
                    />

                </div>

            </section>

            {/* ==================================================
                SAFETY NOTE
            ================================================== */}

            <section className="rounded-[16px] border border-[#D9E1DE] bg-[#F7FBF9] p-5">

                <div className="flex gap-3">

                    <ShieldCheck className="mt-0.5 size-5 shrink-0 text-[#007A58]" />

                    <div>

                        <h2 className="text-[11px] font-semibold text-[#17211D]">
                            Safety controls are not configurable here
                        </h2>

                        <p className="mt-1 text-[10px] leading-5 text-[#66736E]">
                            These preferences affect only the web interface. Local electrical protection, trip logic, relay authority, and hardware safety remain controlled by SmartGuard hardware.
                        </p>

                    </div>

                </div>

            </section>

            <div className="flex flex-wrap gap-2">

                <button
                    type="button"
                    onClick={
                        save
                    }
                    className="flex h-10 items-center gap-2 rounded-[8px] bg-[#007A58] px-5 text-[10px] font-semibold text-white hover:bg-[#00664A]"
                >
                    <Save className="size-4" />

                    {saved
                        ? "Saved"
                        : "Save settings"}
                </button>

                <button
                    type="button"
                    onClick={
                        reset
                    }
                    className="flex h-10 items-center gap-2 rounded-[8px] border border-[#D9E1DE] px-5 text-[10px] font-semibold text-[#53615C] hover:bg-[#F2F5F4]"
                >
                    <RotateCcw className="size-4" />

                    Reset defaults
                </button>

            </div>

        </div>
    );
}

function AppearanceOption({
    title,
    description,
    icon,
    selected,
    onClick,
}: {
    title:
    string;

    description:
    string;

    icon:
    React.ReactNode;

    selected:
    boolean;

    onClick:
    () => void;
}) {
    return (
        <button
            type="button"
            aria-pressed={
                selected
            }
            onClick={
                onClick
            }
            className={[
                "flex min-h-[118px] items-start gap-4 rounded-[12px] border p-4 text-left transition",
                selected
                    ? "border-[#007A58] bg-[#ECFDF7]"
                    : "border-[#D9E1DE] bg-white hover:bg-[#F7F9F8]",
            ].join(" ")}
        >
            <div
                className={[
                    "flex size-10 shrink-0 items-center justify-center rounded-[10px]",
                    selected
                        ? "bg-[#007A58] text-white"
                        : "bg-[#F2F5F4] text-[#66736E]",
                ].join(" ")}
            >
                {icon}
            </div>

            <div className="min-w-0">

                <div className="flex items-center gap-2">

                    <p className="text-[12px] font-semibold text-[#17211D]">
                        {title}
                    </p>

                    {selected ? (
                        <span className="rounded-full bg-[#007A58] px-2 py-0.5 text-[7px] font-semibold uppercase tracking-[0.08em] text-white">
                            Active
                        </span>
                    ) : null}

                </div>

                <p className="mt-1.5 text-[9px] leading-5 text-[#82938C]">
                    {description}
                </p>

            </div>
        </button>
    );
}

function SettingToggle({
    label,
    description,
    value,
    onChange,
}: {
    label:
    string;

    description:
    string;

    value:
    boolean;

    onChange:
    (
        value:
            boolean,
    ) => void;
}) {
    return (
        <div className="flex items-center justify-between gap-5 py-4">

            <div>
                <p className="text-[11px] font-semibold text-[#33413C]">
                    {label}
                </p>

                <p className="mt-1 text-[9px] text-[#82938C]">
                    {description}
                </p>
            </div>

            <button
                type="button"
                aria-pressed={
                    value
                }
                onClick={() =>
                    onChange(
                        !value,
                    )
                }
                className={`relative h-6 w-11 rounded-full transition ${value
                        ? "bg-[#007A58]"
                        : "bg-[#CBD5D1]"
                    }`}
            >
                <span
                    className={`absolute top-1 size-4 rounded-full bg-white transition ${value
                            ? "left-6"
                            : "left-1"
                        }`}
                />
            </button>

        </div>
    );
}

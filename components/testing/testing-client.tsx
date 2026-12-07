"use client";

import {
    useCallback,
    useEffect,
    useMemo,
    useState,
} from "react";

import {
    ClipboardCheck,
    Clock3,
    FileDown,
    Play,
    Plus,
    RefreshCw,
    Square,
    Trash2,
} from "lucide-react";

import { downloadSmartGuardPdf } from "@/lib/pdf-report";
import { createClient } from "@/lib/supabase/client";

export type TestingDevice = {
    id: string;
    device_code: string;
    name: string;
    location: string | null;
    last_seen?: string | null;
    safety_state?: string | null;
};

function isDeviceRecentlyOnline(device: TestingDevice | undefined): boolean {
    if (!device?.last_seen) return false;
    const ms = Date.parse(device.last_seen);
    return Number.isFinite(ms) && Date.now() - ms < 5 * 60_000;
}

type TestingSession = {
    id: string;
    device_id: string;
    started_at: string;
    ended_at: string | null;
    duration_minutes: number | null;
    log_interval_min: number;
    notes: string | null;
    status: string;
};

type TestingSummary = {
    totalMinutes: number;
    totalHours: number;
    targetHours: number;
    progressPct: number;
    dominantIntervalMin: number;
    compliance: {
        statusLabel: string;
        tierLabel: string;
        notes: string;
    };
};

export default function TestingClient({ devices }: { devices: TestingDevice[] }) {
    const supabase = useMemo(() => createClient(), []);
    const [selectedDeviceId, setSelectedDeviceId] = useState(devices[0]?.id ?? "");
    const [sessions, setSessions] = useState<TestingSession[]>([]);
    const [summary, setSummary] = useState<TestingSummary>({
        totalMinutes: 0,
        totalHours: 0,
        targetHours: 36,
        progressPct: 0,
        dominantIntervalMin: 3,
        compliance: {
            statusLabel: "Not Started",
            tierLabel: "Awaiting first session",
            notes: "Start a live session or record a completed hardware run.",
        },
    });
    const [loading, setLoading] = useState(false);
    const [saving, setSaving] = useState(false);
    const [notice, setNotice] = useState<string | null>(null);

    // Live session form
    const [liveInterval, setLiveInterval] = useState(3);
    const [liveNotes, setLiveNotes] = useState("");

    // Manual session form
    const [manualDate, setManualDate] = useState(() => new Date().toISOString().slice(0, 10));
    const [manualStart, setManualStart] = useState("08:00");
    const [manualEnd, setManualEnd] = useState("13:00");
    const [manualInterval, setManualInterval] = useState(3);
    const [manualNotes, setManualNotes] = useState("");

    const deviceMap = useMemo(
        () => new Map(devices.map((d) => [d.id, d])),
        [devices],
    );

    const loadSessions = useCallback(async () => {
        setLoading(true);
        try {
            const res = await fetch("/api/testing-sessions", { cache: "no-store" });
            if (!res.ok) return;
            const data = await res.json();
            if (Array.isArray(data.sessions)) setSessions(data.sessions);
            if (data.summary) setSummary(data.summary);
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        const init = window.setTimeout(() => {
            void loadSessions();
        }, 0);
        const timer = window.setInterval(() => {
            void loadSessions();
        }, 30_000);
        return () => {
            window.clearTimeout(init);
            window.clearInterval(timer);
        };
    }, [loadSessions]);

    const activeSession = useMemo(
        () => sessions.find((s) => s.status === "ACTIVE") ?? null,
        [sessions],
    );

    async function handleStartLive() {
        if (!selectedDeviceId) return;
        setSaving(true);
        setNotice(null);
        try {
            const res = await fetch("/api/testing-sessions", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    action: "start",
                    deviceId: selectedDeviceId,
                    logIntervalMin: liveInterval,
                    notes: liveNotes,
                }),
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || "Unable to start session.");
            setLiveNotes("");
            setNotice("Live testing session started. Sensor readings are logged at the configured interval.");
            await loadSessions();
        } catch (err) {
            setNotice(err instanceof Error ? err.message : "Failed to start session.");
        } finally {
            setSaving(false);
        }
    }

    async function handleStopLive(session: TestingSession) {
        setSaving(true);
        setNotice(null);
        try {
            const res = await fetch("/api/testing-sessions", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    action: "stop",
                    sessionId: session.id,
                    deviceId: session.device_id,
                }),
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || "Unable to stop session.");
            setNotice("Testing session completed and added to your 36-hour cumulative log.");
            await loadSessions();
        } catch (err) {
            setNotice(err instanceof Error ? err.message : "Failed to stop session.");
        } finally {
            setSaving(false);
        }
    }

    async function handleLogManual(e: React.FormEvent) {
        e.preventDefault();
        if (!selectedDeviceId) return;
        setSaving(true);
        setNotice(null);
        try {
            const startedAt = new Date(`${manualDate}T${manualStart}:00`).toISOString();
            const endedAt = new Date(`${manualDate}T${manualEnd}:00`).toISOString();

            const res = await fetch("/api/testing-sessions", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    action: "manual",
                    deviceId: selectedDeviceId,
                    startedAt,
                    endedAt,
                    logIntervalMin: manualInterval,
                    notes: manualNotes,
                }),
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || "Unable to save manual session.");
            setManualNotes("");
            setNotice("Testing session recorded.");
            await loadSessions();
        } catch (err) {
            setNotice(err instanceof Error ? err.message : "Failed to save manual session.");
        } finally {
            setSaving(false);
        }
    }

    async function handleDelete(sessionId: string) {
        setSaving(true);
        try {
            await fetch("/api/testing-sessions", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ action: "delete", sessionId }),
            });
            await loadSessions();
        } finally {
            setSaving(false);
        }
    }

    async function handleExportFullTestingPdf() {
        let telRows: Array<Record<string, unknown>> = [];
        let sleepRows: Array<Record<string, unknown>> = [];

        const nowMs = Date.now();
        const sessionWindows = sessions
            .map((s) => {
                const startMs = Date.parse(s.started_at);
                const parsedEndMs = s.ended_at ? Date.parse(s.ended_at) : nowMs;
                const endMs = Number.isFinite(parsedEndMs) ? parsedEndMs : nowMs;
                return {
                    deviceId: s.device_id,
                    startMs,
                    endMs,
                    intervalMs: Math.max(1, s.log_interval_min || 3) * 60_000,
                };
            })
            .filter((w) => Number.isFinite(w.startMs) && w.endMs >= w.startMs);

        // Only pull telemetry & sleep logs that actually occurred inside recorded endurance sessions.
        // If no 36-hour testing session has been started/logged yet, keep exported logs strictly empty.
        if (sessionWindows.length > 0) {
            const sessionDeviceIds = Array.from(
                new Set(sessionWindows.map((w) => w.deviceId)),
            );
            const minStartIso = new Date(
                Math.min(...sessionWindows.map((w) => w.startMs)),
            ).toISOString();
            const maxEndIso = new Date(
                Math.max(...sessionWindows.map((w) => w.endMs)),
            ).toISOString();

            const matchesSessionWindow = (deviceId: string, iso: string): boolean => {
                const tsMs = Date.parse(iso);
                if (!Number.isFinite(tsMs)) return false;
                return sessionWindows.some(
                    (w) =>
                        w.deviceId === deviceId &&
                        tsMs >= w.startMs &&
                        tsMs <= w.endMs,
                );
            };

            const [schedTelRes, slpRes] = await Promise.all([
                supabase
                    .from("telemetry")
                    .select("*")
                    .in("device_id", sessionDeviceIds)
                    .eq("is_scheduled_log", true)
                    .gte("ts", minStartIso)
                    .lte("ts", maxEndIso)
                    .order("ts", { ascending: false })
                    .limit(1000),
                supabase
                    .from("sleep_logs")
                    .select("*")
                    .in("device_id", sessionDeviceIds)
                    .gte("started_at", minStartIso)
                    .lte("started_at", maxEndIso)
                    .order("started_at", { ascending: false })
                    .limit(200),
            ]);

            if (Array.isArray(schedTelRes.data)) {
                telRows = (schedTelRes.data as Array<Record<string, unknown>>).filter(
                    (row) =>
                        matchesSessionWindow(
                            String(row.device_id ?? ""),
                            String(row.ts ?? ""),
                        ),
                );
            }

            // Fallback for active/short sessions that have not hit a scheduled 3-5 min tick yet:
            // fetch rows inside the session window and downsample by session interval.
            if (telRows.length === 0) {
                const rawTelRes = await supabase
                    .from("telemetry")
                    .select("*")
                    .in("device_id", sessionDeviceIds)
                    .gte("ts", minStartIso)
                    .lte("ts", maxEndIso)
                    .order("ts", { ascending: false })
                    .limit(500);

                if (Array.isArray(rawTelRes.data)) {
                    const lastKeptByDevice = new Map<string, number>();
                    const minGapMs = Math.max(
                        60_000,
                        (summary.dominantIntervalMin || 3) * 60_000,
                    );
                    for (const row of rawTelRes.data as Array<Record<string, unknown>>) {
                        const devId = String(row.device_id ?? "");
                        const tsStr = String(row.ts ?? "");
                        if (!matchesSessionWindow(devId, tsStr)) continue;
                        const tsMs = Date.parse(tsStr);
                        const prevMs = lastKeptByDevice.get(devId);
                        if (prevMs === undefined || prevMs - tsMs >= minGapMs) {
                            telRows.push(row);
                            lastKeptByDevice.set(devId, tsMs);
                        }
                    }
                }
            }

            if (Array.isArray(slpRes.data)) {
                sleepRows = (slpRes.data as Array<Record<string, unknown>>).filter(
                    (row) =>
                        matchesSessionWindow(
                            String(row.device_id ?? ""),
                            String(row.started_at ?? ""),
                        ),
                );
            }
        } else {
            setNotice(
                "No endurance testing sessions recorded yet — exported an empty 36-hour report with 0 logs.",
            );
        }

        const scopedDevices =
            sessionWindows.length > 0
                ? devices.filter((d) =>
                      sessionWindows.some((w) => w.deviceId === d.id),
                  )
                : [];

        downloadSmartGuardPdf(
            {
                title: "SmartGuard — Endurance Testing, Telemetry & Sleep Logs Report",
                subtitle: `Cumulative Runtime: ${summary.totalHours.toFixed(2)} / 36.00 hours | Log Cadence: ${summary.dominantIntervalMin} min | Status: ${summary.compliance.statusLabel}`,
                deviceLabel:
                    scopedDevices.length > 0
                        ? scopedDevices
                              .map((d) => `${d.device_code} (${d.name})`)
                              .join(", ")
                        : "No testing session devices yet",
                timeRangeLabel:
                    sessions.length > 0
                        ? `${sessions.length} session(s)`
                        : "0 sessions (Not Started)",
                generatedAt: new Date().toLocaleString(),
                summaryStats: [
                    { label: "Total Runtime", value: `${summary.totalHours.toFixed(2)} / 36 h` },
                    { label: "Target Progress", value: `${summary.progressPct}%` },
                    { label: "Log Cadence", value: `${summary.dominantIntervalMin} min` },
                    { label: "Status", value: summary.compliance.statusLabel },
                ],
                telemetryRows: telRows.map((row) => {
                    const dev = deviceMap.get(String(row.device_id));
                    return {
                        timestamp: formatDateTime(String(row.ts ?? "")),
                        deviceCode: dev?.device_code ?? "SG",
                        voltage: fmtNum(row.voltage_v, 1, "V"),
                        current: fmtNum(row.current_a, 3, "A"),
                        power: fmtNum(row.power_w, 1, "W"),
                        temp: fmtNum(row.temp_c ?? row.temperature_c, 1, "C"),
                        relay: row.relay_on ? "ON" : "OFF",
                        mode: String(row.operating_mode ?? "AUTO"),
                        safety: String(row.safety_state ?? "NORMAL"),
                    };
                }),
                sleepRows: sleepRows.map((s) => ({
                    startedAt: formatDateTime(String(s.started_at ?? "")),
                    wokeAt: s.woke_at ? formatDateTime(String(s.woke_at)) : "Still asleep",
                    duration:
                        typeof s.duration_s === "number"
                            ? `${Math.floor(s.duration_s / 60)}m ${s.duration_s % 60}s`
                            : "Active",
                    trigger: String(s.trigger_source ?? "WEB"),
                    wakeSource: String(s.wake_source ?? "-"),
                    status: String(s.status ?? "COMPLETED"),
                })),
                testingSessions: sessions.map((s) => {
                    const dev = deviceMap.get(s.device_id);
                    const start = new Date(s.started_at);
                    const end = s.ended_at ? new Date(s.ended_at) : null;
                    return {
                        date: start.toLocaleDateString(),
                        deviceCode: dev?.device_code ?? "SG",
                        startTime: start.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
                        endTime: end
                            ? end.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
                            : "Active",
                        duration:
                            typeof s.duration_minutes === "number"
                                ? `${(s.duration_minutes / 60).toFixed(2)} h`
                                : "Active",
                        interval: `${s.log_interval_min} min`,
                        notes: s.notes || "-",
                    };
                }),
            },
            `smartguard-36h-testing-report-${new Date().toISOString().slice(0, 10)}.pdf`,
        );
    }

    return (
        <div className="space-y-6 pb-10">
            {/* HEADER */}
            <header className="rounded-[16px] border border-[#D9E1DE] bg-white px-5 py-5 sm:px-6 lg:px-7">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-[#ECFDF7] px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.09em] text-[#007A58]">
                            <ClipboardCheck className="size-3.5" />
                            System Diagnostics &amp; Logs
                        </span>
                        <h1 className="mt-2 text-[28px] font-semibold tracking-[-0.035em] text-[#17211D]">
                            Endurance &amp; Runtime Logs
                        </h1>
                        <p className="mt-1 max-w-2xl text-[12px] leading-5 text-[#66736E]">
                            Track multi-session hardware endurance runs (36-hour benchmark at 3–5 minute logging intervals) and export unified telemetry, sleep, and session PDF reports.
                        </p>
                    </div>

                    <div className="flex flex-wrap gap-2">
                        <button
                            type="button"
                            onClick={() => void handleExportFullTestingPdf()}
                            className="inline-flex h-10 items-center gap-2 rounded-[9px] border border-[#A7E4CF] bg-[#ECFDF7] px-4 text-[11px] font-semibold text-[#007A58] transition hover:bg-[#DCFCE7]"
                        >
                            <FileDown className="size-4" />
                            Export PDF Report
                        </button>
                        <button
                            type="button"
                            disabled={loading}
                            onClick={() => void loadSessions()}
                            className="inline-flex h-10 items-center gap-2 rounded-[9px] bg-[#007A58] px-4 text-[11px] font-semibold text-white transition hover:bg-[#00664A] disabled:opacity-50"
                        >
                            <RefreshCw className={`size-4 ${loading ? "animate-spin" : ""}`} />
                            Refresh
                        </button>
                    </div>
                </div>
            </header>

            {/* 36-HOUR ENDURANCE PROGRESS SUMMARY */}
            <section className="rounded-[16px] border border-[#D9E1DE] bg-white p-5 sm:p-6">
                <div className="flex flex-wrap items-end justify-between gap-4">
                    <div>
                        <p className="text-[10px] font-semibold uppercase tracking-[0.09em] text-[#82938C]">
                            Cumulative Endurance Runtime
                        </p>
                        <p className="mt-1 text-[32px] font-semibold tracking-[-0.04em] text-[#17211D]">
                            {summary.totalHours.toFixed(2)}{" "}
                            <span className="text-[15px] font-medium text-[#66736E]">
                                / 36.00 hours ({summary.progressPct}%)
                            </span>
                        </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-3">
                        <div className="rounded-[10px] border border-[#A7E4CF] bg-[#ECFDF7] px-4 py-2.5 text-right">
                            <p className="text-[9px] font-semibold uppercase tracking-[0.08em] text-[#007A58]">
                                Verification Status
                            </p>
                            <p className="text-[20px] font-semibold text-[#00664A]">
                                {summary.compliance.statusLabel}
                            </p>
                            <p className="text-[10px] text-[#007A58]">
                                {summary.compliance.tierLabel}
                            </p>
                        </div>
                    </div>
                </div>

                <div className="mt-4 h-3 w-full overflow-hidden rounded-full bg-[#EDF1EF]">
                    <div
                        className="h-full rounded-full bg-[#007A58] transition-all duration-500"
                        style={{ width: `${Math.min(100, summary.progressPct)}%` }}
                    />
                </div>

                <div className="mt-2 flex flex-wrap justify-between text-[11px] text-[#66736E]">
                    <span>
                        Remaining to 36h benchmark:{" "}
                        <strong>{Math.max(0, 36 - summary.totalHours).toFixed(2)} hours</strong>
                    </span>
                    <span>
                        Active log cadence: <strong>Every {summary.dominantIntervalMin} minutes</strong>
                    </span>
                </div>
            </section>

            {notice ? (
                <div className="rounded-[10px] border border-[#A7E4CF] bg-[#ECFDF7] px-4 py-3 text-[12px] text-[#00664A]">
                    {notice}
                </div>
            ) : null}

            {/* LIVE SESSION CONTROL + MANUAL SESSION LOGGER */}
            <section className="grid gap-5 lg:grid-cols-2">
                {/* Live Session */}
                <div className="rounded-[16px] border border-[#D9E1DE] bg-white p-5 sm:p-6">
                    <h2 className="text-[15px] font-semibold text-[#17211D]">
                        Live Testing Session Timer
                    </h2>
                    <p className="mt-1 text-[11px] text-[#82938C]">
                        Start when you power on SmartGuard for a test run and stop when you finish the session.
                    </p>

                    <div className="mt-4 space-y-3">
                        <div>
                            <label className="mb-1 block text-[10px] font-semibold uppercase text-[#82938C]">
                                Target Device
                            </label>
                            <select
                                value={selectedDeviceId}
                                onChange={(e) => setSelectedDeviceId(e.target.value)}
                                className="h-10 w-full rounded-[8px] border border-[#D9E1DE] bg-[#F9FBFA] px-3 text-[12px] font-medium text-[#17211D]"
                            >
                                {devices.map((d) => (
                                    <option key={d.id} value={d.id}>
                                        {d.device_code} — {d.name} (
                                        {isDeviceRecentlyOnline(d) ? "Online" : "Offline"})
                                    </option>
                                ))}
                            </select>
                            {selectedDeviceId &&
                            !isDeviceRecentlyOnline(deviceMap.get(selectedDeviceId)) ? (
                                <p className="mt-1.5 text-[11px] font-medium text-[#B45309]">
                                    This device is currently offline. Select your active online SmartGuard hardware (e.g. SG-458357) to log live sensor readings.
                                </p>
                            ) : null}
                        </div>

                        <div className="grid grid-cols-2 gap-3">
                            <div>
                                <label className="mb-1 block text-[10px] font-semibold uppercase text-[#82938C]">
                                    Log Interval
                                </label>
                                <select
                                    value={liveInterval}
                                    onChange={(e) => setLiveInterval(Number(e.target.value))}
                                    className="h-10 w-full rounded-[8px] border border-[#D9E1DE] bg-[#F9FBFA] px-3 text-[12px] font-medium text-[#17211D]"
                                >
                                    <option value={3}>3 minutes (Recommended)</option>
                                    <option value={4}>4 minutes</option>
                                    <option value={5}>5 minutes</option>
                                </select>
                            </div>
                            <div>
                                <label className="mb-1 block text-[10px] font-semibold uppercase text-[#82938C]">
                                    Session Notes
                                </label>
                                <input
                                    type="text"
                                    value={liveNotes}
                                    onChange={(e) => setLiveNotes(e.target.value)}
                                    placeholder="e.g. Electric fan load test"
                                    className="h-10 w-full rounded-[8px] border border-[#D9E1DE] bg-[#F9FBFA] px-3 text-[12px]"
                                />
                            </div>
                        </div>

                        {activeSession ? (
                            <div className="rounded-[12px] border border-[#A7E4CF] bg-[#ECFDF7] p-4">
                                <div className="flex items-center justify-between gap-3">
                                    <div>
                                        <p className="flex items-center gap-1.5 text-[12px] font-semibold text-[#00664A]">
                                            <Clock3 className="size-4" />
                                            Session In Progress
                                        </p>
                                        <p className="mt-0.5 text-[11px] text-[#007A58]">
                                            Started: {formatDateTime(activeSession.started_at)}
                                        </p>
                                    </div>
                                    <button
                                        type="button"
                                        disabled={saving}
                                        onClick={() => void handleStopLive(activeSession)}
                                        className="inline-flex h-9 items-center gap-1.5 rounded-[8px] bg-[#9D3030] px-4 text-[11px] font-semibold text-white hover:bg-[#842626] disabled:opacity-50"
                                    >
                                        <Square className="size-3.5" />
                                        Stop Session
                                    </button>
                                </div>
                            </div>
                        ) : (
                            <button
                                type="button"
                                disabled={saving || !selectedDeviceId}
                                onClick={() => void handleStartLive()}
                                className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-[9px] bg-[#007A58] px-4 text-[12px] font-semibold text-white hover:bg-[#00664A] disabled:opacity-50"
                            >
                                <Play className="size-4" />
                                Start Live Testing Session
                            </button>
                        )}
                    </div>
                </div>

                {/* Manual Session Log */}
                <form
                    onSubmit={(e) => void handleLogManual(e)}
                    className="rounded-[16px] border border-[#D9E1DE] bg-white p-5 sm:p-6"
                >
                    <h2 className="text-[15px] font-semibold text-[#17211D]">
                        Record Completed Testing Session
                    </h2>
                    <p className="mt-1 text-[11px] text-[#82938C]">
                        Log date, start time, and end time of a completed hardware run for audit records and PDF exports.
                    </p>

                    <div className="mt-4 grid gap-3 sm:grid-cols-3">
                        <div>
                            <label className="mb-1 block text-[10px] font-semibold uppercase text-[#82938C]">
                                Date
                            </label>
                            <input
                                type="date"
                                required
                                value={manualDate}
                                onChange={(e) => setManualDate(e.target.value)}
                                className="h-10 w-full rounded-[8px] border border-[#D9E1DE] bg-[#F9FBFA] px-2.5 text-[12px]"
                            />
                        </div>
                        <div>
                            <label className="mb-1 block text-[10px] font-semibold uppercase text-[#82938C]">
                                Start Time
                            </label>
                            <input
                                type="time"
                                required
                                value={manualStart}
                                onChange={(e) => setManualStart(e.target.value)}
                                className="h-10 w-full rounded-[8px] border border-[#D9E1DE] bg-[#F9FBFA] px-2.5 text-[12px]"
                            />
                        </div>
                        <div>
                            <label className="mb-1 block text-[10px] font-semibold uppercase text-[#82938C]">
                                End Time
                            </label>
                            <input
                                type="time"
                                required
                                value={manualEnd}
                                onChange={(e) => setManualEnd(e.target.value)}
                                className="h-10 w-full rounded-[8px] border border-[#D9E1DE] bg-[#F9FBFA] px-2.5 text-[12px]"
                            />
                        </div>
                    </div>

                    <div className="mt-3 grid gap-3 sm:grid-cols-2">
                        <div>
                            <label className="mb-1 block text-[10px] font-semibold uppercase text-[#82938C]">
                                Log Interval
                            </label>
                            <select
                                value={manualInterval}
                                onChange={(e) => setManualInterval(Number(e.target.value))}
                                className="h-10 w-full rounded-[8px] border border-[#D9E1DE] bg-[#F9FBFA] px-3 text-[12px]"
                            >
                                <option value={3}>3 minutes</option>
                                <option value={4}>4 minutes</option>
                                <option value={5}>5 minutes</option>
                            </select>
                        </div>
                        <div>
                            <label className="mb-1 block text-[10px] font-semibold uppercase text-[#82938C]">
                                Notes / Load Tested
                            </label>
                            <input
                                type="text"
                                value={manualNotes}
                                onChange={(e) => setManualNotes(e.target.value)}
                                placeholder="e.g. Rice cooker + sleep cycle check"
                                className="h-10 w-full rounded-[8px] border border-[#D9E1DE] bg-[#F9FBFA] px-3 text-[12px]"
                            />
                        </div>
                    </div>

                    <button
                        type="submit"
                        disabled={saving || !selectedDeviceId}
                        className="mt-4 inline-flex h-10 w-full items-center justify-center gap-2 rounded-[9px] border border-[#D9E1DE] bg-[#F9FBFA] px-4 text-[12px] font-semibold text-[#17211D] hover:bg-[#ECFDF7] hover:border-[#007A58] hover:text-[#007A58] disabled:opacity-50"
                    >
                        <Plus className="size-4" />
                        Add Testing Session
                    </button>
                </form>
            </section>

            {/* RECORDED SESSIONS TABLE */}
            <section className="overflow-hidden rounded-[16px] border border-[#D9E1DE] bg-white">
                <div className="border-b border-[#E6ECE9] px-5 py-4 sm:px-6">
                    <h2 className="text-[15px] font-semibold text-[#17211D]">
                        Recorded Testing Sessions ({sessions.length})
                    </h2>
                </div>
                <div className="overflow-x-auto">
                    <table className="min-w-[780px] w-full text-left">
                        <thead className="bg-[#F7F9F8] text-[10px] font-semibold uppercase tracking-[0.07em] text-[#82938C]">
                            <tr>
                                <th className="px-5 py-3">Date</th>
                                <th className="px-4 py-3">Device</th>
                                <th className="px-4 py-3">Start Time</th>
                                <th className="px-4 py-3">End Time</th>
                                <th className="px-4 py-3">Duration</th>
                                <th className="px-4 py-3">Log Interval</th>
                                <th className="px-4 py-3">Notes</th>
                                <th className="px-4 py-3 text-right">Action</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-[#EDF1EF] text-[12px] text-[#33413C]">
                            {sessions.length === 0 ? (
                                <tr>
                                    <td colSpan={8} className="px-5 py-10 text-center text-[#82938C]">
                                        No testing sessions recorded yet. Start a live session or add a completed test session above.
                                    </td>
                                </tr>
                            ) : (
                                sessions.map((s) => {
                                    const dev = deviceMap.get(s.device_id);
                                    const start = new Date(s.started_at);
                                    const end = s.ended_at ? new Date(s.ended_at) : null;
                                    return (
                                        <tr key={s.id} className="hover:bg-[#F9FBFA]">
                                            <td className="px-5 py-3 font-mono text-[11px]">
                                                {start.toLocaleDateString()}
                                            </td>
                                            <td className="px-4 py-3 font-semibold">
                                                {dev?.device_code ?? "SG"}
                                            </td>
                                            <td className="px-4 py-3 font-mono text-[11px]">
                                                {start.toLocaleTimeString([], {
                                                    hour: "2-digit",
                                                    minute: "2-digit",
                                                })}
                                            </td>
                                            <td className="px-4 py-3 font-mono text-[11px]">
                                                {end
                                                    ? end.toLocaleTimeString([], {
                                                          hour: "2-digit",
                                                          minute: "2-digit",
                                                      })
                                                    : "Active..."}
                                            </td>
                                            <td className="px-4 py-3 font-semibold">
                                                {typeof s.duration_minutes === "number"
                                                    ? `${(s.duration_minutes / 60).toFixed(2)} hrs (${s.duration_minutes}m)`
                                                    : "In progress"}
                                            </td>
                                            <td className="px-4 py-3">{s.log_interval_min} mins</td>
                                            <td className="px-4 py-3 text-[11px] text-[#66736E]">
                                                {s.notes || "—"}
                                            </td>
                                            <td className="px-4 py-3 text-right">
                                                <button
                                                    type="button"
                                                    onClick={() => void handleDelete(s.id)}
                                                    className="inline-flex size-8 items-center justify-center rounded-[7px] text-[#82938C] hover:bg-[#FFF1F1] hover:text-[#A12A2A]"
                                                    title="Remove session"
                                                >
                                                    <Trash2 className="size-4" />
                                                </button>
                                            </td>
                                        </tr>
                                    );
                                })
                            )}
                        </tbody>
                    </table>
                </div>
            </section>
        </div>
    );
}

function fmtNum(v: unknown, decimals: number, unit: string): string {
    if (typeof v === "number" && Number.isFinite(v)) return `${v.toFixed(decimals)} ${unit}`;
    if (typeof v === "string" && v.trim() !== "") {
        const n = Number(v);
        if (Number.isFinite(n)) return `${n.toFixed(decimals)} ${unit}`;
    }
    return "-";
}

function formatDateTime(iso: string): string {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    return d.toLocaleString();
}

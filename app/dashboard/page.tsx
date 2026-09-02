import { redirect } from "next/navigation";

import {
  Activity,
  BellRing,
  Gauge,
  PlugZap,
  Power,
  ShieldCheck,
  Thermometer,
  Wifi,
} from "lucide-react";

import { createClient } from "@/lib/supabase/server";
import { LogoutButton } from "@/components/auth/logout-button";
import { SmartGuardLogo } from "@/components/smartguard-logo";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  // ------------------------------------------------------------
  // Devices assigned to authenticated user
  // ------------------------------------------------------------

  const { data: devices } = await supabase
    .from("devices")
    .select(`
      id,
      device_code,
      name,
      location,
      remote_on_allowed,
      relay_on,
      safety_state,
      trip_reason,
      last_seen
    `)
    .order("created_at", {
      ascending: true,
    });

  const primaryDevice = devices?.[0] ?? null;

  // ------------------------------------------------------------
  // Latest telemetry
  // ------------------------------------------------------------

  let latestTelemetry = null;

  if (primaryDevice) {
    const { data } = await supabase
      .from("telemetry")
      .select(`
        voltage_v,
        current_a,
        temp_c,
        power_w,
        energy_wh,
        relay_on,
        safety_state,
        uptime_s,
        ts
      `)
      .eq("device_id", primaryDevice.id)
      .order("ts", {
        ascending: false,
      })
      .limit(1)
      .maybeSingle();

    latestTelemetry = data;
  }

  // ------------------------------------------------------------
  // Active critical/warning alerts
  // ------------------------------------------------------------

  const { data: alerts } = await supabase
    .from("alerts")
    .select("id")
    .is("acknowledged_at", null)
    .in("severity", [
      "WARNING",
      "CRITICAL",
    ]);

  const deviceCount = devices?.length ?? 0;

  const onlineDevices =
    devices?.filter((device) => {
      if (!device.last_seen) return false;

      return (
        Date.now() -
        new Date(device.last_seen).getTime() <
        30_000
      );
    }).length ?? 0;

  const activeAlerts = alerts?.length ?? 0;

  const safetyState =
    latestTelemetry?.safety_state ??
    primaryDevice?.safety_state ??
    "OFFLINE";

  return (
    <main className="min-h-screen bg-slate-50">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-6 py-4">
          <SmartGuardLogo />

          <div className="flex items-center gap-4">
            <div className="hidden text-right sm:block">
              <p className="text-xs text-slate-400">
                Signed in as
              </p>

              <p className="text-sm font-semibold text-slate-700">
                {user.email}
              </p>
            </div>

            <LogoutButton />
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-7xl px-6 py-8">
        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
          <div>
            <p className="text-sm font-bold text-emerald-600">
              System Overview
            </p>

            <h1 className="mt-1 text-3xl font-bold tracking-tight text-slate-950">
              SmartGuard Dashboard
            </h1>

            <p className="mt-2 text-sm text-slate-500">
              Live monitoring and electrical safety control.
            </p>
          </div>

          <SystemStatus online={onlineDevices > 0} />
        </div>

        <section className="mt-8 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatusCard
            label="Devices"
            value={String(deviceCount)}
            helper="Assigned devices"
            icon={<PlugZap className="h-5 w-5" />}
          />

          <StatusCard
            label="Online"
            value={String(onlineDevices)}
            helper={
              onlineDevices > 0
                ? "Device connected"
                : "No recent telemetry"
            }
            icon={<Wifi className="h-5 w-5" />}
          />

          <StatusCard
            label="Live Power"
            value={
              latestTelemetry?.power_w != null
                ? `${Number(
                  latestTelemetry.power_w
                ).toFixed(1)} W`
                : "-- W"
            }
            helper="Latest telemetry"
            icon={<Power className="h-5 w-5" />}
          />

          <StatusCard
            label="Active Alerts"
            value={String(activeAlerts)}
            helper={
              activeAlerts === 0
                ? "No active faults"
                : "Requires attention"
            }
            icon={<BellRing className="h-5 w-5" />}
          />
        </section>

        <section className="mt-6 grid gap-6 xl:grid-cols-[1.4fr_0.6fr]">
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="flex items-center justify-between gap-4">
              <div>
                <h2 className="font-bold text-slate-950">
                  Live Electrical Status
                </h2>

                <p className="mt-1 text-sm text-slate-500">
                  {primaryDevice
                    ? `${primaryDevice.device_code} · ${primaryDevice.name}`
                    : "No SmartGuard device assigned"}
                </p>
              </div>

              <SafetyBadge state={safetyState} />
            </div>

            <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Measurement
                icon={<Gauge className="h-5 w-5" />}
                label="Voltage"
                value={
                  latestTelemetry?.voltage_v != null
                    ? `${Number(
                      latestTelemetry.voltage_v
                    ).toFixed(1)} V`
                    : "-- V"
                }
              />

              <Measurement
                icon={<Activity className="h-5 w-5" />}
                label="Current"
                value={
                  latestTelemetry?.current_a != null
                    ? `${Number(
                      latestTelemetry.current_a
                    ).toFixed(2)} A`
                    : "-- A"
                }
              />

              <Measurement
                icon={<Power className="h-5 w-5" />}
                label="Power"
                value={
                  latestTelemetry?.power_w != null
                    ? `${Number(
                      latestTelemetry.power_w
                    ).toFixed(1)} W`
                    : "-- W"
                }
              />

              <Measurement
                icon={<Thermometer className="h-5 w-5" />}
                label="Temperature"
                value={
                  latestTelemetry?.temp_c != null
                    ? `${Number(
                      latestTelemetry.temp_c
                    ).toFixed(1)} °C`
                    : "-- °C"
                }
              />
            </div>

            <div className="mt-6 flex h-72 items-center justify-center rounded-2xl border border-dashed border-slate-200 bg-slate-50">
              <div className="text-center">
                <Activity className="mx-auto h-8 w-8 text-slate-300" />

                <p className="mt-3 text-sm font-semibold text-slate-600">
                  Historical telemetry graph
                </p>

                <p className="mt-1 text-xs text-slate-400">
                  Realtime charts are our next step.
                </p>
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <h2 className="font-bold text-slate-950">
              Safety Status
            </h2>

            <p className="mt-1 text-sm text-slate-500">
              Current local protection state
            </p>

            <div className="flex min-h-72 items-center justify-center">
              <SafetyState state={safetyState} />
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}

function SystemStatus({
  online,
}: {
  online: boolean;
}) {
  return (
    <div
      className={`inline-flex self-start items-center gap-2 rounded-full border px-3 py-2 text-xs font-bold ${online
          ? "border-emerald-200 bg-emerald-50 text-emerald-700"
          : "border-slate-200 bg-slate-100 text-slate-500"
        }`}
    >
      <span className="relative flex h-2 w-2">
        {online && (
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-500 opacity-50" />
        )}

        <span
          className={`relative inline-flex h-2 w-2 rounded-full ${online
              ? "bg-emerald-500"
              : "bg-slate-400"
            }`}
        />
      </span>

      {online
        ? "System online"
        : "Device offline"}
    </div>
  );
}

function SafetyBadge({
  state,
}: {
  state: string;
}) {
  const styles: Record<string, string> = {
    NORMAL:
      "bg-emerald-50 text-emerald-700",

    WARNING:
      "bg-amber-50 text-amber-700",

    TRIPPED:
      "bg-red-50 text-red-700",

    OFFLINE:
      "bg-slate-100 text-slate-600",
  };

  return (
    <span
      className={`rounded-full px-3 py-1 text-xs font-bold ${styles[state] ?? styles.OFFLINE
        }`}
    >
      {state}
    </span>
  );
}

function SafetyState({
  state,
}: {
  state: string;
}) {
  if (state === "TRIPPED") {
    return (
      <div className="text-center">
        <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-red-50">
          <ShieldCheck className="h-10 w-10 text-red-600" />
        </div>

        <p className="mt-5 text-xl font-bold text-red-700">
          Tripped
        </p>

        <p className="mt-2 max-w-xs text-sm leading-6 text-slate-500">
          SmartGuard forced the outlet OFF because
          a critical condition was detected.
        </p>
      </div>
    );
  }

  if (state === "WARNING") {
    return (
      <div className="text-center">
        <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-amber-50">
          <ShieldCheck className="h-10 w-10 text-amber-600" />
        </div>

        <p className="mt-5 text-xl font-bold text-amber-700">
          Warning
        </p>

        <p className="mt-2 max-w-xs text-sm leading-6 text-slate-500">
          One or more readings are approaching a
          configured safety limit.
        </p>
      </div>
    );
  }

  if (state === "OFFLINE") {
    return (
      <div className="text-center">
        <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-slate-100">
          <Wifi className="h-10 w-10 text-slate-400" />
        </div>

        <p className="mt-5 text-xl font-bold text-slate-700">
          Offline
        </p>

        <p className="mt-2 max-w-xs text-sm leading-6 text-slate-500">
          Remote status cannot currently be verified.
          Local SmartGuard protection may still be active.
        </p>
      </div>
    );
  }

  return (
    <div className="text-center">
      <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-emerald-50">
        <ShieldCheck className="h-10 w-10 text-emerald-600" />
      </div>

      <p className="mt-5 text-xl font-bold text-slate-950">
        Normal
      </p>

      <p className="mt-2 max-w-xs text-sm leading-6 text-slate-500">
        Electrical conditions are currently within the
        configured safety limits.
      </p>
    </div>
  );
}

function StatusCard({
  label,
  value,
  helper,
  icon,
}: {
  label: string;
  value: string;
  helper: string;
  icon: React.ReactNode;
}) {
  return (
    <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition duration-200 hover:-translate-y-1 hover:shadow-md">
      <div className="flex items-start justify-between">
        <div>
          <p className="text-sm font-semibold text-slate-500">
            {label}
          </p>

          <p className="mt-3 text-3xl font-bold tracking-tight text-slate-950">
            {value}
          </p>

          <p className="mt-2 text-xs text-slate-400">
            {helper}
          </p>
        </div>

        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
          {icon}
        </div>
      </div>
    </article>
  );
}

function Measurement({
  icon,
  label,
  value,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
}) {
  return (
    <div className="rounded-xl border border-slate-100 bg-slate-50 p-4">
      <div className="text-emerald-600">
        {icon}
      </div>

      <p className="mt-4 text-xs font-semibold text-slate-400">
        {label}
      </p>

      <p className="mt-1 text-xl font-bold text-slate-950">
        {value}
      </p>
    </div>
  );
}
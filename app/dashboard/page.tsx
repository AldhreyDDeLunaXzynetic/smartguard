import { redirect } from "next/navigation";

import { createClient } from "@/lib/supabase/server";

import { LogoutButton } from "@/components/auth/logout-button";
import { SmartGuardLogo } from "@/components/smartguard-logo";
import { LiveDashboard } from "@/components/dashboard/live-dashboard";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const {
    data: devices,
    error: devicesError,
  } = await supabase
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

  if (devicesError) {
    console.error(
      "Device query failed:",
      devicesError
    );
  }

  const device = devices?.[0] ?? null;

  if (!device) {
    return (
      <main className="min-h-screen bg-slate-50">
        <Header email={user.email} />

        <div className="mx-auto max-w-7xl px-6 py-8">
          <h1 className="text-3xl font-bold text-slate-950">
            SmartGuard Dashboard
          </h1>

          <div className="mt-8 rounded-2xl border border-slate-200 bg-white p-10 text-center shadow-sm">
            <p className="font-semibold text-slate-700">
              No SmartGuard device is assigned to this account.
            </p>
          </div>
        </div>
      </main>
    );
  }

  const {
    data: telemetry,
    error: telemetryError,
  } = await supabase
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
    .eq("device_id", device.id)
    .order("ts", {
      ascending: false,
    })
    .limit(60);

  if (telemetryError) {
    console.error(
      "Telemetry query failed:",
      telemetryError
    );
  }

  const {
    count: activeAlertCount,
  } = await supabase
    .from("alerts")
    .select("id", {
      count: "exact",
      head: true,
    })
    .eq("device_id", device.id)
    .is("acknowledged_at", null)
    .in("severity", [
      "WARNING",
      "CRITICAL",
    ]);

  return (
    <main className="min-h-screen bg-slate-50">
      <Header email={user.email} />

      <div className="mx-auto max-w-7xl px-6 py-8">
        <LiveDashboard
          device={device}
          initialTelemetry={telemetry ?? []}
          initialActiveAlerts={activeAlertCount ?? 0}
        />
      </div>
    </main>
  );
}

function Header({
  email,
}: {
  email?: string;
}) {
  return (
    <header className="border-b border-slate-200 bg-white">
      <div className="mx-auto flex max-w-7xl items-center justify-between px-6 py-4">
        <SmartGuardLogo />

        <div className="flex items-center gap-4">
          <div className="hidden text-right sm:block">
            <p className="text-xs text-slate-400">
              Signed in as
            </p>

            <p className="text-sm font-semibold text-slate-700">
              {email}
            </p>
          </div>

          <LogoutButton />
        </div>
      </div>
    </header>
  );
}
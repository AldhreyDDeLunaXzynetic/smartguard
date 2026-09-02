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

          <div className="inline-flex self-start items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-700">
            <span className="relative flex h-2 w-2">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-500 opacity-50" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
            </span>

            System online
          </div>
        </div>

        <section className="mt-8 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatusCard
            label="Devices"
            value="1"
            helper="Registered"
            icon={<PlugZap className="h-5 w-5" />}
          />

          <StatusCard
            label="Online"
            value="1"
            helper="Device connected"
            icon={<Wifi className="h-5 w-5" />}
          />

          <StatusCard
            label="Live Power"
            value="-- W"
            helper="Waiting for telemetry"
            icon={<Power className="h-5 w-5" />}
          />

          <StatusCard
            label="Active Alerts"
            value="0"
            helper="No active faults"
            icon={<BellRing className="h-5 w-5" />}
          />
        </section>

        <section className="mt-6 grid gap-6 xl:grid-cols-[1.4fr_0.6fr]">
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-bold text-slate-950">
                  Live Electrical Status
                </h2>

                <p className="mt-1 text-sm text-slate-500">
                  SmartGuard SG-001
                </p>
              </div>

              <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-700">
                NORMAL
              </span>
            </div>

            <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Measurement
                icon={<Gauge className="h-5 w-5" />}
                label="Voltage"
                value="-- V"
              />

              <Measurement
                icon={<Activity className="h-5 w-5" />}
                label="Current"
                value="-- A"
              />

              <Measurement
                icon={<Power className="h-5 w-5" />}
                label="Power"
                value="-- W"
              />

              <Measurement
                icon={<Thermometer className="h-5 w-5" />}
                label="Temperature"
                value="-- °C"
              />
            </div>

            <div className="mt-6 flex h-72 items-center justify-center rounded-2xl border border-dashed border-slate-200 bg-slate-50">
              <div className="text-center">
                <Activity className="mx-auto h-8 w-8 text-slate-300" />

                <p className="mt-3 text-sm font-semibold text-slate-600">
                  Live telemetry graph
                </p>

                <p className="mt-1 text-xs text-slate-400">
                  We will connect this to Supabase next.
                </p>
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="flex h-full flex-col">
              <div>
                <h2 className="font-bold text-slate-950">
                  Safety Status
                </h2>

                <p className="mt-1 text-sm text-slate-500">
                  Current protection state
                </p>
              </div>

              <div className="flex flex-1 items-center justify-center py-12">
                <div className="text-center">
                  <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-emerald-50">
                    <ShieldCheck className="h-10 w-10 text-emerald-600" />
                  </div>

                  <p className="mt-5 text-xl font-bold text-slate-950">
                    Normal
                  </p>

                  <p className="mt-2 text-sm leading-6 text-slate-500">
                    No active electrical fault is currently
                    reported.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>
      </div>
    </main>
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
      <div className="text-emerald-600">{icon}</div>

      <p className="mt-4 text-xs font-semibold text-slate-400">
        {label}
      </p>

      <p className="mt-1 text-xl font-bold text-slate-950">
        {value}
      </p>
    </div>
  );
}
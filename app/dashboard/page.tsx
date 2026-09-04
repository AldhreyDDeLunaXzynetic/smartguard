import { redirect } from "next/navigation";

import {
  AlertTriangle,
  CheckCircle2,
  Cpu,
  Link2Off,
  ShieldCheck,
} from "lucide-react";

import { createClient } from "@/lib/supabase/server";

import { LogoutButton } from "@/components/auth/logout-button";
import { SmartGuardLogo } from "@/components/smartguard-logo";
import { LiveDashboard } from "@/components/dashboard/live-dashboard";

export const dynamic = "force-dynamic";

type SupabaseErrorLike = {
  message?: string;
  code?: string;
  details?: string;
  hint?: string;
};

function logDatabaseWarning(
  label: string,
  error: SupabaseErrorLike | null,
) {
  if (!error) {
    return;
  }

  /*
   * Use console.warn instead of console.error.
   *
   * Next.js development mode can display console.error()
   * as a large development overlay even when the page
   * itself can recover safely.
   */
  console.warn(label, {
    message: error.message ?? "Unknown database error",
    code: error.code ?? null,
    details: error.details ?? null,
    hint: error.hint ?? null,
  });
}

export default async function DashboardPage() {
  const supabase = await createClient();

  /* =========================================================
     1. AUTHENTICATION
     ========================================================= */

  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    redirect("/login");
  }

  /* =========================================================
     2. LOAD SMARTGUARD PROFILE
     ========================================================= */

  const {
    data: profile,
    error: profileError,
  } = await supabase
    .from("profiles")
    .select(`
      id,
      full_name,
      role
    `)
    .eq("id", user.id)
    .maybeSingle();

  logDatabaseWarning(
    "Profile query failed:",
    profileError,
  );

  /*
   * A verified SmartGuard user should normally
   * have a profile.
   *
   * If something is wrong with the trigger or RLS,
   * show a controlled state instead of crashing.
   */
  if (profileError) {
    return (
      <DashboardShell
        email={user.email}
        fullName={undefined}
      >
        <DatabaseState
          title="Unable to load your SmartGuard profile"
          description="SmartGuard could not read your account profile. Your login is valid, but the application profile is currently unavailable."
        />
      </DashboardShell>
    );
  }

  if (!profile) {
    return (
      <DashboardShell
        email={user.email}
        fullName={undefined}
      >
        <DatabaseState
          title="SmartGuard profile not ready"
          description="Your account is authenticated, but its SmartGuard profile has not been created yet."
        />
      </DashboardShell>
    );
  }

  /* =========================================================
     3. CHECK DEVICE ASSIGNMENT
     =========================================================
     
     IMPORTANT:
     
     We do NOT query every row from public.devices anymore.
     
     First determine whether this exact user has a row in:
     
       public.user_devices
     
     This is the proper relationship:
     
       auth.users.id
            ↓
       profiles.id
            ↓
       user_devices.user_id
            ↓
       user_devices.device_id
            ↓
       devices.id
     
     A new user with no assignment is completely valid.
     ========================================================= */

  const {
    data: assignments,
    error: assignmentError,
  } = await supabase
    .from("user_devices")
    .select("device_id")
    .eq("user_id", user.id)
    .limit(1);

  logDatabaseWarning(
    "Device assignment query failed:",
    assignmentError,
  );

  if (assignmentError) {
    return (
      <DashboardShell
        email={user.email}
        fullName={profile.full_name ?? undefined}
      >
        <DatabaseState
          title="Unable to check device assignment"
          description="Your account loaded successfully, but SmartGuard could not read its device assignment."
        />
      </DashboardShell>
    );
  }

  const assignedDeviceId =
    assignments?.[0]?.device_id ?? null;

  /* =========================================================
     4. VALID NO-DEVICE STATE
     ========================================================= */

  if (!assignedDeviceId) {
    return (
      <DashboardShell
        email={user.email}
        fullName={profile.full_name ?? undefined}
      >
        <NoDeviceState
          fullName={profile.full_name ?? undefined}
        />
      </DashboardShell>
    );
  }

  /* =========================================================
     5. LOAD THE SPECIFIC ASSIGNED DEVICE
     ========================================================= */

  const {
    data: device,
    error: deviceError,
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
    .eq("id", assignedDeviceId)
    .maybeSingle();

  logDatabaseWarning(
    "Assigned device query failed:",
    deviceError,
  );

  if (deviceError) {
    return (
      <DashboardShell
        email={user.email}
        fullName={profile.full_name ?? undefined}
      >
        <DatabaseState
          title="Unable to load assigned device"
          description="A SmartGuard device is assigned to this account, but its device record could not be loaded."
        />
      </DashboardShell>
    );
  }

  /*
   * An assignment exists but the actual device row
   * cannot be seen/found.
   *
   * This is different from simply having no device.
   */
  if (!device) {
    return (
      <DashboardShell
        email={user.email}
        fullName={profile.full_name ?? undefined}
      >
        <BrokenAssignmentState />
      </DashboardShell>
    );
  }

  /* =========================================================
     6. INITIAL TELEMETRY
     ========================================================= */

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

  logDatabaseWarning(
    "Telemetry query failed:",
    telemetryError,
  );

  /* =========================================================
     7. INITIAL ACTIVE ALERT COUNT
     ========================================================= */

  const {
    count: activeAlertCount,
    error: alertsError,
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

  logDatabaseWarning(
    "Alert count query failed:",
    alertsError,
  );

  /* =========================================================
     8. LIVE DASHBOARD
     ========================================================= */

  return (
    <DashboardShell
      email={user.email}
      fullName={profile.full_name ?? undefined}
    >
      <LiveDashboard
        device={device}
        initialTelemetry={
          telemetryError
            ? []
            : telemetry ?? []
        }
        initialActiveAlerts={
          alertsError
            ? 0
            : activeAlertCount ?? 0
        }
      />
    </DashboardShell>
  );
}

/* ===========================================================
   DASHBOARD SHELL
   =========================================================== */

function DashboardShell({
  email,
  fullName,
  children,
}: {
  email?: string;
  fullName?: string;
  children: React.ReactNode;
}) {
  return (
    <main className="min-h-screen bg-[#F7F9F8]">
      <Header
        email={email}
        fullName={fullName}
      />

      <div className="mx-auto max-w-7xl px-5 py-8 sm:px-6 lg:px-8">
        {children}
      </div>
    </main>
  );
}

/* ===========================================================
   HEADER
   =========================================================== */

function Header({
  email,
  fullName,
}: {
  email?: string;
  fullName?: string;
}) {
  return (
    <header className="border-b border-[#D9E1DE] bg-white">
      <div className="mx-auto flex max-w-7xl items-center justify-between px-5 py-4 sm:px-6 lg:px-8">

        <SmartGuardLogo />

        <div className="flex items-center gap-4">

          <div className="hidden text-right sm:block">
            {fullName ? (
              <p className="text-[13px] font-semibold text-[#17211D]">
                {fullName}
              </p>
            ) : (
              <p className="text-[12px] font-medium text-[#66736E]">
                SmartGuard account
              </p>
            )}

            <p className="mt-0.5 text-[11px] text-[#82938C]">
              {email}
            </p>
          </div>

          <LogoutButton />

        </div>
      </div>
    </header>
  );
}

/* ===========================================================
   NO DEVICE
   =========================================================== */

function NoDeviceState({
  fullName,
}: {
  fullName?: string;
}) {
  return (
    <section>
      <div className="mb-8">
        <p className="text-[12px] font-semibold uppercase tracking-[0.12em] text-[#007A58]">
          SmartGuard Dashboard
        </p>

        <h1 className="mt-2 text-[30px] font-semibold tracking-[-0.04em] text-[#17211D]">
          {fullName
            ? `Welcome, ${fullName}`
            : "Welcome to SmartGuard"}
        </h1>

        <p className="mt-2 max-w-2xl text-[14px] leading-6 text-[#66736E]">
          Your account is ready. Connect a SmartGuard device to
          begin monitoring electrical conditions and device activity.
        </p>
      </div>

      <div className="overflow-hidden rounded-[14px] border border-[#D9E1DE] bg-white">

        <div className="flex flex-col items-center px-6 py-14 text-center sm:px-10">

          <div className="flex size-14 items-center justify-center rounded-[12px] border border-[#A7F3D5] bg-[#ECFDF7] text-[#007A58]">
            <Link2Off
              className="size-6"
              strokeWidth={1.8}
            />
          </div>

          <h2 className="mt-5 text-[20px] font-semibold tracking-[-0.02em] text-[#17211D]">
            No SmartGuard device connected yet
          </h2>

          <p className="mt-2 max-w-[520px] text-[14px] leading-6 text-[#66736E]">
            This account does not currently have a SmartGuard device
            assigned. Once a device is paired or assigned, its live
            telemetry, protection state and alerts will appear here.
          </p>

          <div className="mt-8 grid w-full max-w-[620px] gap-3 text-left sm:grid-cols-3">

            <StatusItem
              icon={
                <CheckCircle2 className="size-[17px]" />
              }
              title="Account"
              value="Ready"
            />

            <StatusItem
              icon={
                <ShieldCheck className="size-[17px]" />
              }
              title="Protection"
              value="Device required"
            />

            <StatusItem
              icon={
                <Cpu className="size-[17px]" />
              }
              title="Hardware"
              value="Not assigned"
            />

          </div>

        </div>

        <div className="border-t border-[#E2E8E5] bg-[#FAFBFA] px-6 py-4 text-center">
          <p className="text-[11px] leading-5 text-[#82938C]">
            Device pairing and assignment will be available from your
            SmartGuard device management area.
          </p>
        </div>

      </div>
    </section>
  );
}

function StatusItem({
  icon,
  title,
  value,
}: {
  icon: React.ReactNode;
  title: string;
  value: string;
}) {
  return (
    <div className="rounded-[10px] border border-[#E2E8E5] bg-[#F7F9F8] px-4 py-3.5">

      <div className="flex items-center gap-2 text-[#007A58]">
        {icon}

        <span className="text-[11px] font-semibold text-[#33413C]">
          {title}
        </span>
      </div>

      <p className="mt-2 text-[12px] text-[#66736E]">
        {value}
      </p>

    </div>
  );
}

/* ===========================================================
   DATABASE ERROR STATE
   =========================================================== */

function DatabaseState({
  title,
  description,
}: {
  title: string;
  description: string;
}) {
  return (
    <section>
      <div className="rounded-[14px] border border-[#F1D5A5] bg-white p-8 sm:p-10">

        <div className="flex size-11 items-center justify-center rounded-[10px] bg-[#FFF7E8] text-[#B26A00]">
          <AlertTriangle
            className="size-5"
            strokeWidth={1.8}
          />
        </div>

        <h1 className="mt-5 text-[22px] font-semibold tracking-[-0.03em] text-[#17211D]">
          {title}
        </h1>

        <p className="mt-2 max-w-2xl text-[14px] leading-6 text-[#66736E]">
          {description}
        </p>

        <p className="mt-5 text-[12px] leading-5 text-[#82938C]">
          Your SmartGuard account remains signed in. This is an
          application data-access issue rather than an authentication
          failure.
        </p>

      </div>
    </section>
  );
}

/* ===========================================================
   BROKEN DEVICE ASSIGNMENT
   =========================================================== */

function BrokenAssignmentState() {
  return (
    <section>
      <div className="rounded-[14px] border border-[#F1D5A5] bg-white p-8 sm:p-10">

        <div className="flex size-11 items-center justify-center rounded-[10px] bg-[#FFF7E8] text-[#B26A00]">
          <AlertTriangle
            className="size-5"
            strokeWidth={1.8}
          />
        </div>

        <h1 className="mt-5 text-[22px] font-semibold tracking-[-0.03em] text-[#17211D]">
          Device assignment needs attention
        </h1>

        <p className="mt-2 max-w-2xl text-[14px] leading-6 text-[#66736E]">
          A device assignment exists for this account, but the
          corresponding SmartGuard device could not be loaded.
        </p>

        <p className="mt-5 text-[12px] leading-5 text-[#82938C]">
          This usually indicates a missing device record or a database
          access-policy issue.
        </p>

      </div>
    </section>
  );
}
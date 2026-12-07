import Link from "next/link";
import { redirect } from "next/navigation";

import LiveDashboard, {
  type SmartGuardDevice,
  type TelemetryRow,
} from "@/components/dashboard/live-dashboard";

import { createClient, getServerUser } from "@/lib/supabase/server";

export default async function DashboardPage() {
  const supabase =
    await createClient();

  /*
   * =========================================================
   * 1. AUTHENTICATION
   * =========================================================
   */

  const {
    user,
    error: userError,
  } = await getServerUser(supabase);

  if (
    userError ||
    !user
  ) {
    redirect("/login");
  }

  /*
   * =========================================================
   * 2. LOAD ALL DEVICE ASSIGNMENTS & DEVICES (JOINED)
   * =========================================================
   */

  let {
    data: assignmentData,
    error: assignmentError,
  } =
    await supabase
      .from("user_devices")
      .select(
        `
        access_role,
        devices (
          id,
          device_code,
          name,
          location,
          remote_on_allowed,
          rated_current,
          relay_on,
          operating_mode,
          is_sleeping,
          sleep_state_changed_at,
          led_state,
          led_brightness,
          buzzer_on,
          sensors_powered,
          log_interval_s,
          safety_state,
          trip_reason,
          last_seen,
          firmware_version,
          created_at,
          updated_at
        )
        `,
      )
      .eq(
        "user_id",
        user.id,
      );

  if (
    assignmentError &&
    (assignmentError.code === "42703" ||
      String(assignmentError.message).includes("column"))
  ) {
    const legacyRes = await supabase
      .from("user_devices")
      .select(
        `
        access_role,
        devices (
          id,
          device_code,
          name,
          location,
          remote_on_allowed,
          rated_current,
          relay_on,
          safety_state,
          trip_reason,
          last_seen,
          firmware_version,
          created_at,
          updated_at
        )
        `,
      )
      .eq("user_id", user.id);

    assignmentData = legacyRes.data as typeof assignmentData;
    assignmentError = legacyRes.error;
  }

  if (assignmentError) {
    console.warn(
      "SmartGuard dashboard device assignment query:",
      assignmentError,
    );

    return (
      <DashboardMessage
        title="Unable to load your devices"
        description="SmartGuard could not read the devices assigned to your account."
      />
    );
  }

  type JoinedAssignment = {
    access_role: string;
    devices: SmartGuardDevice | SmartGuardDevice[] | null;
  };

  const rawAssignments = (assignmentData ?? []) as unknown as JoinedAssignment[];
  const devices: SmartGuardDevice[] = [];
  const accessRoles: Record<string, string> = {};

  for (const item of rawAssignments) {
    const dev = Array.isArray(item.devices) ? item.devices[0] : item.devices;
    if (dev && dev.id) {
      devices.push(dev);
      accessRoles[dev.id] = item.access_role ?? "viewer";
    }
  }

  // Sort oldest to newest
  devices.sort((a, b) => {
    const timeA = a.created_at ? new Date(a.created_at).getTime() : 0;
    const timeB = b.created_at ? new Date(b.created_at).getTime() : 0;
    return timeA - timeB;
  });

  /*
   * =========================================================
   * 3. NO-DEVICE STATE
   * =========================================================
   */

  if (devices.length === 0) {
    return (
      <NoDeviceDashboard
        email={
          user.email ??
          ""
        }
        fullName={
          getUserName(
            user.user_metadata,
          )
        }
      />
    );
  }

  const deviceIds = devices.map((d) => d.id);
  const initialDevice = devices[0];

  /*
   * =========================================================
   * 4. PARALLEL FETCH: TELEMETRY & ACTIVE ALERT COUNT
   * =========================================================
   */

  const [telemetryResult, alertsResult] = await Promise.all([
    supabase
      .from("telemetry")
      .select("*")
      .eq(
        "device_id",
        initialDevice.id,
      )
      .order(
        "ts",
        {
          ascending:
            false,
        },
      )
      .limit(60),

    supabase
      .from("alerts")
      .select(
        "id",
        {
          count:
            "exact",
          head: true,
        },
      )
      .in(
        "device_id",
        deviceIds,
      )
      .is(
        "acknowledged_at",
        null,
      )
      .in(
        "severity",
        [
          "WARNING",
          "CRITICAL",
        ],
      ),
  ]);

  const {
    data: telemetryData,
    error: telemetryError,
  } = telemetryResult;

  if (telemetryError) {
    console.warn(
      "SmartGuard dashboard telemetry query:",
      telemetryError,
    );
  }

  const {
    count: activeAlertCount,
    error: alertsError,
  } = alertsResult;

  if (alertsError) {
    console.warn(
      "SmartGuard dashboard alert count query:",
      alertsError,
    );
  }

  /*
   * Database returns newest first.
   * Reverse it so charts run oldest -> newest.
   */
  const initialTelemetry =
    (
      (
        telemetryData ??
        []
      ) as unknown as TelemetryRow[]
    ).reverse();

  /*
   * =========================================================
   * 9. LIVE DASHBOARD
   * =========================================================
   */

  return (
    <LiveDashboard
      initialDevices={
        devices
      }
      initialAccessRoles={
        accessRoles
      }
      initialSelectedDeviceId={
        initialDevice.id
      }
      initialTelemetry={
        initialTelemetry
      }
      initialActiveAlerts={
        alertsError
          ? 0
          : activeAlertCount ??
          0
      }
      accountEmail={
        user.email ??
        ""
      }
      accountName={
        getUserName(
          user.user_metadata,
        )
      }
    />
  );
}

/*
 * ============================================================
 * HELPERS
 * ============================================================
 */

function getUserName(
  metadata:
    | Record<
      string,
      unknown
    >
    | undefined,
) {
  if (!metadata) {
    return "";
  }

  const fullName =
    metadata.full_name;

  if (
    typeof fullName ===
    "string"
  ) {
    return fullName;
  }

  const name =
    metadata.name;

  if (
    typeof name ===
    "string"
  ) {
    return name;
  }

  return "";
}

/*
 * ============================================================
 * NO DEVICE
 * ============================================================
 */

function NoDeviceDashboard({
  email,
  fullName,
}: {
  email: string;
  fullName: string;
}) {
  return (
    <div className="space-y-6">

      <header>
        <p className="text-[13px] font-medium text-[#007A58]">
          SmartGuard
        </p>

        <h1 className="mt-1 text-2xl font-semibold text-[#17211D]">
          {fullName
            ? `Welcome, ${fullName}`
            : "Dashboard"}
        </h1>

        <p className="mt-2 text-sm text-[#66736E]">
          {email}
        </p>
      </header>

      <section className="rounded-xl border border-[#D9E1DE] bg-white p-6">

        <h2 className="text-lg font-semibold text-[#17211D]">
          No SmartGuard device paired yet
        </h2>

        <p className="mt-2 max-w-2xl text-sm leading-6 text-[#66736E]">
          Your account is ready, but no SmartGuard device is currently assigned to it.
        </p>

        <Link
          href="/devices"
          className="mt-5 inline-flex h-10 items-center justify-center rounded-lg bg-[#007A58] px-4 text-sm font-semibold text-white hover:bg-[#00664A]"
        >
          Pair a SmartGuard device
        </Link>

      </section>

    </div>
  );
}

/*
 * ============================================================
 * ERROR / DATABASE STATE
 * ============================================================
 */

function DashboardMessage({
  title,
  description,
}: {
  title: string;
  description: string;
}) {
  return (
    <div className="space-y-5">

      <h1 className="text-2xl font-semibold text-[#17211D]">
        Dashboard
      </h1>

      <div className="rounded-xl border border-[#D9E1DE] bg-white p-6">

        <h2 className="font-semibold text-[#17211D]">
          {title}
        </h2>

        <p className="mt-2 text-sm leading-6 text-[#66736E]">
          {
            description
          }
        </p>

      </div>

    </div>
  );
}
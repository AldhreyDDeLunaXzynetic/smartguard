import Link from "next/link";
import { redirect } from "next/navigation";

import LiveDashboard, {
  type SmartGuardDevice,
  type TelemetryRow,
} from "@/components/dashboard/live-dashboard";

import { createClient } from "@/lib/supabase/server";

export default async function DashboardPage() {
  const supabase =
    await createClient();

  /*
   * =========================================================
   * 1. AUTHENTICATION
   * =========================================================
   */

  const {
    data: { user },
    error: userError,
  } =
    await supabase.auth.getUser();

  if (
    userError ||
    !user
  ) {
    redirect("/login");
  }

  /*
   * =========================================================
   * 2. LOAD ALL DEVICE ASSIGNMENTS
   *
   * IMPORTANT:
   * Do NOT use .limit(1).
   *
   * A user may now have:
   *
   * SG-001
   * SG-002
   * SG-003
   * ...
   *
   * =========================================================
   */

  const {
    data: assignments,
    error: assignmentError,
  } =
    await supabase
      .from("user_devices")
      .select(
        `
                device_id,
                access_role
                `,
      )
      .eq(
        "user_id",
        user.id,
      );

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

  /*
   * =========================================================
   * 3. NO-DEVICE STATE
   * =========================================================
   */

  if (
    !assignments ||
    assignments.length === 0
  ) {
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

  /*
   * =========================================================
   * 4. DEVICE IDS
   * =========================================================
   */

  const deviceIds =
    assignments
      .map(
        (
          assignment,
        ) =>
          assignment.device_id,
      )
      .filter(
        (
          deviceId,
        ): deviceId is string =>
          typeof deviceId ===
          "string" &&
          deviceId.length > 0,
      );

  if (
    deviceIds.length === 0
  ) {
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

  /*
   * =========================================================
   * 5. LOAD ALL ASSIGNED DEVICES
   *
   * RLS remains responsible for ensuring the current
   * authenticated user can only see authorized devices.
   * =========================================================
   */

  const {
    data: deviceData,
    error: devicesError,
  } =
    await supabase
      .from("devices")
      .select(
        `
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
                `,
      )
      .in(
        "id",
        deviceIds,
      )
      .order(
        "created_at",
        {
          ascending:
            true,
        },
      );

  if (devicesError) {
    console.warn(
      "SmartGuard dashboard devices query:",
      devicesError,
    );

    return (
      <DashboardMessage
        title="Unable to load assigned devices"
        description="Your account has SmartGuard device assignments, but the device records could not be loaded."
      />
    );
  }

  const devices =
    (
      deviceData ??
      []
    ) as unknown as SmartGuardDevice[];

  if (
    devices.length === 0
  ) {
    return (
      <DashboardMessage
        title="Assigned devices unavailable"
        description="SmartGuard found device assignments for this account, but no corresponding device records were available."
      />
    );
  }

  /*
   * =========================================================
   * 6. INITIAL SELECTED DEVICE
   *
   * For now the first assigned device becomes the initial
   * selected device.
   *
   * The browser dashboard provides a selector when the user
   * has more than one device.
   * =========================================================
   */

  const initialDevice =
    devices[0];

  /*
   * =========================================================
   * 7. LOAD INITIAL TELEMETRY
   *
   * Only telemetry for the currently selected device is
   * required initially.
   *
   * The browser loads another device's telemetry when the
   * user switches devices.
   * =========================================================
   */

  const {
    data: telemetryData,
    error: telemetryError,
  } =
    await supabase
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
      .limit(60);

  if (telemetryError) {
    console.warn(
      "SmartGuard dashboard telemetry query:",
      telemetryError,
    );
  }

  /*
   * Database returns newest first.
   *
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
   * 8. ACTIVE ALERT COUNT
   *
   * IMPORTANT:
   * This counts alerts across ALL devices assigned to the
   * current user.
   * =========================================================
   */

  const {
    count: activeAlertCount,
    error: alertsError,
  } =
    await supabase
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
      );

  if (alertsError) {
    console.warn(
      "SmartGuard dashboard alert count query:",
      alertsError,
    );
  }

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
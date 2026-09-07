import { redirect } from "next/navigation";

import LiveMonitoringClient, {
    type MonitoringDevice,
    type MonitoringTelemetry,
} from "@/components/monitoring/live-monitoring-client";

import { createClient } from "@/lib/supabase/server";

export default async function MonitoringPage() {
    const supabase =
        await createClient();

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
        return (
            <MonitoringError />
        );
    }

    const deviceIds =
        (assignments ?? [])
            .map(
                (item) =>
                    item.device_id,
            )
            .filter(
                (
                    id,
                ): id is string =>
                    typeof id ===
                    "string",
            );

    if (
        deviceIds.length ===
        0
    ) {
        return (
            <LiveMonitoringClient
                initialDevices={[]}
                initialTelemetry={[]}
            />
        );
    }

    const {
        data: devices,
        error: deviceError,
    } =
        await supabase
            .from("devices")
            .select(
                `
                id,
                device_code,
                name,
                location,
                relay_on,
                safety_state,
                trip_reason,
                last_seen,
                remote_on_allowed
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

    if (deviceError) {
        return (
            <MonitoringError />
        );
    }

    const firstDeviceId =
        devices?.[0]?.id ??
        null;

    let telemetry:
        MonitoringTelemetry[] =
        [];

    if (firstDeviceId) {
        const {
            data,
        } =
            await supabase
                .from(
                    "telemetry",
                )
                .select("*")
                .eq(
                    "device_id",
                    firstDeviceId,
                )
                .order(
                    "ts",
                    {
                        ascending:
                            false,
                    },
                )
                .limit(60);

        telemetry =
            (data ??
                []) as MonitoringTelemetry[];
    }

    return (
        <LiveMonitoringClient
            initialDevices={
                (devices ??
                    []) as MonitoringDevice[]
            }
            initialTelemetry={
                telemetry
            }
        />
    );
}

function MonitoringError() {
    return (
        <div className="rounded-[14px] border border-[#D9E1DE] bg-white p-6">
            <h1 className="text-lg font-semibold text-[#17211D]">
                Live Monitoring
            </h1>

            <p className="mt-2 text-sm text-[#66736E]">
                SmartGuard could not load monitoring data.
            </p>
        </div>
    );
}
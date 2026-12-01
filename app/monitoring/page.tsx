import { redirect } from "next/navigation";

import LiveMonitoringClient, {
    type MonitoringDevice,
    type MonitoringTelemetry,
} from "@/components/monitoring/live-monitoring-client";

import { createClient, getServerUser } from "@/lib/supabase/server";

export default async function MonitoringPage() {
    const supabase =
        await createClient();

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
                    relay_on,
                    operating_mode,
                    mode_changed_at,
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
                    remote_on_allowed,
                    created_at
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
                    relay_on,
                    safety_state,
                    trip_reason,
                    last_seen,
                    remote_on_allowed,
                    created_at
                )
                `,
            )
            .eq("user_id", user.id);

        assignmentData = legacyRes.data as typeof assignmentData;
        assignmentError = legacyRes.error;
    }

    if (assignmentError) {
        return (
            <MonitoringError />
        );
    }

    type JoinedAssignment = {
        access_role: string;
        devices: MonitoringDevice | MonitoringDevice[] | null;
    };

    const rawAssignments = (assignmentData ?? []) as unknown as JoinedAssignment[];
    const devices: MonitoringDevice[] = [];

    for (const item of rawAssignments) {
        const dev = Array.isArray(item.devices) ? item.devices[0] : item.devices;
        if (dev && dev.id) {
            devices.push(dev);
        }
    }

    if (devices.length === 0) {
        return (
            <LiveMonitoringClient
                initialDevices={[]}
                initialTelemetry={[]}
                initialScheduledTelemetry={[]}
            />
        );
    }

    devices.sort((a, b) => {
        const timeA = a.created_at ? new Date(a.created_at).getTime() : 0;
        const timeB = b.created_at ? new Date(b.created_at).getTime() : 0;
        return timeA - timeB;
    });

    const firstDeviceId = devices[0].id;

    let telemetry:
        MonitoringTelemetry[] =
        [];
    let scheduledTelemetry:
        MonitoringTelemetry[] =
        [];

    if (firstDeviceId) {
        const [recentRes, scheduledRes] = await Promise.all([
            supabase
                .from("telemetry")
                .select("*")
                .eq("device_id", firstDeviceId)
                .order("ts", { ascending: false })
                .limit(60),
            supabase
                .from("telemetry")
                .select("*")
                .eq("device_id", firstDeviceId)
                .or("is_scheduled_log.eq.true,operating_mode.eq.SLEEP")
                .order("ts", { ascending: false })
                .limit(25),
        ]);

        telemetry =
            (recentRes.data ??
                []) as MonitoringTelemetry[];

        if (
            scheduledRes.error &&
            (scheduledRes.error.code === "42703" ||
                String(scheduledRes.error.message).includes("column"))
        ) {
            scheduledTelemetry = [];
        } else {
            scheduledTelemetry =
                (scheduledRes.data ??
                    []) as MonitoringTelemetry[];
        }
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
            initialScheduledTelemetry={
                scheduledTelemetry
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
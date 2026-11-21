import { redirect } from "next/navigation";

import AlertsClient, {
    type AlertDevice,
    type AlertRow,
} from "@/components/alerts/alerts-client";

import { createClient } from "@/lib/supabase/server";

export default async function AlertsPage() {
    const supabase =
        await createClient();

    /*
     * =========================================================
     * AUTH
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
     * USER DEVICE ASSIGNMENTS & DEVICES (JOINED IN ONE QUERY)
     * =========================================================
     */

    const {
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
                    name
                )
                `,
            )
            .eq(
                "user_id",
                user.id,
            );

    if (assignmentError) {
        return (
            <AlertsError
                title="Unable to load device access"
                description="SmartGuard could not determine which devices belong to this account."
            />
        );
    }

    type JoinedAssignment = {
        access_role: string;
        devices: AlertDevice | AlertDevice[] | null;
    };

    const assignments = (assignmentData ?? []) as unknown as JoinedAssignment[];
    const devices: AlertDevice[] = [];
    const accessRoles: Record<string, string> = {};

    for (const item of assignments) {
        const dev = Array.isArray(item.devices) ? item.devices[0] : item.devices;
        if (dev && dev.id) {
            devices.push(dev);
            accessRoles[dev.id] = item.access_role ?? "viewer";
        }
    }

    /*
     * =========================================================
     * EMPTY ACCOUNT
     * =========================================================
     */

    if (devices.length === 0) {
        return (
            <AlertsClient
                initialAlerts={[]}
                devices={[]}
                accessRoles={{}}
            />
        );
    }

    const deviceIds = devices.map((d) => d.id);

    /*
     * =========================================================
     * ALERTS
     * =========================================================
     */

    const {
        data: alertData,
        error: alertsError,
    } =
        await supabase
            .from("alerts")
            .select("*")
            .in(
                "device_id",
                deviceIds,
            )
            .order(
                "created_at",
                {
                    ascending: false,
                },
            )
            .limit(100);

    if (alertsError) {
        console.warn(
            "SmartGuard alerts query:",
            alertsError,
        );
    }

    /*
     * =========================================================
     * CLIENT
     * =========================================================
     */

    return (
        <AlertsClient
            initialAlerts={
                alertsError
                    ? []
                    : (
                        alertData ??
                        []
                    ) as AlertRow[]
            }
            devices={
                devices
            }
            accessRoles={
                accessRoles
            }
        />
    );
}

function AlertsError({
    title,
    description,
}: {
    title: string;
    description: string;
}) {
    return (
        <div className="space-y-6">

            <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-[#007A58]">
                    SmartGuard
                </p>

                <h1 className="mt-1 text-2xl font-semibold text-[#17211D]">
                    Alerts
                </h1>
            </div>

            <div className="rounded-[14px] border border-[#D9E1DE] bg-white p-6">

                <h2 className="text-[15px] font-semibold text-[#17211D]">
                    {
                        title
                    }
                </h2>

                <p className="mt-2 text-[13px] leading-6 text-[#66736E]">
                    {
                        description
                    }
                </p>

            </div>

        </div>
    );
}
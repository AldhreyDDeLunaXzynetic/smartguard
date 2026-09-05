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
     * USER DEVICE ASSIGNMENTS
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
        return (
            <AlertsError
                title="Unable to load device access"
                description="SmartGuard could not determine which devices belong to this account."
            />
        );
    }

    const deviceIds =
        (
            assignments ??
            []
        )
            .map(
                (
                    assignment,
                ) =>
                    assignment.device_id,
            )
            .filter(
                (
                    id,
                ): id is string =>
                    typeof id ===
                    "string" &&
                    id.length > 0,
            );

    /*
     * =========================================================
     * EMPTY ACCOUNT
     * =========================================================
     */

    if (
        deviceIds.length ===
        0
    ) {
        return (
            <AlertsClient
                initialAlerts={[]}
                devices={[]}
                accessRoles={{}}
            />
        );
    }

    /*
     * =========================================================
     * DEVICES
     * =========================================================
     */

    const {
        data: deviceData,
        error: deviceError,
    } =
        await supabase
            .from("devices")
            .select(
                `
                id,
                device_code,
                name
                `,
            )
            .in(
                "id",
                deviceIds,
            );

    if (deviceError) {
        return (
            <AlertsError
                title="Unable to load SmartGuard devices"
                description="Your assignments were found, but SmartGuard could not load the corresponding devices."
            />
        );
    }

    const devices =
        (
            deviceData ??
            []
        ) as AlertDevice[];

    /*
     * =========================================================
     * ALERTS
     *
     * select("*") is intentional here because we haven't
     * restricted the UI to one exact message-column name.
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
            .limit(200);

    if (alertsError) {
        console.warn(
            "SmartGuard alerts query:",
            alertsError,
        );
    }

    /*
     * =========================================================
     * ACCESS ROLE MAP
     * =========================================================
     */

    const accessRoles:
        Record<
            string,
            string
        > =
        {};

    for (
        const assignment of
        assignments ?? []
    ) {
        if (
            assignment.device_id
        ) {
            accessRoles[
                assignment.device_id
            ] =
                assignment.access_role ??
                "viewer";
        }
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
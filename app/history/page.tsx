import { redirect } from "next/navigation";

import HistoryClient, {
    type HistoryDevice,
} from "@/components/history/history-client";

import { createClient } from "@/lib/supabase/server";

export default async function HistoryPage() {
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
     * DEVICE ASSIGNMENTS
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
            <HistoryError
                title="Unable to load device access"
                description="SmartGuard could not determine which devices are assigned to this account."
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
     * NO DEVICES
     * =========================================================
     */

    if (
        deviceIds.length ===
        0
    ) {
        return (
            <HistoryClient
                devices={[]}
            />
        );
    }

    /*
     * =========================================================
     * LOAD DEVICES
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
                name,
                location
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
            <HistoryError
                title="Unable to load devices"
                description="Your SmartGuard assignments exist, but the corresponding devices could not be loaded."
            />
        );
    }

    return (
        <HistoryClient
            devices={
                (
                    deviceData ??
                    []
                ) as HistoryDevice[]
            }
        />
    );
}

function HistoryError({
    title,
    description,
}: {
    title:
    string;

    description:
    string;
}) {
    return (
        <div className="space-y-6">

            <header>

                <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-[#007A58]">
                    SmartGuard
                </p>

                <h1 className="mt-1 text-2xl font-semibold text-[#17211D]">
                    History
                </h1>

            </header>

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
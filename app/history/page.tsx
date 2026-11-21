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
     * DEVICE ASSIGNMENTS & DEVICES (JOINED IN ONE QUERY)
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
                    name,
                    location,
                    created_at
                )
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

    type JoinedAssignment = {
        access_role: string;
        devices: HistoryDevice | HistoryDevice[] | null;
    };

    const rawAssignments = (assignmentData ?? []) as unknown as JoinedAssignment[];
    const devices: HistoryDevice[] = [];

    for (const item of rawAssignments) {
        const dev = Array.isArray(item.devices) ? item.devices[0] : item.devices;
        if (dev && dev.id) {
            devices.push(dev);
        }
    }

    return (
        <HistoryClient
            devices={devices}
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
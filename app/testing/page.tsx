import { redirect } from "next/navigation";

import TestingClient, {
    type TestingDevice,
} from "@/components/testing/testing-client";
import { createClient, getServerUser } from "@/lib/supabase/server";

export default async function TestingPage() {
    const supabase = await createClient();
    const {
        user,
        error: userError,
    } = await getServerUser(supabase);

    if (userError || !user) {
        redirect("/login");
    }

    const { data: assignmentData } = await supabase
        .from("user_devices")
        .select(
            `
            access_role,
            devices (
                id,
                device_code,
                name,
                location,
                last_seen,
                safety_state
            )
            `,
        )
        .eq("user_id", user.id);

    type JoinedAssignment = {
        access_role: string;
        devices: TestingDevice | TestingDevice[] | null;
    };

    const rawAssignments = (assignmentData ?? []) as unknown as JoinedAssignment[];
    const devices: TestingDevice[] = [];
    for (const item of rawAssignments) {
        const dev = Array.isArray(item.devices) ? item.devices[0] : item.devices;
        if (dev && dev.id) {
            devices.push(dev);
        }
    }

    // Prioritize the most recently active/online hardware device so live sessions default to it
    devices.sort((a, b) => {
        const aMs = a.last_seen ? Date.parse(a.last_seen) : 0;
        const bMs = b.last_seen ? Date.parse(b.last_seen) : 0;
        const safeA = Number.isFinite(aMs) ? aMs : 0;
        const safeB = Number.isFinite(bMs) ? bMs : 0;
        if (safeB !== safeA) return safeB - safeA;
        return a.device_code.localeCompare(b.device_code);
    });

    return <TestingClient devices={devices} />;
}

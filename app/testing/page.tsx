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
                location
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

    return <TestingClient devices={devices} />;
}

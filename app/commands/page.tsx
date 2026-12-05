import { redirect } from "next/navigation";

import CommandsClient, {
    type CommandDevice,
    type CommandRow,
} from "@/components/commands/commands-client";

import { createClient, getServerUser } from "@/lib/supabase/server";

export default async function CommandsPage() {
    const supabase =
        await createClient();

    /*
     * =========================================================
     * AUTH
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
     * DEVICE ACCESS & DEVICES (JOINED IN ONE QUERY)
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
                    relay_on,
                    safety_state,
                    trip_reason,
                    operating_mode,
                    is_sleeping,
                    buzzer_on,
                    led_state,
                    led_brightness,
                    log_interval_s,
                    last_seen,
                    firmware_version,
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
                    remote_on_allowed,
                    relay_on,
                    safety_state,
                    trip_reason,
                    last_seen,
                    firmware_version,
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
            <CommandsError
                title="Unable to load device access"
                description="SmartGuard could not determine which devices are assigned to this account."
            />
        );
    }

    type JoinedAssignment = {
        access_role: string;
        devices: CommandDevice | CommandDevice[] | null;
    };

    const rawAssignments = (assignmentData ?? []) as unknown as JoinedAssignment[];
    const devices: CommandDevice[] = [];
    const accessRoles: Record<string, string> = {};

    for (const item of rawAssignments) {
        const dev = Array.isArray(item.devices) ? item.devices[0] : item.devices;
        if (dev && dev.id) {
            devices.push(dev);
            accessRoles[dev.id] = item.access_role ?? "viewer";
        }
    }

    if (devices.length === 0) {
        return (
            <CommandsClient
                initialDevices={[]}
                initialCommands={[]}
                accessRoles={{}}
            />
        );
    }

    const deviceIds = devices.map((d) => d.id);

    /*
     * =========================================================
     * COMMAND HISTORY
     * =========================================================
     */

    const {
        data: commandData,
        error: commandError,
    } =
        await supabase
            .from("commands")
            .select("*")
            .in(
                "device_id",
                deviceIds,
            )
            .order(
                "created_at",
                {
                    ascending:
                        false,
                },
            )
            .limit(100);

    if (commandError) {
        console.warn(
            "SmartGuard commands query:",
            commandError,
        );
    }

    return (
        <CommandsClient
            initialDevices={devices}
            initialCommands={
                commandError
                    ? []
                    : (
                        commandData ??
                        []
                    ) as CommandRow[]
            }
            accessRoles={
                accessRoles
            }
        />
    );
}

function CommandsError({
    title,
    description,
}: {
    title: string;
    description: string;
}) {
    return (
        <div className="space-y-6">

            <header>
                <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-[#007A58]">
                    SmartGuard
                </p>

                <h1 className="mt-1 text-2xl font-semibold text-[#17211D]">
                    Commands
                </h1>
            </header>

            <div className="rounded-[14px] border border-[#D9E1DE] bg-white p-6">

                <h2 className="text-[15px] font-semibold text-[#17211D]">
                    {title}
                </h2>

                <p className="mt-2 text-[13px] leading-6 text-[#66736E]">
                    {description}
                </p>

            </div>

        </div>
    );
}
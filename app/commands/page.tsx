import { redirect } from "next/navigation";

import CommandsClient, {
    type CommandDevice,
    type CommandRow,
} from "@/components/commands/commands-client";

import { createClient } from "@/lib/supabase/server";

export default async function CommandsPage() {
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
     * DEVICE ACCESS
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
            <CommandsError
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

    if (
        deviceIds.length ===
        0
    ) {
        return (
            <CommandsClient
                initialDevices={[]}
                initialCommands={[]}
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
                name,
                location,
                remote_on_allowed,
                relay_on,
                safety_state,
                trip_reason,
                last_seen,
                firmware_version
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
            <CommandsError
                title="Unable to load devices"
                description="Your SmartGuard assignments were found, but the corresponding devices could not be loaded."
            />
        );
    }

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

    /*
     * =========================================================
     * ROLE MAP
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

    return (
        <CommandsClient
            initialDevices={
                (
                    deviceData ??
                    []
                ) as CommandDevice[]
            }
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
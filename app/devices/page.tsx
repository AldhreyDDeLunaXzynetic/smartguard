import {
    redirect,
} from "next/navigation";

import PairDeviceForm from "@/components/devices/pair-device-form";
import { createClient } from "@/lib/supabase/server";

export default async function DevicesPage() {
    const supabase =
        await createClient();

    const {
        data: { user },
    } =
        await supabase.auth.getUser();

    if (!user) {
        redirect("/login");
    }

    const {
        data: assignments,
        error: assignmentError,
    } =
        await supabase
            .from("user_devices")
            .select(
                "device_id, access_role",
            )
            .eq(
                "user_id",
                user.id,
            );

    if (assignmentError) {
        console.error(
            "Unable to load SmartGuard device assignments:",
            assignmentError,
        );
    }

    const deviceIds =
        (
            assignments ||
            []
        ).map(
            (
                assignment,
            ) =>
                assignment.device_id,
        );

    let devices: Array<{
        id: string;
        device_code: string;
        name: string;
        location: string | null;
        safety_state: string;
        relay_on: boolean;
        last_seen: string | null;
    }> = [];

    if (
        deviceIds.length > 0
    ) {
        const {
            data,
            error,
        } =
            await supabase
                .from("devices")
                .select(
                    `
                    id,
                    device_code,
                    name,
                    location,
                    safety_state,
                    relay_on,
                    last_seen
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

        if (error) {
            console.error(
                "Unable to load SmartGuard devices:",
                error,
            );
        }

        devices =
            data || [];
    }

    const roleByDevice =
        new Map(
            (
                assignments ||
                []
            ).map(
                (
                    assignment,
                ) => [
                        assignment.device_id,
                        assignment.access_role,
                    ],
            ),
        );

    return (
        <div>

            <div>
                <h1 className="text-2xl font-semibold text-[#17211D]">
                    Devices
                </h1>

                <p className="mt-2 text-sm text-[#66736E]">
                    Pair and manage
                    SmartGuard devices
                    assigned to your
                    account.
                </p>
            </div>

            <div className="mt-6 grid gap-6 xl:grid-cols-[360px_minmax(0,1fr)]">

                <PairDeviceForm />

                <section>

                    <div className="mb-3 flex items-center justify-between">

                        <h2 className="text-[15px] font-semibold text-[#17211D]">
                            My devices
                        </h2>

                        <span className="text-[12px] text-[#66736E]">
                            {
                                devices.length
                            }{" "}
                            device
                            {devices.length ===
                                1
                                ? ""
                                : "s"}
                        </span>

                    </div>

                    {devices.length ===
                        0 ? (
                        <div className="rounded-xl border border-dashed border-[#D9E1DE] bg-white p-8 text-center">

                            <p className="text-[14px] font-semibold text-[#17211D]">
                                No SmartGuard
                                devices yet
                            </p>

                            <p className="mt-2 text-[12px] leading-5 text-[#66736E]">
                                Pair your first
                                SmartGuard using
                                the Device ID and
                                pairing code.
                            </p>

                        </div>
                    ) : (
                        <div className="space-y-3">

                            {devices.map(
                                (
                                    device,
                                ) => {
                                    const role =
                                        roleByDevice.get(
                                            device.id,
                                        ) ||
                                        "viewer";

                                    return (
                                        <div
                                            key={
                                                device.id
                                            }
                                            className="rounded-xl border border-[#D9E1DE] bg-white p-5"
                                        >

                                            <div className="flex flex-wrap items-start justify-between gap-4">

                                                <div>
                                                    <p className="text-[15px] font-semibold text-[#17211D]">
                                                        {
                                                            device.name
                                                        }
                                                    </p>

                                                    <p className="mt-1 font-mono text-[12px] text-[#66736E]">
                                                        {
                                                            device.device_code
                                                        }
                                                    </p>
                                                </div>

                                                <span className="rounded-full bg-[#F2F5F4] px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.08em] text-[#66736E]">
                                                    {
                                                        role
                                                    }
                                                </span>

                                            </div>

                                            <div className="mt-4 grid gap-3 text-[12px] sm:grid-cols-2 lg:grid-cols-4">

                                                <div>
                                                    <p className="text-[#82938C]">
                                                        Safety state
                                                    </p>

                                                    <p className="mt-1 font-medium text-[#33413C]">
                                                        {
                                                            device.safety_state
                                                        }
                                                    </p>
                                                </div>

                                                <div>
                                                    <p className="text-[#82938C]">
                                                        Relay
                                                    </p>

                                                    <p className="mt-1 font-medium text-[#33413C]">
                                                        {device.relay_on
                                                            ? "ON"
                                                            : "OFF"}
                                                    </p>
                                                </div>

                                                <div>
                                                    <p className="text-[#82938C]">
                                                        Location
                                                    </p>

                                                    <p className="mt-1 font-medium text-[#33413C]">
                                                        {device.location ||
                                                            "Not set"}
                                                    </p>
                                                </div>

                                                <div>
                                                    <p className="text-[#82938C]">
                                                        Last seen
                                                    </p>

                                                    <p className="mt-1 font-medium text-[#33413C]">
                                                        {device.last_seen
                                                            ? new Date(
                                                                device.last_seen,
                                                            ).toLocaleString()
                                                            : "Never"}
                                                    </p>
                                                </div>

                                            </div>

                                        </div>
                                    );
                                },
                            )}

                        </div>
                    )}

                </section>

            </div>

        </div>
    );
}
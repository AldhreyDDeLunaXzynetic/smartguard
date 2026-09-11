import {
    redirect,
} from "next/navigation";

import {
    createClient as createAdminClient,
} from "@supabase/supabase-js";

import PairDeviceForm from "@/components/devices/pair-device-form";

import DeviceManagementClient, {
    type ManagedDevice,
} from "@/components/devices/device-management-client";

import {
    createClient,
} from "@/lib/supabase/server";


const DEVICE_IMAGE_BUCKET =
    "device-images";


export default async function DevicesPage() {

    /*
     * ========================================================
     * AUTH
     * ========================================================
     */

    const supabase =
        await createClient();


    const {
        data: {
            user,
        },
        error:
        authError,
    } =
        await supabase
            .auth
            .getUser();


    if (
        authError ||
        !user
    ) {

        redirect(
            "/login",
        );

    }


    /*
     * ========================================================
     * ASSIGNMENTS
     * ========================================================
     */

    const {
        data:
        assignments,
        error:
        assignmentsError,
    } =
        await supabase
            .from(
                "user_devices",
            )
            .select(
                `
                device_id,
                access_role,
                is_primary_owner
                `,
            )
            .eq(
                "user_id",
                user.id,
            );


    if (
        assignmentsError
    ) {

        console.error(
            "SmartGuard device assignments:",
            assignmentsError,
        );

    }


    const safeAssignments =
        assignments ??
        [];


    const deviceIds =
        safeAssignments.map(
            (
                assignment,
            ) =>
                assignment.device_id,
        );


    let devices:
        ManagedDevice[] =
        [];


    /*
     * ========================================================
     * DEVICE DATA
     * ========================================================
     */

    if (
        deviceIds.length >
        0
    ) {

        const {
            data:
            deviceRows,
            error:
            deviceError,
        } =
            await supabase
                .from(
                    "devices",
                )
                .select(
                    `
                    id,
                    pairing_id,
                    device_code,
                    name,
                    location,
                    appliance_type,
                    image_mode,
                    image_key,
                    custom_image_path,
                    safety_state,
                    relay_on,
                    last_seen,
                    created_at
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
                            false,
                    },
                );


        if (
            deviceError
        ) {

            console.error(
                "SmartGuard device list:",
                deviceError,
            );

        }


        /*
         * ====================================================
         * PRIVATE STORAGE SIGNED URL CLIENT
         * ====================================================
         */

        const supabaseUrl =
            process.env
                .NEXT_PUBLIC_SUPABASE_URL;


        const serviceRoleKey =
            process.env
                .SUPABASE_SERVICE_ROLE_KEY;


        const admin =
            supabaseUrl &&
                serviceRoleKey
                ? createAdminClient(
                    supabaseUrl,
                    serviceRoleKey,
                    {
                        auth: {

                            persistSession:
                                false,

                            autoRefreshToken:
                                false,

                            detectSessionInUrl:
                                false,

                        },
                    },
                )
                : null;


        /*
         * ====================================================
         * CONSTRUCT DEVICE MODELS
         * ====================================================
         */

        devices =
            await Promise.all(
                (
                    deviceRows ??
                    []
                ).map(
                    async (
                        device,
                    ) => {

                        const assignment =
                            safeAssignments.find(
                                (
                                    item,
                                ) =>
                                    item.device_id ===
                                    device.id,
                            );


                        let customImageUrl:
                            string |
                            null =
                            null;


                        if (
                            admin &&
                            device
                                .custom_image_path
                        ) {

                            const {
                                data:
                                signedData,
                                error:
                                signedError,
                            } =
                                await admin
                                    .storage
                                    .from(
                                        DEVICE_IMAGE_BUCKET,
                                    )
                                    .createSignedUrl(
                                        device
                                            .custom_image_path,
                                        60 * 60,
                                    );


                            if (
                                signedError
                            ) {

                                console.warn(
                                    "SmartGuard device image signed URL:",
                                    signedError,
                                );

                            } else {

                                customImageUrl =
                                    signedData
                                        ?.signedUrl ??
                                    null;

                            }

                        }


                        return {

                            id:
                                device.id,

                            pairing_id:
                                device.pairing_id,

                            device_code:
                                device.device_code,

                            name:
                                device.name,

                            location:
                                device.location,

                            appliance_type:
                                device.appliance_type,

                            image_mode:
                                device.image_mode ??
                                "auto",

                            image_key:
                                device.image_key,

                            custom_image_path:
                                device.custom_image_path,

                            custom_image_url:
                                customImageUrl,

                            safety_state:
                                device.safety_state,

                            relay_on:
                                device.relay_on,

                            last_seen:
                                device.last_seen,

                            access_role:
                                assignment
                                    ?.access_role ===
                                    "viewer"
                                    ? "viewer"
                                    : "owner",

                            is_primary_owner:
                                assignment
                                    ?.is_primary_owner ??
                                false,

                        } satisfies ManagedDevice;

                    },
                ),
            );

    }


    /*
     * ========================================================
     * PAGE
     * ========================================================
     */

    return (
        <div className="mx-auto w-full max-w-[1180px] space-y-6">

            <div>

                <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#007A58]">
                    SmartGuard
                </p>


                <h1 className="mt-1 text-[24px] font-semibold tracking-[-0.03em] text-[#17211D]">
                    Devices
                </h1>


                <p className="mt-2 max-w-2xl text-[12px] leading-5 text-[#66736E]">
                    Pair and manage the SmartGuard devices connected to your account.
                </p>

            </div>


            {/* PAIR DEVICE */}

            <section className="rounded-[16px] border border-[#D9E1DE] bg-white p-5">

                <div className="mb-5">

                    <h2 className="text-[15px] font-semibold text-[#17211D]">
                        Add SmartGuard Device
                    </h2>


                    <p className="mt-1 text-[12px] leading-5 text-[#66736E]">
                        Enter the Device ID and pairing code supplied with your SmartGuard.
                    </p>

                </div>


                <div className="max-w-xl">

                    <PairDeviceForm />

                </div>

            </section>


            {/* DEVICE MANAGEMENT */}

            <section>

                <div className="mb-3">

                    <h2 className="text-[15px] font-semibold text-[#17211D]">
                        My Devices
                    </h2>


                    <p className="mt-1 text-[11px] text-[#82938C]">

                        {
                            devices.length
                        }{" "}

                        {
                            devices.length ===
                                1
                                ? "device"
                                : "devices"
                        }

                    </p>

                </div>


                {devices.length >
                    0 ? (

                    <DeviceManagementClient
                        initialDevices={
                            devices
                        }
                    />

                ) : (

                    <div className="rounded-[16px] border border-dashed border-[#C9D4D0] bg-white px-6 py-12 text-center">

                        <h3 className="text-[14px] font-semibold text-[#33413C]">
                            No SmartGuard devices yet
                        </h3>


                        <p className="mx-auto mt-2 max-w-md text-[12px] leading-5 text-[#82938C]">
                            Pair your first SmartGuard above using the Device ID and pairing code supplied with the product.
                        </p>

                    </div>

                )}

            </section>

        </div>
    );

}
"use client";

import {
    FormEvent,
    useState,
} from "react";

import {
    useRouter,
} from "next/navigation";

import {
    CheckCircle2,
    KeyRound,
    Link2,
    Loader2,
} from "lucide-react";


type PairDeviceFormProps = {
    onPaired?: () => void;
};


export default function PairDeviceForm({
    onPaired,
}: PairDeviceFormProps) {

    const router =
        useRouter();


    const [
        deviceId,
        setDeviceId,
    ] =
        useState("");


    const [
        pairingCode,
        setPairingCode,
    ] =
        useState("");


    const [
        submitting,
        setSubmitting,
    ] =
        useState(false);


    const [
        errorMessage,
        setErrorMessage,
    ] =
        useState("");


    const [
        successMessage,
        setSuccessMessage,
    ] =
        useState("");


    async function handleSubmit(
        event:
            FormEvent<HTMLFormElement>,
    ) {
        event.preventDefault();


        setErrorMessage("");
        setSuccessMessage("");


        if (
            !/^\d{6}$/.test(
                deviceId,
            )
        ) {
            setErrorMessage(
                "Device ID must contain exactly 6 numbers.",
            );

            return;
        }


        const normalizedPairingCode =
            pairingCode
                .trim()
                .toUpperCase();


        if (
            !/^SG-[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(
                normalizedPairingCode,
            )
        ) {
            setErrorMessage(
                "Enter the pairing code supplied with your SmartGuard device.",
            );

            return;
        }


        setSubmitting(true);


        try {

            const response =
                await fetch(
                    "/api/devices/pair",
                    {
                        method:
                            "POST",

                        headers: {
                            "Content-Type":
                                "application/json",
                        },

                        body:
                            JSON.stringify({
                                deviceId,
                                pairingCode:
                                    normalizedPairingCode,
                            }),
                    },
                );


            const data =
                await response
                    .json()
                    .catch(
                        () => null,
                    );


            if (
                !response.ok
            ) {
                setErrorMessage(
                    data?.error ??
                    "Unable to pair this SmartGuard device.",
                );

                return;
            }


            setSuccessMessage(
                data?.message ??
                "SmartGuard paired successfully.",
            );


            setDeviceId("");
            setPairingCode("");


            /*
             * Reload server components so /devices and
             * dashboard queries can immediately see the
             * new user_devices relationship.
             */
            router.refresh();


            onPaired?.();

        } catch (error) {

            console.error(
                "SmartGuard pairing:",
                error,
            );


            setErrorMessage(
                "Unable to connect to SmartGuard. Please try again.",
            );

        } finally {

            setSubmitting(false);

        }
    }


    return (
        <form
            onSubmit={
                handleSubmit
            }
            className="space-y-5"
        >

            {/* DEVICE ID */}

            <div>

                <label
                    htmlFor="smartguard-device-id"
                    className="mb-2 block text-[12px] font-semibold text-[#33413C]"
                >
                    Device ID
                </label>


                <div className="relative">

                    <Link2
                        className="pointer-events-none absolute left-3.5 top-1/2 size-[17px] -translate-y-1/2 text-[#82938C]"
                        strokeWidth={
                            1.8
                        }
                    />


                    <input
                        id="smartguard-device-id"
                        type="text"
                        inputMode="numeric"
                        autoComplete="off"
                        maxLength={
                            6
                        }
                        value={
                            deviceId
                        }
                        disabled={
                            submitting
                        }
                        onChange={(
                            event,
                        ) => {

                            const numbersOnly =
                                event
                                    .target
                                    .value
                                    .replace(
                                        /\D/g,
                                        "",
                                    )
                                    .slice(
                                        0,
                                        6,
                                    );


                            setDeviceId(
                                numbersOnly,
                            );
                        }}
                        placeholder="482731"
                        className="h-11 w-full rounded-[10px] border border-[#D9E1DE] bg-white pl-10 pr-4 text-[13px] font-medium tracking-[0.12em] text-[#17211D] outline-none transition focus:border-[#007A58] disabled:cursor-not-allowed disabled:opacity-60"
                    />

                </div>


                <p className="mt-1.5 text-[11px] leading-5 text-[#82938C]">
                    Enter the 6-digit Device ID supplied with your SmartGuard.
                </p>

            </div>


            {/* PAIRING CODE */}

            <div>

                <label
                    htmlFor="smartguard-pairing-code"
                    className="mb-2 block text-[12px] font-semibold text-[#33413C]"
                >
                    Pairing Code
                </label>


                <div className="relative">

                    <KeyRound
                        className="pointer-events-none absolute left-3.5 top-1/2 size-[17px] -translate-y-1/2 text-[#82938C]"
                        strokeWidth={
                            1.8
                        }
                    />


                    <input
                        id="smartguard-pairing-code"
                        type="text"
                        autoComplete="off"
                        value={
                            pairingCode
                        }
                        disabled={
                            submitting
                        }
                        onChange={(
                            event,
                        ) =>
                            setPairingCode(
                                event
                                    .target
                                    .value
                                    .toUpperCase(),
                            )
                        }
                        placeholder="SG-K7P4-82MX"
                        className="h-11 w-full rounded-[10px] border border-[#D9E1DE] bg-white pl-10 pr-4 text-[13px] font-medium uppercase tracking-[0.08em] text-[#17211D] outline-none transition focus:border-[#007A58] disabled:cursor-not-allowed disabled:opacity-60"
                    />

                </div>


                <p className="mt-1.5 text-[11px] leading-5 text-[#82938C]">
                    This code is printed on the pairing information supplied with the device.
                </p>

            </div>


            {/* ERROR */}

            {errorMessage ? (

                <div
                    role="alert"
                    className="rounded-[10px] border border-[#F1C6C6] bg-[#FFF6F6] px-4 py-3 text-[12px] leading-5 text-[#8B2020]"
                >
                    {
                        errorMessage
                    }
                </div>

            ) : null}


            {/* SUCCESS */}

            {successMessage ? (

                <div
                    role="status"
                    className="flex items-start gap-2.5 rounded-[10px] border border-[#A7E4CF] bg-[#ECFDF7] px-4 py-3 text-[#00664A]"
                >

                    <CheckCircle2
                        className="mt-0.5 size-[17px] shrink-0"
                        strokeWidth={
                            2
                        }
                    />


                    <p className="text-[12px] leading-5">
                        {
                            successMessage
                        }
                    </p>

                </div>

            ) : null}


            {/* BUTTON */}

            <button
                type="submit"
                disabled={
                    submitting
                }
                className="flex h-11 w-full items-center justify-center gap-2 rounded-[10px] bg-[#007A58] px-4 text-[13px] font-semibold text-white transition hover:bg-[#00694C] disabled:cursor-not-allowed disabled:opacity-60"
            >

                {submitting ? (
                    <>
                        <Loader2
                            className="size-4 animate-spin"
                        />

                        Pairing device...
                    </>
                ) : (
                    <>
                        <Link2
                            className="size-4"
                        />

                        Pair Device
                    </>
                )}

            </button>

        </form>
    );
}
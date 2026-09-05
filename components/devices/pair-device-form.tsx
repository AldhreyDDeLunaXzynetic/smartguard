"use client";

import {
    FormEvent,
    useState,
} from "react";

import {
    CheckCircle2,
    KeyRound,
    Loader2,
    PlugZap,
} from "lucide-react";

import {
    useRouter,
} from "next/navigation";

export default function PairDeviceForm() {
    const router =
        useRouter();

    const [
        deviceCode,
        setDeviceCode,
    ] =
        useState("");

    const [
        pairingCode,
        setPairingCode,
    ] =
        useState("");

    const [
        isSubmitting,
        setIsSubmitting,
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
        event: FormEvent<HTMLFormElement>,
    ) {
        event.preventDefault();

        if (isSubmitting) {
            return;
        }

        setErrorMessage("");
        setSuccessMessage("");

        const normalizedDeviceCode =
            deviceCode
                .trim()
                .toUpperCase();

        const normalizedPairingCode =
            pairingCode
                .replace(
                    /\D/g,
                    "",
                )
                .trim();

        if (
            !normalizedDeviceCode
        ) {
            setErrorMessage(
                "Enter the SmartGuard Device ID.",
            );

            return;
        }

        if (
            !/^\d{6}$/.test(
                normalizedPairingCode,
            )
        ) {
            setErrorMessage(
                "Enter the 6-digit pairing code.",
            );

            return;
        }

        setIsSubmitting(true);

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
                            JSON.stringify(
                                {
                                    deviceCode:
                                        normalizedDeviceCode,

                                    pairingCode:
                                        normalizedPairingCode,
                                },
                            ),
                    },
                );

            const result =
                (await response.json()) as {
                    success?: boolean;
                    error?: string;
                    alreadyPaired?: boolean;
                    device?: {
                        deviceCode?: string;
                        name?: string;
                    };
                };

            if (
                !response.ok ||
                !result.success
            ) {
                setErrorMessage(
                    result.error ||
                    "Unable to pair this SmartGuard device.",
                );

                return;
            }

            if (
                result.alreadyPaired
            ) {
                setSuccessMessage(
                    "This SmartGuard device is already paired with your account.",
                );
            } else {
                setSuccessMessage(
                    `${result.device?.deviceCode ||
                    normalizedDeviceCode
                    } was paired successfully.`,
                );
            }

            setDeviceCode("");
            setPairingCode("");

            /*
             * Refresh server components so
             * the new user_devices assignment
             * immediately appears.
             */
            router.refresh();
        } catch {
            setErrorMessage(
                "Unable to contact SmartGuard. Please try again.",
            );
        } finally {
            setIsSubmitting(false);
        }
    }

    return (
        <div className="rounded-xl border border-[#D9E1DE] bg-white p-5">

            <div className="flex items-start gap-3">

                <div className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-[#ECFDF7] text-[#007A58]">
                    <PlugZap
                        className="size-5"
                        strokeWidth={
                            1.8
                        }
                    />
                </div>

                <div>
                    <h2 className="text-[16px] font-semibold text-[#17211D]">
                        Pair a SmartGuard
                    </h2>

                    <p className="mt-1 text-[12px] leading-5 text-[#66736E]">
                        Enter the Device ID
                        and 6-digit pairing
                        code provided with the
                        SmartGuard unit.
                    </p>
                </div>

            </div>

            <form
                onSubmit={
                    handleSubmit
                }
                className="mt-6 space-y-4"
            >

                <div>
                    <label
                        htmlFor="deviceCode"
                        className="mb-2 block text-[13px] font-semibold text-[#17211D]"
                    >
                        Device ID
                    </label>

                    <input
                        id="deviceCode"
                        type="text"
                        value={
                            deviceCode
                        }
                        onChange={(
                            event,
                        ) =>
                            setDeviceCode(
                                event
                                    .target
                                    .value,
                            )
                        }
                        placeholder="SG-002"
                        autoComplete="off"
                        className="h-[44px] w-full rounded-lg border border-[#D9E1DE] bg-white px-3 text-[14px] text-[#17211D] outline-none focus:border-[#007A58] focus:ring-4 focus:ring-[#007A58]/10"
                    />
                </div>

                <div>
                    <label
                        htmlFor="pairingCode"
                        className="mb-2 block text-[13px] font-semibold text-[#17211D]"
                    >
                        Pairing code
                    </label>

                    <div className="relative">

                        <KeyRound
                            className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[#66736E]"
                            strokeWidth={
                                1.8
                            }
                        />

                        <input
                            id="pairingCode"
                            type="text"
                            inputMode="numeric"
                            autoComplete="one-time-code"
                            maxLength={
                                6
                            }
                            value={
                                pairingCode
                            }
                            onChange={(
                                event,
                            ) =>
                                setPairingCode(
                                    event
                                        .target
                                        .value
                                        .replace(
                                            /\D/g,
                                            "",
                                        ),
                                )
                            }
                            placeholder="000000"
                            className="h-[44px] w-full rounded-lg border border-[#D9E1DE] bg-white pl-10 pr-3 font-mono text-[15px] tracking-[0.14em] text-[#17211D] outline-none focus:border-[#007A58] focus:ring-4 focus:ring-[#007A58]/10"
                        />

                    </div>
                </div>

                {errorMessage ? (
                    <div className="rounded-lg border border-[#F3B9B9] bg-[#FFF1F1] px-3 py-2.5 text-[12px] leading-5 text-[#8B2020]">
                        {
                            errorMessage
                        }
                    </div>
                ) : null}

                {successMessage ? (
                    <div className="flex items-start gap-2 rounded-lg border border-[#A7F3D5] bg-[#ECFDF7] px-3 py-2.5 text-[#00664A]">

                        <CheckCircle2
                            className="mt-0.5 size-4 shrink-0"
                        />

                        <p className="text-[12px] leading-5">
                            {
                                successMessage
                            }
                        </p>

                    </div>
                ) : null}

                <button
                    type="submit"
                    disabled={
                        isSubmitting
                    }
                    className="flex h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-[#007A58] px-4 text-[13px] font-semibold text-white hover:bg-[#00664A] disabled:cursor-not-allowed disabled:opacity-60"
                >
                    {isSubmitting ? (
                        <>
                            <Loader2 className="size-4 animate-spin" />
                            Pairing...
                        </>
                    ) : (
                        <>
                            <PlugZap className="size-4" />
                            Pair device
                        </>
                    )}
                </button>

            </form>

        </div>
    );
}
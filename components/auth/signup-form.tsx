"use client";

import {
    FormEvent,
    useMemo,
    useState,
} from "react";

import { useRouter } from "next/navigation";

import {
    AlertCircle,
    CheckCircle2,
    Eye,
    EyeOff,
    Loader2,
    LockKeyhole,
    Mail,
    User,
} from "lucide-react";

import { createClient } from "@/lib/supabase/client";

const PENDING_EMAIL_KEY =
    "smartguard_pending_email";

const VERIFICATION_RESEND_AT_KEY =
    "smartguard_verification_resend_at";

const VERIFICATION_COOLDOWN_SECONDS =
    60;

const SITE_URL =
    process.env
        .NEXT_PUBLIC_SITE_URL ||
    "https://smartguard.xzynetic.engineer";

type AccountStatus = {
    exists: boolean;
    verified: boolean;
};

async function checkAccountStatus(
    email: string,
): Promise<AccountStatus> {
    const response =
        await fetch(
            "/api/auth/check-email",
            {
                method: "POST",

                headers: {
                    "Content-Type":
                        "application/json",
                },

                body: JSON.stringify({
                    email,
                }),

                cache: "no-store",
            },
        );

    const data =
        await response.json();

    if (!response.ok) {
        throw new Error(
            data?.error ||
            "Unable to verify account status.",
        );
    }

    return {
        exists:
            Boolean(data.exists),

        verified:
            Boolean(data.verified),
    };
}

export default function SignupForm() {
    const router =
        useRouter();

    const supabase =
        useMemo(
            () => createClient(),
            [],
        );

    const [
        fullName,
        setFullName,
    ] = useState("");

    const [
        email,
        setEmail,
    ] = useState("");

    const [
        password,
        setPassword,
    ] = useState("");

    const [
        confirmPassword,
        setConfirmPassword,
    ] = useState("");

    const [
        showPassword,
        setShowPassword,
    ] = useState(false);

    const [
        isSubmitting,
        setIsSubmitting,
    ] = useState(false);

    const [
        errorMessage,
        setErrorMessage,
    ] = useState("");

    const [
        successMessage,
        setSuccessMessage,
    ] = useState("");

    async function handleSubmit(
        event: FormEvent<HTMLFormElement>,
    ) {
        event.preventDefault();

        setErrorMessage("");
        setSuccessMessage("");

        const normalizedName =
            fullName.trim();

        const normalizedEmail =
            email
                .trim()
                .toLowerCase();

        if (!normalizedName) {
            setErrorMessage(
                "Enter your full name.",
            );

            return;
        }

        if (!normalizedEmail) {
            setErrorMessage(
                "Enter your email address.",
            );

            return;
        }

        if (
            password.length < 8
        ) {
            setErrorMessage(
                "Your password must contain at least 8 characters.",
            );

            return;
        }

        if (
            password !==
            confirmPassword
        ) {
            setErrorMessage(
                "The passwords do not match.",
            );

            return;
        }

        setIsSubmitting(true);

        try {
            /*
             * FIRST:
             * Check whether this email
             * already exists.
             */
            const account =
                await checkAccountStatus(
                    normalizedEmail,
                );

            /*
             * EXISTING + VERIFIED
             *
             * Never call signUp again.
             * Never modify metadata/name.
             * Never offer verification resend.
             */
            if (
                account.exists &&
                account.verified
            ) {
                window.sessionStorage.removeItem(
                    PENDING_EMAIL_KEY,
                );

                window.sessionStorage.removeItem(
                    VERIFICATION_RESEND_AT_KEY,
                );

                setErrorMessage(
                    "An account with this email address already exists and is verified. Sign in or use Forgot password if you cannot access it.",
                );

                return;
            }

            /*
             * EXISTING + UNVERIFIED
             *
             * Do not create another signup
             * and do not overwrite the name.
             *
             * Send the user to the existing
             * verification flow.
             */
            if (
                account.exists &&
                !account.verified
            ) {
                window.sessionStorage.setItem(
                    PENDING_EMAIL_KEY,
                    normalizedEmail,
                );

                /*
                 * Do not invent a cooldown here.
                 * Supabase will tell us the actual
                 * remaining cooldown if the user
                 * presses resend too soon.
                 */
                window.sessionStorage.removeItem(
                    VERIFICATION_RESEND_AT_KEY,
                );

                setSuccessMessage(
                    "This email already has an account awaiting verification. Continue verification instead of creating another account.",
                );

                window.setTimeout(
                    () => {
                        router.push(
                            "/login?verification=pending",
                        );
                    },
                    900,
                );

                return;
            }

            /*
             * BRAND-NEW EMAIL
             */
            const {
                data,
                error,
            } =
                await supabase.auth.signUp(
                    {
                        email:
                            normalizedEmail,

                        password,

                        options: {
                            /*
                             * Email confirmation itself
                             * will now use the TokenHash
                             * /auth/confirm route.
                             */
                            emailRedirectTo:
                                SITE_URL,

                            data: {
                                full_name:
                                    normalizedName,
                            },
                        },
                    },
                );

            if (error) {
                console.warn(
                    "SmartGuard signup response:",
                    error.message,
                );

                setErrorMessage(
                    error.message ||
                    "Unable to create your SmartGuard account.",
                );

                return;
            }

            if (!data.session) {
                window.sessionStorage.setItem(
                    PENDING_EMAIL_KEY,
                    normalizedEmail,
                );

                const resendAt =
                    Date.now() +
                    VERIFICATION_COOLDOWN_SECONDS *
                    1000;

                window.sessionStorage.setItem(
                    VERIFICATION_RESEND_AT_KEY,
                    String(resendAt),
                );

                setSuccessMessage(
                    "Your account has been created. Check your email to verify your account.",
                );

                window.setTimeout(
                    () => {
                        router.push(
                            "/login?verification=sent",
                        );
                    },
                    800,
                );

                return;
            }

            router.replace(
                "/dashboard",
            );

            router.refresh();
        } catch (error) {
            console.error(
                "SmartGuard signup error:",
                error,
            );

            setErrorMessage(
                error instanceof Error
                    ? error.message
                    : "Unable to create your account. Please try again.",
            );
        } finally {
            setIsSubmitting(false);
        }
    }

    return (
        <form
            onSubmit={
                handleSubmit
            }
            className="space-y-5"
        >
            {successMessage ? (
                <div className="flex items-start gap-3 rounded-[10px] border border-[#A7F3D5] bg-[#ECFDF7] px-4 py-3.5 text-[#00664A]">
                    <CheckCircle2 className="mt-0.5 size-[18px] shrink-0" />

                    <p className="text-[13px] leading-5">
                        {
                            successMessage
                        }
                    </p>
                </div>
            ) : null}

            {errorMessage ? (
                <div
                    role="alert"
                    className="flex items-start gap-3 rounded-[10px] border border-[#F3B9B9] bg-[#FFF1F1] px-4 py-3.5 text-[#8B2020]"
                >
                    <AlertCircle className="mt-0.5 size-[18px] shrink-0" />

                    <p className="text-[13px] leading-5">
                        {
                            errorMessage
                        }
                    </p>
                </div>
            ) : null}

            {/* NAME */}

            <div>
                <label
                    htmlFor="fullName"
                    className="mb-2 block text-[13px] font-semibold text-[#17211D]"
                >
                    Full name
                </label>

                <div className="relative">
                    <User className="pointer-events-none absolute left-3.5 top-1/2 size-[17px] -translate-y-1/2 text-[#66736E]" />

                    <input
                        id="fullName"
                        type="text"
                        required
                        autoComplete="name"
                        value={
                            fullName
                        }
                        onChange={(
                            event,
                        ) =>
                            setFullName(
                                event
                                    .target
                                    .value,
                            )
                        }
                        placeholder="Your full name"
                        className="h-[46px] w-full rounded-lg border border-[#D9E1DE] bg-white pl-10 pr-4 text-[14px] text-[#17211D] outline-none placeholder:text-[#89938F] focus:border-[#007A58] focus:ring-4 focus:ring-[#007A58]/10"
                    />
                </div>
            </div>

            {/* EMAIL */}

            <div>
                <label
                    htmlFor="email"
                    className="mb-2 block text-[13px] font-semibold text-[#17211D]"
                >
                    Email address
                </label>

                <div className="relative">
                    <Mail className="pointer-events-none absolute left-3.5 top-1/2 size-[17px] -translate-y-1/2 text-[#66736E]" />

                    <input
                        id="email"
                        type="email"
                        required
                        autoComplete="email"
                        value={
                            email
                        }
                        onChange={(
                            event,
                        ) =>
                            setEmail(
                                event
                                    .target
                                    .value,
                            )
                        }
                        placeholder="name@example.com"
                        className="h-[46px] w-full rounded-lg border border-[#D9E1DE] bg-white pl-10 pr-4 text-[14px] text-[#17211D] outline-none placeholder:text-[#89938F] focus:border-[#007A58] focus:ring-4 focus:ring-[#007A58]/10"
                    />
                </div>
            </div>

            {/* PASSWORD */}

            <div>
                <label
                    htmlFor="password"
                    className="mb-2 block text-[13px] font-semibold text-[#17211D]"
                >
                    Password
                </label>

                <div className="relative">
                    <LockKeyhole className="pointer-events-none absolute left-3.5 top-1/2 size-[17px] -translate-y-1/2 text-[#66736E]" />

                    <input
                        id="password"
                        type={
                            showPassword
                                ? "text"
                                : "password"
                        }
                        required
                        minLength={8}
                        autoComplete="new-password"
                        value={
                            password
                        }
                        onChange={(
                            event,
                        ) =>
                            setPassword(
                                event
                                    .target
                                    .value,
                            )
                        }
                        placeholder="Minimum 8 characters"
                        className="h-[46px] w-full rounded-lg border border-[#D9E1DE] bg-white pl-10 pr-12 text-[14px] text-[#17211D] outline-none placeholder:text-[#89938F] focus:border-[#007A58] focus:ring-4 focus:ring-[#007A58]/10"
                    />

                    <button
                        type="button"
                        onClick={() =>
                            setShowPassword(
                                (
                                    current,
                                ) =>
                                    !current,
                            )
                        }
                        className="absolute right-1.5 top-1/2 flex size-9 -translate-y-1/2 items-center justify-center rounded-md text-[#66736E] hover:bg-[#F2F5F4]"
                    >
                        {showPassword ? (
                            <EyeOff className="size-[17px]" />
                        ) : (
                            <Eye className="size-[17px]" />
                        )}
                    </button>
                </div>
            </div>

            {/* CONFIRM */}

            <div>
                <label
                    htmlFor="confirmPassword"
                    className="mb-2 block text-[13px] font-semibold text-[#17211D]"
                >
                    Confirm password
                </label>

                <div className="relative">
                    <LockKeyhole className="pointer-events-none absolute left-3.5 top-1/2 size-[17px] -translate-y-1/2 text-[#66736E]" />

                    <input
                        id="confirmPassword"
                        type={
                            showPassword
                                ? "text"
                                : "password"
                        }
                        required
                        minLength={8}
                        autoComplete="new-password"
                        value={
                            confirmPassword
                        }
                        onChange={(
                            event,
                        ) =>
                            setConfirmPassword(
                                event
                                    .target
                                    .value,
                            )
                        }
                        placeholder="Enter your password again"
                        className="h-[46px] w-full rounded-lg border border-[#D9E1DE] bg-white pl-10 pr-4 text-[14px] text-[#17211D] outline-none placeholder:text-[#89938F] focus:border-[#007A58] focus:ring-4 focus:ring-[#007A58]/10"
                    />
                </div>
            </div>

            <button
                type="submit"
                disabled={
                    isSubmitting
                }
                className="flex h-[46px] w-full items-center justify-center gap-2 rounded-lg bg-[#007A58] text-[14px] font-semibold text-white transition hover:bg-[#00664A] disabled:cursor-not-allowed disabled:opacity-60"
            >
                {isSubmitting ? (
                    <>
                        <Loader2 className="size-4 animate-spin" />
                        Checking account
                    </>
                ) : (
                    "Create account"
                )}
            </button>

            {/*
        Do NOT put:
        "Already have an account?"
        here.

        app/signup/page.tsx already
        owns that one link.
      */}
        </form>
    );
}
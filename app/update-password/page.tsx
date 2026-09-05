"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import type { FormEvent } from "react";
import { useRouter } from "next/navigation";

import {
    AlertCircle,
    ArrowLeft,
    ArrowRight,
    CheckCircle2,
    Eye,
    EyeOff,
    KeyRound,
    Loader2,
    LockKeyhole,
    Mail,
    ShieldCheck,
} from "lucide-react";

import { createClient } from "@/lib/supabase/client";

export default function UpdatePasswordPage() {
    const router = useRouter();

    const supabase = useMemo(
        () => createClient(),
        [],
    );

    const [email, setEmail] = useState("");
    const [emailLocked, setEmailLocked] = useState(false);

    const [verificationCode, setVerificationCode] =
        useState("");

    const [password, setPassword] =
        useState("");

    const [confirmPassword, setConfirmPassword] =
        useState("");

    const [showPassword, setShowPassword] =
        useState(false);

    const [isSubmitting, setIsSubmitting] =
        useState(false);

    const [errorMessage, setErrorMessage] =
        useState("");

    const [successMessage, setSuccessMessage] =
        useState("");

    /*
     * Read email from:
     *
     * /update-password?email=user@example.com
     */
    useEffect(() => {
        const params =
            new URLSearchParams(
                window.location.search,
            );

        const emailFromLink =
            params.get("email");

        if (!emailFromLink) {
            return;
        }

        const normalized =
            emailFromLink
                .trim()
                .toLowerCase();

        if (!normalized) {
            return;
        }

        setEmail(normalized);
        setEmailLocked(true);
    }, []);

    async function handleSubmit(
        event: FormEvent<HTMLFormElement>,
    ) {
        event.preventDefault();

        setErrorMessage("");
        setSuccessMessage("");

        const normalizedEmail =
            email.trim().toLowerCase();

        const normalizedCode =
            verificationCode
                .replace(/\s/g, "")
                .trim();

        if (!normalizedEmail) {
            setErrorMessage(
                "Enter your SmartGuard account email.",
            );
            return;
        }

        if (!normalizedCode) {
            setErrorMessage(
                "Enter the verification code from your password-reset email.",
            );
            return;
        }

        if (!/^\d+$/.test(normalizedCode)) {
            setErrorMessage(
                "The verification code should contain numbers only.",
            );
            return;
        }

        if (password.length < 8) {
            setErrorMessage(
                "Your new password must contain at least 8 characters.",
            );
            return;
        }

        if (password !== confirmPassword) {
            setErrorMessage(
                "The passwords do not match.",
            );
            return;
        }

        setIsSubmitting(true);

        try {
            /*
             * Verify the recovery OTP.
             *
             * Successful verification creates the
             * authenticated recovery session.
             */
            const {
                data: verificationData,
                error: verificationError,
            } =
                await supabase.auth.verifyOtp({
                    email: normalizedEmail,
                    token: normalizedCode,
                    type: "recovery",
                });

            if (verificationError) {
                console.warn(
                    "SmartGuard recovery OTP failed:",
                    verificationError,
                );

                const message =
                    verificationError.message
                        .toLowerCase();

                if (
                    verificationError.code ===
                    "otp_expired" ||
                    message.includes("expired")
                ) {
                    setErrorMessage(
                        "This verification code has expired. Request a new reset code and use the newest email.",
                    );
                    return;
                }

                setErrorMessage(
                    "The verification code is incorrect or no longer valid. Use the newest SmartGuard reset email.",
                );
                return;
            }

            if (!verificationData.session) {
                setErrorMessage(
                    "SmartGuard could not establish a secure recovery session. Request a new reset code.",
                );
                return;
            }

            /*
             * Recovery session now exists.
             * Password update is permitted.
             */
            const {
                error: passwordError,
            } =
                await supabase.auth.updateUser({
                    password,
                });

            if (passwordError) {
                console.warn(
                    "SmartGuard password update failed:",
                    passwordError,
                );

                setErrorMessage(
                    passwordError.message ||
                    "Unable to update your password.",
                );
                return;
            }

            setSuccessMessage(
                "Your password has been updated successfully. Redirecting to sign in...",
            );

            /*
             * End recovery session.
             * User signs in normally with new password.
             */
            await supabase.auth.signOut();

            window.setTimeout(() => {
                router.replace(
                    "/login?password=updated",
                );
            }, 1200);

        } catch (error) {
            console.warn(
                "Unexpected password-reset error:",
                error,
            );

            setErrorMessage(
                "Something went wrong while resetting your password. Please try again.",
            );
        } finally {
            setIsSubmitting(false);
        }
    }

    return (
        <main className="min-h-screen bg-[#F7F9F8]">
            <div className="grid min-h-screen lg:grid-cols-[44%_56%]">

                {/* LEFT SIDE */}

                <section className="relative hidden overflow-hidden bg-[#0A1411] lg:flex lg:flex-col">

                    <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-0"
                        style={{
                            background:
                                "radial-gradient(circle at 75% 45%, rgba(16,185,129,0.13), transparent 45%)",
                        }}
                    />

                    <header className="relative z-10 flex items-center px-12 pt-10 xl:px-16 xl:pt-12">
                        <div className="flex items-center gap-3">

                            <div className="flex size-10 items-center justify-center rounded-[10px] bg-[#007A58] text-white">
                                <ShieldCheck
                                    className="size-5"
                                    strokeWidth={2}
                                />
                            </div>

                            <div>
                                <div className="text-[16px] font-semibold tracking-[-0.02em] text-white">
                                    Smart
                                    <span className="text-[#34D399]">
                                        Guard
                                    </span>
                                </div>

                                <div className="mt-0.5 text-[9px] font-medium uppercase tracking-[0.20em] text-[#93A59E]">
                                    Intelligent Smart Plug
                                </div>
                            </div>

                        </div>
                    </header>

                    <div className="relative z-10 flex flex-1 items-center px-12 xl:px-16">
                        <div className="max-w-[480px]">

                            <p className="mb-4 text-[11px] font-semibold uppercase tracking-[0.17em] text-[#A7F3D5]">
                                Secure recovery
                            </p>

                            <h1 className="text-[46px] font-semibold leading-[1.06] tracking-[-0.045em] text-white">
                                Create a new password.

                                <span className="mt-1 block text-[#34D399]">
                                    Stay protected.
                                </span>
                            </h1>

                            <p className="mt-6 max-w-[430px] text-[14px] leading-7 text-[#B2C0BA]">
                                Verify the temporary code sent to your
                                registered email address, then create
                                your new SmartGuard password.
                            </p>

                            <div className="mt-9 max-w-[430px] border-t border-white/10 pt-5">
                                <div className="flex items-start gap-3">

                                    <KeyRound
                                        className="mt-0.5 size-[16px] shrink-0 text-[#34D399]"
                                        strokeWidth={1.8}
                                    />

                                    <p className="text-[11px] leading-5 text-[#93A59E]">
                                        Only use the verification code
                                        from your newest SmartGuard
                                        password-reset email.
                                    </p>

                                </div>
                            </div>

                        </div>
                    </div>

                    <footer className="relative z-10 px-12 pb-10 text-[10px] text-[#82938C] xl:px-16">
                        SmartGuard / Xzynetic
                    </footer>

                </section>

                {/* RIGHT SIDE */}

                <section className="flex min-h-screen bg-[#F7F9F8]">

                    <div className="mx-auto flex w-full max-w-[460px] flex-col justify-center px-6 py-10 sm:px-8">

                        <Link
                            href="/forgot-password"
                            className="mb-9 inline-flex w-fit items-center gap-2 text-[12px] font-semibold text-[#66736E] hover:text-[#17211D]"
                        >
                            <ArrowLeft
                                className="size-4"
                                strokeWidth={1.8}
                            />

                            Request another code
                        </Link>

                        <div className="mb-7">

                            <p className="mb-2 text-[12px] font-semibold text-[#007A58]">
                                Account security
                            </p>

                            <h1 className="text-[32px] font-semibold tracking-[-0.04em] text-[#17211D]">
                                Choose a new password
                            </h1>

                            <p className="mt-3 text-[14px] leading-6 text-[#66736E]">
                                Enter the verification code from your
                                newest SmartGuard reset email, then
                                create your new password.
                            </p>

                        </div>

                        {errorMessage ? (
                            <div
                                role="alert"
                                className="mb-5 flex items-start gap-3 rounded-[10px] border border-[#F3B9B9] bg-[#FFF1F1] px-4 py-3.5 text-[#8B2020]"
                            >
                                <AlertCircle
                                    className="mt-0.5 size-[18px] shrink-0"
                                    strokeWidth={2}
                                />

                                <p className="text-[13px] leading-5">
                                    {errorMessage}
                                </p>
                            </div>
                        ) : null}

                        {successMessage ? (
                            <div
                                role="status"
                                className="mb-5 flex items-start gap-3 rounded-[10px] border border-[#A7F3D5] bg-[#ECFDF7] px-4 py-3.5 text-[#00664A]"
                            >
                                <CheckCircle2
                                    className="mt-0.5 size-[18px] shrink-0"
                                    strokeWidth={2}
                                />

                                <p className="text-[13px] leading-5">
                                    {successMessage}
                                </p>
                            </div>
                        ) : null}

                        <form
                            onSubmit={handleSubmit}
                            className="space-y-5"
                        >

                            {/* EMAIL */}

                            <div>
                                <label
                                    htmlFor="email"
                                    className="mb-2 block text-[13px] font-semibold text-[#17211D]"
                                >
                                    Email address
                                </label>

                                <div className="relative">

                                    <Mail
                                        className="pointer-events-none absolute left-3.5 top-1/2 size-[17px] -translate-y-1/2 text-[#66736E]"
                                        strokeWidth={1.8}
                                    />

                                    <input
                                        id="email"
                                        type="email"
                                        required
                                        value={email}
                                        readOnly={emailLocked}
                                        autoComplete="email"
                                        onChange={(event) => {
                                            if (!emailLocked) {
                                                setEmail(
                                                    event.target.value,
                                                );
                                            }
                                        }}
                                        placeholder="name@example.com"
                                        className={`h-[46px] w-full rounded-lg border border-[#D9E1DE] pl-10 pr-4 text-[14px] outline-none transition focus:border-[#007A58] focus:ring-4 focus:ring-[#007A58]/10 ${emailLocked
                                            ? "cursor-not-allowed bg-[#F2F5F4] text-[#66736E]"
                                            : "bg-white text-[#17211D]"
                                            }`}
                                    />

                                </div>
                            </div>

                            {/* OTP */}

                            <div>
                                <label
                                    htmlFor="verificationCode"
                                    className="mb-2 block text-[13px] font-semibold text-[#17211D]"
                                >
                                    Verification code
                                </label>

                                <div className="relative">

                                    <KeyRound
                                        className="pointer-events-none absolute left-3.5 top-1/2 size-[17px] -translate-y-1/2 text-[#66736E]"
                                        strokeWidth={1.8}
                                    />

                                    <input
                                        id="verificationCode"
                                        type="text"
                                        required
                                        inputMode="numeric"
                                        autoComplete="one-time-code"
                                        value={verificationCode}
                                        onChange={(event) =>
                                            setVerificationCode(
                                                event.target.value.replace(
                                                    /\D/g,
                                                    "",
                                                ),
                                            )
                                        }
                                        placeholder="Enter verification code"
                                        className="h-[46px] w-full rounded-lg border border-[#D9E1DE] bg-white pl-10 pr-4 font-mono text-[16px] font-semibold tracking-[0.12em] text-[#17211D] outline-none transition placeholder:font-sans placeholder:text-[14px] placeholder:font-normal placeholder:tracking-normal placeholder:text-[#89938F] focus:border-[#007A58] focus:ring-4 focus:ring-[#007A58]/10"
                                    />

                                </div>
                            </div>

                            {/* PASSWORD */}

                            <div>
                                <label
                                    htmlFor="password"
                                    className="mb-2 block text-[13px] font-semibold text-[#17211D]"
                                >
                                    New password
                                </label>

                                <div className="relative">

                                    <LockKeyhole
                                        className="pointer-events-none absolute left-3.5 top-1/2 size-[17px] -translate-y-1/2 text-[#66736E]"
                                        strokeWidth={1.8}
                                    />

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
                                        value={password}
                                        onChange={(event) =>
                                            setPassword(
                                                event.target.value,
                                            )
                                        }
                                        placeholder="Minimum 8 characters"
                                        className="h-[46px] w-full rounded-lg border border-[#D9E1DE] bg-white pl-10 pr-12 text-[14px] text-[#17211D] outline-none transition placeholder:text-[#89938F] focus:border-[#007A58] focus:ring-4 focus:ring-[#007A58]/10"
                                    />

                                    <button
                                        type="button"
                                        onClick={() =>
                                            setShowPassword(
                                                (current) =>
                                                    !current,
                                            )
                                        }
                                        className="absolute right-1.5 top-1/2 flex size-9 -translate-y-1/2 items-center justify-center rounded-md text-[#66736E] hover:bg-[#F2F5F4]"
                                        aria-label={
                                            showPassword
                                                ? "Hide password"
                                                : "Show password"
                                        }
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
                                    Confirm new password
                                </label>

                                <div className="relative">

                                    <LockKeyhole
                                        className="pointer-events-none absolute left-3.5 top-1/2 size-[17px] -translate-y-1/2 text-[#66736E]"
                                        strokeWidth={1.8}
                                    />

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
                                        value={confirmPassword}
                                        onChange={(event) =>
                                            setConfirmPassword(
                                                event.target.value,
                                            )
                                        }
                                        placeholder="Enter password again"
                                        className="h-[46px] w-full rounded-lg border border-[#D9E1DE] bg-white pl-10 pr-4 text-[14px] text-[#17211D] outline-none transition placeholder:text-[#89938F] focus:border-[#007A58] focus:ring-4 focus:ring-[#007A58]/10"
                                    />

                                </div>
                            </div>

                            <button
                                type="submit"
                                disabled={isSubmitting}
                                className="flex h-[46px] w-full items-center justify-center gap-2 rounded-lg bg-[#007A58] px-5 text-[14px] font-semibold text-white transition-colors hover:bg-[#00664A] active:bg-[#00523C] disabled:cursor-not-allowed disabled:opacity-60"
                            >
                                {isSubmitting ? (
                                    <>
                                        <Loader2 className="size-4 animate-spin" />
                                        Verifying and updating
                                    </>
                                ) : (
                                    <>
                                        Update password
                                        <ArrowRight className="size-4" />
                                    </>
                                )}
                            </button>

                        </form>

                        <p className="mt-7 text-center text-[12px] text-[#66736E]">
                            Remember your password?{" "}

                            <Link
                                href="/login"
                                className="font-semibold text-[#007A58] hover:text-[#00664A]"
                            >
                                Sign in
                            </Link>
                        </p>

                    </div>
                </section>

            </div>
        </main>
    );
}
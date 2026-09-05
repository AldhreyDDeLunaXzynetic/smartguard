"use client";

import Link from "next/link";

import {
    FormEvent,
    useMemo,
    useState,
} from "react";

import {
    ArrowLeft,
    CheckCircle2,
    KeyRound,
    Loader2,
    Mail,
    ShieldCheck,
} from "lucide-react";

import { createClient } from "@/lib/supabase/client";

const SITE_URL =
    process.env.NEXT_PUBLIC_SITE_URL ||
    "https://smartguard.xzynetic.engineer";

export default function ForgotPasswordPage() {
    const supabase = useMemo(
        () => createClient(),
        [],
    );

    const [email, setEmail] =
        useState("");

    const [
        isSubmitting,
        setIsSubmitting,
    ] = useState(false);

    const [sent, setSent] =
        useState(false);

    const [
        errorMessage,
        setErrorMessage,
    ] = useState("");

    async function handleSubmit(
        event: FormEvent<HTMLFormElement>,
    ) {
        event.preventDefault();

        setErrorMessage("");

        const normalizedEmail =
            email
                .trim()
                .toLowerCase();

        if (!normalizedEmail) {
            setErrorMessage(
                "Enter your email address.",
            );

            return;
        }

        setIsSubmitting(true);

        try {
            /*
             * The reset email template uses:
             *
             * {{ .RedirectTo }}
             *
             * Therefore Supabase must receive:
             *
             * https://smartguard.xzynetic.engineer/update-password
             */
            const redirectTo =
                `${SITE_URL}/update-password`;

            const { error } =
                await supabase.auth.resetPasswordForEmail(
                    normalizedEmail,
                    {
                        redirectTo,
                    },
                );

            if (error) {
                /*
                 * Use warn rather than console.error
                 * so recoverable Auth errors do not
                 * create a large Next.js dev overlay.
                 */
                console.warn(
                    "SmartGuard password reset request:",
                    {
                        message: error.message,
                        code: error.code,
                    },
                );

                setErrorMessage(
                    error.message ||
                    "Unable to send the password-reset code. Please try again.",
                );

                return;
            }

            /*
             * Keep this generic so SmartGuard does
             * not reveal whether an email address
             * exists in the Auth database.
             */
            setSent(true);
        } catch (error) {
            console.warn(
                "Unexpected SmartGuard password reset error:",
                error,
            );

            setErrorMessage(
                "Unable to send the password-reset code. Please try again.",
            );
        } finally {
            setIsSubmitting(false);
        }
    }

    return (
        <main className="min-h-screen bg-[#F7F9F8]">

            <div className="grid min-h-screen lg:grid-cols-[44%_56%]">

                {/* =================================================
            LEFT SIDE
            ================================================= */}

                <section className="relative hidden overflow-hidden bg-[#0A1411] lg:flex lg:flex-col">

                    {/* AMBIENT LIGHT */}

                    <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-0"
                        style={{
                            background:
                                "radial-gradient(circle at 75% 45%, rgba(16,185,129,0.13), transparent 45%)",
                        }}
                    />

                    {/* BRAND */}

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

                    {/* HERO */}

                    <div className="relative z-10 flex flex-1 items-center px-12 xl:px-16">

                        <div className="max-w-[480px]">

                            <p className="mb-4 text-[11px] font-semibold uppercase tracking-[0.17em] text-[#A7F3D5]">
                                Account recovery
                            </p>

                            <h1 className="text-[46px] font-semibold leading-[1.06] tracking-[-0.045em] text-white">
                                Restore access.

                                <span className="mt-1 block text-[#34D399]">
                                    Stay protected.
                                </span>
                            </h1>

                            <p className="mt-6 max-w-[430px] text-[14px] leading-7 text-[#B2C0BA]">
                                SmartGuard password recovery uses a secure,
                                time-limited verification code sent to your
                                registered email address.
                            </p>

                            {/* SECURITY NOTE */}

                            <div className="mt-9 max-w-[430px] border-t border-white/10 pt-5">

                                <div className="flex items-start gap-3">

                                    <KeyRound
                                        className="mt-0.5 size-[16px] shrink-0 text-[#34D399]"
                                        strokeWidth={1.8}
                                    />

                                    <p className="text-[11px] leading-5 text-[#93A59E]">
                                        Your verification code is temporary and should
                                        never be shared with anyone.
                                    </p>

                                </div>

                            </div>

                        </div>

                    </div>

                    {/* FOOTER */}

                    <footer className="relative z-10 px-12 pb-10 text-[10px] text-[#82938C] xl:px-16">
                        SmartGuard / Xzynetic
                    </footer>

                </section>

                {/* =================================================
            RIGHT SIDE
            ================================================= */}

                <section className="flex min-h-screen bg-[#F7F9F8]">

                    <div className="mx-auto flex w-full max-w-[440px] flex-col justify-center px-6 py-10 sm:px-8">

                        {/* BACK */}

                        <Link
                            href="/login"
                            className="mb-10 inline-flex w-fit items-center gap-2 text-[12px] font-semibold text-[#66736E] transition-colors hover:text-[#17211D]"
                        >
                            <ArrowLeft
                                className="size-4"
                                strokeWidth={1.8}
                            />

                            Back to sign in
                        </Link>

                        {!sent ? (
                            <>

                                {/* HEADER */}

                                <div className="mb-8">

                                    <p className="mb-2 text-[12px] font-semibold text-[#007A58]">
                                        Password recovery
                                    </p>

                                    <h2 className="text-[32px] font-semibold tracking-[-0.04em] text-[#17211D]">
                                        Reset your password
                                    </h2>

                                    <p className="mt-3 text-[14px] leading-6 text-[#66736E]">
                                        Enter the email address associated with your
                                        SmartGuard account. We&apos;ll send a secure
                                        verification code to that address.
                                    </p>

                                </div>

                                {/* ERROR */}

                                {errorMessage ? (
                                    <div
                                        role="alert"
                                        className="mb-5 rounded-[10px] border border-[#F3B9B9] bg-[#FFF1F1] px-4 py-3.5 text-[13px] leading-5 text-[#8B2020]"
                                    >
                                        {errorMessage}
                                    </div>
                                ) : null}

                                {/* FORM */}

                                <form
                                    onSubmit={handleSubmit}
                                    className="space-y-5"
                                >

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
                                                name="email"
                                                type="email"
                                                required
                                                autoComplete="email"
                                                inputMode="email"
                                                value={email}
                                                onChange={(event) =>
                                                    setEmail(
                                                        event.target.value,
                                                    )
                                                }
                                                placeholder="name@example.com"
                                                className="
                          h-[46px]
                          w-full
                          rounded-lg
                          border
                          border-[#D9E1DE]
                          bg-white
                          pl-10
                          pr-4
                          text-[14px]
                          text-[#17211D]
                          outline-none
                          transition
                          placeholder:text-[#89938F]
                          hover:border-[#B7C3BE]
                          focus:border-[#007A58]
                          focus:ring-4
                          focus:ring-[#007A58]/10
                        "
                                            />

                                        </div>

                                    </div>

                                    {/* SUBMIT */}

                                    <button
                                        type="submit"
                                        disabled={isSubmitting}
                                        className="
                      flex
                      h-[46px]
                      w-full
                      items-center
                      justify-center
                      gap-2
                      rounded-lg
                      border
                      border-[#007A58]
                      bg-[#007A58]
                      px-5
                      text-[14px]
                      font-semibold
                      text-white
                      transition-colors
                      hover:border-[#00664A]
                      hover:bg-[#00664A]
                      active:border-[#00523C]
                      active:bg-[#00523C]
                      disabled:cursor-not-allowed
                      disabled:opacity-60
                    "
                                    >

                                        {isSubmitting ? (
                                            <>
                                                <Loader2 className="size-4 animate-spin" />
                                                Sending reset code
                                            </>
                                        ) : (
                                            <>
                                                <Mail className="size-4" />
                                                Send reset code
                                            </>
                                        )}

                                    </button>

                                </form>

                            </>
                        ) : (
                            /* =================================================
                               SENT STATE
                               ================================================= */

                            <div>

                                <div className="mb-6 flex size-12 items-center justify-center rounded-[12px] bg-[#D1FAE9] text-[#007A58]">
                                    <CheckCircle2
                                        className="size-6"
                                        strokeWidth={1.8}
                                    />
                                </div>

                                <p className="mb-2 text-[12px] font-semibold text-[#007A58]">
                                    Verification code sent
                                </p>

                                <h2 className="text-[30px] font-semibold tracking-[-0.04em] text-[#17211D]">
                                    Check your inbox
                                </h2>

                                <p className="mt-4 text-[14px] leading-6 text-[#66736E]">
                                    If a SmartGuard account exists for that email
                                    address, we&apos;ve sent a password-reset
                                    verification code.
                                </p>

                                <div className="mt-6 rounded-[10px] border border-[#A7F3D5] bg-[#ECFDF7] px-4 py-4">

                                    <div className="flex items-start gap-3">

                                        <KeyRound
                                            className="mt-0.5 size-[17px] shrink-0 text-[#007A58]"
                                            strokeWidth={1.8}
                                        />

                                        <p className="text-[12px] leading-5 text-[#33413C]">
                                            Open the newest SmartGuard email, copy the
                                            verification code, then select
                                            <strong> Reset my password</strong> to continue.
                                        </p>

                                    </div>

                                </div>

                                <p className="mt-5 text-[12px] leading-5 text-[#82938C]">
                                    The reset email will take you to SmartGuard&apos;s
                                    secure password update page.
                                </p>

                                <Link
                                    href="/login"
                                    className="
                    mt-8
                    inline-flex
                    h-[44px]
                    items-center
                    justify-center
                    rounded-lg
                    border
                    border-[#D9E1DE]
                    bg-white
                    px-5
                    text-[13px]
                    font-semibold
                    text-[#17211D]
                    transition
                    hover:border-[#B7C3BE]
                  "
                                >
                                    Return to sign in
                                </Link>

                            </div>
                        )}

                    </div>

                </section>

            </div>

        </main>
    );
}
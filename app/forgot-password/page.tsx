"use client";

import Link from "next/link";
import { FormEvent, useMemo, useState } from "react";

import {
    ArrowLeft,
    CheckCircle2,
    Loader2,
    Mail,
    ShieldCheck,
} from "lucide-react";

import { createClient } from "@/lib/supabase/client";

const SITE_URL =
    process.env.NEXT_PUBLIC_SITE_URL ||
    "https://smartguard.xzynetic.engineer";

export default function ForgotPasswordPage() {
    const supabase = useMemo(() => createClient(), []);

    const [email, setEmail] = useState("");
    const [isSubmitting, setIsSubmitting] =
        useState(false);

    const [sent, setSent] = useState(false);

    const [errorMessage, setErrorMessage] =
        useState("");

    async function handleSubmit(
        event: FormEvent<HTMLFormElement>,
    ) {
        event.preventDefault();

        setErrorMessage("");

        const normalizedEmail = email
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
             * IMPORTANT:
             * Never use window.location.origin here.
             *
             * We always want email links to return to the
             * public SmartGuard domain.
             */
            const redirectTo =
                `${SITE_URL}/auth/callback?next=/update-password`;

            const { error } =
                await supabase.auth.resetPasswordForEmail(
                    normalizedEmail,
                    {
                        redirectTo,
                    },
                );

            if (error) {
                console.error(
                    "SmartGuard password reset error:",
                    error,
                );

                setErrorMessage(
                    error.message ||
                    "Unable to send the reset email. Please try again.",
                );

                return;
            }

            /*
             * Keep this generic so we do not expose whether
             * a particular email address is registered.
             */
            setSent(true);
        } catch (error) {
            console.error(
                "SmartGuard password reset error:",
                error,
            );

            setErrorMessage(
                "Unable to send the reset email. Please try again.",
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
                                Account recovery
                            </p>

                            <h1 className="text-[46px] font-semibold leading-[1.06] tracking-[-0.045em] text-white">
                                Restore access.
                                <span className="mt-1 block text-[#34D399]">
                                    Stay protected.
                                </span>
                            </h1>

                            <p className="mt-6 max-w-[430px] text-[14px] leading-7 text-[#B2C0BA]">
                                SmartGuard password recovery uses a
                                secure, time-limited link sent to your
                                registered email address.
                            </p>
                        </div>
                    </div>

                    <footer className="relative z-10 px-12 pb-10 text-[10px] text-[#82938C] xl:px-16">
                        SmartGuard / Xzynetic
                    </footer>
                </section>

                {/* RIGHT SIDE */}

                <section className="flex min-h-screen bg-[#F7F9F8]">
                    <div className="mx-auto flex w-full max-w-[440px] flex-col justify-center px-6 py-10 sm:px-8">

                        <Link
                            href="/login"
                            className="mb-10 inline-flex w-fit items-center gap-2 text-[12px] font-semibold text-[#66736E] transition-colors hover:text-[#17211D]"
                        >
                            <ArrowLeft className="size-4" />
                            Back to sign in
                        </Link>

                        {!sent ? (
                            <>
                                <div className="mb-8">
                                    <p className="mb-2 text-[12px] font-semibold text-[#007A58]">
                                        Password recovery
                                    </p>

                                    <h2 className="text-[32px] font-semibold tracking-[-0.04em] text-[#17211D]">
                                        Reset your password
                                    </h2>

                                    <p className="mt-3 text-[14px] leading-6 text-[#66736E]">
                                        Enter the email address associated
                                        with your SmartGuard account.
                                    </p>
                                </div>

                                {errorMessage ? (
                                    <div
                                        role="alert"
                                        className="mb-5 rounded-[10px] border border-[#F3B9B9] bg-[#FFF1F1] px-4 py-3.5 text-[13px] leading-5 text-[#8B2020]"
                                    >
                                        {errorMessage}
                                    </div>
                                ) : null}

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
                                                className="h-[46px] w-full rounded-lg border border-[#D9E1DE] bg-white pl-10 pr-4 text-[14px] text-[#17211D] outline-none transition placeholder:text-[#89938F] hover:border-[#B7C3BE] focus:border-[#007A58] focus:ring-4 focus:ring-[#007A58]/10"
                                            />
                                        </div>
                                    </div>

                                    <button
                                        type="submit"
                                        disabled={isSubmitting}
                                        className="flex h-[46px] w-full items-center justify-center gap-2 rounded-lg border border-[#007A58] bg-[#007A58] px-5 text-[14px] font-semibold text-white transition-colors hover:border-[#00664A] hover:bg-[#00664A] active:bg-[#00523C] disabled:cursor-not-allowed disabled:opacity-60"
                                    >
                                        {isSubmitting ? (
                                            <>
                                                <Loader2 className="size-4 animate-spin" />
                                                Sending reset link
                                            </>
                                        ) : (
                                            <>
                                                <Mail className="size-4" />
                                                Send reset link
                                            </>
                                        )}
                                    </button>
                                </form>
                            </>
                        ) : (
                            <div>
                                <div className="mb-6 flex size-12 items-center justify-center rounded-[12px] bg-[#D1FAE9] text-[#007A58]">
                                    <CheckCircle2 className="size-6" />
                                </div>

                                <p className="mb-2 text-[12px] font-semibold text-[#007A58]">
                                    Email sent
                                </p>

                                <h2 className="text-[30px] font-semibold tracking-[-0.04em] text-[#17211D]">
                                    Check your inbox
                                </h2>

                                <p className="mt-4 text-[14px] leading-6 text-[#66736E]">
                                    If an account exists for that email
                                    address, SmartGuard has sent a
                                    password-reset link.
                                </p>

                                <p className="mt-3 text-[13px] leading-6 text-[#66736E]">
                                    Open the email and follow the reset
                                    link to choose a new password.
                                </p>

                                <Link
                                    href="/login"
                                    className="mt-8 inline-flex h-[44px] items-center justify-center rounded-lg border border-[#D9E1DE] bg-white px-5 text-[13px] font-semibold text-[#17211D] transition hover:border-[#B7C3BE]"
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
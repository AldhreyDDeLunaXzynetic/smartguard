"use client";

import {
    FormEvent,
    useState,
} from "react";

import {
    CheckCircle2,
    Loader2,
    Mail,
} from "lucide-react";

import {
    motion,
} from "motion/react";

import {
    createClient,
} from "@/lib/supabase/client";

export function ForgotPasswordForm() {
    const [
        email,
        setEmail,
    ] = useState("");

    const [
        loading,
        setLoading,
    ] = useState(false);

    const [
        error,
        setError,
    ] =
        useState<string | null>(
            null
        );

    const [
        sent,
        setSent,
    ] =
        useState(false);

    async function handleSubmit(
        event: FormEvent<HTMLFormElement>
    ) {
        event.preventDefault();

        if (loading) {
            return;
        }

        setLoading(true);
        setError(null);

        try {
            const supabase =
                createClient();

            const redirectTo =
                `${window.location.origin}/auth/callback?next=/update-password`;

            const {
                error:
                resetError,
            } =
                await supabase.auth
                    .resetPasswordForEmail(
                        email.trim(),
                        {
                            redirectTo,
                        }
                    );

            if (resetError) {
                setError(
                    resetError.message
                );

                return;
            }

            /*
             * Keep this generic.
             *
             * Do not reveal whether an email exists.
             */
            setSent(true);
        } catch (
        unknownError
        ) {
            console.warn(
                "[SmartGuard] Password recovery request failed:",
                unknownError
            );

            setError(
                "Unable to send the recovery request right now."
            );
        } finally {
            setLoading(false);
        }
    }

    if (sent) {
        return (
            <div className="mt-8 rounded-2xl border border-emerald-200 bg-emerald-50 p-5">
                <div className="flex gap-3">
                    <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />

                    <div>
                        <p className="font-semibold text-emerald-800">
                            Check your email
                        </p>

                        <p className="mt-1 text-sm leading-6 text-emerald-700">
                            If a SmartGuard account
                            exists for that email,
                            a password recovery link
                            has been sent.
                        </p>
                    </div>
                </div>
            </div>
        );
    }

    return (
        <motion.form
            initial={{
                opacity: 0,
                y: 10,
            }}
            animate={{
                opacity: 1,
                y: 0,
            }}
            onSubmit={
                handleSubmit
            }
            className="mt-8 space-y-5"
        >
            <div>
                <label
                    htmlFor="recovery-email"
                    className="mb-2 block text-sm font-semibold text-slate-700"
                >
                    Email address
                </label>

                <div className="relative">
                    <Mail className="absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />

                    <input
                        id="recovery-email"
                        type="email"
                        required
                        autoComplete="email"
                        value={email}
                        onChange={(
                            event
                        ) =>
                            setEmail(
                                event.target.value
                            )
                        }
                        placeholder="you@example.com"
                        className="h-13 w-full rounded-xl border border-slate-200 bg-white pl-12 pr-4 text-sm outline-none transition focus:border-emerald-500 focus:ring-4 focus:ring-emerald-500/10"
                    />
                </div>
            </div>

            {error && (
                <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                    {error}
                </div>
            )}

            <button
                type="submit"
                disabled={loading}
                className="flex h-13 w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 text-sm font-bold text-white transition hover:bg-emerald-700 disabled:opacity-60"
            >
                {loading ? (
                    <>
                        <Loader2 className="h-4 w-4 animate-spin" />

                        Sending recovery email...
                    </>
                ) : (
                    "Send password reset link"
                )}
            </button>
        </motion.form>
    );
}
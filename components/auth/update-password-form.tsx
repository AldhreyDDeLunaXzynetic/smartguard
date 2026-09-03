"use client";

import {
    FormEvent,
    useState,
} from "react";

import {
    Eye,
    EyeOff,
    Loader2,
    LockKeyhole,
} from "lucide-react";

import {
    useRouter,
} from "next/navigation";

import {
    createClient,
} from "@/lib/supabase/client";

export function UpdatePasswordForm() {
    const router =
        useRouter();

    const [
        password,
        setPassword,
    ] =
        useState("");

    const [
        confirmPassword,
        setConfirmPassword,
    ] =
        useState("");

    const [
        showPassword,
        setShowPassword,
    ] =
        useState(false);

    const [
        loading,
        setLoading,
    ] =
        useState(false);

    const [
        error,
        setError,
    ] =
        useState<string | null>(
            null
        );

    async function handleSubmit(
        event: FormEvent<HTMLFormElement>
    ) {
        event.preventDefault();

        setError(null);

        if (
            password.length < 8
        ) {
            setError(
                "Password must contain at least 8 characters."
            );

            return;
        }

        if (
            !/[A-Z]/.test(
                password
            ) ||
            !/[a-z]/.test(
                password
            ) ||
            !/[0-9]/.test(
                password
            )
        ) {
            setError(
                "Password must contain uppercase, lowercase and a number."
            );

            return;
        }

        if (
            password !==
            confirmPassword
        ) {
            setError(
                "Passwords do not match."
            );

            return;
        }

        setLoading(true);

        try {
            const supabase =
                createClient();

            const {
                error:
                updateError,
            } =
                await supabase.auth.updateUser(
                    {
                        password,
                    }
                );

            if (updateError) {
                setError(
                    updateError.message
                );

                return;
            }

            /*
             * For a recovery operation,
             * terminate sessions after the password changes.
             */
            await supabase.auth.signOut({
                scope: "global",
            });

            router.replace(
                "/login?password=updated"
            );

            router.refresh();
        } catch (
        unknownError
        ) {
            console.warn(
                "[SmartGuard] Password update failed:",
                unknownError
            );

            setError(
                "Unable to update the password."
            );
        } finally {
            setLoading(false);
        }
    }

    return (
        <form
            onSubmit={
                handleSubmit
            }
            className="mt-8 space-y-5"
        >
            <div>
                <label
                    htmlFor="new-password"
                    className="mb-2 block text-sm font-semibold text-slate-700"
                >
                    New password
                </label>

                <div className="relative">
                    <LockKeyhole className="absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />

                    <input
                        id="new-password"
                        type={
                            showPassword
                                ? "text"
                                : "password"
                        }
                        required
                        autoComplete="new-password"
                        value={password}
                        onChange={(
                            event
                        ) =>
                            setPassword(
                                event.target.value
                            )
                        }
                        className="h-13 w-full rounded-xl border border-slate-200 pl-12 pr-12 outline-none focus:border-emerald-500 focus:ring-4 focus:ring-emerald-500/10"
                    />

                    <button
                        type="button"
                        onClick={() =>
                            setShowPassword(
                                (value) =>
                                    !value
                            )
                        }
                        className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400"
                    >
                        {showPassword ? (
                            <EyeOff className="h-5 w-5" />
                        ) : (
                            <Eye className="h-5 w-5" />
                        )}
                    </button>
                </div>
            </div>

            <div>
                <label
                    htmlFor="confirm-new-password"
                    className="mb-2 block text-sm font-semibold text-slate-700"
                >
                    Confirm new password
                </label>

                <div className="relative">
                    <LockKeyhole className="absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />

                    <input
                        id="confirm-new-password"
                        type="password"
                        required
                        autoComplete="new-password"
                        value={
                            confirmPassword
                        }
                        onChange={(
                            event
                        ) =>
                            setConfirmPassword(
                                event.target.value
                            )
                        }
                        className="h-13 w-full rounded-xl border border-slate-200 pl-12 pr-4 outline-none focus:border-emerald-500 focus:ring-4 focus:ring-emerald-500/10"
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

                        Updating password...
                    </>
                ) : (
                    "Update password"
                )}
            </button>
        </form>
    );
}
"use client";

import {
    FormEvent,
    useState,
} from "react";

import {
    CheckCircle2,
    Eye,
    EyeOff,
    Loader2,
    LockKeyhole,
    Mail,
    User,
} from "lucide-react";

import {
    useRouter,
} from "next/navigation";

import {
    motion,
} from "motion/react";

import {
    z,
} from "zod";

import {
    createClient,
} from "@/lib/supabase/client";

const signupSchema = z
    .object({
        fullName: z
            .string()
            .trim()
            .min(
                2,
                "Please enter your full name."
            )
            .max(
                80,
                "Name is too long."
            ),

        email: z
            .string()
            .trim()
            .email(
                "Please enter a valid email address."
            ),

        password: z
            .string()
            .min(
                8,
                "Password must be at least 8 characters."
            )
            .regex(
                /[a-z]/,
                "Password must contain a lowercase letter."
            )
            .regex(
                /[A-Z]/,
                "Password must contain an uppercase letter."
            )
            .regex(
                /[0-9]/,
                "Password must contain a number."
            ),

        confirmPassword:
            z.string(),
    })
    .refine(
        (values) =>
            values.password ===
            values.confirmPassword,
        {
            message:
                "Passwords do not match.",

            path: [
                "confirmPassword",
            ],
        }
    );

export function SignupForm() {
    const router =
        useRouter();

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
        showConfirmPassword,
        setShowConfirmPassword,
    ] = useState(false);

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
        successMessage,
        setSuccessMessage,
    ] =
        useState<string | null>(
            null
        );

    async function handleSubmit(
        event: FormEvent<HTMLFormElement>
    ) {
        event.preventDefault();

        if (loading) {
            return;
        }

        setError(null);
        setSuccessMessage(null);

        const validation =
            signupSchema.safeParse({
                fullName,
                email,
                password,
                confirmPassword,
            });

        if (
            !validation.success
        ) {
            setError(
                validation.error
                    .issues[0]
                    ?.message ??
                "Please check your information."
            );

            return;
        }

        setLoading(true);

        try {
            const supabase =
                createClient();

            /*
             * After email confirmation:
             *
             * Supabase
             *   ↓
             * /auth/callback
             *   ↓
             * exchange code for session
             *   ↓
             * /dashboard
             */
            const confirmationUrl =
                `${window.location.origin}/auth/callback?next=/dashboard`;

            const {
                data,
                error:
                signupError,
            } =
                await supabase.auth.signUp(
                    {
                        email:
                            validation.data.email,

                        password:
                            validation.data
                                .password,

                        options: {
                            emailRedirectTo:
                                confirmationUrl,

                            data: {
                                full_name:
                                    validation.data
                                        .fullName,
                            },
                        },
                    }
                );

            if (signupError) {
                setError(
                    signupError.message ||
                    "Unable to create your account."
                );

                return;
            }

            /*
             * If email confirmation is disabled,
             * a session may be created immediately.
             */
            if (data.session) {
                router.replace(
                    "/dashboard"
                );

                router.refresh();

                return;
            }

            /*
             * Confirmation is enabled.
             */
            setSuccessMessage(
                "Account created. Check your email and confirm your SmartGuard account before signing in."
            );

            setPassword("");
            setConfirmPassword("");
        } catch (
        unknownError
        ) {
            console.warn(
                "[SmartGuard] Signup failed:",
                unknownError
            );

            setError(
                "SmartGuard could not create your account. Please try again."
            );
        } finally {
            setLoading(false);
        }
    }

    return (
        <motion.form
            initial={{
                opacity: 0,
                y: 12,
            }}
            animate={{
                opacity: 1,
                y: 0,
            }}
            transition={{
                duration: 0.45,
                ease: "easeOut",
            }}
            onSubmit={
                handleSubmit
            }
            className="mt-8 space-y-5"
        >
            {/* NAME */}

            <div>
                <label
                    htmlFor="fullName"
                    className="mb-2 block text-sm font-semibold text-slate-700"
                >
                    Full name
                </label>

                <div className="relative">
                    <User className="absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />

                    <input
                        id="fullName"
                        type="text"
                        required
                        autoComplete="name"
                        value={fullName}
                        onChange={(
                            event
                        ) =>
                            setFullName(
                                event.target.value
                            )
                        }
                        placeholder="Enter your full name"
                        className="h-13 w-full rounded-xl border border-slate-200 bg-white pl-12 pr-4 text-sm outline-none transition focus:border-emerald-500 focus:ring-4 focus:ring-emerald-500/10"
                    />
                </div>
            </div>

            {/* EMAIL */}

            <div>
                <label
                    htmlFor="signup-email"
                    className="mb-2 block text-sm font-semibold text-slate-700"
                >
                    Email address
                </label>

                <div className="relative">
                    <Mail className="absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />

                    <input
                        id="signup-email"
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

            {/* PASSWORD */}

            <div>
                <label
                    htmlFor="signup-password"
                    className="mb-2 block text-sm font-semibold text-slate-700"
                >
                    Password
                </label>

                <div className="relative">
                    <LockKeyhole className="absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />

                    <input
                        id="signup-password"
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
                        placeholder="Create a strong password"
                        className="h-13 w-full rounded-xl border border-slate-200 bg-white pl-12 pr-12 text-sm outline-none transition focus:border-emerald-500 focus:ring-4 focus:ring-emerald-500/10"
                    />

                    <button
                        type="button"
                        onClick={() =>
                            setShowPassword(
                                (current) =>
                                    !current
                            )
                        }
                        className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400 transition hover:text-slate-700"
                    >
                        {showPassword ? (
                            <EyeOff className="h-5 w-5" />
                        ) : (
                            <Eye className="h-5 w-5" />
                        )}
                    </button>
                </div>

                <p className="mt-2 text-xs leading-5 text-slate-400">
                    At least 8 characters,
                    including uppercase,
                    lowercase and a number.
                </p>
            </div>

            {/* CONFIRM */}

            <div>
                <label
                    htmlFor="confirm-password"
                    className="mb-2 block text-sm font-semibold text-slate-700"
                >
                    Confirm password
                </label>

                <div className="relative">
                    <LockKeyhole className="absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />

                    <input
                        id="confirm-password"
                        type={
                            showConfirmPassword
                                ? "text"
                                : "password"
                        }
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
                        placeholder="Enter password again"
                        className="h-13 w-full rounded-xl border border-slate-200 bg-white pl-12 pr-12 text-sm outline-none transition focus:border-emerald-500 focus:ring-4 focus:ring-emerald-500/10"
                    />

                    <button
                        type="button"
                        onClick={() =>
                            setShowConfirmPassword(
                                (current) =>
                                    !current
                            )
                        }
                        className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400"
                    >
                        {showConfirmPassword ? (
                            <EyeOff className="h-5 w-5" />
                        ) : (
                            <Eye className="h-5 w-5" />
                        )}
                    </button>
                </div>
            </div>

            {/* ERROR */}

            {error && (
                <div
                    role="alert"
                    className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700"
                >
                    {error}
                </div>
            )}

            {/* SUCCESS */}

            {successMessage && (
                <div className="flex gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm leading-6 text-emerald-700">
                    <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0" />

                    {successMessage}
                </div>
            )}

            <motion.button
                whileHover={{
                    y: -1,
                }}
                whileTap={{
                    scale: 0.985,
                }}
                disabled={loading}
                type="submit"
                className="flex h-13 w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 text-sm font-bold text-white shadow-lg shadow-emerald-600/20 transition hover:bg-emerald-700 disabled:opacity-60"
            >
                {loading ? (
                    <>
                        <Loader2 className="h-4 w-4 animate-spin" />

                        Creating account...
                    </>
                ) : (
                    "Create SmartGuard Account"
                )}
            </motion.button>
        </motion.form>
    );
}
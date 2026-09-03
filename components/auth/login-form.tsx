"use client";

import {
    FormEvent,
    useEffect,
    useState,
} from "react";

import {
    CheckCircle2,
    Eye,
    EyeOff,
    Loader2,
    LockKeyhole,
    Mail,
    RefreshCw,
    ShieldCheck,
} from "lucide-react";

import {
    useRouter,
    useSearchParams,
} from "next/navigation";

import {
    AnimatePresence,
    motion,
} from "motion/react";

import {
    createClient,
} from "@/lib/supabase/client";

export function LoginForm() {
    const router =
        useRouter();

    const searchParams =
        useSearchParams();

    const [
        email,
        setEmail,
    ] = useState("");

    const [
        password,
        setPassword,
    ] = useState("");

    const [
        showPassword,
        setShowPassword,
    ] = useState(false);

    const [
        loading,
        setLoading,
    ] = useState(false);

    const [
        resending,
        setResending,
    ] = useState(false);

    const [
        error,
        setError,
    ] =
        useState<string | null>(
            null
        );

    const [
        infoMessage,
        setInfoMessage,
    ] =
        useState<string | null>(
            null
        );

    const [
        verificationRequired,
        setVerificationRequired,
    ] = useState(false);

    const [
        resendSuccess,
        setResendSuccess,
    ] = useState(false);

    const [
        resendCooldown,
        setResendCooldown,
    ] = useState(0);

    /*
     * ==========================================================
     * LOAD PENDING VERIFICATION STATE
     * ==========================================================
     *
     * IMPORTANT:
     *
     * We do NOT require ?verification=sent for this.
     *
     * If signup happened earlier in this browser, the login
     * page immediately recognizes that the account is waiting
     * for email verification.
     */

    useEffect(() => {
        const pendingEmail =
            window.sessionStorage.getItem(
                "smartguard_pending_verification_email"
            );

        const verification =
            searchParams.get(
                "verification"
            );

        const verified =
            searchParams.get(
                "verified"
            );

        const passwordStatus =
            searchParams.get(
                "password"
            );

        /*
         * Successful verification overrides
         * pending verification state.
         */
        if (
            verified === "true"
        ) {
            window.sessionStorage.removeItem(
                "smartguard_pending_verification_email"
            );

            setVerificationRequired(
                false
            );

            setInfoMessage(
                "Your email has been verified successfully. You can now sign in to SmartGuard."
            );

            return;
        }

        /*
         * Password successfully updated.
         */
        if (
            passwordStatus ===
            "updated"
        ) {
            setVerificationRequired(
                false
            );

            setInfoMessage(
                "Your password was updated successfully. Sign in using your new password."
            );

            return;
        }

        /*
         * Pending signup exists in this browser.
         */
        if (pendingEmail) {
            setEmail(
                pendingEmail
            );

            setVerificationRequired(
                true
            );

            setInfoMessage(
                "We already sent a SmartGuard verification email to this address. Please confirm your email before signing in. Check your inbox and your spam or junk folder."
            );

            return;
        }

        /*
         * Signup explicitly redirected here.
         */
        if (
            verification ===
            "sent"
        ) {
            setVerificationRequired(
                true
            );

            setInfoMessage(
                "We sent your SmartGuard verification email. Please confirm your email before signing in. Check your inbox and your spam or junk folder."
            );
        }
    }, [
        searchParams,
    ]);

    /*
     * ==========================================================
     * RESEND COUNTDOWN
     * ==========================================================
     */

    useEffect(() => {
        if (
            resendCooldown <= 0
        ) {
            return;
        }

        const timer =
            window.setInterval(() => {
                setResendCooldown(
                    (current) =>
                        Math.max(
                            0,
                            current - 1
                        )
                );
            }, 1000);

        return () => {
            window.clearInterval(
                timer
            );
        };
    }, [
        resendCooldown,
    ]);

    /*
     * ==========================================================
     * LOGIN
     * ==========================================================
     */

    async function handleSubmit(
        event: FormEvent<HTMLFormElement>
    ) {
        event.preventDefault();

        if (loading) {
            return;
        }

        setLoading(true);

        setError(null);
        setResendSuccess(false);

        const normalizedEmail =
            email
                .trim()
                .toLowerCase();

        if (!normalizedEmail) {
            setError(
                "Please enter your email address."
            );

            setLoading(false);

            return;
        }

        if (!password) {
            setError(
                "Please enter your password."
            );

            setLoading(false);

            return;
        }

        try {
            const supabase =
                createClient();

            const {
                data,
                error:
                signInError,
            } =
                await supabase.auth
                    .signInWithPassword({
                        email:
                            normalizedEmail,

                        password,
                    });

            /*
             * ======================================================
             * SIGN IN ERROR
             * ======================================================
             */

            if (signInError) {
                console.warn(
                    "[SmartGuard Auth]",
                    {
                        code:
                            signInError.code,
                        status:
                            signInError.status,
                        message:
                            signInError.message,
                    }
                );

                /*
                 * ----------------------------------------------------
                 * SUPABASE CONFIRMS:
                 * THIS ACCOUNT IS NOT EMAIL VERIFIED
                 * ----------------------------------------------------
                 */

                if (
                    signInError.code ===
                    "email_not_confirmed"
                ) {
                    window.sessionStorage.setItem(
                        "smartguard_pending_verification_email",
                        normalizedEmail
                    );

                    setEmail(
                        normalizedEmail
                    );

                    setVerificationRequired(
                        true
                    );

                    setInfoMessage(
                        "Your SmartGuard account exists, but your email is not verified yet. We already sent a verification email. Please check your inbox and your spam or junk folder. If you did not receive it, you can resend it below."
                    );

                    setError(null);

                    setPassword("");

                    return;
                }

                /*
                 * ----------------------------------------------------
                 * IMPORTANT FALLBACK
                 * ----------------------------------------------------
                 *
                 * If this browser KNOWS this account just signed up
                 * and is still pending verification, do not replace
                 * the useful verification message with generic
                 * "incorrect credentials".
                 *
                 * This directly addresses the behavior you saw.
                 */

                const pendingEmail =
                    window.sessionStorage.getItem(
                        "smartguard_pending_verification_email"
                    );

                if (
                    pendingEmail &&
                    pendingEmail.toLowerCase() ===
                    normalizedEmail
                ) {
                    setVerificationRequired(
                        true
                    );

                    setInfoMessage(
                        "Your SmartGuard account is still awaiting email verification. We already sent a verification email to this address. Check your inbox and spam or junk folder, or resend the verification email below."
                    );

                    setError(null);

                    return;
                }

                /*
                 * ----------------------------------------------------
                 * ACTUAL INVALID CREDENTIALS
                 * ----------------------------------------------------
                 *
                 * If Supabase does not tell us the account is
                 * unconfirmed and there is no pending signup state,
                 * we keep the response generic for security.
                 */

                if (
                    signInError.code ===
                    "invalid_credentials"
                ) {
                    setVerificationRequired(
                        false
                    );

                    setInfoMessage(
                        null
                    );

                    setError(
                        "The email or password you entered is incorrect."
                    );

                    return;
                }

                /*
                 * Rate limiting.
                 */

                if (
                    signInError.status ===
                    429
                ) {
                    setError(
                        "Too many sign-in attempts. Please wait before trying again."
                    );

                    return;
                }

                setError(
                    signInError.message ||
                    "Unable to sign in to SmartGuard."
                );

                return;
            }

            /*
             * ======================================================
             * LOGIN SUCCESS
             * ======================================================
             */

            if (
                data.session &&
                data.user
            ) {
                window.sessionStorage.removeItem(
                    "smartguard_pending_verification_email"
                );

                setVerificationRequired(
                    false
                );

                setInfoMessage(
                    null
                );

                router.replace(
                    "/dashboard"
                );

                router.refresh();
            }
        } catch (
        unknownError
        ) {
            console.warn(
                "[SmartGuard] Sign-in failed:",
                unknownError
            );

            setError(
                "SmartGuard could not complete the sign-in request. Please try again."
            );
        } finally {
            setLoading(false);
        }
    }

    /*
     * ==========================================================
     * RESEND VERIFICATION EMAIL
     * ==========================================================
     */

    async function handleResendVerification() {
        if (
            resending ||
            resendCooldown > 0
        ) {
            return;
        }

        const normalizedEmail =
            email
                .trim()
                .toLowerCase();

        if (!normalizedEmail) {
            setError(
                "Enter your registered email address above first."
            );

            return;
        }

        setResending(true);

        setError(null);
        setResendSuccess(false);

        try {
            const supabase =
                createClient();

            const confirmationRedirect =
                `${window.location.origin}/login?verified=true`;

            const {
                error:
                resendError,
            } =
                await supabase.auth.resend({
                    type:
                        "signup",

                    email:
                        normalizedEmail,

                    options: {
                        emailRedirectTo:
                            confirmationRedirect,
                    },
                });

            if (resendError) {
                console.warn(
                    "[SmartGuard Resend]",
                    {
                        code:
                            resendError.code,
                        status:
                            resendError.status,
                        message:
                            resendError.message,
                    }
                );

                if (
                    resendError.status ===
                    429
                ) {
                    setError(
                        "A verification email was sent recently. Please wait before requesting another one."
                    );

                    return;
                }

                setError(
                    resendError.message ||
                    "Unable to resend the verification email."
                );

                return;
            }

            window.sessionStorage.setItem(
                "smartguard_pending_verification_email",
                normalizedEmail
            );

            setVerificationRequired(
                true
            );

            setResendSuccess(
                true
            );

            setResendCooldown(
                60
            );

            setInfoMessage(
                "We sent another SmartGuard verification email. Please check your inbox and your spam or junk folder."
            );
        } catch (
        unknownError
        ) {
            console.warn(
                "[SmartGuard] Verification resend failed:",
                unknownError
            );

            setError(
                "Unable to resend the verification email right now."
            );
        } finally {
            setResending(false);
        }
    }

    /*
     * ==========================================================
     * UI
     * ==========================================================
     */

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
            transition={{
                duration: 0.4,
            }}
            onSubmit={
                handleSubmit
            }
            className="mt-8 space-y-5"
        >
            {/* EMAIL */}

            <div>
                <label
                    htmlFor="login-email"
                    className="mb-2 block text-sm font-semibold text-slate-700"
                >
                    Email address
                </label>

                <div className="relative">
                    <Mail className="absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />

                    <input
                        id="login-email"
                        type="email"
                        required
                        autoComplete="email"
                        value={email}
                        onChange={(
                            event
                        ) => {
                            setEmail(
                                event.target.value
                            );

                            setResendSuccess(
                                false
                            );
                        }}
                        placeholder="you@example.com"
                        className="h-13 w-full rounded-xl border border-slate-200 bg-white pl-12 pr-4 text-sm text-slate-950 outline-none transition placeholder:text-slate-400 focus:border-emerald-500 focus:ring-4 focus:ring-emerald-500/10"
                    />
                </div>
            </div>

            {/* PASSWORD */}

            <div>
                <div className="mb-2 flex items-center justify-between">
                    <label
                        htmlFor="login-password"
                        className="block text-sm font-semibold text-slate-700"
                    >
                        Password
                    </label>

                    <button
                        type="button"
                        onClick={() =>
                            router.push(
                                "/forgot-password"
                            )
                        }
                        className="text-xs font-semibold text-emerald-600 transition hover:text-emerald-700"
                    >
                        Forgot password?
                    </button>
                </div>

                <div className="relative">
                    <LockKeyhole className="absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />

                    <input
                        id="login-password"
                        type={
                            showPassword
                                ? "text"
                                : "password"
                        }
                        required
                        autoComplete="current-password"
                        value={password}
                        onChange={(
                            event
                        ) =>
                            setPassword(
                                event.target.value
                            )
                        }
                        placeholder="Enter your password"
                        className="h-13 w-full rounded-xl border border-slate-200 bg-white pl-12 pr-12 text-sm text-slate-950 outline-none transition placeholder:text-slate-400 focus:border-emerald-500 focus:ring-4 focus:ring-emerald-500/10"
                    />

                    <button
                        type="button"
                        aria-label={
                            showPassword
                                ? "Hide password"
                                : "Show password"
                        }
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
            </div>

            {/* VERIFICATION PANEL */}

            <AnimatePresence>
                {verificationRequired &&
                    infoMessage && (
                        <motion.div
                            initial={{
                                opacity: 0,
                                y: -6,
                            }}
                            animate={{
                                opacity: 1,
                                y: 0,
                            }}
                            exit={{
                                opacity: 0,
                            }}
                            className="rounded-2xl border border-amber-200 bg-amber-50 p-4"
                        >
                            <div className="flex gap-3">
                                <Mail className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />

                                <div className="flex-1">
                                    <p className="text-sm font-bold text-amber-900">
                                        Verify your email
                                    </p>

                                    <p className="mt-1 text-sm leading-6 text-amber-800">
                                        {infoMessage}
                                    </p>

                                    <div className="mt-4 border-t border-amber-200 pt-4">
                                        <p className="text-xs text-amber-700">
                                            Didn&apos;t receive the email?
                                        </p>

                                        <button
                                            type="button"
                                            disabled={
                                                resending ||
                                                resendCooldown >
                                                0
                                            }
                                            onClick={
                                                handleResendVerification
                                            }
                                            className="mt-2 inline-flex items-center gap-2 text-sm font-bold text-amber-900 transition hover:text-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
                                        >
                                            {resending ? (
                                                <>
                                                    <Loader2 className="h-4 w-4 animate-spin" />

                                                    Sending...
                                                </>
                                            ) : resendCooldown >
                                                0 ? (
                                                <>
                                                    <RefreshCw className="h-4 w-4" />

                                                    Resend in{" "}
                                                    {
                                                        resendCooldown
                                                    }
                                                    s
                                                </>
                                            ) : (
                                                <>
                                                    <RefreshCw className="h-4 w-4" />

                                                    Resend verification email
                                                </>
                                            )}
                                        </button>
                                    </div>
                                </div>
                            </div>
                        </motion.div>
                    )}
            </AnimatePresence>

            {/* SUCCESS INFO */}

            <AnimatePresence>
                {!verificationRequired &&
                    infoMessage && (
                        <motion.div
                            initial={{
                                opacity: 0,
                                y: -6,
                            }}
                            animate={{
                                opacity: 1,
                                y: 0,
                            }}
                            className="flex gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4"
                        >
                            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />

                            <p className="text-sm leading-6 text-emerald-700">
                                {infoMessage}
                            </p>
                        </motion.div>
                    )}
            </AnimatePresence>

            {/* ERROR */}

            <AnimatePresence>
                {error && (
                    <motion.div
                        initial={{
                            opacity: 0,
                            y: -6,
                        }}
                        animate={{
                            opacity: 1,
                            y: 0,
                        }}
                        exit={{
                            opacity: 0,
                        }}
                        role="alert"
                        className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700"
                    >
                        {error}
                    </motion.div>
                )}
            </AnimatePresence>

            {/* SIGN IN */}

            <motion.button
                type="submit"
                disabled={
                    loading
                }
                whileHover={{
                    y: -1,
                }}
                whileTap={{
                    scale: 0.985,
                }}
                className="flex h-13 w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 text-sm font-bold text-white shadow-lg shadow-emerald-600/20 transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
                {loading ? (
                    <>
                        <Loader2 className="h-4 w-4 animate-spin" />

                        Signing in...
                    </>
                ) : (
                    <>
                        <ShieldCheck className="h-4 w-4" />

                        Sign in to SmartGuard
                    </>
                )}
            </motion.button>

            {/* ALWAYS-VISIBLE RESEND ACCESS */}

            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-center">
                <p className="text-xs leading-5 text-slate-500">
                    Already registered but haven&apos;t
                    confirmed your email?
                </p>

                <button
                    type="button"
                    disabled={
                        resending ||
                        resendCooldown > 0
                    }
                    onClick={
                        handleResendVerification
                    }
                    className="mt-2 inline-flex items-center justify-center gap-2 text-sm font-bold text-emerald-600 transition hover:text-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
                >
                    {resending ? (
                        <>
                            <Loader2 className="h-4 w-4 animate-spin" />

                            Sending...
                        </>
                    ) : resendCooldown >
                        0 ? (
                        <>
                            <RefreshCw className="h-4 w-4" />

                            Resend available in{" "}
                            {resendCooldown}s
                        </>
                    ) : (
                        <>
                            <RefreshCw className="h-4 w-4" />

                            Resend verification email
                        </>
                    )}
                </button>
            </div>

            {/* RESEND SUCCESS */}

            <AnimatePresence>
                {resendSuccess && (
                    <motion.div
                        initial={{
                            opacity: 0,
                            y: -3,
                        }}
                        animate={{
                            opacity: 1,
                            y: 0,
                        }}
                        className="flex items-center justify-center gap-2 text-xs font-semibold text-emerald-600"
                    >
                        <CheckCircle2 className="h-4 w-4" />

                        Verification email sent.
                    </motion.div>
                )}
            </AnimatePresence>
        </motion.form>
    );
}
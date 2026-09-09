"use client";

import Link from "next/link";
import {
    FormEvent,
    useEffect,
    useMemo,
    useState,
} from "react";

import {
    useRouter,
    useSearchParams,
} from "next/navigation";

import {
    AlertCircle,
    ArrowLeft,
    ArrowRight,
    CheckCircle2,
    Eye,
    EyeOff,
    Loader2,
    LockKeyhole,
    Mail,
    RefreshCw,
} from "lucide-react";

import { createClient } from "@/lib/supabase/client";

/* =========================================================
   STORAGE
   ========================================================= */

const PENDING_EMAIL_KEY =
    "smartguard_pending_email";

function readPendingEmail() {
    if (typeof window === "undefined") {
        return "";
    }

    return (
        window.sessionStorage.getItem(
            PENDING_EMAIL_KEY,
        ) || ""
    );
}

function savePendingEmail(email: string) {
    if (typeof window === "undefined") {
        return;
    }

    window.sessionStorage.setItem(
        PENDING_EMAIL_KEY,
        email,
    );
}

function removePendingEmail() {
    if (typeof window === "undefined") {
        return;
    }

    window.sessionStorage.removeItem(
        PENDING_EMAIL_KEY,
    );
}

/* =========================================================
   COMPONENT
   ========================================================= */

export default function LoginForm() {
    const router = useRouter();
    const searchParams = useSearchParams();

    const supabase = useMemo(
        () => createClient(),
        [],
    );

    const [email, setEmail] =
        useState("");

    const [password, setPassword] =
        useState("");

    const [showPassword, setShowPassword] =
        useState(false);

    const [isSubmitting, setIsSubmitting] =
        useState(false);

    const [isResending, setIsResending] =
        useState(false);

    const [errorMessage, setErrorMessage] =
        useState("");

    const [
        successMessage,
        setSuccessMessage,
    ] = useState("");

    const [
        showVerification,
        setShowVerification,
    ] = useState(false);

    const [
        verificationEmail,
        setVerificationEmail,
    ] = useState("");

    const [
        resendCooldown,
        setResendCooldown,
    ] = useState(0);

    /* =======================================================
       URL STATE
       ======================================================= */

    useEffect(() => {
        const timer =
            window.setTimeout(
                () => {
                    const verification =
                        searchParams.get(
                            "verification",
                        );

                    const passwordState =
                        searchParams.get(
                            "password",
                        );

                    const confirmation =
                        searchParams.get(
                            "confirmation",
                        );

                    const pendingEmail =
                        readPendingEmail();

                    if (pendingEmail) {
                        setEmail(
                            pendingEmail,
                        );

                        setVerificationEmail(
                            pendingEmail,
                        );
                    }

                    if (
                        verification ===
                        "sent"
                    ) {
                        setShowVerification(
                            true,
                        );

                        setSuccessMessage(
                            "A verification link has been sent to your email address.",
                        );
                    }

                    if (
                        passwordState ===
                        "updated"
                    ) {
                        setSuccessMessage(
                            "Your password has been updated. You can now sign in using your new password.",
                        );
                    }

                    if (
                        confirmation ===
                        "failed"
                    ) {
                        setShowVerification(
                            true,
                        );

                        setErrorMessage(
                            "The verification link is invalid or has expired. Request a new verification email below.",
                        );
                    }
                },
                0,
            );

        return () => {
            window.clearTimeout(
                timer,
            );
        };
    }, [searchParams]);

    /* =======================================================
       COOLDOWN
       ======================================================= */

    useEffect(() => {
        if (resendCooldown <= 0) {
            return;
        }

        const timeout =
            window.setTimeout(() => {
                setResendCooldown(
                    (current) =>
                        Math.max(
                            0,
                            current - 1,
                        ),
                );
            }, 1000);

        return () => {
            window.clearTimeout(timeout);
        };
    }, [resendCooldown]);

    /* =======================================================
       LOGIN
       ======================================================= */

    async function handleSubmit(
        event: FormEvent<HTMLFormElement>,
    ) {
        event.preventDefault();

        setErrorMessage("");
        setSuccessMessage("");

        const normalizedEmail =
            email
                .trim()
                .toLowerCase();

        if (
            !normalizedEmail ||
            !password
        ) {
            setErrorMessage(
                "Enter your email address and password.",
            );

            return;
        }

        setIsSubmitting(true);

        try {
            const {
                data,
                error,
            } =
                await supabase.auth.signInWithPassword({
                    email: normalizedEmail,
                    password,
                });

            if (error) {
                const errorCode =
                    typeof error.code === "string"
                        ? error.code
                        : "";

                const errorText =
                    error.message.toLowerCase();

                /* -----------------------------------------------
                   UNVERIFIED EMAIL
                   ----------------------------------------------- */

                if (
                    errorCode ===
                    "email_not_confirmed" ||
                    errorText.includes(
                        "email not confirmed",
                    )
                ) {
                    savePendingEmail(
                        normalizedEmail,
                    );

                    setVerificationEmail(
                        normalizedEmail,
                    );

                    setShowVerification(true);

                    setErrorMessage(
                        "Your account has not been verified yet. Check your email or request another verification link.",
                    );

                    return;
                }

                /* -----------------------------------------------
                   WRONG PASSWORD / EMAIL
                   ----------------------------------------------- */

                if (
                    errorCode ===
                    "invalid_credentials" ||
                    errorText.includes(
                        "invalid login credentials",
                    )
                ) {
                    setErrorMessage(
                        "The email address or password you entered is incorrect.",
                    );

                    return;
                }

                console.error(
                    "SmartGuard login error:",
                    error,
                );

                setErrorMessage(
                    "Unable to sign in right now. Please try again.",
                );

                return;
            }

            /* -----------------------------------------------
               SESSION CHECK
               ----------------------------------------------- */

            if (!data.session) {
                setErrorMessage(
                    "A secure session could not be created. Please sign in again.",
                );

                return;
            }

            removePendingEmail();

            router.replace(
                "/dashboard",
            );

            router.refresh();
        } catch (error) {
            console.error(
                "SmartGuard login error:",
                error,
            );

            setErrorMessage(
                "Something went wrong while signing in. Please try again.",
            );
        } finally {
            setIsSubmitting(false);
        }
    }

    /* =======================================================
       RESEND VERIFICATION
       ======================================================= */

    async function handleResend() {
        const targetEmail =
            (
                verificationEmail ||
                email ||
                readPendingEmail()
            )
                .trim()
                .toLowerCase();

        setErrorMessage("");
        setSuccessMessage("");

        if (!targetEmail) {
            setErrorMessage(
                "Enter your email address first.",
            );

            return;
        }

        if (resendCooldown > 0) {
            return;
        }

        setIsResending(true);

        try {
            const {
                error,
            } =
                await supabase.auth.resend({
                    type: "signup",
                    email: targetEmail,
                });

            if (error) {
                console.error(
                    "Verification resend error:",
                    error,
                );

                setErrorMessage(
                    "Unable to send another verification email right now. Please try again shortly.",
                );

                return;
            }

            savePendingEmail(
                targetEmail,
            );

            setVerificationEmail(
                targetEmail,
            );

            setShowVerification(true);

            setSuccessMessage(
                "A new verification email has been sent. Check your inbox and spam folder.",
            );

            setResendCooldown(60);
        } catch (error) {
            console.error(
                "Verification resend error:",
                error,
            );

            setErrorMessage(
                "Unable to send another verification email right now.",
            );
        } finally {
            setIsResending(false);
        }
    }

    /* =======================================================
       UI
       ======================================================= */

    return (
        <div>

            {/* ===================================================
               RETURN TO LANDING PAGE
               =================================================== */}

            <div className="mb-5">
                <Link
                    href="/"
                    className="inline-flex h-9 items-center gap-2 rounded-lg border border-[#D9E1DE] bg-white px-3.5 text-[12px] font-semibold text-[#53615C] transition hover:border-[#B7C3BE] hover:bg-[#F7F9F8] hover:text-[#17211D]"
                >
                    <ArrowLeft
                        className="size-4"
                        strokeWidth={1.8}
                    />

                    Return home
                </Link>
            </div>

            {/* SUCCESS MESSAGE */}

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

            {/* ERROR MESSAGE */}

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

            {/* ===================================================
          EMAIL VERIFICATION
          =================================================== */}

            {showVerification ? (
                <div className="mb-6 rounded-[12px] border border-[#A7F3D5] bg-[#ECFDF7] px-5 py-4">

                    <div className="flex items-start gap-3">

                        <div className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg bg-[#D1FAE9] text-[#007A58]">
                            <Mail
                                className="size-4"
                                strokeWidth={2}
                            />
                        </div>

                        <div className="min-w-0 flex-1">

                            <h3 className="text-[14px] font-semibold text-[#17211D]">
                                Verify your email
                            </h3>

                            <p className="mt-1 text-[13px] leading-5 text-[#33413C]">
                                Verify your email address before signing in to your SmartGuard account.
                            </p>

                            {verificationEmail ? (
                                <p className="mt-2 truncate text-[12px] font-semibold text-[#00664A]">
                                    {verificationEmail}
                                </p>
                            ) : null}

                            <button
                                type="button"
                                onClick={
                                    handleResend
                                }
                                disabled={
                                    isResending ||
                                    resendCooldown > 0
                                }
                                className="mt-3 inline-flex min-h-8 items-center gap-2 text-[12px] font-semibold text-[#007A58] transition-colors hover:text-[#00664A] disabled:cursor-not-allowed disabled:text-[#84908B]"
                            >

                                {isResending ? (
                                    <Loader2
                                        className="size-3.5 animate-spin"
                                    />
                                ) : (
                                    <RefreshCw
                                        className="size-3.5"
                                    />
                                )}

                                {isResending
                                    ? "Sending..."
                                    : resendCooldown >
                                        0
                                        ? `Send again in ${resendCooldown}s`
                                        : "Resend verification email"}

                            </button>

                        </div>
                    </div>
                </div>
            ) : null}

            {/* ===================================================
          FORM
          =================================================== */}

            <form
                onSubmit={
                    handleSubmit
                }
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
                            name="email"
                            type="email"
                            required
                            autoComplete="email"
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

                {/* PASSWORD */}

                <div>

                    <div className="mb-2 flex items-center justify-between gap-4">

                        <label
                            htmlFor="password"
                            className="text-[13px] font-semibold text-[#17211D]"
                        >
                            Password
                        </label>

                        <Link
                            href="/forgot-password"
                            className="text-[12px] font-semibold text-[#007A58] transition-colors hover:text-[#00664A] hover:underline"
                        >
                            Forgot password?
                        </Link>

                    </div>

                    <div className="relative">

                        <LockKeyhole
                            className="pointer-events-none absolute left-3.5 top-1/2 size-[17px] -translate-y-1/2 text-[#66736E]"
                            strokeWidth={1.8}
                        />

                        <input
                            id="password"
                            name="password"
                            type={
                                showPassword
                                    ? "text"
                                    : "password"
                            }
                            required
                            autoComplete="current-password"
                            value={password}
                            onChange={(event) =>
                                setPassword(
                                    event.target.value,
                                )
                            }
                            placeholder="Enter your password"
                            className="
                h-[46px]
                w-full
                rounded-lg
                border
                border-[#D9E1DE]
                bg-white
                pl-10
                pr-12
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

                        <button
                            type="button"
                            onClick={() =>
                                setShowPassword(
                                    (current) =>
                                        !current,
                                )
                            }
                            className="absolute right-1.5 top-1/2 flex size-9 -translate-y-1/2 items-center justify-center rounded-md text-[#66736E] transition hover:bg-[#F2F5F4] hover:text-[#17211D]"
                            aria-label={
                                showPassword
                                    ? "Hide password"
                                    : "Show password"
                            }
                        >

                            {showPassword ? (
                                <EyeOff
                                    className="size-[17px]"
                                    strokeWidth={1.8}
                                />
                            ) : (
                                <Eye
                                    className="size-[17px]"
                                    strokeWidth={1.8}
                                />
                            )}

                        </button>

                    </div>

                </div>

                {/* SUBMIT */}

                <button
                    type="submit"
                    disabled={
                        isSubmitting
                    }
                    className="
            mt-1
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
            transition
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
                            <Loader2
                                className="size-4 animate-spin"
                            />

                            Signing in
                        </>
                    ) : (
                        <>
                            Sign in

                            <ArrowRight
                                className="size-4"
                                strokeWidth={2}
                            />
                        </>
                    )}

                </button>

            </form>

            {/* ===================================================
          SIGNUP
          =================================================== */}

            <div className="mt-8 border-t border-[#E7ECEA] pt-6">

                <p className="text-center text-[13px] text-[#66736E]">
                    Don&apos;t have an account?{" "}

                    <Link
                        href="/signup"
                        className="font-semibold text-[#007A58] transition-colors hover:text-[#00664A] hover:underline"
                    >
                        Create account
                    </Link>
                </p>

            </div>

            {/* ===================================================
          SECURITY
          =================================================== */}

            <div className="mt-6 flex items-center justify-center gap-2 text-[11px] text-[#84908B]">

                <LockKeyhole
                    className="size-3.5"
                    strokeWidth={1.8}
                />

                <span>
                    Secure authenticated session
                </span>

            </div>

        </div>
    );
}
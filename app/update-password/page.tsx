"use client";

import Link from "next/link";

import {
    FormEvent,
    useEffect,
    useMemo,
    useState,
} from "react";

import { useRouter } from "next/navigation";

import {
    AlertCircle,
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
    const [emailLocked, setEmailLocked] =
        useState(false);

    const [
        verificationCode,
        setVerificationCode,
    ] = useState("");

    const [password, setPassword] =
        useState("");

    const [
        confirmPassword,
        setConfirmPassword,
    ] = useState("");

    const [
        showPassword,
        setShowPassword,
    ] = useState(false);

    const [
        submitting,
        setSubmitting,
    ] = useState(false);

    const [
        errorMessage,
        setErrorMessage,
    ] = useState("");

    const [
        successMessage,
        setSuccessMessage,
    ] = useState("");

    /* =========================================================
       READ EMAIL FROM RESET EMAIL LINK
  
       Example:
       /update-password?email=user@example.com
  
       The email is automatically filled and locked.
       ========================================================= */

    useEffect(() => {
        const timer =
            window.setTimeout(
                () => {
                    const params =
                        new URLSearchParams(
                            window.location.search,
                        );

                    const emailFromLink =
                        params.get("email");

                    if (!emailFromLink) {
                        return;
                    }

                    const normalizedEmail =
                        emailFromLink
                            .replace(/ /g, "+")
                            .trim()
                            .toLowerCase();

                    if (!normalizedEmail) {
                        return;
                    }

                    setEmail(
                        normalizedEmail,
                    );

                    setEmailLocked(
                        true,
                    );
                },
                0,
            );

        return () => {
            window.clearTimeout(
                timer,
            );
        };
    }, []);

    /* =========================================================
       PASSWORD RESET
       ========================================================= */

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

        const normalizedCode =
            verificationCode
                .replace(/\s/g, "")
                .trim();

        /* ---------------------------------------------------------
           VALIDATION
           --------------------------------------------------------- */

        if (!normalizedEmail) {
            setErrorMessage(
                "Enter the email address associated with your SmartGuard account.",
            );

            return;
        }

        if (!normalizedCode) {
            setErrorMessage(
                "Enter the verification code from your password-reset email.",
            );

            return;
        }

        if (
            !/^\d+$/.test(
                normalizedCode,
            )
        ) {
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

        if (
            password !==
            confirmPassword
        ) {
            setErrorMessage(
                "The passwords do not match.",
            );

            return;
        }

        setSubmitting(true);

        try {
            /* =====================================================
               STEP 1
               VERIFY THE RECOVERY CODE
               ===================================================== */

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
                    "SmartGuard recovery verification failed:",
                    {
                        message:
                            verificationError.message,
                        code:
                            verificationError.code,
                    },
                );

                const errorText =
                    verificationError.message
                        .toLowerCase();

                if (
                    verificationError.code ===
                    "otp_expired" ||
                    errorText.includes(
                        "expired",
                    )
                ) {
                    setErrorMessage(
                        "This verification code has expired. Request a new password-reset email and use the newest code.",
                    );

                    return;
                }

                if (
                    errorText.includes(
                        "invalid",
                    ) ||
                    errorText.includes(
                        "token",
                    )
                ) {
                    setErrorMessage(
                        "The verification code is incorrect or no longer valid. Check the newest SmartGuard password-reset email and try again.",
                    );

                    return;
                }

                setErrorMessage(
                    "SmartGuard could not verify the recovery code. Please check the email address and verification code.",
                );

                return;
            }

            if (
                !verificationData.session
            ) {
                setErrorMessage(
                    "SmartGuard could not establish a secure password-recovery session. Request a new reset code and try again.",
                );

                return;
            }

            /* =====================================================
               STEP 2
               CHANGE PASSWORD
               ===================================================== */

            const {
                error: passwordError,
            } =
                await supabase.auth.updateUser({
                    password,
                });

            if (passwordError) {
                console.warn(
                    "SmartGuard password update failed:",
                    {
                        message:
                            passwordError.message,
                        code:
                            passwordError.code,
                    },
                );

                setErrorMessage(
                    passwordError.message ||
                    "Unable to update your SmartGuard password.",
                );

                return;
            }

            /* =====================================================
               STEP 3
               SUCCESS
               ===================================================== */

            setSuccessMessage(
                "Your SmartGuard password has been updated successfully.",
            );

            /*
             * End the temporary recovery session.
             * The user signs in normally afterward.
             */
            await supabase.auth.signOut();

            window.setTimeout(() => {
                router.replace(
                    "/login?password=updated",
                );

                router.refresh();
            }, 1000);
        } catch (error) {
            console.warn(
                "Unexpected SmartGuard password reset error:",
                error,
            );

            setErrorMessage(
                "Something went wrong while resetting your password. Please try again.",
            );
        } finally {
            setSubmitting(false);
        }
    }

    return (
        <main className="min-h-screen bg-[#F7F9F8]">

            <div className="flex min-h-screen items-center justify-center px-5 py-10 sm:px-6">

                <div className="w-full max-w-[460px]">

                    {/* =================================================
              BRAND
              ================================================= */}

                    <div className="mb-8 flex justify-center">

                        <div className="flex items-center gap-3">

                            <div className="flex size-10 items-center justify-center rounded-[10px] bg-[#007A58] text-white">
                                <ShieldCheck
                                    className="size-5"
                                    strokeWidth={2}
                                />
                            </div>

                            <div>

                                <div className="text-[17px] font-semibold tracking-[-0.02em] text-[#17211D]">
                                    Smart
                                    <span className="text-[#007A58]">
                                        Guard
                                    </span>
                                </div>

                                <div className="mt-0.5 text-[9px] font-medium uppercase tracking-[0.19em] text-[#66736E]">
                                    Intelligent Smart Plug
                                </div>

                            </div>

                        </div>

                    </div>

                    {/* =================================================
              RESET CARD
              ================================================= */}

                    <div className="overflow-hidden rounded-[14px] border border-[#D9E1DE] bg-white">

                        <div className="px-7 py-8 sm:px-9 sm:py-9">

                            {/* ICON */}

                            <div className="flex size-12 items-center justify-center rounded-[11px] border border-[#A7F3D5] bg-[#ECFDF7] text-[#007A58]">
                                <KeyRound
                                    className="size-5"
                                    strokeWidth={1.8}
                                />
                            </div>

                            {/* TITLE */}

                            <p className="mt-6 text-[11px] font-semibold uppercase tracking-[0.13em] text-[#007A58]">
                                Account security
                            </p>

                            <h1 className="mt-2 text-[28px] font-semibold tracking-[-0.04em] text-[#17211D]">
                                Choose a new password
                            </h1>

                            <p className="mt-3 text-[14px] leading-6 text-[#66736E]">
                                Enter the verification code from the newest
                                SmartGuard password-reset email, then choose
                                your new password.
                            </p>

                            {/* SUCCESS */}

                            {successMessage ? (
                                <div
                                    role="status"
                                    className="mt-6 flex items-start gap-3 rounded-[10px] border border-[#A7F3D5] bg-[#ECFDF7] px-4 py-3.5 text-[#00664A]"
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

                            {/* ERROR */}

                            {errorMessage ? (
                                <div
                                    role="alert"
                                    className="mt-6 flex items-start gap-3 rounded-[10px] border border-[#F3B9B9] bg-[#FFF1F1] px-4 py-3.5 text-[#8B2020]"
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

                            {/* =================================================
                  FORM
                  ================================================= */}

                            <form
                                onSubmit={handleSubmit}
                                className="mt-7 space-y-5"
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
                                            inputMode="email"
                                            value={email}
                                            readOnly={emailLocked}
                                            onChange={(event) => {
                                                if (!emailLocked) {
                                                    setEmail(
                                                        event.target.value,
                                                    );
                                                }
                                            }}
                                            placeholder="name@example.com"
                                            className={`
                        h-[46px]
                        w-full
                        rounded-lg
                        border
                        border-[#D9E1DE]
                        pl-10
                        pr-4
                        text-[14px]
                        outline-none
                        transition
                        focus:border-[#007A58]
                        focus:ring-4
                        focus:ring-[#007A58]/10
                        ${emailLocked
                                                    ? "cursor-not-allowed bg-[#F2F5F4] text-[#66736E]"
                                                    : "bg-white text-[#17211D] hover:border-[#B7C3BE]"
                                                }
                      `}
                                        />

                                    </div>

                                    {emailLocked ? (
                                        <p className="mt-2 flex items-center gap-1.5 text-[11px] leading-5 text-[#82938C]">
                                            <ShieldCheck
                                                className="size-3.5 text-[#007A58]"
                                                strokeWidth={1.8}
                                            />

                                            Email automatically identified from your
                                            SmartGuard reset request.
                                        </p>
                                    ) : (
                                        <p className="mt-2 text-[11px] leading-5 text-[#82938C]">
                                            Use the same email address that received
                                            the password-reset code.
                                        </p>
                                    )}

                                </div>

                                {/* VERIFICATION CODE */}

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
                                            name="verificationCode"
                                            type="text"
                                            required
                                            autoComplete="one-time-code"
                                            inputMode="numeric"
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
                                            className="
                        h-[46px]
                        w-full
                        rounded-lg
                        border
                        border-[#D9E1DE]
                        bg-white
                        pl-10
                        pr-4
                        font-mono
                        text-[16px]
                        font-semibold
                        tracking-[0.12em]
                        text-[#17211D]
                        outline-none
                        transition
                        placeholder:font-sans
                        placeholder:text-[14px]
                        placeholder:font-normal
                        placeholder:tracking-normal
                        placeholder:text-[#89938F]
                        hover:border-[#B7C3BE]
                        focus:border-[#007A58]
                        focus:ring-4
                        focus:ring-[#007A58]/10
                      "
                                        />

                                    </div>

                                    <p className="mt-2 text-[11px] leading-5 text-[#82938C]">
                                        Use the code from the newest SmartGuard
                                        password-reset email.
                                    </p>

                                </div>

                                {/* NEW PASSWORD */}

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
                                            name="password"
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
                                            className="
                        absolute
                        right-1.5
                        top-1/2
                        flex
                        size-9
                        -translate-y-1/2
                        items-center
                        justify-center
                        rounded-md
                        text-[#66736E]
                        transition-colors
                        hover:bg-[#F2F5F4]
                        hover:text-[#17211D]
                      "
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

                                {/* CONFIRM PASSWORD */}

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
                                            name="confirmPassword"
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
                                            placeholder="Enter your new password again"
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
                                    disabled={submitting}
                                    className="
                    flex
                    h-[46px]
                    w-full
                    items-center
                    justify-center
                    gap-2
                    rounded-lg
                    bg-[#007A58]
                    px-5
                    text-[14px]
                    font-semibold
                    text-white
                    transition-colors
                    hover:bg-[#00664A]
                    active:bg-[#00523C]
                    disabled:cursor-not-allowed
                    disabled:opacity-60
                  "
                                >
                                    {submitting ? (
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

                            {/* REQUEST NEW CODE */}

                            <div className="mt-6 border-t border-[#E2E8E5] pt-5">

                                <p className="text-center text-[12px] text-[#66736E]">
                                    Need another code?{" "}

                                    <Link
                                        href="/forgot-password"
                                        className="font-semibold text-[#007A58] transition-colors hover:text-[#00664A]"
                                    >
                                        Request a new reset email
                                    </Link>
                                </p>

                            </div>

                        </div>

                        {/* FOOTER */}

                        <div className="border-t border-[#E2E8E5] bg-[#FAFBFA] px-7 py-4 text-center">
                            <p className="text-[10px] text-[#82938C]">
                                SmartGuard / Xzynetic • Secure account recovery
                            </p>
                        </div>

                    </div>

                    {/* LOGIN */}

                    <p className="mt-6 text-center text-[12px] text-[#66736E]">
                        Remember your password?{" "}

                        <Link
                            href="/login"
                            className="font-semibold text-[#007A58] transition-colors hover:text-[#00664A]"
                        >
                            Sign in
                        </Link>
                    </p>

                </div>

            </div>

        </main>
    );
}
"use client";

import Image from "next/image";
import Link from "next/link";

import {
  FormEvent,
  useEffect,
  useMemo,
  useState,
} from "react";

import {
  Activity,
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Cpu,
  Eye,
  EyeOff,
  Loader2,
  LockKeyhole,
  Mail,
  RefreshCw,
  ShieldCheck,
  Wifi,
} from "lucide-react";

import { useRouter } from "next/navigation";

import { createClient } from "@/lib/supabase/client";

const PENDING_EMAIL_KEY =
  "smartguard_pending_email";

const REMEMBERED_EMAIL_KEY =
  "smartguard_remembered_email";

const RESEND_AT_KEY =
  "smartguard_verification_resend_at";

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

  const result =
    await response.json();

  if (!response.ok) {
    throw new Error(
      result?.error ||
      "Unable to check account.",
    );
  }

  return {
    exists:
      Boolean(
        result.exists,
      ),

    verified:
      Boolean(
        result.verified,
      ),
  };
}

function remainingCooldown() {
  if (
    typeof window ===
    "undefined"
  ) {
    return 0;
  }

  const raw =
    window.sessionStorage.getItem(
      RESEND_AT_KEY,
    );

  if (!raw) {
    return 0;
  }

  const target =
    Number(raw);

  if (
    !Number.isFinite(
      target,
    )
  ) {
    return 0;
  }

  return Math.max(
    0,
    Math.ceil(
      (target -
        Date.now()) /
      1000,
    ),
  );
}

function saveCooldown(
  seconds: number,
) {
  window.sessionStorage.setItem(
    RESEND_AT_KEY,
    String(
      Date.now() +
      seconds * 1000,
    ),
  );
}

function rateLimitSeconds(
  message: string,
) {
  const match =
    message.match(
      /after\s+(\d+)\s+seconds?/i,
    );

  if (!match) {
    return null;
  }

  const value =
    Number(match[1]);

  return Number.isFinite(
    value,
  )
    ? value
    : null;
}

export default function LoginPage() {
  const router =
    useRouter();

  const supabase =
    useMemo(
      () => createClient(),
      [],
    );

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
    submitting,
    setSubmitting,
  ] = useState(false);

  const [
    resending,
    setResending,
  ] = useState(false);

  const [
    checkingVerification,
    setCheckingVerification,
  ] = useState(false);

  const [
    showVerification,
    setShowVerification,
  ] = useState(false);

  const [
    canResend,
    setCanResend,
  ] = useState(false);

  const [
    verificationEmail,
    setVerificationEmail,
  ] = useState("");

  const [
    cooldown,
    setCooldown,
  ] = useState(0);

  const [
    errorMessage,
    setErrorMessage,
  ] = useState("");

  const [
    successMessage,
    setSuccessMessage,
  ] = useState("");

  async function refreshVerificationStatus(
    targetEmail: string,
  ) {
    if (!targetEmail) {
      setCanResend(false);

      return;
    }

    setCheckingVerification(
      true,
    );

    try {
      const account =
        await checkAccountStatus(
          targetEmail,
        );

      /*
       * VERIFIED ACCOUNT:
       * no verification resend.
       */
      if (
        account.exists &&
        account.verified
      ) {
        setShowVerification(
          false,
        );

        setCanResend(false);

        window.sessionStorage.removeItem(
          PENDING_EMAIL_KEY,
        );

        window.sessionStorage.removeItem(
          RESEND_AT_KEY,
        );

        return;
      }

      /*
       * EXISTING + UNVERIFIED:
       * resend allowed.
       */
      if (
        account.exists &&
        !account.verified
      ) {
        setShowVerification(
          true,
        );

        setCanResend(true);

        return;
      }

      /*
       * No account exists.
       */
      setShowVerification(false);
      setCanResend(false);
    } catch (error) {
      console.warn(
        "SmartGuard verification status check:",
        error,
      );

      /*
       * Fail closed:
       * don't allow resend if we cannot
       * confirm account status.
       */
      setCanResend(false);
    } finally {
      setCheckingVerification(
        false,
      );
    }
  }

  /* ========================================================
     INITIAL CLIENT STATE
     ======================================================== */

  useEffect(() => {
    /*
     * Browser-only state is initialized from sessionStorage and
     * the URL after mount. Scheduling the work in a timer keeps
     * the effect focused on browser synchronization and avoids a
     * synchronous setState cascade under React 19 lint rules.
     */
    const timer =
      window.setTimeout(
        () => {
          // If an active remembered session already exists, skip login automatically
          void supabase.auth.getSession().then(({ data: { session } }) => {
            if (session) {
              router.replace("/dashboard");
              router.refresh();
            }
          });

          const params =
            new URLSearchParams(
              window.location.search,
            );

          const pendingEmail =
            window.sessionStorage.getItem(
              PENDING_EMAIL_KEY,
            ) || "";

          const rememberedEmail =
            window.localStorage.getItem(
              REMEMBERED_EMAIL_KEY,
            ) || "";

          if (pendingEmail) {
            setEmail(
              pendingEmail,
            );

            setVerificationEmail(
              pendingEmail,
            );
          } else if (rememberedEmail) {
            setEmail(
              rememberedEmail,
            );
          }

          setCooldown(
            remainingCooldown(),
          );

          const verification =
            params.get(
              "verification",
            );

          const passwordState =
            params.get(
              "password",
            );

          const confirmation =
            params.get(
              "confirmation",
            );

          if (
            verification ===
            "sent" ||
            verification ===
            "pending"
          ) {
            if (pendingEmail) {
              setShowVerification(
                true,
              );

              void refreshVerificationStatus(
                pendingEmail,
              );
            }

            if (
              verification ===
              "sent"
            ) {
              setSuccessMessage(
                "A verification email has been sent. Check your inbox.",
              );
            }
          }

          if (
            passwordState ===
            "updated"
          ) {
            setSuccessMessage(
              "Your password has been updated. You can now sign in.",
            );
          }

          if (
            confirmation ===
            "failed"
          ) {
            setErrorMessage(
              "That verification link is invalid, expired, or has already been used.",
            );

            if (pendingEmail) {
              void refreshVerificationStatus(
                pendingEmail,
              );
            }
          }
        },
        0,
      );

    return () => {
      window.clearTimeout(
        timer,
      );
    };
  }, [router, supabase]);

  /* ========================================================
     COOLDOWN TIMER
     ======================================================== */

  useEffect(() => {
    if (cooldown <= 0) {
      return;
    }

    const interval =
      window.setInterval(
        () => {
          const remaining =
            remainingCooldown();

          setCooldown(
            remaining,
          );

          if (
            remaining <= 0
          ) {
            window.clearInterval(
              interval,
            );
          }
        },
        1000,
      );

    return () =>
      window.clearInterval(
        interval,
      );
  }, [cooldown]);

  /* ========================================================
     LOGIN
     ======================================================== */

  async function handleSubmit(
    event: FormEvent<HTMLFormElement>,
  ) {
    event.preventDefault();

    const normalizedEmail =
      email
        .trim()
        .toLowerCase();

    setErrorMessage("");
    setSuccessMessage("");

    if (
      !normalizedEmail ||
      !password
    ) {
      setErrorMessage(
        "Enter your email address and password.",
      );

      return;
    }

    setSubmitting(true);

    try {
      const {
        data,
        error,
      } =
        await supabase.auth.signInWithPassword(
          {
            email:
              normalizedEmail,

            password,
          },
        );

      if (error) {
        const code =
          error.code || "";

        const text =
          error.message.toLowerCase();

        if (
          code ===
          "email_not_confirmed" ||
          text.includes(
            "email not confirmed",
          )
        ) {
          window.sessionStorage.setItem(
            PENDING_EMAIL_KEY,
            normalizedEmail,
          );

          setVerificationEmail(
            normalizedEmail,
          );

          setShowVerification(
            true,
          );

          await refreshVerificationStatus(
            normalizedEmail,
          );

          setErrorMessage(
            "Your account is waiting for email verification.",
          );

          return;
        }

        if (
          code ===
          "invalid_credentials" ||
          text.includes(
            "invalid login credentials",
          )
        ) {
          setErrorMessage(
            "The email address or password you entered is incorrect.",
          );

          return;
        }

        setErrorMessage(
          "Unable to sign in right now.",
        );

        return;
      }

      if (!data.session) {
        setErrorMessage(
          "Unable to create a secure session.",
        );

        return;
      }

      window.localStorage.setItem(
        REMEMBERED_EMAIL_KEY,
        normalizedEmail,
      );

      window.sessionStorage.removeItem(
        PENDING_EMAIL_KEY,
      );

      window.sessionStorage.removeItem(
        RESEND_AT_KEY,
      );

      router.replace(
        "/dashboard",
      );

      router.refresh();
    } finally {
      setSubmitting(false);
    }
  }

  /* ========================================================
     RESEND
     ======================================================== */

  async function handleResend() {
    const targetEmail =
      (
        verificationEmail ||
        email
      )
        .trim()
        .toLowerCase();

    setErrorMessage("");
    setSuccessMessage("");

    if (!targetEmail) {
      return;
    }

    setResending(true);

    try {
      /*
       * ALWAYS CHECK DATABASE FIRST.
       */
      const account =
        await checkAccountStatus(
          targetEmail,
        );

      /*
       * Already verified:
       * disable verification completely.
       */
      if (
        account.exists &&
        account.verified
      ) {
        setCanResend(false);

        setShowVerification(
          false,
        );

        window.sessionStorage.removeItem(
          PENDING_EMAIL_KEY,
        );

        window.sessionStorage.removeItem(
          RESEND_AT_KEY,
        );

        setSuccessMessage(
          "This email address is already verified. You can sign in normally.",
        );

        return;
      }

      if (!account.exists) {
        setCanResend(false);

        setShowVerification(
          false,
        );

        setErrorMessage(
          "No pending SmartGuard account was found for this email.",
        );

        return;
      }

      const remaining =
        remainingCooldown();

      if (remaining > 0) {
        setCooldown(
          remaining,
        );

        return;
      }

      const { error } =
        await supabase.auth.resend(
          {
            type:
              "signup",

            email:
              targetEmail,

            options: {
              emailRedirectTo:
                SITE_URL,
            },
          },
        );

      if (error) {
        const seconds =
          rateLimitSeconds(
            error.message,
          );

        if (seconds) {
          saveCooldown(
            seconds,
          );

          setCooldown(
            seconds,
          );

          return;
        }

        setErrorMessage(
          "Unable to send another verification email right now.",
        );

        return;
      }

      saveCooldown(60);

      setCooldown(60);

      setSuccessMessage(
        "A new verification email has been sent.",
      );
    } finally {
      setResending(false);
    }
  }

  return (
    <main className="min-h-screen bg-[#F7F9F8]">
      <div className="grid min-h-screen lg:grid-cols-[53%_47%]">

        {/* LEFT */}

        <section className="relative hidden min-h-screen overflow-hidden bg-[#0A1411] lg:flex lg:flex-col">
          <div
            aria-hidden="true"
            className="absolute inset-0"
            style={{
              background:
                "radial-gradient(circle at 77% 46%, rgba(16,185,129,0.17), transparent 52%)",
            }}
          />

          <div className="pointer-events-none absolute -right-[8%] top-[16%] w-[70%]">
            <Image
              src="/smartguard_smart_plug_outlet.png"
              alt="SmartGuard intelligent smart plug"
              width={1199}
              height={1312}
              priority
              className="h-auto w-full object-contain drop-shadow-[0_34px_42px_rgba(0,0,0,0.32)]"
            />
          </div>

          <div
            aria-hidden="true"
            className="absolute inset-0"
            style={{
              background:
                "linear-gradient(90deg,#0A1411 0%,rgba(10,20,17,.98) 35%,rgba(10,20,17,.68) 62%,transparent 100%)",
            }}
          />

          <header className="relative z-20 flex items-center gap-3 px-12 pt-10 xl:px-16">
            <div className="flex size-10 items-center justify-center rounded-[10px] bg-[#007A58] text-white">
              <ShieldCheck className="size-5" />
            </div>

            <div>
              <div className="font-semibold text-white">
                Smart
                <span className="text-[#34D399]">
                  Guard
                </span>
              </div>

              <div className="text-[9px] uppercase tracking-[0.2em] text-[#93A59E]">
                Intelligent Smart Plug
              </div>
            </div>
          </header>

          <div className="relative z-20 flex flex-1 items-center px-12 xl:px-16">
            <div className="max-w-[620px]">
              <div className="mb-6 flex items-center gap-3">
                <span className="h-px w-8 bg-[#34D399]" />

                <span className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#A7F3D5]">
                  Electrical monitoring platform
                </span>
              </div>

              <h1 className="text-[48px] font-semibold leading-[1.03] tracking-[-0.05em] text-white xl:text-[55px]">
                Electrical visibility.

                <span className="block text-[#34D399]">
                  Protection that
                </span>

                <span className="block text-[#34D399]">
                  stays local.
                </span>
              </h1>

              <p className="mt-6 max-w-[455px] text-[14px] leading-7 text-[#B3C1BB]">
                Monitor connected loads,
                electrical conditions and
                device activity while local
                protection remains independent
                of the cloud.
              </p>

              <div className="mt-10 max-w-[455px] border-t border-white/10">
                <div className="flex items-center gap-3 border-b border-white/10 py-3.5">
                  <Activity className="size-[15px] text-[#34D399]" />

                  <span className="text-[11px] text-white">
                    Electrical telemetry
                  </span>

                  <span className="ml-auto text-[9px] uppercase tracking-[0.14em] text-[#80928A]">
                    Live
                  </span>
                </div>

                <div className="flex items-center gap-3 border-b border-white/10 py-3.5">
                  <Cpu className="size-[15px] text-[#34D399]" />

                  <span className="text-[11px] text-white">
                    Hardware-side protection
                  </span>

                  <span className="ml-auto text-[9px] uppercase tracking-[0.14em] text-[#80928A]">
                    Local
                  </span>
                </div>

                <div className="flex items-center gap-3 py-3.5">
                  <Wifi className="size-[15px] text-[#34D399]" />

                  <span className="text-[11px] text-white">
                    Secure device connectivity
                  </span>

                  <span className="ml-auto text-[9px] uppercase tracking-[0.14em] text-[#80928A]">
                    Online
                  </span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* RIGHT */}

        <section className="flex min-h-screen">
          <div className="mx-auto flex w-full max-w-[440px] flex-col justify-center px-6 py-10">

            <div className="mb-6">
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

            <div className="mb-8">
              <p className="mb-2 text-[12px] font-semibold text-[#007A58]">
                Welcome back
              </p>

              <h2 className="text-[32px] font-semibold tracking-[-0.04em] text-[#17211D]">
                Sign in to SmartGuard
              </h2>

              <p className="mt-3 text-[14px] text-[#66736E]">
                Access your devices,
                telemetry, alerts and controls.
              </p>
            </div>

            {successMessage ? (
              <div className="mb-5 flex gap-3 rounded-[10px] border border-[#A7F3D5] bg-[#ECFDF7] px-4 py-3.5 text-[#00664A]">
                <CheckCircle2 className="size-[18px] shrink-0" />

                <p className="text-[13px]">
                  {successMessage}
                </p>
              </div>
            ) : null}

            {errorMessage ? (
              <div className="mb-5 flex gap-3 rounded-[10px] border border-[#F3B9B9] bg-[#FFF1F1] px-4 py-3.5 text-[#8B2020]">
                <AlertCircle className="size-[18px] shrink-0" />

                <p className="text-[13px]">
                  {errorMessage}
                </p>
              </div>
            ) : null}

            {showVerification ? (
              <div className="mb-6 rounded-[12px] border border-[#A7F3D5] bg-[#ECFDF7] p-5">
                <h3 className="font-semibold text-[#17211D]">
                  Verify your email
                </h3>

                <p className="mt-1 text-[13px] text-[#33413C]">
                  Your account is waiting for email verification.
                </p>

                <p className="mt-2 text-[12px] font-semibold text-[#00664A]">
                  {verificationEmail}
                </p>

                <button
                  type="button"
                  onClick={
                    handleResend
                  }
                  disabled={
                    !canResend ||
                    checkingVerification ||
                    resending ||
                    cooldown > 0
                  }
                  className="mt-4 inline-flex items-center gap-2 text-[12px] font-semibold text-[#007A58] disabled:cursor-not-allowed disabled:text-[#82938C]"
                >
                  {checkingVerification ? (
                    <>
                      <Loader2 className="size-3.5 animate-spin" />
                      Checking account…
                    </>
                  ) : resending ? (
                    <>
                      <Loader2 className="size-3.5 animate-spin" />
                      Sending…
                    </>
                  ) : cooldown > 0 ? (
                    <>
                      <RefreshCw className="size-3.5" />
                      Send again in {cooldown}s
                    </>
                  ) : canResend ? (
                    <>
                      <RefreshCw className="size-3.5" />
                      Resend verification email
                    </>
                  ) : (
                    "Verification resend unavailable"
                  )}
                </button>
              </div>
            ) : null}

            <form
              onSubmit={
                handleSubmit
              }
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
                  <Mail className="absolute left-3.5 top-1/2 size-[17px] -translate-y-1/2 text-[#66736E]" />

                  <input
                    id="email"
                    name="email"
                    type="email"
                    autoComplete="username"
                    required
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
                    className="h-[46px] w-full rounded-lg border border-[#D9E1DE] bg-white pl-10 pr-4 outline-none focus:border-[#007A58] focus:ring-4 focus:ring-[#007A58]/10"
                  />
                </div>
              </div>

              <div>
                <div className="mb-2 flex justify-between">
                  <label
                    htmlFor="password"
                    className="text-[13px] font-semibold text-[#17211D]"
                  >
                    Password
                  </label>

                  <Link
                    href="/forgot-password"
                    className="text-[12px] font-semibold text-[#007A58]"
                  >
                    Forgot password?
                  </Link>
                </div>

                <div className="relative">
                  <LockKeyhole className="absolute left-3.5 top-1/2 size-[17px] -translate-y-1/2 text-[#66736E]" />

                  <input
                    id="password"
                    name="password"
                    type={
                      showPassword
                        ? "text"
                        : "password"
                    }
                    autoComplete="current-password"
                    required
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
                    className="h-[46px] w-full rounded-lg border border-[#D9E1DE] bg-white pl-10 pr-12 outline-none focus:border-[#007A58] focus:ring-4 focus:ring-[#007A58]/10"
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
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-[#66736E]"
                  >
                    {showPassword ? (
                      <EyeOff className="size-[17px]" />
                    ) : (
                      <Eye className="size-[17px]" />
                    )}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={
                  submitting
                }
                className="flex h-[46px] w-full items-center justify-center gap-2 rounded-lg bg-[#007A58] font-semibold text-white hover:bg-[#00664A] disabled:opacity-60"
              >
                {submitting ? (
                  <>
                    <Loader2 className="size-4 animate-spin" />
                    Signing in
                  </>
                ) : (
                  <>
                    Sign in
                    <ArrowRight className="size-4" />
                  </>
                )}
              </button>
            </form>

            <div className="mt-8 border-t border-[#E2E8E5] pt-6 text-center text-[13px] text-[#66736E]">
              Don&apos;t have an account?{" "}

              <Link
                href="/signup"
                className="font-semibold text-[#007A58]"
              >
                Create account
              </Link>
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}
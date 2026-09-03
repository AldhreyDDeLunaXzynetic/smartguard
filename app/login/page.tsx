import Link from "next/link";

import {
  Activity,
  Cpu,
  LockKeyhole,
  ShieldCheck,
  Wifi,
  Zap,
} from "lucide-react";

import { LoginForm } from "@/components/auth/login-form";
import { SmartGuardLogo } from "@/components/smartguard-logo";

type LoginPageProps = {
  searchParams: Promise<{
    password?: string;
    error?: string;
  }>;
};

export default async function LoginPage({
  searchParams,
}: LoginPageProps) {
  const params = await searchParams;

  const passwordUpdated =
    params.password === "updated";

  const authError =
    params.error === "auth_callback";

  return (
    <main className="min-h-screen bg-slate-950 lg:grid lg:grid-cols-2">
      {/* =====================================================
          LEFT SIDE
      ===================================================== */}

      <section className="relative hidden min-h-screen overflow-hidden lg:flex">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_20%_20%,rgba(16,185,129,0.22),transparent_32%),radial-gradient(circle_at_85%_75%,rgba(14,165,233,0.10),transparent_30%)]" />

        <div className="absolute -left-40 top-1/3 h-96 w-96 rounded-full border border-emerald-500/10" />

        <div className="absolute -left-24 top-1/3 h-72 w-72 rounded-full border border-emerald-500/10" />

        <div className="absolute left-14 top-12 z-10">
          <SmartGuardLogo dark />
        </div>

        <div className="relative z-10 flex w-full items-center px-14 xl:px-24">
          <div className="max-w-xl">
            <div className="inline-flex items-center gap-2 rounded-full border border-emerald-400/20 bg-emerald-400/10 px-4 py-2 text-xs font-bold uppercase tracking-[0.16em] text-emerald-300">
              <Activity className="h-4 w-4" />

              Live Electrical Protection
            </div>

            <h1 className="mt-7 text-5xl font-bold leading-[1.05] tracking-tight text-white xl:text-6xl">
              Intelligent power.
              <br />

              <span className="text-emerald-400">
                Safer control.
              </span>
            </h1>

            <p className="mt-7 max-w-lg text-base leading-7 text-slate-400">
              Monitor electrical conditions,
              detect unsafe behavior and securely
              control compatible appliances from
              one SmartGuard dashboard.
            </p>

            <div className="mt-12 grid grid-cols-3 gap-3">
              <Feature
                icon={
                  <Wifi className="h-5 w-5" />
                }
                title="Connected"
                text="Live telemetry"
              />

              <Feature
                icon={
                  <ShieldCheck className="h-5 w-5" />
                }
                title="Protected"
                text="Local safety"
              />

              <Feature
                icon={
                  <LockKeyhole className="h-5 w-5" />
                }
                title="Secure"
                text="Authenticated"
              />
            </div>

            <div className="mt-10 flex items-center gap-5 text-xs text-slate-600">
              <span className="flex items-center gap-2">
                <Cpu className="h-4 w-4" />

                ATmega328P
              </span>

              <span className="flex items-center gap-2">
                <Wifi className="h-4 w-4" />

                ESP-01
              </span>

              <span className="flex items-center gap-2">
                <Zap className="h-4 w-4" />

                Smart Protection
              </span>
            </div>
          </div>
        </div>

        <div className="absolute bottom-10 left-14 z-10 text-xs text-slate-600">
          SmartGuard IoT-Based Smart Plug
        </div>
      </section>

      {/* =====================================================
          LOGIN SIDE
      ===================================================== */}

      <section className="relative flex min-h-screen items-center justify-center overflow-hidden bg-slate-50 px-6 py-12">
        <div className="absolute right-0 top-0 h-72 w-72 rounded-full bg-emerald-100/40 blur-3xl" />

        <div className="relative w-full max-w-md">
          <div className="mb-10 lg:hidden">
            <SmartGuardLogo />
          </div>

          <p className="text-sm font-bold text-emerald-600">
            Welcome back
          </p>

          <h2 className="mt-2 text-3xl font-bold tracking-tight text-slate-950">
            Sign in to SmartGuard
          </h2>

          <p className="mt-3 text-sm leading-6 text-slate-500">
            Access your devices, electrical
            telemetry, alerts and SmartGuard
            controls.
          </p>

          {/* PASSWORD RESET SUCCESS */}

          {passwordUpdated && (
            <div className="mt-6 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-700">
              Your password was updated
              successfully. Sign in using your
              new password.
            </div>
          )}

          {/* CALLBACK ERROR */}

          {authError && (
            <div className="mt-6 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
              The authentication link could not
              be verified or has expired. Please
              try again.
            </div>
          )}

          <LoginForm />

          {/* FORGOT PASSWORD */}

          <div className="mt-5 text-center">
            <Link
              href="/forgot-password"
              className="text-sm font-semibold text-slate-500 transition hover:text-emerald-600"
            >
              Forgot your password?
            </Link>
          </div>

          {/* SIGNUP */}

          <div className="mt-7 border-t border-slate-200 pt-7 text-center text-sm text-slate-500">
            Don&apos;t have an account?{" "}

            <Link
              href="/signup"
              className="font-bold text-emerald-600 transition hover:text-emerald-700"
            >
              Create account
            </Link>
          </div>

          <div className="mt-6 flex items-center justify-center gap-2 text-xs text-slate-400">
            <ShieldCheck className="h-4 w-4 text-emerald-500" />

            Secure authenticated session
          </div>
        </div>
      </section>
    </main>
  );
}

function Feature({
  icon,
  title,
  text,
}: {
  icon: React.ReactNode;
  title: string;
  text: string;
}) {
  return (
    <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-4 backdrop-blur-md transition hover:bg-white/[0.07]">
      <div className="text-emerald-400">
        {icon}
      </div>

      <p className="mt-3 text-sm font-bold text-white">
        {title}
      </p>

      <p className="mt-1 text-xs text-slate-500">
        {text}
      </p>
    </div>
  );
}
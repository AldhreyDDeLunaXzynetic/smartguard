import Link from "next/link";

import {
    Activity,
    LockKeyhole,
    ShieldCheck,
    UserPlus,
    Wifi,
    Zap,
} from "lucide-react";

import { SignupForm } from "@/components/auth/signup-form";
import { SmartGuardLogo } from "@/components/smartguard-logo";

export default function SignupPage() {
    return (
        <main className="min-h-screen bg-slate-950 lg:grid lg:grid-cols-2">
            {/* LEFT */}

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
                            <UserPlus className="h-4 w-4" />

                            SmartGuard Access
                        </div>

                        <h1 className="mt-7 text-5xl font-bold leading-[1.05] tracking-tight text-white xl:text-6xl">
                            Your devices.
                            <br />

                            <span className="text-emerald-400">
                                Your protection.
                            </span>
                        </h1>

                        <p className="mt-7 max-w-lg text-base leading-7 text-slate-400">
                            Create your SmartGuard
                            account to securely access
                            assigned devices, electrical
                            telemetry, safety alerts and
                            remote controls.
                        </p>

                        <div className="mt-12 grid grid-cols-3 gap-3">
                            <Feature
                                icon={
                                    <Wifi className="h-5 w-5" />
                                }
                                title="Connected"
                                text="Realtime monitoring"
                            />

                            <Feature
                                icon={
                                    <ShieldCheck className="h-5 w-5" />
                                }
                                title="Protected"
                                text="Device-level safety"
                            />

                            <Feature
                                icon={
                                    <LockKeyhole className="h-5 w-5" />
                                }
                                title="Private"
                                text="Secured access"
                            />
                        </div>

                        <div className="mt-10 flex items-center gap-2 text-xs text-slate-600">
                            <Activity className="h-4 w-4" />

                            Realtime electrical monitoring

                            <span className="mx-2">
                                ·
                            </span>

                            <Zap className="h-4 w-4" />

                            Smart protection
                        </div>
                    </div>
                </div>

                <div className="absolute bottom-10 left-14 z-10 text-xs text-slate-600">
                    SmartGuard IoT-Based
                    Smart Plug
                </div>
            </section>

            {/* RIGHT */}

            <section className="relative flex min-h-screen items-center justify-center overflow-hidden bg-slate-50 px-6 py-12">
                <div className="absolute right-0 top-0 h-72 w-72 rounded-full bg-emerald-100/40 blur-3xl" />

                <div className="relative w-full max-w-md">
                    <div className="mb-10 lg:hidden">
                        <SmartGuardLogo />
                    </div>

                    <p className="text-sm font-bold text-emerald-600">
                        Get started
                    </p>

                    <h2 className="mt-2 text-3xl font-bold tracking-tight text-slate-950">
                        Create your account
                    </h2>

                    <p className="mt-3 text-sm leading-6 text-slate-500">
                        Register for secure
                        SmartGuard monitoring and
                        device access.
                    </p>

                    <SignupForm />

                    <div className="mt-7 text-center text-sm text-slate-500">
                        Already have an
                        account?{" "}

                        <Link
                            href="/login"
                            className="font-bold text-emerald-600 transition hover:text-emerald-700"
                        >
                            Sign in
                        </Link>
                    </div>

                    <div className="mt-6 flex items-center justify-center gap-2 text-xs text-slate-400">
                        <ShieldCheck className="h-4 w-4 text-emerald-500" />

                        Protected by SmartGuard
                        authentication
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
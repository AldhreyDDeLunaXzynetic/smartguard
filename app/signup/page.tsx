import Image from "next/image";
import Link from "next/link";

import {
    Activity,
    Cpu,
    ShieldCheck,
    Wifi,
} from "lucide-react";

import SignupForm from "@/components/auth/signup-form";

export default function SignupPage() {
    return (
        <main className="min-h-screen bg-[#F7F9F8]">
            <div className="grid min-h-screen lg:grid-cols-[53%_47%]">

                {/* =================================================
            LEFT SIDE
            SMARTGUARD PRODUCT / BRAND
            ================================================= */}

                <section className="relative hidden min-h-screen overflow-hidden bg-[#0A1411] lg:flex lg:flex-col">

                    {/* AMBIENT LIGHT */}

                    <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-0"
                        style={{
                            background:
                                "radial-gradient(circle at 78% 46%, rgba(16,185,129,0.17) 0%, rgba(16,185,129,0.06) 26%, transparent 53%)",
                        }}
                    />

                    {/* PRODUCT IMAGE */}

                    <div
                        className="
              pointer-events-none
              absolute
              -right-[10%]
              top-[19%]
              z-0
              w-[68%]
              xl:-right-[7%]
              xl:top-[15%]
              xl:w-[70%]
              2xl:-right-[5%]
              2xl:w-[68%]
            "
                    >
                        <div
                            aria-hidden="true"
                            className="
                absolute
                left-[54%]
                top-[49%]
                h-[58%]
                w-[58%]
                -translate-x-1/2
                -translate-y-1/2
                rounded-full
                bg-[#10B981]/10
                blur-[80px]
              "
                        />

                        <Image
                            src="/smartguard_smart_plug_outlet.png"
                            alt="SmartGuard intelligent smart plug"
                            width={1199}
                            height={1312}
                            priority
                            sizes="(min-width: 1280px) 600px, 520px"
                            className="
                relative
                h-auto
                w-full
                object-contain
                drop-shadow-[0_34px_42px_rgba(0,0,0,0.32)]
              "
                        />
                    </div>

                    {/* TEXT SCRIM */}

                    <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-0 z-[1]"
                        style={{
                            background:
                                "linear-gradient(90deg, rgba(10,20,17,1) 0%, rgba(10,20,17,0.99) 26%, rgba(10,20,17,0.91) 43%, rgba(10,20,17,0.60) 59%, rgba(10,20,17,0.14) 82%, transparent 100%)",
                        }}
                    />

                    {/* BRAND */}

                    <header className="relative z-20 flex items-center px-12 pt-10 xl:px-16 xl:pt-12">
                        <div className="flex items-center gap-3">

                            <div className="flex size-10 items-center justify-center rounded-[10px] bg-[#007A58] text-white">
                                <ShieldCheck
                                    className="size-5"
                                    strokeWidth={2}
                                    aria-hidden="true"
                                />
                            </div>

                            <div>
                                <div className="text-[16px] font-semibold tracking-[-0.02em] text-white">
                                    Smart
                                    <span className="text-[#34D399]">
                                        Guard
                                    </span>
                                </div>

                                <div className="mt-0.5 text-[9px] font-medium uppercase tracking-[0.21em] text-[#93A59E]">
                                    Intelligent Smart Plug
                                </div>
                            </div>

                        </div>
                    </header>

                    {/* HERO */}

                    <div className="relative z-20 flex flex-1 items-center px-12 py-8 xl:px-16">
                        <div className="w-full">

                            <div className="max-w-[620px]">

                                {/* EYEBROW */}

                                <div className="mb-6 flex items-center gap-3">
                                    <span className="h-px w-8 bg-[#34D399]" />

                                    <span className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#A7F3D5]">
                                        SmartGuard account
                                    </span>
                                </div>

                                {/* HEADLINE */}

                                <h1
                                    className="
                    relative
                    z-30
                    max-w-[620px]
                    text-[46px]
                    font-semibold
                    leading-[1.035]
                    tracking-[-0.05em]
                    text-white
                    xl:text-[55px]
                  "
                                >
                                    Your electrical system.

                                    <span className="mt-1 block text-[#34D399]">
                                        Visible.
                                    </span>

                                    <span className="block text-[#34D399]">
                                        Protected.
                                    </span>
                                </h1>

                                {/* DESCRIPTION */}

                                <p
                                    className="
                    relative
                    z-30
                    mt-6
                    max-w-[455px]
                    text-[14px]
                    leading-[1.75]
                    text-[#B3C1BB]
                  "
                                >
                                    Create your SmartGuard account to monitor
                                    connected devices, electrical conditions,
                                    alerts and device activity from one secure
                                    interface.
                                </p>

                                {/* CAPABILITIES */}

                                <div
                                    className="
                    relative
                    z-30
                    mt-10
                    max-w-[455px]
                    border-t
                    border-white/[0.10]
                  "
                                >

                                    {/* TELEMETRY */}

                                    <div className="flex items-center gap-3 border-b border-white/[0.07] py-3.5">

                                        <Activity
                                            className="size-[15px] shrink-0 text-[#34D399]"
                                            strokeWidth={1.8}
                                            aria-hidden="true"
                                        />

                                        <span className="text-[11px] font-medium text-white">
                                            Electrical telemetry
                                        </span>

                                        <span className="ml-auto text-[9px] uppercase tracking-[0.14em] text-[#80928A]">
                                            Live
                                        </span>

                                    </div>

                                    {/* PROTECTION */}

                                    <div className="flex items-center gap-3 border-b border-white/[0.07] py-3.5">

                                        <Cpu
                                            className="size-[15px] shrink-0 text-[#34D399]"
                                            strokeWidth={1.8}
                                            aria-hidden="true"
                                        />

                                        <span className="text-[11px] font-medium text-white">
                                            Hardware-side protection
                                        </span>

                                        <span className="ml-auto text-[9px] uppercase tracking-[0.14em] text-[#80928A]">
                                            Local
                                        </span>

                                    </div>

                                    {/* CONNECTIVITY */}

                                    <div className="flex items-center gap-3 py-3.5">

                                        <Wifi
                                            className="size-[15px] shrink-0 text-[#34D399]"
                                            strokeWidth={1.8}
                                            aria-hidden="true"
                                        />

                                        <span className="text-[11px] font-medium text-white">
                                            Secure device connectivity
                                        </span>

                                        <span className="ml-auto text-[9px] uppercase tracking-[0.14em] text-[#80928A]">
                                            SmartGuard
                                        </span>

                                    </div>

                                </div>

                            </div>
                        </div>
                    </div>

                    {/* FOOTER */}

                    <footer className="relative z-20 flex items-center justify-between px-12 pb-9 text-[10px] text-[#82938C] xl:px-16">
                        <span>
                            SmartGuard / Xzynetic
                        </span>

                        <span className="tracking-[0.02em]">
                            Power • Protect • Monitor
                        </span>
                    </footer>

                </section>

                {/* =================================================
            RIGHT SIDE
            SIGNUP
            ================================================= */}

                <section className="flex min-h-screen bg-[#F7F9F8]">

                    <div
                        className="
              mx-auto
              flex
              w-full
              max-w-[440px]
              flex-col
              justify-center
              px-6
              py-10
              sm:px-8
              lg:px-4
            "
                    >

                        {/* MOBILE BRAND */}

                        <div className="mb-10 flex items-center gap-3 lg:hidden">

                            <div className="flex size-10 items-center justify-center rounded-[10px] bg-[#007A58] text-white">
                                <ShieldCheck
                                    className="size-5"
                                    strokeWidth={2}
                                    aria-hidden="true"
                                />
                            </div>

                            <div>
                                <div className="text-[16px] font-semibold tracking-[-0.02em] text-[#17211D]">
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

                        {/* HEADER */}

                        <div className="mb-7">

                            <p className="mb-2 text-[12px] font-semibold text-[#007A58]">
                                Get started
                            </p>

                            <h2 className="text-[32px] font-semibold leading-tight tracking-[-0.04em] text-[#17211D]">
                                Create your account
                            </h2>

                            <p className="mt-3 text-[14px] leading-6 text-[#66736E]">
                                Create a SmartGuard account to access your
                                devices, telemetry and electrical monitoring.
                            </p>

                        </div>

                        {/* SIGNUP FORM */}

                        <SignupForm />

                        {/* LOGIN LINK */}

                        <div className="mt-7 border-t border-[#E2E8E5] pt-6">

                            <p className="text-center text-[13px] text-[#66736E]">
                                Already have an account?{" "}

                                <Link
                                    href="/login"
                                    className="
                    font-semibold
                    text-[#007A58]
                    transition-colors
                    hover:text-[#00664A]
                    hover:underline
                    hover:underline-offset-4
                  "
                                >
                                    Sign in
                                </Link>
                            </p>

                        </div>

                    </div>

                </section>

            </div>
        </main>
    );
}
import Link from "next/link";

import {
    ArrowLeft,
    ShieldCheck,
} from "lucide-react";

import {
    ForgotPasswordForm,
} from "@/components/auth/forgot-password-form";

import {
    SmartGuardLogo,
} from "@/components/smartguard-logo";

export default function ForgotPasswordPage() {
    return (
        <main className="flex min-h-screen items-center justify-center bg-slate-50 px-6 py-12">
            <div className="w-full max-w-md">
                <SmartGuardLogo />

                <div className="mt-12 rounded-3xl border border-slate-200 bg-white p-7 shadow-sm sm:p-9">
                    <p className="text-sm font-bold text-emerald-600">
                        Account recovery
                    </p>

                    <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-950">
                        Reset your password
                    </h1>

                    <p className="mt-3 text-sm leading-6 text-slate-500">
                        Enter your SmartGuard
                        account email. We&apos;ll
                        send a secure password
                        recovery link.
                    </p>

                    <ForgotPasswordForm />

                    <Link
                        href="/login"
                        className="mt-7 flex items-center justify-center gap-2 text-sm font-semibold text-slate-500 transition hover:text-emerald-600"
                    >
                        <ArrowLeft className="h-4 w-4" />

                        Back to sign in
                    </Link>
                </div>

                <div className="mt-6 flex items-center justify-center gap-2 text-xs text-slate-400">
                    <ShieldCheck className="h-4 w-4 text-emerald-500" />

                    Secure SmartGuard recovery
                </div>
            </div>
        </main>
    );
}
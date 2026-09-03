import {
    redirect,
} from "next/navigation";

import {
    ShieldCheck,
} from "lucide-react";

import {
    UpdatePasswordForm,
} from "@/components/auth/update-password-form";

import {
    SmartGuardLogo,
} from "@/components/smartguard-logo";

import {
    createClient,
} from "@/lib/supabase/server";

export default async function UpdatePasswordPage() {
    const supabase =
        await createClient();

    const {
        data: { user },
    } =
        await supabase.auth.getUser();

    /*
     * Password update requires the authenticated
     * recovery session established by /auth/callback.
     */
    if (!user) {
        redirect(
            "/forgot-password"
        );
    }

    return (
        <main className="flex min-h-screen items-center justify-center bg-slate-50 px-6 py-12">
            <div className="w-full max-w-md">
                <SmartGuardLogo />

                <div className="mt-12 rounded-3xl border border-slate-200 bg-white p-7 shadow-sm sm:p-9">
                    <p className="text-sm font-bold text-emerald-600">
                        Secure recovery
                    </p>

                    <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-950">
                        Create a new password
                    </h1>

                    <p className="mt-3 text-sm leading-6 text-slate-500">
                        Choose a new password for your
                        SmartGuard account.
                    </p>

                    <UpdatePasswordForm />
                </div>

                <div className="mt-6 flex items-center justify-center gap-2 text-xs text-slate-400">
                    <ShieldCheck className="h-4 w-4 text-emerald-500" />

                    Secure password recovery
                </div>
            </div>
        </main>
    );
}
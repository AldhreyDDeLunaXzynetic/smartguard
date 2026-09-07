"use client";

import {
    FormEvent,
    useState,
} from "react";

import {
    CheckCircle2,
    Mail,
    Save,
    ShieldCheck,
    UserRound,
} from "lucide-react";

import {
    useRouter,
} from "next/navigation";

import {
    createClient,
} from "@/lib/supabase/client";

type Props = {
    email: string;
    userId: string;
    createdAt: string;
    initialName: string;
};

export default function ProfileClient({
    email,
    userId,
    createdAt,
    initialName,
}: Props) {
    const router =
        useRouter();

    const [
        name,
        setName,
    ] =
        useState(
            initialName,
        );

    const [
        saving,
        setSaving,
    ] =
        useState(false);

    const [
        message,
        setMessage,
    ] =
        useState<
            string | null
        >(null);

    async function saveProfile(
        event:
            FormEvent,
    ) {
        event.preventDefault();

        setSaving(true);
        setMessage(null);

        const supabase =
            createClient();

        const {
            error,
        } =
            await supabase.auth.updateUser({
                data: {
                    full_name:
                        name.trim(),
                },
            });

        if (error) {
            setMessage(
                error.message,
            );
        } else {
            setMessage(
                "Profile updated successfully.",
            );

            router.refresh();
        }

        setSaving(false);
    }

    const initials =
        name.trim()
            ? name
                .trim()
                .split(/\s+/)
                .slice(0, 2)
                .map(
                    (word) =>
                        word[0],
                )
                .join("")
                .toUpperCase()
            : email
                .slice(0, 2)
                .toUpperCase();

    return (
        <div className="space-y-6 pb-8">

            <header>
                <p className="text-[10px] font-semibold uppercase tracking-[0.09em] text-[#007A58]">
                    Account
                </p>

                <h1 className="mt-1 text-[28px] font-semibold tracking-[-0.035em] text-[#17211D]">
                    Profile
                </h1>

                <p className="mt-1 text-[11px] text-[#66736E]">
                    Manage your SmartGuard account information.
                </p>
            </header>

            <div className="grid gap-5 lg:grid-cols-[280px_minmax(0,1fr)]">

                <aside className="rounded-[16px] border border-[#D9E1DE] bg-white p-6">

                    <div className="flex size-16 items-center justify-center rounded-full bg-[#ECFDF7] text-xl font-semibold text-[#007A58]">
                        {initials}
                    </div>

                    <h2 className="mt-4 text-[16px] font-semibold text-[#17211D]">
                        {name ||
                            "SmartGuard User"}
                    </h2>

                    <p className="mt-1 break-all text-[10px] text-[#66736E]">
                        {email}
                    </p>

                    <div className="mt-5 border-t border-[#E6ECE9] pt-4">

                        <div className="flex items-center gap-2 text-[10px] text-[#007A58]">
                            <ShieldCheck className="size-4" />

                            Authenticated account
                        </div>

                        <p className="mt-3 text-[9px] leading-5 text-[#82938C]">
                            Member since{" "}
                            {new Date(
                                createdAt,
                            ).toLocaleDateString()}
                        </p>
                    </div>
                </aside>

                <form
                    onSubmit={
                        saveProfile
                    }
                    className="rounded-[16px] border border-[#D9E1DE] bg-white p-6"
                >

                    <h2 className="text-[15px] font-semibold text-[#17211D]">
                        Personal information
                    </h2>

                    <div className="mt-5 space-y-4">

                        <div>
                            <label
                                htmlFor="full-name"
                                className="mb-1.5 block text-[9px] font-semibold uppercase tracking-[0.07em] text-[#82938C]"
                            >
                                Full name
                            </label>

                            <div className="relative">

                                <UserRound className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[#82938C]" />

                                <input
                                    id="full-name"
                                    value={
                                        name
                                    }
                                    onChange={(
                                        event,
                                    ) =>
                                        setName(
                                            event
                                                .target
                                                .value,
                                        )
                                    }
                                    maxLength={
                                        100
                                    }
                                    className="h-11 w-full rounded-[8px] border border-[#D9E1DE] pl-10 pr-3 text-[11px] outline-none focus:border-[#007A58]"
                                />

                            </div>
                        </div>

                        <div>
                            <label className="mb-1.5 block text-[9px] font-semibold uppercase tracking-[0.07em] text-[#82938C]">
                                Email address
                            </label>

                            <div className="relative">

                                <Mail className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[#82938C]" />

                                <input
                                    value={
                                        email
                                    }
                                    disabled
                                    className="h-11 w-full rounded-[8px] border border-[#D9E1DE] bg-[#F7F9F8] pl-10 pr-3 text-[11px] text-[#66736E]"
                                />

                            </div>
                        </div>

                        <div>
                            <label className="mb-1.5 block text-[9px] font-semibold uppercase tracking-[0.07em] text-[#82938C]">
                                Account ID
                            </label>

                            <input
                                value={
                                    userId
                                }
                                disabled
                                className="h-11 w-full rounded-[8px] border border-[#D9E1DE] bg-[#F7F9F8] px-3 font-mono text-[9px] text-[#66736E]"
                            />
                        </div>

                    </div>

                    {message ? (
                        <div className="mt-4 flex items-center gap-2 rounded-[8px] bg-[#ECFDF7] px-3 py-3 text-[10px] text-[#007A58]">
                            <CheckCircle2 className="size-4" />
                            {message}
                        </div>
                    ) : null}

                    <button
                        type="submit"
                        disabled={
                            saving
                        }
                        className="mt-5 flex h-10 items-center justify-center gap-2 rounded-[8px] bg-[#007A58] px-5 text-[10px] font-semibold text-white hover:bg-[#00664A] disabled:opacity-50"
                    >
                        <Save className="size-4" />

                        {saving
                            ? "Saving..."
                            : "Save profile"}
                    </button>

                </form>

            </div>

        </div>
    );
}
"use client";

/* eslint-disable @next/next/no-img-element */

import type {
    ChangeEvent,
    FormEvent,
} from "react";

import {
    useEffect,
    useMemo,
    useState,
} from "react";

import {
    Camera,
    CheckCircle2,
    ImagePlus,
    Loader2,
    Mail,
    Save,
    ShieldCheck,
    Trash2,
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
    initialAvatarPath: string | null;
};

type MessageState = {
    type:
    | "success"
    | "error";
    text:
    string;
} | null;

const AVATAR_BUCKET =
    "avatars";

const MAX_AVATAR_BYTES =
    5 * 1024 * 1024;

const SIGNED_URL_SECONDS =
    60 * 60 * 24 * 7;

const ALLOWED_AVATAR_TYPES:
    Record<string, string> = {
    "image/jpeg":
        "jpg",
    "image/png":
        "png",
    "image/webp":
        "webp",
};

export default function ProfileClient({
    email,
    userId,
    createdAt,
    initialName,
    initialAvatarPath,
}: Props) {
    const router =
        useRouter();

    const supabase =
        useMemo(
            () =>
                createClient(),
            [],
        );

    const [
        name,
        setName,
    ] =
        useState(
            initialName,
        );

    const [
        avatarPath,
        setAvatarPath,
    ] =
        useState<
            string | null
        >(
            initialAvatarPath,
        );

    const [
        avatarUrl,
        setAvatarUrl,
    ] =
        useState<
            string | null
        >(null);

    const [
        avatarLoading,
        setAvatarLoading,
    ] =
        useState(
            Boolean(
                initialAvatarPath,
            ),
        );

    const [
        uploadingAvatar,
        setUploadingAvatar,
    ] =
        useState(false);

    const [
        removingAvatar,
        setRemovingAvatar,
    ] =
        useState(false);

    const [
        saving,
        setSaving,
    ] =
        useState(false);

    const [
        message,
        setMessage,
    ] =
        useState<MessageState>(
            null,
        );

    /* =========================================================
       LOAD PRIVATE AVATAR
    ========================================================= */

    useEffect(() => {
        let cancelled =
            false;

        async function loadAvatar() {
            if (
                !avatarPath
            ) {
                setAvatarUrl(
                    null,
                );

                setAvatarLoading(
                    false,
                );

                return;
            }

            setAvatarLoading(
                true,
            );

            const {
                data,
                error,
            } =
                await supabase
                    .storage
                    .from(
                        AVATAR_BUCKET,
                    )
                    .createSignedUrl(
                        avatarPath,
                        SIGNED_URL_SECONDS,
                    );

            if (
                cancelled
            ) {
                return;
            }

            if (
                error ||
                !data?.signedUrl
            ) {
                console.warn(
                    "SmartGuard avatar signed URL:",
                    error,
                );

                setAvatarUrl(
                    null,
                );
            } else {
                setAvatarUrl(
                    data.signedUrl,
                );
            }

            setAvatarLoading(
                false,
            );
        }

        void loadAvatar();

        return () => {
            cancelled =
                true;
        };
    }, [
        avatarPath,
        supabase,
    ]);

    /* =========================================================
       SAVE PROFILE NAME
    ========================================================= */

    async function saveProfile(
        event:
            FormEvent,
    ) {
        event.preventDefault();

        const trimmedName =
            name.trim();

        setSaving(
            true,
        );

        setMessage(
            null,
        );

        /*
         * public.profiles is the application profile source.
         * auth.user_metadata is kept synchronized because existing
         * parts of SmartGuard still read full_name from Auth metadata.
         */
        const {
            error:
            profileError,
        } =
            await supabase
                .from(
                    "profiles",
                )
                .update({
                    full_name:
                        trimmedName,
                })
                .eq(
                    "id",
                    userId,
                );

        if (
            profileError
        ) {
            setMessage({
                type:
                    "error",

                text:
                    profileError.message,
            });

            setSaving(
                false,
            );

            return;
        }

        const {
            error:
            authError,
        } =
            await supabase
                .auth
                .updateUser({
                    data: {
                        full_name:
                            trimmedName,
                    },
                });

        if (
            authError
        ) {
            setMessage({
                type:
                    "error",

                text:
                    "Profile name was saved, but account metadata could not be synchronized. Please try saving again.",
            });
        } else {
            setMessage({
                type:
                    "success",

                text:
                    "Profile updated successfully.",
            });
        }

        notifyProfileChanged();

        router.refresh();

        setSaving(
            false,
        );
    }

    /* =========================================================
       UPLOAD AVATAR
    ========================================================= */

    async function handleAvatarSelected(
        event:
            ChangeEvent<HTMLInputElement>,
    ) {
        const file =
            event.target.files
            ?.[0];

        /*
         * Allow selecting the same file again later.
         */
        event.target.value =
            "";

        if (
            !file
        ) {
            return;
        }

        const extension =
            ALLOWED_AVATAR_TYPES[
            file.type
            ];

        if (
            !extension
        ) {
            setMessage({
                type:
                    "error",

                text:
                    "Use a JPG, PNG, or WebP image.",
            });

            return;
        }

        if (
            file.size >
            MAX_AVATAR_BYTES
        ) {
            setMessage({
                type:
                    "error",

                text:
                    "Profile photos must be 5 MB or smaller.",
            });

            return;
        }

        setUploadingAvatar(
            true,
        );

        setMessage(
            null,
        );

        const previousPath =
            avatarPath;

        const nextPath =
            `${userId}/avatar.${extension}`;

        const {
            error:
            uploadError,
        } =
            await supabase
                .storage
                .from(
                    AVATAR_BUCKET,
                )
                .upload(
                    nextPath,
                    file,
                    {
                        cacheControl:
                            "3600",

                        contentType:
                            file.type,

                        upsert:
                            true,
                    },
                );

        if (
            uploadError
        ) {
            setMessage({
                type:
                    "error",

                text:
                    uploadError.message,
            });

            setUploadingAvatar(
                false,
            );

            return;
        }

        const {
            error:
            profileError,
        } =
            await supabase
                .from(
                    "profiles",
                )
                .update({
                    avatar_path:
                        nextPath,
                })
                .eq(
                    "id",
                    userId,
                );

        if (
            profileError
        ) {
            /*
             * Avoid leaving an uploaded file behind if the profile
             * row could not be updated.
             */
            await supabase
                .storage
                .from(
                    AVATAR_BUCKET,
                )
                .remove([
                    nextPath,
                ]);

            setMessage({
                type:
                    "error",

                text:
                    profileError.message,
            });

            setUploadingAvatar(
                false,
            );

            return;
        }

        setAvatarPath(
            nextPath,
        );

        /*
         * The database now points to the new file, so an old avatar
         * can safely be removed. Failure here only leaves an orphan
         * object; it does not break the visible profile.
         */
        if (
            previousPath &&
            previousPath !==
            nextPath
        ) {
            const {
                error:
                cleanupError,
            } =
                await supabase
                    .storage
                    .from(
                        AVATAR_BUCKET,
                    )
                    .remove([
                        previousPath,
                    ]);

            if (
                cleanupError
            ) {
                console.warn(
                    "SmartGuard old avatar cleanup:",
                    cleanupError,
                );
            }
        }

        setMessage({
            type:
                "success",

            text:
                "Profile photo updated.",
        });

        notifyProfileChanged();

        router.refresh();

        setUploadingAvatar(
            false,
        );
    }

    /* =========================================================
       REMOVE AVATAR
    ========================================================= */

    async function removeAvatar() {
        if (
            !avatarPath ||
            removingAvatar
        ) {
            return;
        }

        setRemovingAvatar(
            true,
        );

        setMessage(
            null,
        );

        const previousPath =
            avatarPath;

        /*
         * Clear the database reference first. If object deletion later
         * fails, SmartGuard shows initials instead of a broken image.
         */
        const {
            error:
            profileError,
        } =
            await supabase
                .from(
                    "profiles",
                )
                .update({
                    avatar_path:
                        null,
                })
                .eq(
                    "id",
                    userId,
                );

        if (
            profileError
        ) {
            setMessage({
                type:
                    "error",

                text:
                    profileError.message,
            });

            setRemovingAvatar(
                false,
            );

            return;
        }

        const {
            error:
            removeError,
        } =
            await supabase
                .storage
                .from(
                    AVATAR_BUCKET,
                )
                .remove([
                    previousPath,
                ]);

        if (
            removeError
        ) {
            console.warn(
                "SmartGuard avatar removal:",
                removeError,
            );
        }

        setAvatarPath(
            null,
        );

        setAvatarUrl(
            null,
        );

        setMessage({
            type:
                "success",

            text:
                "Profile photo removed.",
        });

        notifyProfileChanged();

        router.refresh();

        setRemovingAvatar(
            false,
        );
    }

    function notifyProfileChanged() {
        window.dispatchEvent(
            new Event(
                "smartguard-profile-change",
            ),
        );
    }

    const initials =
        getInitials(
            name,
            email,
        );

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
                    Manage your SmartGuard account information and profile photo.
                </p>
            </header>

            <div className="grid gap-5 lg:grid-cols-[300px_minmax(0,1fr)]">

                {/* =================================================
                    PROFILE CARD
                ================================================= */}

                <aside className="rounded-[16px] border border-[#D9E1DE] bg-white p-6">

                    <div className="relative w-fit">

                        <div className="flex size-24 items-center justify-center overflow-hidden rounded-full border border-[#D9E1DE] bg-[#ECFDF7] text-[24px] font-semibold text-[#007A58]">

                            {avatarLoading ? (
                                <Loader2 className="size-6 animate-spin" />
                            ) : avatarUrl ? (
                                <img
                                    src={
                                        avatarUrl
                                    }
                                    alt={`${name || "SmartGuard user"} profile`}
                                    className="h-full w-full object-cover"
                                />
                            ) : (
                                initials
                            )}

                        </div>

                        <label
                            htmlFor="profile-avatar"
                            className="absolute bottom-0 right-0 flex size-8 cursor-pointer items-center justify-center rounded-full border-2 border-white bg-[#007A58] text-white shadow-sm transition hover:bg-[#00664A]"
                            title="Change profile photo"
                        >
                            {uploadingAvatar ? (
                                <Loader2 className="size-4 animate-spin" />
                            ) : (
                                <Camera className="size-4" />
                            )}
                        </label>

                        <input
                            id="profile-avatar"
                            type="file"
                            accept="image/jpeg,image/png,image/webp"
                            disabled={
                                uploadingAvatar ||
                                removingAvatar
                            }
                            onChange={
                                handleAvatarSelected
                            }
                            className="hidden"
                        />

                    </div>

                    <h2 className="mt-4 text-[16px] font-semibold text-[#17211D]">
                        {name ||
                            "SmartGuard User"}
                    </h2>

                    <p className="mt-1 break-all text-[10px] text-[#66736E]">
                        {email}
                    </p>

                    <div className="mt-5 grid gap-2">

                        <label
                            htmlFor="profile-avatar-action"
                            className={[
                                "flex h-9 cursor-pointer items-center justify-center gap-2 rounded-[8px] border border-[#D9E1DE] px-3 text-[10px] font-semibold text-[#33413C] transition hover:bg-[#F2F5F4]",
                                uploadingAvatar ||
                                    removingAvatar
                                    ? "pointer-events-none opacity-50"
                                    : "",
                            ].join(" ")}
                        >
                            {uploadingAvatar ? (
                                <Loader2 className="size-4 animate-spin" />
                            ) : (
                                <ImagePlus className="size-4" />
                            )}

                            {avatarPath
                                ? "Change photo"
                                : "Upload photo"}
                        </label>

                        <input
                            id="profile-avatar-action"
                            type="file"
                            accept="image/jpeg,image/png,image/webp"
                            disabled={
                                uploadingAvatar ||
                                removingAvatar
                            }
                            onChange={
                                handleAvatarSelected
                            }
                            className="hidden"
                        />

                        {avatarPath ? (
                            <button
                                type="button"
                                disabled={
                                    uploadingAvatar ||
                                    removingAvatar
                                }
                                onClick={
                                    () =>
                                        void removeAvatar()
                                }
                                className="flex h-9 items-center justify-center gap-2 rounded-[8px] border border-[#F2CECE] px-3 text-[10px] font-semibold text-[#8B2020] transition hover:bg-[#FFF1F1] disabled:opacity-50"
                            >
                                {removingAvatar ? (
                                    <Loader2 className="size-4 animate-spin" />
                                ) : (
                                    <Trash2 className="size-4" />
                                )}

                                Remove photo
                            </button>
                        ) : null}

                    </div>

                    <p className="mt-3 text-[9px] leading-5 text-[#82938C]">
                        JPG, PNG, or WebP. Maximum file size: 5 MB.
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

                {/* =================================================
                    PERSONAL INFORMATION
                ================================================= */}

                <form
                    onSubmit={
                        saveProfile
                    }
                    className="rounded-[16px] border border-[#D9E1DE] bg-white p-6"
                >

                    <h2 className="text-[15px] font-semibold text-[#17211D]">
                        Personal information
                    </h2>

                    <p className="mt-1 text-[10px] text-[#82938C]">
                        Your name is used across the authenticated SmartGuard interface.
                    </p>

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
                                    className="h-11 w-full rounded-[8px] border border-[#D9E1DE] bg-white pl-10 pr-3 text-[11px] text-[#17211D] outline-none transition focus:border-[#007A58] focus:ring-4 focus:ring-[#007A58]/10"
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
                        <div
                            className={[
                                "mt-4 flex items-start gap-2 rounded-[8px] px-3 py-3 text-[10px]",
                                message.type ===
                                    "success"
                                    ? "bg-[#ECFDF7] text-[#007A58]"
                                    : "bg-[#FFF1F1] text-[#8B2020]",
                            ].join(" ")}
                        >
                            {message.type ===
                                "success" ? (
                                <CheckCircle2 className="mt-0.5 size-4 shrink-0" />
                            ) : (
                                <ShieldCheck className="mt-0.5 size-4 shrink-0" />
                            )}

                            <span className="leading-5">
                                {message.text}
                            </span>
                        </div>
                    ) : null}

                    <button
                        type="submit"
                        disabled={
                            saving
                        }
                        className="mt-5 flex h-10 items-center justify-center gap-2 rounded-[8px] bg-[#007A58] px-5 text-[10px] font-semibold text-white transition hover:bg-[#00664A] disabled:opacity-50"
                    >
                        {saving ? (
                            <Loader2 className="size-4 animate-spin" />
                        ) : (
                            <Save className="size-4" />
                        )}

                        {saving
                            ? "Saving..."
                            : "Save profile"}
                    </button>

                </form>

            </div>

        </div>
    );
}

function getInitials(
    name:
        string,
    email:
        string,
) {
    const trimmedName =
        name.trim();

    if (
        trimmedName
    ) {
        return trimmedName
            .split(
                /\s+/,
            )
            .slice(
                0,
                2,
            )
            .map(
                (
                    word,
                ) =>
                    word[0],
            )
            .join(
                "",
            )
            .toUpperCase();
    }

    const emailName =
        email.split(
            "@",
        )[0] ??
        email;

    return (
        emailName
            .slice(
                0,
                2,
            )
            .toUpperCase() ||
        "SG"
    );
}

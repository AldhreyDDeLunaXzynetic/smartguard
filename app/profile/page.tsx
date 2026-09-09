import {
    redirect,
} from "next/navigation";

import ProfileClient from "@/components/profile/profile-client";

import {
    createClient,
} from "@/lib/supabase/server";

export default async function ProfilePage() {
    const supabase =
        await createClient();

    const {
        data: {
            user,
        },
        error,
    } =
        await supabase
            .auth
            .getUser();

    if (
        error ||
        !user
    ) {
        redirect(
            "/login",
        );
    }

    const {
        data:
        profile,
        error:
        profileError,
    } =
        await supabase
            .from(
                "profiles",
            )
            .select(
                `
                full_name,
                avatar_path,
                created_at
                `,
            )
            .eq(
                "id",
                user.id,
            )
            .maybeSingle();

    if (
        profileError
    ) {
        console.warn(
            "SmartGuard profile load:",
            profileError,
        );
    }

    const authName =
        typeof user
            .user_metadata
            ?.full_name ===
            "string"
            ? user
                .user_metadata
                .full_name
            : "";

    const profileName =
        typeof profile
            ?.full_name ===
            "string"
            ? profile
                .full_name
            : "";

    const avatarPath =
        typeof profile
            ?.avatar_path ===
            "string"
            ? profile
                .avatar_path
            : null;

    return (
        <ProfileClient
            email={
                user.email ??
                ""
            }
            userId={
                user.id
            }
            createdAt={
                profile
                    ?.created_at ??
                user.created_at
            }
            initialName={
                profileName ||
                authName
            }
            initialAvatarPath={
                avatarPath
            }
        />
    );
}

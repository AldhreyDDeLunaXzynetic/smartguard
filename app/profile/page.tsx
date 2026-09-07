import { redirect } from "next/navigation";

import ProfileClient from "@/components/profile/profile-client";

import { createClient } from "@/lib/supabase/server";

export default async function ProfilePage() {
    const supabase =
        await createClient();

    const {
        data: { user },
        error,
    } =
        await supabase.auth.getUser();

    if (
        error ||
        !user
    ) {
        redirect("/login");
    }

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
                user.created_at
            }
            initialName={
                typeof user
                    .user_metadata
                    ?.full_name ===
                    "string"
                    ? user
                        .user_metadata
                        .full_name
                    : ""
            }
        />
    );
}
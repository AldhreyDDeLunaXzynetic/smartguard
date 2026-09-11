import {
    NextResponse,
} from "next/server";

import {
    createAdminClient,
} from "@/lib/supabase/admin";

import {
    createClient as createServerClient,
} from "@/lib/supabase/server";

export const runtime =
    "nodejs";

/*
 * ============================================================
 * DELETE /api/inbox/messages/[messageId]
 *
 * Delete a single system message from current user's inbox.
 * ============================================================
 */

export async function DELETE(
    _request: Request,
    context: {
        params: Promise<{
            messageId: string;
        }>;
    },
) {
    try {
        const supabase = await createServerClient();

        const {
            data: {
                user,
            },
            error: authError,
        } = await supabase.auth.getUser();

        if (authError || !user) {
            return NextResponse.json(
                {
                    error: "Authentication required.",
                },
                {
                    status: 401,
                },
            );
        }

        const { messageId } = await context.params;

        if (!messageId || typeof messageId !== "string") {
            return NextResponse.json(
                {
                    error: "Message ID is required.",
                },
                {
                    status: 400,
                },
            );
        }

        const admin = createAdminClient();

        const { error: deleteError } = await admin
            .from("inbox_messages")
            .delete()
            .eq("id", messageId)
            .eq("recipient_user_id", user.id);

        if (deleteError) {
            console.error("Failed to delete inbox message:", deleteError);
            return NextResponse.json(
                {
                    error: "Failed to delete message.",
                },
                {
                    status: 500,
                },
            );
        }

        return NextResponse.json(
            {
                success: true,
                message: "Message deleted.",
            },
            {
                status: 200,
            },
        );
    } catch (err) {
        console.error("Unexpected error in delete inbox message:", err);
        return NextResponse.json(
            {
                error: "Internal server error.",
            },
            {
                status: 500,
            },
        );
    }
}

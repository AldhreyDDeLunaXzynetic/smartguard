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

type ReadBody = {
    messageId?: unknown;
    all?: unknown;
};

/*
 * ============================================================
 * PATCH /api/inbox/read
 *
 * Mark one message or all system messages as read.
 * ============================================================
 */

export async function PATCH(
    request: Request,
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

        let body: ReadBody = {};
        try {
            body = await request.json();
        } catch {
            // body can be empty
        }

        const admin = createAdminClient();
        const now = new Date().toISOString();

        if (body.all === true) {
            const { error: updateAllError } = await admin
                .from("inbox_messages")
                .update({
                    read_at: now,
                })
                .eq("recipient_user_id", user.id)
                .is("read_at", null);

            if (updateAllError) {
                console.error("Failed to mark all inbox messages as read:", updateAllError);
                return NextResponse.json(
                    {
                        error: "Failed to mark all messages as read.",
                    },
                    {
                        status: 500,
                    },
                );
            }

            return NextResponse.json(
                {
                    success: true,
                    message: "All messages marked as read.",
                },
                {
                    status: 200,
                },
            );
        }

        if (typeof body.messageId === "string" && body.messageId.trim()) {
            const messageId = body.messageId.trim();

            const { error: updateSingleError } = await admin
                .from("inbox_messages")
                .update({
                    read_at: now,
                })
                .eq("id", messageId)
                .eq("recipient_user_id", user.id);

            if (updateSingleError) {
                console.error("Failed to mark message as read:", updateSingleError);
                return NextResponse.json(
                    {
                        error: "Failed to mark message as read.",
                    },
                    {
                        status: 500,
                    },
                );
            }

            return NextResponse.json(
                {
                    success: true,
                    message: "Message marked as read.",
                },
                {
                    status: 200,
                },
            );
        }

        return NextResponse.json(
            {
                error: "Specify either 'messageId' or 'all: true'.",
            },
            {
                status: 400,
            },
        );
    } catch (err) {
        console.error("Unexpected error in inbox read PATCH:", err);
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

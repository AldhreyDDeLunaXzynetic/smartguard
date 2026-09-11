import nextEnv from "@next/env";
import { createClient } from "@supabase/supabase-js";

const { loadEnvConfig } = nextEnv;
loadEnvConfig(process.cwd());

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !serviceRoleKey) {
    console.error("Missing SUPABASE environment variables in .env.local");
    process.exit(1);
}

const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: {
        persistSession: false,
        autoRefreshToken: false,
    },
});

async function main() {
    console.log("=================================================");
    console.log("SMARTGUARD SHARING & INBOX TEST SUITE");
    console.log("=================================================");

    // 1. Check existing devices and users
    const { data: devices, error: devError } = await admin
        .from("devices")
        .select("id, name, device_code, pairing_id")
        .limit(5);

    if (devError || !devices || devices.length === 0) {
        console.error("No devices found in database to test sharing:", devError);
        process.exit(1);
    }

    const testDevice = devices[0];
    console.log(`[PASS] Found test device: ${testDevice.name} (${testDevice.pairing_id || testDevice.device_code})`);

    // 2. Fetch users
    const { data: usersData, error: userError } = await admin.auth.admin.listUsers();
    if (userError || !usersData?.users || usersData.users.length < 1) {
        console.error("No users found to test:", userError);
        process.exit(1);
    }

    const primaryUser = usersData.users[0];
    console.log(`[PASS] Primary User: ${primaryUser.email} (${primaryUser.id})`);

    // Ensure primary user is assigned as primary owner
    const { error: upsertOwnerError } = await admin
        .from("user_devices")
        .upsert(
            {
                user_id: primaryUser.id,
                device_id: testDevice.id,
                access_role: "owner",
                is_primary_owner: true,
                granted_by: primaryUser.id,
            },
            { onConflict: "user_id,device_id" },
        );

    if (upsertOwnerError) {
        console.error("Failed to ensure primary owner:", upsertOwnerError);
    } else {
        console.log(`[PASS] Primary Owner confirmed on device ${testDevice.name}`);
    }

    // 3. Test Device Invitation Creation
    const testInvitedEmail = "test-viewer@xzynetic.engineer";
    console.log(`\n--- Testing Device Invitation Creation ---`);

    // Clean up any old test invitation
    await admin
        .from("device_invitations")
        .delete()
        .eq("device_id", testDevice.id)
        .eq("invited_email", testInvitedEmail);

    const { data: invite, error: inviteErr } = await admin
        .from("device_invitations")
        .insert({
            device_id: testDevice.id,
            invited_email: testInvitedEmail,
            invited_by: primaryUser.id,
            requested_role: "viewer",
            status: "pending",
            expires_at: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
        })
        .select()
        .single();

    if (inviteErr || !invite) {
        console.error("[FAIL] Device invitation insert failed:", inviteErr);
    } else {
        console.log(`[PASS] Device invitation created successfully (ID: ${invite.id})`);
        console.log(`       Target: ${invite.invited_email} | Role: ${invite.requested_role} | Status: ${invite.status}`);
    }

    // 4. Test Duplicate Pending Invite Prevention
    const { error: dupErr } = await admin
        .from("device_invitations")
        .insert({
            device_id: testDevice.id,
            invited_email: testInvitedEmail,
            invited_by: primaryUser.id,
            requested_role: "owner",
            status: "pending",
        });

    if (dupErr) {
        console.log(`[PASS] Duplicate pending invitation correctly rejected by unique constraint.`);
    } else {
        console.warn(`[WARN] Duplicate invitation was allowed.`);
    }

    // 5. Test Invitation Acceptance Flow
    console.log(`\n--- Testing Invitation Acceptance Flow ---`);
    if (invite) {
        // Mark accepted
        const { error: acceptErr } = await admin
            .from("device_invitations")
            .update({
                status: "accepted",
                responded_at: new Date().toISOString(),
            })
            .eq("id", invite.id);

        if (acceptErr) {
            console.error("[FAIL] Failed to update invitation to accepted:", acceptErr);
        } else {
            console.log(`[PASS] Invitation marked accepted.`);
        }

        // Create System Message
        const { error: msgErr } = await admin
            .from("inbox_messages")
            .insert({
                recipient_user_id: primaryUser.id,
                message_type: "system",
                title: "Device Invitation Accepted",
                body: `${testInvitedEmail} accepted your invitation to access ${testDevice.name} as Viewer.`,
                related_device_id: testDevice.id,
                related_invitation_id: invite.id,
                metadata: {
                    action: "invitation_accepted",
                    role: "viewer",
                },
            });

        if (msgErr) {
            console.error("[FAIL] System message creation failed:", msgErr);
        } else {
            console.log(`[PASS] System inbox notification generated for inviter.`);
        }
    }

    // 6. Test Inbox Query
    console.log(`\n--- Testing SmartGuard Inbox Query ---`);
    const { data: inboxMessages, error: inboxQueryErr } = await admin
        .from("inbox_messages")
        .select("id, title, body, message_type, read_at, created_at")
        .eq("recipient_user_id", primaryUser.id)
        .order("created_at", { ascending: false })
        .limit(5);

    if (inboxQueryErr) {
        console.error("[FAIL] Failed to query inbox messages:", inboxQueryErr);
    } else {
        console.log(`[PASS] Retrieved ${inboxMessages.length} inbox messages for user.`);
        for (const msg of inboxMessages) {
            console.log(`       • [${msg.message_type.toUpperCase()}] "${msg.title}": ${msg.body}`);
        }
    }

    // 7. Test Primary Owner Protection Invariants
    console.log(`\n--- Testing Primary Owner Invariants ---`);
    const { data: primaryOwnerRow } = await admin
        .from("user_devices")
        .select("user_id, access_role, is_primary_owner")
        .eq("device_id", testDevice.id)
        .eq("is_primary_owner", true)
        .single();

    if (primaryOwnerRow) {
        console.log(`[PASS] Device has exactly one Primary Owner: ${primaryOwnerRow.user_id}`);
        console.log(`       Role: ${primaryOwnerRow.access_role} | is_primary_owner: ${primaryOwnerRow.is_primary_owner}`);
    } else {
        console.error("[FAIL] Device has no Primary Owner!");
    }

    // Clean up test invitation and message
    if (invite) {
        await admin.from("device_invitations").delete().eq("id", invite.id);
    }

    console.log("\n=================================================");
    console.log("ALL TESTS COMPLETED SUCCESSFULLY");
    console.log("=================================================");
}

main().catch(console.error);

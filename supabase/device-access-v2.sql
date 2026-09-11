-- ============================================================
-- SMARTGUARD DEVICE ACCESS V2
-- Pairing + Primary Owner + Sharing + Inbox + Device Images
-- ============================================================

begin;

-- ============================================================
-- 0. REQUIRED EXTENSION
-- ============================================================

create extension if not exists pgcrypto with schema extensions;


-- ============================================================
-- 1. DEVICES
--
-- IMPORTANT:
-- Existing device rows such as SG-001 remain in the database.
-- We are NOT deleting telemetry/history/alerts/commands.
--
-- pairing_id is the NEW customer-facing six-digit Device ID.
-- Existing device_code can remain for legacy/hardware purposes.
-- ============================================================

alter table public.devices
    add column if not exists pairing_id varchar(6);

alter table public.devices
    add column if not exists pairing_code_hash text;

alter table public.devices
    add column if not exists is_pairable boolean not null default false;

alter table public.devices
    add column if not exists claimed_at timestamptz;

alter table public.devices
    add column if not exists appliance_type text;

alter table public.devices
    add column if not exists image_mode text not null default 'auto';

alter table public.devices
    add column if not exists image_key text;

alter table public.devices
    add column if not exists custom_image_path text;


-- ============================================================
-- 2. VALIDATE 6-DIGIT PAIRING ID
-- ============================================================

do $$
begin
    if not exists (
        select 1
        from pg_constraint
        where conname = 'devices_pairing_id_format'
    ) then
        alter table public.devices
        add constraint devices_pairing_id_format
        check (
            pairing_id is null
            or pairing_id ~ '^[0-9]{6}$'
        );
    end if;
end
$$;


-- ============================================================
-- 3. IMAGE MODE
-- ============================================================

do $$
begin
    if not exists (
        select 1
        from pg_constraint
        where conname = 'devices_image_mode_valid'
    ) then
        alter table public.devices
        add constraint devices_image_mode_valid
        check (
            image_mode in (
                'auto',
                'builtin',
                'custom'
            )
        );
    end if;
end
$$;


-- ============================================================
-- 4. UNIQUE CUSTOMER DEVICE ID
-- ============================================================

create unique index if not exists
devices_pairing_id_unique
on public.devices(pairing_id)
where pairing_id is not null;


-- ============================================================
-- 5. USER_DEVICES
--
-- Keep current access_role:
--
-- owner
-- viewer
--
-- Primary owner is stored separately so we don't break old code.
-- ============================================================

alter table public.user_devices
    add column if not exists is_primary_owner boolean not null default false;

alter table public.user_devices
    add column if not exists granted_by uuid references auth.users(id)
    on delete set null;

alter table public.user_devices
    add column if not exists created_at timestamptz not null default now();


-- Only ONE primary owner is allowed per device.

create unique index if not exists
user_devices_one_primary_owner_per_device
on public.user_devices(device_id)
where is_primary_owner = true;


-- ============================================================
-- 6. CLEAR CURRENT DEMO ASSIGNMENTS
--
-- THIS DOES NOT DELETE:
-- devices
-- telemetry
-- alerts
-- commands
--
-- It only removes user/device ownership relationships.
-- ============================================================

delete from public.user_devices;


-- Existing/demo devices are NOT automatically pairable.

update public.devices
set
    is_pairable = false,
    pairing_id = null,
    pairing_code_hash = null,
    claimed_at = null;


-- ============================================================
-- 7. DEVICE INVITATIONS
-- ============================================================

create table if not exists public.device_invitations (

    id uuid primary key
        default gen_random_uuid(),

    device_id uuid not null
        references public.devices(id)
        on delete cascade,

    invited_email text not null,

    recipient_user_id uuid
        references auth.users(id)
        on delete cascade,

    invited_by uuid not null
        references auth.users(id)
        on delete cascade,

    requested_role text not null,

    status text not null
        default 'pending',

    created_at timestamptz not null
        default now(),

    responded_at timestamptz,

    expires_at timestamptz,

    constraint device_invitations_role_valid
    check (
        requested_role in (
            'owner',
            'viewer'
        )
    ),

    constraint device_invitations_status_valid
    check (
        status in (
            'pending',
            'accepted',
            'rejected',
            'expired',
            'cancelled'
        )
    ),

    constraint device_invitations_email_not_empty
    check (
        length(trim(invited_email)) > 3
    )
);


-- Prevent duplicate pending invitation for the same email/device.

create unique index if not exists
device_invitations_one_pending_per_email
on public.device_invitations (
    device_id,
    lower(invited_email)
)
where status = 'pending';


create index if not exists
device_invitations_email_index
on public.device_invitations (
    lower(invited_email)
);


create index if not exists
device_invitations_invited_by_index
on public.device_invitations (
    invited_by
);


create index if not exists
device_invitations_recipient_index
on public.device_invitations (
    recipient_user_id
);


-- ============================================================
-- 8. SMARTGUARD INBOX
--
-- Device invitations themselves will appear under REQUESTS.
--
-- This table stores SYSTEM messages:
--
-- "Ivan accepted your invitation"
-- "Device access changed"
-- "SmartGuard system update"
--
-- Electrical warnings DO NOT go here.
-- Alerts stay inside public.alerts.
-- ============================================================

create table if not exists public.inbox_messages (

    id uuid primary key
        default gen_random_uuid(),

    recipient_user_id uuid not null
        references auth.users(id)
        on delete cascade,

    message_type text not null
        default 'system',

    title text not null,

    body text not null,

    related_device_id uuid
        references public.devices(id)
        on delete cascade,

    related_invitation_id uuid
        references public.device_invitations(id)
        on delete set null,

    metadata jsonb not null
        default '{}'::jsonb,

    read_at timestamptz,

    created_at timestamptz not null
        default now()
);


create index if not exists
inbox_messages_recipient_created
on public.inbox_messages (
    recipient_user_id,
    created_at desc
);


create index if not exists
inbox_messages_unread
on public.inbox_messages (
    recipient_user_id
)
where read_at is null;


-- ============================================================
-- 9. RLS — DEVICE INVITATIONS
-- ============================================================

alter table public.device_invitations
enable row level security;


drop policy if exists
"Users can view relevant invitations"
on public.device_invitations;


create policy
"Users can view relevant invitations"
on public.device_invitations
for select
to authenticated
using (

    invited_by = (select auth.uid())

    or

    recipient_user_id = (select auth.uid())

    or

    lower(invited_email) =
    lower(
        coalesce(
            (select auth.jwt() ->> 'email'),
            ''
        )
    )

);


-- Browser users may READ invitations.
-- Creation / acceptance / rejection will go through secure API routes.

revoke all
on public.device_invitations
from anon;

revoke insert, update, delete
on public.device_invitations
from authenticated;

grant select
on public.device_invitations
to authenticated;


-- ============================================================
-- 10. RLS — INBOX
-- ============================================================

alter table public.inbox_messages
enable row level security;


drop policy if exists
"Users can view their own inbox"
on public.inbox_messages;


create policy
"Users can view their own inbox"
on public.inbox_messages
for select
to authenticated
using (
    recipient_user_id = (select auth.uid())
);


revoke all
on public.inbox_messages
from anon;

revoke insert, update, delete
on public.inbox_messages
from authenticated;

grant select
on public.inbox_messages
to authenticated;


-- ============================================================
-- 11. CLAIM DEVICE FUNCTION
--
-- Important:
-- This locks the device row during pairing.
--
-- This prevents:
--
-- User A pairs simultaneously
-- User B pairs simultaneously
--
-- and both becoming primary owners.
-- ============================================================

create or replace function public.claim_smartguard_device(
    p_pairing_id text,
    p_pairing_code text
)
returns uuid
language plpgsql
security definer
set search_path = public, extensions
as $$

declare

    v_user_id uuid;

    v_device_id uuid;

    v_hash text;

    v_pairable boolean;

begin

    -- --------------------------------------------------------
    -- User must be authenticated
    -- --------------------------------------------------------

    v_user_id := auth.uid();

    if v_user_id is null then
        raise exception 'AUTHENTICATION_REQUIRED';
    end if;


    -- --------------------------------------------------------
    -- Validate pairing ID
    -- --------------------------------------------------------

    if trim(p_pairing_id) !~ '^[0-9]{6}$' then
        raise exception 'INVALID_DEVICE_CREDENTIALS';
    end if;


    -- --------------------------------------------------------
    -- Lock device row
    --
    -- FOR UPDATE prevents simultaneous claims.
    -- --------------------------------------------------------

    select
        id,
        pairing_code_hash,
        is_pairable

    into
        v_device_id,
        v_hash,
        v_pairable

    from public.devices

    where pairing_id = trim(p_pairing_id)

    for update;


    -- --------------------------------------------------------
    -- Device ID does not exist
    -- --------------------------------------------------------

    if v_device_id is null then
        raise exception 'INVALID_DEVICE_CREDENTIALS';
    end if;


    -- --------------------------------------------------------
    -- Device already claimed / disabled
    -- --------------------------------------------------------

    if v_pairable = false then
        raise exception 'DEVICE_ALREADY_CLAIMED';
    end if;


    -- --------------------------------------------------------
    -- Pairing code must exist
    -- --------------------------------------------------------

    if v_hash is null then
        raise exception 'INVALID_DEVICE_CREDENTIALS';
    end if;


    -- --------------------------------------------------------
    -- Verify pairing code
    --
    -- Code is NEVER stored as plaintext.
    -- --------------------------------------------------------

    if
        v_hash <>
        extensions.crypt(
            upper(trim(p_pairing_code)),
            v_hash
        )
    then

        raise exception 'INVALID_DEVICE_CREDENTIALS';

    end if;


    -- --------------------------------------------------------
    -- Extra protection:
    -- Device must not have any current owner.
    -- --------------------------------------------------------

    if exists (

        select 1

        from public.user_devices

        where device_id = v_device_id

    ) then

        raise exception 'DEVICE_ALREADY_CLAIMED';

    end if;


    -- --------------------------------------------------------
    -- Create PRIMARY OWNER
    -- --------------------------------------------------------

    insert into public.user_devices (
        user_id,
        device_id,
        access_role,
        is_primary_owner,
        granted_by
    )
    values (
        v_user_id,
        v_device_id,
        'owner',
        true,
        v_user_id
    );


    -- --------------------------------------------------------
    -- Device cannot be paired again.
    -- --------------------------------------------------------

    update public.devices

    set
        claimed_at = now(),
        is_pairable = false

    where id = v_device_id;


    return v_device_id;

end;

$$;


-- Only logged-in users may execute pairing.

revoke all
on function public.claim_smartguard_device(text, text)
from public;

revoke all
on function public.claim_smartguard_device(text, text)
from anon;

grant execute
on function public.claim_smartguard_device(text, text)
to authenticated;


commit;
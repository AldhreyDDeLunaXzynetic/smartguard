-- ============================================================
-- SMARTGUARD DATABASE SCHEMA
-- Version 2 - Profile avatar support
-- ============================================================


-- ============================================================
-- 1. PROFILES
-- ============================================================

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,

  full_name text,

  avatar_path text,

  role text not null default 'user'
    check (role in ('admin', 'user')),

  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);


-- Keep existing databases compatible when this schema is re-run.
alter table public.profiles
add column if not exists avatar_path text;


-- ============================================================
-- 2. DEVICES
-- ============================================================

create table if not exists public.devices (
  id uuid primary key default gen_random_uuid(),

  device_code text not null unique,
  name text not null,

  location text,

  remote_on_allowed boolean not null default false,

  rated_current numeric(8,2),

  relay_on boolean not null default false,

  safety_state text not null default 'OFFLINE'
    check (
      safety_state in (
        'NORMAL',
        'WARNING',
        'TRIPPED',
        'OFFLINE'
      )
    ),

  trip_reason text,

  last_seen timestamptz,

  firmware_version text,

  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);


-- ============================================================
-- 3. USER ↔ DEVICE OWNERSHIP
-- ============================================================

create table if not exists public.user_devices (
  user_id uuid not null
    references public.profiles(id)
    on delete cascade,

  device_id uuid not null
    references public.devices(id)
    on delete cascade,

  access_role text not null default 'owner'
    check (
      access_role in (
        'owner',
        'viewer'
      )
    ),

  created_at timestamptz not null default now(),

  primary key (user_id, device_id)
);


-- ============================================================
-- 4. TELEMETRY
-- ============================================================

create table if not exists public.telemetry (
  id bigint generated always as identity primary key,

  device_id uuid not null
    references public.devices(id)
    on delete cascade,

  ts timestamptz not null default now(),

  voltage_v numeric(10,3),
  current_a numeric(10,4),
  temp_c numeric(10,3),

  power_w numeric(12,3),
  energy_wh numeric(14,3),

  relay_on boolean not null default false,

  safety_state text not null
    check (
      safety_state in (
        'NORMAL',
        'WARNING',
        'TRIPPED',
        'OFFLINE'
      )
    ),

  uptime_s bigint
);


-- ============================================================
-- 5. ALERTS
-- ============================================================

create table if not exists public.alerts (
  id bigint generated always as identity primary key,

  device_id uuid not null
    references public.devices(id)
    on delete cascade,

  ts timestamptz not null default now(),

  severity text not null
    check (
      severity in (
        'INFO',
        'WARNING',
        'CRITICAL'
      )
    ),

  alert_type text not null,

  message text not null,

  acknowledged_by uuid
    references public.profiles(id)
    on delete set null,

  acknowledged_at timestamptz
);


-- ============================================================
-- 6. COMMANDS
-- ============================================================

create table if not exists public.commands (
  id uuid primary key default gen_random_uuid(),

  device_id uuid not null
    references public.devices(id)
    on delete cascade,

  user_id uuid not null
    references public.profiles(id)
    on delete cascade,

  command text not null
    check (
      command in (
        'TURN_ON',
        'TURN_OFF',
        'RESET_TRIP'
      )
    ),

  requested_value boolean,

  status text not null default 'PENDING'
    check (
      status in (
        'PENDING',
        'SENT',
        'ACKNOWLEDGED',
        'REJECTED',
        'FAILED',
        'EXPIRED'
      )
    ),

  created_at timestamptz not null default now(),

  executed_at timestamptz,

  acknowledged_at timestamptz,

  rejection_reason text
);


-- ============================================================
-- 7. INDEXES
-- ============================================================

create index if not exists idx_telemetry_device_ts
on public.telemetry(device_id, ts desc);


create index if not exists idx_alerts_device_ts
on public.alerts(device_id, ts desc);


create index if not exists idx_commands_device_created
on public.commands(device_id, created_at desc);


create index if not exists idx_commands_status
on public.commands(status);


create index if not exists idx_devices_last_seen
on public.devices(last_seen);


-- ============================================================
-- 8. UPDATED_AT FUNCTION
-- ============================================================

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;


drop trigger if exists profiles_set_updated_at
on public.profiles;

create trigger profiles_set_updated_at
before update on public.profiles
for each row
execute function public.set_updated_at();


drop trigger if exists devices_set_updated_at
on public.devices;

create trigger devices_set_updated_at
before update on public.devices
for each row
execute function public.set_updated_at();


-- ============================================================
-- 9. AUTOMATIC PROFILE CREATION
-- ============================================================

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (
    id,
    full_name
  )
  values (
    new.id,
    coalesce(
      new.raw_user_meta_data ->> 'full_name',
      split_part(new.email, '@', 1)
    )
  )
  on conflict (id) do nothing;

  return new;
end;
$$;


drop trigger if exists on_auth_user_created
on auth.users;

create trigger on_auth_user_created
after insert on auth.users
for each row
execute function public.handle_new_user();


-- ============================================================
-- 10. BACKFILL EXISTING USERS
-- ============================================================

insert into public.profiles (
  id,
  full_name
)
select
  id,
  coalesce(
    raw_user_meta_data ->> 'full_name',
    split_part(email, '@', 1)
  )
from auth.users
on conflict (id) do nothing;


-- ============================================================
-- 11. ENABLE ROW LEVEL SECURITY
-- ============================================================

alter table public.profiles
enable row level security;

alter table public.devices
enable row level security;

alter table public.user_devices
enable row level security;

alter table public.telemetry
enable row level security;

alter table public.alerts
enable row level security;

alter table public.commands
enable row level security;


-- ============================================================
-- 12. REMOVE OLD POLICIES
-- ============================================================

drop policy if exists
"Users can view own profile"
on public.profiles;


drop policy if exists
"Users can update own profile"
on public.profiles;


drop policy if exists
"Users can view assigned devices"
on public.devices;


drop policy if exists
"Users can view own device assignments"
on public.user_devices;


drop policy if exists
"Users can view assigned telemetry"
on public.telemetry;


drop policy if exists
"Users can view assigned alerts"
on public.alerts;


drop policy if exists
"Users can view assigned commands"
on public.commands;


drop policy if exists
"Users can create safe commands"
on public.commands;


-- ============================================================
-- 13. PROFILE POLICY
-- ============================================================

create policy
"Users can view own profile"

on public.profiles

for select

to authenticated

using (
  id = auth.uid()
);


-- ============================================================
-- 13A. PROFILE UPDATE POLICY
-- ============================================================

create policy
"Users can update own profile"

on public.profiles

for update

to authenticated

using (
  id = auth.uid()
)

with check (
  id = auth.uid()
);


-- Restrict authenticated profile writes to user-editable columns.
-- This prevents users from changing profiles.role through PostgREST.
revoke update
on public.profiles
from authenticated;

grant update (
  full_name,
  avatar_path
)
on public.profiles
to authenticated;


-- ============================================================
-- 14. USER DEVICE ASSIGNMENT POLICY
-- ============================================================

create policy
"Users can view own device assignments"

on public.user_devices

for select

to authenticated

using (
  user_id = auth.uid()
);


-- ============================================================
-- 15. DEVICE READ POLICY
-- ============================================================

create policy
"Users can view assigned devices"

on public.devices

for select

to authenticated

using (
  exists (
    select 1
    from public.user_devices ud
    where
      ud.device_id = devices.id
      and ud.user_id = auth.uid()
  )
);


-- ============================================================
-- 16. TELEMETRY READ POLICY
-- ============================================================

create policy
"Users can view assigned telemetry"

on public.telemetry

for select

to authenticated

using (
  exists (
    select 1
    from public.user_devices ud
    where
      ud.device_id = telemetry.device_id
      and ud.user_id = auth.uid()
  )
);


-- ============================================================
-- 17. ALERT READ POLICY
-- ============================================================

create policy
"Users can view assigned alerts"

on public.alerts

for select

to authenticated

using (
  exists (
    select 1
    from public.user_devices ud
    where
      ud.device_id = alerts.device_id
      and ud.user_id = auth.uid()
  )
);


-- ============================================================
-- 18. COMMAND READ POLICY
-- ============================================================

create policy
"Users can view assigned commands"

on public.commands

for select

to authenticated

using (
  exists (
    select 1
    from public.user_devices ud
    where
      ud.device_id = commands.device_id
      and ud.user_id = auth.uid()
  )
);


-- ============================================================
-- 19. COMMAND CREATION POLICY
-- ============================================================

create policy
"Users can create safe commands"

on public.commands

for insert

to authenticated

with check (

  user_id = auth.uid()

  and

  exists (
    select 1
    from public.user_devices ud
    where
      ud.device_id = commands.device_id
      and ud.user_id = auth.uid()
      and ud.access_role = 'owner'
  )

  and

  (
    command <> 'TURN_ON'

    or

    exists (
      select 1
      from public.devices d
      where
        d.id = commands.device_id

        and d.remote_on_allowed = true

        and d.safety_state = 'NORMAL'

        and d.last_seen is not null

        and d.last_seen > now() - interval '30 seconds'
    )
  )
);
-- ============================================================
-- 20. PRIVATE PROFILE AVATAR STORAGE
-- ============================================================

insert into storage.buckets (
  id,
  name,
  public,
  file_size_limit,
  allowed_mime_types
)
values (
  'avatars',
  'avatars',
  false,
  5242880,
  array[
    'image/jpeg',
    'image/png',
    'image/webp'
  ]
)
on conflict (id)
do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;


-- ============================================================
-- 21. REMOVE OLD AVATAR STORAGE POLICIES
-- ============================================================

drop policy if exists
"Users can view own avatars"
on storage.objects;

drop policy if exists
"Users can upload own avatars"
on storage.objects;

drop policy if exists
"Users can update own avatars"
on storage.objects;

drop policy if exists
"Users can delete own avatars"
on storage.objects;


-- ============================================================
-- 22. AVATAR READ POLICY
-- ============================================================

create policy
"Users can view own avatars"

on storage.objects

for select

to authenticated

using (
  bucket_id = 'avatars'
  and
  (
    storage.foldername(name)
  )[1] = auth.uid()::text
);


-- ============================================================
-- 23. AVATAR INSERT POLICY
-- ============================================================

create policy
"Users can upload own avatars"

on storage.objects

for insert

to authenticated

with check (
  bucket_id = 'avatars'
  and
  (
    storage.foldername(name)
  )[1] = auth.uid()::text
);


-- ============================================================
-- 24. AVATAR UPDATE POLICY
-- ============================================================

create policy
"Users can update own avatars"

on storage.objects

for update

to authenticated

using (
  bucket_id = 'avatars'
  and
  (
    storage.foldername(name)
  )[1] = auth.uid()::text
)

with check (
  bucket_id = 'avatars'
  and
  (
    storage.foldername(name)
  )[1] = auth.uid()::text
);


-- ============================================================
-- 25. AVATAR DELETE POLICY
-- ============================================================

create policy
"Users can delete own avatars"

on storage.objects

for delete

to authenticated

using (
  bucket_id = 'avatars'
  and
  (
    storage.foldername(name)
  )[1] = auth.uid()::text
);

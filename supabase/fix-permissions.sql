-- ============================================================
-- SMARTGUARD PERMISSION & PROFILE FIX
-- Run this in Supabase SQL Editor:
-- https://supabase.com/dashboard/project/_/sql
-- ============================================================

begin;

-- 1. Ensure public schema usage
grant usage on schema public to postgres, anon, authenticated, service_role;

-- 2. Grant full table/sequence/routine access to service_role and postgres
grant all on all tables in schema public to postgres, service_role;
grant all on all sequences in schema public to postgres, service_role;
grant all on all routines in schema public to postgres, service_role;

-- 3. Grant least-privilege DML access to authenticated users (RLS restricts rows,
--    and sensitive tables/columns stay protected from direct browser PostgREST writes)
grant select on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to authenticated;

revoke insert, update, delete on public.profiles from authenticated;
grant update (full_name, avatar_path) on public.profiles to authenticated;

grant insert on public.commands to authenticated;

do $$
begin
  if to_regclass('public.device_api_credentials') is not null then
    revoke all on public.device_api_credentials from anon, authenticated;
  end if;
  if to_regclass('public.device_pairing_secrets') is not null then
    revoke all on public.device_pairing_secrets from anon, authenticated;
  end if;
end
$$;

-- 4. Set future default privileges so new tables don't lose permissions
alter default privileges in schema public grant all on tables to postgres, service_role;
alter default privileges in schema public grant all on sequences to postgres, service_role;
alter default privileges in schema public grant select on tables to authenticated;
alter default privileges in schema public grant usage, select on sequences to authenticated;

-- 5. Backfill any missing profiles from auth.users
insert into public.profiles (id, full_name)
select 
  id, 
  coalesce(raw_user_meta_data ->> 'full_name', split_part(email, '@', 1), 'SmartGuard User')
from auth.users
on conflict (id) do nothing;

-- 6. Drop legacy single-owner constraint to allow Shared Owners (only Primary Owner is unique)
drop index if exists public.user_devices_one_owner_per_device;
alter table public.user_devices drop constraint if exists user_devices_one_owner_per_device;

-- 7. Ensure only ONE primary owner index exists
create unique index if not exists
user_devices_one_primary_owner_per_device
on public.user_devices(device_id)
where is_primary_owner = true;

commit;

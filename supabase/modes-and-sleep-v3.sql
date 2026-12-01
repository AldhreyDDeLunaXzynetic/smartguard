-- ============================================================
-- SMARTGUARD OPERATING MODES, SLEEP LOGS & OFFLINE SYNC V3
-- Run this in Supabase SQL Editor after schema.sql & device-access-v2.sql
-- Safe to re-run (idempotent).
-- ============================================================

begin;

-- ============================================================
-- 1. ENSURE DEVICE API CREDENTIALS TABLE EXISTS
-- ============================================================

create table if not exists public.device_api_credentials (
  device_id uuid primary key
    references public.devices(id)
    on delete cascade,
  token_hash text not null unique,
  is_active boolean not null default true,
  last_used_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.device_api_credentials
  enable row level security;

revoke all on public.device_api_credentials from anon, authenticated;

-- ============================================================
-- 2. DEVICES: OPERATING MODES, SLEEP STATE & OUTPUT ACTUATORS
-- ============================================================

alter table public.devices
  add column if not exists operating_mode text not null default 'AUTO',
  add column if not exists mode_changed_at timestamptz not null default now(),
  add column if not exists is_sleeping boolean not null default false,
  add column if not exists sleep_state_changed_at timestamptz not null default now(),
  add column if not exists buzzer_on boolean not null default false,
  add column if not exists led_state text not null default 'GREEN',
  add column if not exists led_brightness integer not null default 100,
  add column if not exists sensors_powered boolean not null default true,
  add column if not exists log_interval_s integer not null default 180;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'devices_operating_mode_valid'
  ) then
    alter table public.devices
      add constraint devices_operating_mode_valid
      check (operating_mode in ('AUTO', 'MAINTENANCE', 'SLEEP'));
  end if;

  if not exists (
    select 1 from pg_constraint where conname = 'devices_log_interval_valid'
  ) then
    alter table public.devices
      add constraint devices_log_interval_valid
      check (log_interval_s between 180 and 300);
  end if;

  if not exists (
    select 1 from pg_constraint where conname = 'devices_led_brightness_valid'
  ) then
    alter table public.devices
      add constraint devices_led_brightness_valid
      check (led_brightness between 0 and 100);
  end if;
end
$$;

-- ============================================================
-- 3. TELEMETRY: MODE, OUTPUT STATES, SCHEDULED LOGS & SYNC ID
-- ============================================================

alter table public.telemetry
  add column if not exists operating_mode text not null default 'AUTO',
  add column if not exists buzzer_on boolean not null default false,
  add column if not exists led_state text not null default 'GREEN',
  add column if not exists is_scheduled_log boolean not null default false,
  add column if not exists sync_source text not null default 'ONLINE',
  add column if not exists client_record_id text;

drop index if exists public.idx_telemetry_client_record_id;
create unique index if not exists idx_telemetry_client_record_id
  on public.telemetry(client_record_id);

create index if not exists idx_telemetry_device_scheduled_ts
  on public.telemetry(device_id, is_scheduled_log, ts desc);

-- ============================================================
-- 4. SLEEP LOGS TABLE
-- ============================================================

create table if not exists public.sleep_logs (
  id uuid primary key default gen_random_uuid(),
  device_id uuid not null
    references public.devices(id)
    on delete cascade,
  started_at timestamptz not null default now(),
  woke_at timestamptz,
  duration_s integer,
  trigger_source text not null default 'WEB'
    check (trigger_source in ('WEB', 'BUTTON', 'HARDWARE', 'SYSTEM')),
  wake_source text
    check (wake_source is null or wake_source in ('WEB_INTERRUPT', 'BUTTON_INTERRUPT', 'HARDWARE', 'UNKNOWN')),
  status text not null default 'SLEEPING'
    check (status in ('SLEEPING', 'COMPLETED')),
  sync_source text not null default 'ONLINE',
  client_record_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop index if exists public.idx_sleep_logs_client_record_id;
create unique index if not exists idx_sleep_logs_client_record_id
  on public.sleep_logs(client_record_id);

create index if not exists idx_sleep_logs_device_started
  on public.sleep_logs(device_id, started_at desc);

drop trigger if exists sleep_logs_set_updated_at on public.sleep_logs;
create trigger sleep_logs_set_updated_at
  before update on public.sleep_logs
  for each row
  execute function public.set_updated_at();

alter table public.sleep_logs enable row level security;

drop policy if exists "Users can view assigned sleep logs" on public.sleep_logs;
create policy "Users can view assigned sleep logs"
  on public.sleep_logs
  for select
  to authenticated
  using (
    exists (
      select 1
      from public.user_devices ud
      where ud.device_id = sleep_logs.device_id
        and ud.user_id = auth.uid()
    )
  );

revoke all on public.sleep_logs from anon;
grant select on public.sleep_logs to authenticated;
grant all on public.sleep_logs to postgres, service_role;

-- ============================================================
-- 5. COMMANDS: EXTEND FOR MODES, MAINTENANCE & SLEEP/WAKE
-- ============================================================

alter table public.commands
  add column if not exists requested_by uuid references public.profiles(id) on delete set null,
  add column if not exists value text,
  add column if not exists delivered_at timestamptz,
  add column if not exists delivery_count integer not null default 0,
  add column if not exists hardware_message text,
  add column if not exists ack_payload jsonb,
  add column if not exists updated_at timestamptz not null default now();

alter table public.commands
  drop constraint if exists commands_command_allowed_v3;

do $$
declare
  constraint_name text;
begin
  for constraint_name in
    select conname
    from pg_constraint
    where conrelid = 'public.commands'::regclass
      and contype = 'c'
      and (
        pg_get_constraintdef(oid) ilike '%command in%'
        or pg_get_constraintdef(oid) ilike '%command = any%'
      )
  loop
    execute format('alter table public.commands drop constraint if exists %I', constraint_name);
  end loop;
end
$$;

alter table public.commands
  add constraint commands_command_allowed_v3
  check (
    command in (
      'TURN_ON',
      'TURN_OFF',
      'RESET_TRIP',
      'SET_MODE_AUTO',
      'SET_MODE_MAINTENANCE',
      'SLEEP_CMD',
      'WAKE_CMD',
      'READ_SENSORS',
      'TEST_BUZZER_ON',
      'TEST_BUZZER_OFF',
      'TEST_BUZZER_BEEP',
      'TEST_LED_OFF',
      'TEST_LED_RED',
      'TEST_LED_GREEN',
      'TEST_LED_BLUE',
      'TEST_LED_YELLOW',
      'TEST_LED_PWM',
      'SET_LOG_INTERVAL'
    )
  );

-- ============================================================
-- 6. ALERTS: CLIENT RECORD ID FOR OFFLINE SYNC IDEMPOTENCY
-- ============================================================

alter table public.alerts
  add column if not exists client_record_id text;

drop index if exists public.idx_alerts_client_record_id;
create unique index if not exists idx_alerts_client_record_id
  on public.alerts(client_record_id);

-- ============================================================
-- 7. TESTING SESSIONS (36-HOUR CpE 414 SYSTEM TESTING TRACKER)
-- ============================================================

create table if not exists public.testing_sessions (
  id uuid primary key default gen_random_uuid(),
  device_id uuid not null
    references public.devices(id)
    on delete cascade,
  user_id uuid
    references public.profiles(id)
    on delete set null,
  started_at timestamptz not null default now(),
  ended_at timestamptz,
  duration_minutes integer,
  log_interval_min integer not null default 3
    check (log_interval_min between 3 and 5),
  notes text,
  status text not null default 'ACTIVE'
    check (status in ('ACTIVE', 'COMPLETED')),
  client_record_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop index if exists public.idx_testing_sessions_client_record_id;
create unique index if not exists idx_testing_sessions_client_record_id
  on public.testing_sessions(client_record_id);

create index if not exists idx_testing_sessions_device_started
  on public.testing_sessions(device_id, started_at desc);

drop trigger if exists testing_sessions_set_updated_at on public.testing_sessions;
create trigger testing_sessions_set_updated_at
  before update on public.testing_sessions
  for each row
  execute function public.set_updated_at();

alter table public.testing_sessions enable row level security;

drop policy if exists "Users can view assigned testing sessions" on public.testing_sessions;
create policy "Users can view assigned testing sessions"
  on public.testing_sessions
  for select
  to authenticated
  using (
    exists (
      select 1
      from public.user_devices ud
      where ud.device_id = testing_sessions.device_id
        and ud.user_id = auth.uid()
    )
  );

revoke all on public.testing_sessions from anon;
grant select on public.testing_sessions to authenticated;
grant all on public.testing_sessions to postgres, service_role;

-- ============================================================
-- 8. ENABLE REALTIME FOR TELEMETRY, DEVICES, COMMANDS, ALERTS & SLEEP LOGS
-- ============================================================

do $$
begin
  alter publication supabase_realtime add table public.devices;
exception
  when duplicate_object then null;
  when undefined_object then null;
end
$$;

do $$
begin
  alter publication supabase_realtime add table public.telemetry;
exception
  when duplicate_object then null;
  when undefined_object then null;
end
$$;

do $$
begin
  alter publication supabase_realtime add table public.commands;
exception
  when duplicate_object then null;
  when undefined_object then null;
end
$$;

do $$
begin
  alter publication supabase_realtime add table public.alerts;
exception
  when duplicate_object then null;
  when undefined_object then null;
end
$$;

do $$
begin
  alter publication supabase_realtime add table public.sleep_logs;
exception
  when duplicate_object then null;
  when undefined_object then null;
end
$$;

do $$
begin
  alter publication supabase_realtime add table public.testing_sessions;
exception
  when duplicate_object then null;
  when undefined_object then null;
end
$$;

commit;

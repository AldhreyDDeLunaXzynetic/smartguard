-- ============================================================
-- SMARTGUARD DEVELOPMENT SEED
-- ============================================================


-- Promote development account to admin
update public.profiles
set
  role = 'admin',
  full_name = 'SmartGuard Administrator'
where id = (
  select id
  from auth.users
  where email = 'admin@smartguard.com'
);


-- Create SG-001
insert into public.devices (
  device_code,
  name,
  location,
  remote_on_allowed,
  rated_current,
  relay_on,
  safety_state,
  firmware_version
)
values (
  'SG-001',
  'SmartGuard Prototype',
  'Development Bench',
  true,
  5.00,
  false,
  'NORMAL',
  '0.1.0'
)
on conflict (device_code)
do update set
  name = excluded.name;


-- Assign SG-001 to admin
insert into public.user_devices (
  user_id,
  device_id,
  access_role
)
select
  u.id,
  d.id,
  'owner'
from auth.users u
cross join public.devices d
where
  u.email = 'admin@smartguard.com'
  and d.device_code = 'SG-001'
on conflict (user_id, device_id)
do nothing;
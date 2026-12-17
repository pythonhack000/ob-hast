-- Choices the water service makes for the whole site; the first one says whether residents see the work layer on the city map.
create table settings (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);
alter table settings enable row level security;
revoke all on settings from public, anon, authenticated;
grant select, insert, update on settings to service_role;
insert into settings (key, value) values ('public_work', 'false');

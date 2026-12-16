-- Notices the dispatcher sends to residents: planned shutdowns, schedule changes, anything else.
create table announcements (
  id bigint generated always as identity primary key,
  title text not null,
  body text not null,
  starts_at timestamptz,
  ends_at timestamptz,
  -- the places it goes to; the dispatcher picks a district, one zone or the whole city
  system_ids bigint[] not null,
  target_label text not null,
  sent int not null default 0,
  created_at timestamptz not null default now()
);
alter table announcements enable row level security;
grant select, insert, update on announcements to service_role;

-- One spine for every water problem: a place (a city building or a village system)
-- and the things that happen to it.

create type system_kind as enum ('building', 'village_system');
create type system_status as enum ('working', 'degraded', 'down');
create type report_kind as enum (
  'no_water', 'low_pressure', 'dirty_water', 'water_back',
  'leak', 'power_cut', 'mudflow_damage'
);
create type report_source as enum ('resident', 'operator');
create type incident_state as enum ('open', 'crew_sent', 'fixed');

create table systems (
  id bigint generated always as identity primary key,
  kind system_kind not null,
  name text not null,
  district text not null,
  region text not null,
  lat double precision not null,
  lng double precision not null,
  households int not null check (households >= 0),
  -- supply hours as [[from, to], ...] in local time, e.g. [["06:00","09:00"],["18:00","22:00"]]
  schedule jsonb not null default '[]',
  status system_status not null default 'working',
  operator_name text,
  created_at timestamptz not null default now()
);

create table reports (
  id bigint generated always as identity primary key,
  system_id bigint not null references systems (id) on delete cascade,
  kind report_kind not null,
  source report_source not null,
  -- sha256 of the Telegram user id, never the id itself
  reporter_hash text,
  note text,
  created_at timestamptz not null default now()
);
create index reports_system_time on reports (system_id, created_at desc);

create table incidents (
  id bigint generated always as identity primary key,
  system_id bigint not null references systems (id) on delete cascade,
  kind report_kind not null,
  state incident_state not null default 'open',
  opened_at timestamptz not null default now(),
  crew_sent_at timestamptz,
  fixed_at timestamptz
);
create index incidents_open on incidents (system_id) where state <> 'fixed';

create table payments (
  id bigint generated always as identity primary key,
  system_id bigint not null references systems (id) on delete cascade,
  household text not null,
  period date not null,
  amount_somoni numeric(10, 2) not null check (amount_somoni > 0),
  paid_at timestamptz not null default now(),
  unique (system_id, household, period)
);

create table quality_tests (
  id bigint generated always as identity primary key,
  system_id bigint not null references systems (id) on delete cascade,
  tested_at timestamptz not null default now(),
  free_chlorine_mg_l numeric(4, 2),
  turbidity_ntu numeric(5, 2),
  e_coli_found boolean not null
);

alter table systems enable row level security;
alter table reports enable row level security;
alter table incidents enable row level security;
alter table payments enable row level security;
alter table quality_tests enable row level security;

-- The public map may read places and open incidents; everything else goes through the server.
create policy "map reads systems" on systems for select to anon, authenticated using (true);
create policy "map reads incidents" on incidents for select to anon, authenticated using (true);

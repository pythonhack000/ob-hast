-- Crews work through the same Telegram bot: they get the job, mark arrival with their location,
-- say what broke and by when, send photos before and after, and the dispatcher accepts the work.

create type breakdown_cause as enum ('pipe_burst', 'joint_leak', 'blockage', 'pump_stopped', 'no_power', 'dig_damage', 'other');
create type work_step as enum ('found', 'assigned', 'arrived', 'before', 'cause', 'eta', 'photo', 'note', 'voice', 'after', 'accepted', 'returned', 'reopened');

create table crews (
  id text primary key,
  name text not null,
  -- the dispatcher hands out t.me/<bot>?start=crew_<join_code>; whoever opens it becomes this crew
  join_code text not null unique default substr(md5(random()::text), 1, 8),
  chat_id bigint unique,
  -- what the bot expects next from this crew, e.g. 'before', 'after', 'found_photo'
  awaiting text,
  created_at timestamptz not null default now()
);

alter table incidents
  add column crew_id text references crews (id),
  add column arrived_at timestamptz,
  add column done_at timestamptz,
  add column cause breakdown_cause,
  add column eta timestamptz,
  -- the work zone: where the crew stood when it marked arrival, and how much it shut off around it
  add column zone_lat double precision,
  add column zone_lng double precision,
  add column zone_m int check (zone_m > 0),
  -- how far from the place on record the crew marked arrival, so a mark from across town shows
  add column arrived_m int,
  add column return_note text;

create table work_log (
  id bigint generated always as identity primary key,
  incident_id bigint not null references incidents (id) on delete cascade,
  crew_id text references crews (id),
  step work_step not null,
  -- paths in the public 'work' bucket
  photo text,
  voice text,
  note text,
  lat double precision,
  lng double precision,
  created_at timestamptz not null default now()
);
create index work_log_incident on work_log (incident_id, created_at);

-- After the dispatcher accepts the work, subscribers of the place answer whether the water is really on.
create table confirmations (
  incident_id bigint not null references incidents (id) on delete cascade,
  chat_id bigint not null,
  water boolean not null,
  created_at timestamptz not null default now(),
  primary key (incident_id, chat_id)
);

-- Pressure meters at the head of a branch; a drop opens incidents on every zone the branch feeds.
create table meters (
  id text primary key,
  name text not null,
  zones text[] not null,
  lat double precision not null,
  lng double precision not null,
  normal_bar numeric(4, 2) not null,
  bar numeric(4, 2),
  read_at timestamptz
);

alter table crews enable row level security;
alter table work_log enable row level security;
alter table confirmations enable row level security;
alter table meters enable row level security;

insert into storage.buckets (id, name, public) values ('work', 'work', true) on conflict (id) do nothing;

insert into crews (id, name) values
  ('Б-1', 'Бригада 1, Сино'), ('Б-2', 'Бригада 2, Фирдавси'),
  ('Б-3', 'Бригада 3, Шохмансур'), ('Б-4', 'Бригада 4, Исмоили Сомони');

insert into meters (id, name, zones, lat, lng, normal_bar)
select m.id, m.name, m.zones, avg(s.lat), avg(s.lng), 3.5
from (values
  ('М-1', 'Ветка Сомони', array['91 мкр', 'Сомони 1', 'Сомони 2', 'Техрон 1', 'Шевченко 1']),
  ('М-2', 'Ветка Айни', array['Айни 1', 'Айни 2', 'Айни 3', 'Айни 4', 'Дониш 1', 'Зебуниссо 1', 'Каратегин 1', 'Народов 1']),
  ('М-3', 'Ветка Сарикишти', array['101 мкр', '102 мкр', '82 мкр', 'Арбобхотун 1', 'Ганджави 1', 'Сарикишти 2', 'Сарикишти 3', 'Чортеппа 1', 'Чуйбодом']),
  ('М-4', 'Ветка 13 мкр', array['11 мкр', '12 мкр', '13 мкр', '14 мкр', '15 мкр', '88 мкр']),
  ('М-5', 'Ветка Рудаки', array['Рудаки 3', 'Рудаки 4', 'Рудаки 5', 'Рудаки 6', 'Шерози 2', 'Шерози 3'])
) as m (id, name, zones)
join systems s on s.code = any (m.zones)
group by m.id, m.name, m.zones;

-- file_report now says where the report came from: a resident, a crew or a meter.
drop function file_report(bigint, report_kind, text, text, double precision, double precision, text);
create function file_report(
  p_system bigint, p_kind report_kind, p_reporter text,
  p_note text default null, p_lat double precision default null, p_lng double precision default null,
  p_photo text default null, p_source report_source default 'resident'
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  inc incidents;
  neighbours int;
begin
  insert into reports (system_id, kind, source, reporter_hash, note, lat, lng, photo_file_id)
  values (p_system, p_kind, p_source, p_reporter, p_note, p_lat, p_lng, p_photo);

  if p_kind = 'water_back' then
    -- residents can say the water is back, but only the operator closes an incident
    select * into inc from incidents where system_id = p_system and state <> 'fixed' order by opened_at desc limit 1;
  else
    select * into inc from incidents where system_id = p_system and kind = p_kind and state <> 'fixed' limit 1;
    if not found then
      insert into incidents (system_id, kind) values (p_system, p_kind) returning * into inc;
    end if;
  end if;

  select count(distinct reporter_hash) into neighbours from reports
  where system_id = p_system and kind = p_kind and created_at >= coalesce(inc.opened_at, now() - interval '3 hours');

  return jsonb_build_object('incident', inc.id, 'kind', inc.kind, 'state', inc.state,
    'opened_at', inc.opened_at, 'crew_sent_at', inc.crew_sent_at, 'neighbours', neighbours);
end $$;
revoke execute on function file_report from public, anon, authenticated;
grant execute on function file_report to service_role;

create or replace view live_incidents as
select i.id, i.kind, i.state, i.opened_at, i.crew_sent_at, i.fixed_at,
  s.id as system_id, s.code, s.name, s.district, s.kind as system_kind, s.lat, s.lng, s.households,
  (select count(distinct r.reporter_hash) from reports r
    where r.system_id = i.system_id and r.kind = i.kind and r.created_at >= i.opened_at and r.source = 'resident') as reporters,
  (select count(*) from subscribers sb where sb.system_id = i.system_id) as subscribers,
  i.crew_id, c.name as crew_name, i.arrived_at, i.done_at, i.cause, i.eta,
  i.zone_lat, i.zone_lng, i.zone_m, i.arrived_m, i.return_note,
  (select coalesce(array_agg(distinct r.source::text), '{}') from reports r
    where r.system_id = i.system_id and r.kind = i.kind and r.created_at >= i.opened_at) as sources,
  (select coalesce(jsonb_agg(jsonb_build_object('step', w.step, 'crew', w.crew_id, 'photo', w.photo, 'voice', w.voice,
      'note', w.note, 'at', w.created_at) order by w.created_at), '[]') from work_log w where w.incident_id = i.id) as work,
  (select count(*) filter (where cf.water) from confirmations cf where cf.incident_id = i.id) as confirmed_yes,
  (select count(*) filter (where not cf.water) from confirmations cf where cf.incident_id = i.id) as confirmed_no
from incidents i join systems s on s.id = i.system_id left join crews c on c.id = i.crew_id
where i.state <> 'fixed' or i.fixed_at > now() - interval '24 hours';
revoke all on live_incidents from public, anon, authenticated;

grant select, insert, update on crews, confirmations, meters to service_role;
grant select, insert on work_log to service_role;
grant update on incidents to service_role;

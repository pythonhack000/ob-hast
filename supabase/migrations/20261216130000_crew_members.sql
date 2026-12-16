-- A crew is several people: the lead opens the link the dispatcher gives and answers for the job's
-- status; workers join through the lead's invite link and add photos, voice and notes to the timeline.
create table crew_members (
  chat_id bigint primary key,
  crew_id text not null references crews (id) on delete cascade,
  role text not null check (role in ('lead', 'member')),
  name text not null,
  -- what the bot expects next from this person, e.g. 'before', 'after', 'found_photo:...'
  awaiting text,
  joined_at timestamptz not null default now()
);
create unique index crew_one_lead on crew_members (crew_id) where role = 'lead';
alter table crew_members enable row level security;

alter table crews add column invite_code text not null unique default substr(md5(random()::text), 1, 8);
insert into crew_members (chat_id, crew_id, role, name) select chat_id, id, 'lead', name from crews where chat_id is not null;
alter table crews drop column chat_id, drop column awaiting;

alter table work_log add column by_name text;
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
  (select coalesce(jsonb_agg(jsonb_build_object('step', w.step, 'crew', w.crew_id, 'by', w.by_name, 'photo', w.photo, 'voice', w.voice,
      'note', w.note, 'at', w.created_at) order by w.created_at), '[]') from work_log w where w.incident_id = i.id) as work,
  (select count(*) filter (where cf.water) from confirmations cf where cf.incident_id = i.id) as confirmed_yes,
  (select count(*) filter (where not cf.water) from confirmations cf where cf.incident_id = i.id) as confirmed_no
from incidents i join systems s on s.id = i.system_id left join crews c on c.id = i.crew_id
where i.state <> 'fixed' or i.fixed_at > now() - interval '24 hours';
revoke all on live_incidents from public, anon, authenticated;
grant select, insert, update, delete on crew_members to service_role;
grant insert on crews to service_role;

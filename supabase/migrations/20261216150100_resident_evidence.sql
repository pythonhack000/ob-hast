-- Residents send a photo, the exact spot and a comment; the dispatcher and the map see them.
alter table reports
  add column photo text,   -- path in the public 'work' bucket
  add column voice text;
-- what the resident has sent so far in a photo report: kind, photo file id, spot
alter table subscribers add column draft jsonb;

create or replace function file_report(
  p_system bigint, p_kind report_kind, p_reporter text,
  p_note text default null, p_lat double precision default null, p_lng double precision default null,
  p_photo text default null, p_source report_source default 'resident'
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  inc incidents;
  neighbours int;
  report_id bigint;
begin
  insert into reports (system_id, kind, source, reporter_hash, note, lat, lng, photo_file_id)
  values (p_system, p_kind, p_source, p_reporter, p_note, p_lat, p_lng, p_photo) returning id into report_id;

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

  return jsonb_build_object('incident', inc.id, 'report', report_id, 'kind', inc.kind, 'state', inc.state,
    'opened_at', inc.opened_at, 'crew_sent_at', inc.crew_sent_at, 'neighbours', neighbours);
end $$;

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
  (select count(*) filter (where not cf.water) from confirmations cf where cf.incident_id = i.id) as confirmed_no,
  -- what people sent with their reports: photos, spots, comments, and the notes from phone calls
  (select coalesce(jsonb_agg(jsonb_build_object('source', r.source, 'photo', r.photo, 'voice', r.voice, 'note', r.note,
      'lat', r.lat, 'lng', r.lng, 'at', r.created_at) order by r.created_at), '[]') from reports r
    where r.system_id = i.system_id and r.kind = i.kind and r.created_at >= i.opened_at
      and (r.photo is not null or r.voice is not null or r.note is not null or r.lat is not null)) as evidence
from incidents i join systems s on s.id = i.system_id left join crews c on c.id = i.crew_id
where i.state <> 'fixed' or i.fixed_at > now() - interval '24 hours';
revoke all on live_incidents from public, anon, authenticated;
grant update (photo, voice) on reports to service_role;
-- the update above filters by id, so the bot also needs to read that column
grant select (id) on reports to service_role;

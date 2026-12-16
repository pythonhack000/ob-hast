-- the dispatcher marks a report as not about water (a selfie, a meme, spam): it leaves the count, the card and the public map
alter table reports add column junk boolean not null default false;
grant update (junk) on reports to service_role;

create or replace view live_incidents as
select i.id, i.kind, i.state, i.opened_at, i.crew_sent_at, i.fixed_at,
  s.id as system_id, s.code, s.name, s.district, s.kind as system_kind, s.lat, s.lng, s.households,
  (select count(distinct r.reporter_hash) from reports r
    where r.system_id = i.system_id and r.kind = i.kind and r.created_at >= i.opened_at and r.source = 'resident' and not r.junk) as reporters,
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
  (select coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'who', r.reporter_hash, 'source', r.source, 'photo', r.photo, 'voice', r.voice, 'note', r.note,
      'lat', r.lat, 'lng', r.lng, 'at', r.created_at) order by r.created_at), '[]') from reports r
    where r.system_id = i.system_id and r.kind = i.kind and r.created_at >= i.opened_at
      and not r.junk and (r.photo is not null or r.voice is not null or r.note is not null or r.lat is not null)) as evidence
from incidents i join systems s on s.id = i.system_id left join crews c on c.id = i.crew_id
where i.state <> 'fixed' or i.fixed_at > now() - interval '24 hours';
revoke all on live_incidents from public, anon, authenticated;

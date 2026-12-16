-- Solved incidents stay on the board for a day, then drop off.
create or replace view live_incidents as
select i.id, i.kind, i.state, i.opened_at, i.crew_sent_at, i.fixed_at,
  s.id as system_id, s.code, s.name, s.district, s.kind as system_kind, s.lat, s.lng, s.households,
  (select count(distinct r.reporter_hash) from reports r
    where r.system_id = i.system_id and r.kind = i.kind and r.created_at >= i.opened_at) as reporters,
  (select count(*) from subscribers sb where sb.system_id = i.system_id) as subscribers
from incidents i join systems s on s.id = i.system_id
where i.state <> 'fixed' or i.fixed_at > now() - interval '24 hours';

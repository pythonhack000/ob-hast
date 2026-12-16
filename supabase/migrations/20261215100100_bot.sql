-- Zone id from the network model (e.g. '91 мкр'), so the map and the database name places the same way.
alter table systems add column code text unique;

alter table reports
  add column lat double precision,
  add column lng double precision,
  add column photo_file_id text;

-- People who asked the bot to write to them about their zone. The chat id is needed to send the
-- message; reports keep only a hash.
create table subscribers (
  chat_id bigint primary key,
  system_id bigint references systems (id) on delete set null,
  -- what the bot expects next from this chat, e.g. 'leak_photo'
  awaiting text,
  created_at timestamptz not null default now()
);
create index subscribers_system on subscribers (system_id);
alter table subscribers enable row level security;

-- Files a resident report and joins it to the open incident of the same kind in that place,
-- opening one if there is none. Returns what the bot tells the resident.
create function file_report(
  p_system bigint, p_kind report_kind, p_reporter text,
  p_note text default null, p_lat double precision default null, p_lng double precision default null,
  p_photo text default null
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  inc incidents;
  neighbours int;
begin
  insert into reports (system_id, kind, source, reporter_hash, note, lat, lng, photo_file_id)
  values (p_system, p_kind, 'resident', p_reporter, p_note, p_lat, p_lng, p_photo);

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

-- Open incidents and the ones fixed in the last two hours, with how many people reported each.
-- Read by the ops function only; anon has no grant.
create view live_incidents as
select i.id, i.kind, i.state, i.opened_at, i.crew_sent_at, i.fixed_at,
  s.id as system_id, s.code, s.name, s.district, s.kind as system_kind, s.lat, s.lng, s.households,
  (select count(distinct r.reporter_hash) from reports r
    where r.system_id = i.system_id and r.kind = i.kind and r.created_at >= i.opened_at) as reporters,
  (select count(*) from subscribers sb where sb.system_id = i.system_id) as subscribers
from incidents i join systems s on s.id = i.system_id
where i.state <> 'fixed' or i.fixed_at > now() - interval '2 hours';
revoke all on live_incidents from public, anon, authenticated;

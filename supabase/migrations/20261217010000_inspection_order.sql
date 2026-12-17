-- The dispatcher sends a crew to look at an object again instead of asking a specialist who is not in the bot.
-- A record with no point of its own takes the object's point from the register, so coordinates are missing
-- only for an object nobody has placed yet.
alter table inspections add column asked_crew text;

drop view inspection_list;
create view inspection_list as
select i.*, o.kind, o.address, o.near, o.lat as object_lat, o.lng as object_lng,
  array_remove(array[
    case when i.inspected_on is null then 'дата' end,
    case when coalesce(trim(i.inspector), '') = '' then 'специалист' end,
    case when coalesce(i.lat, o.lat) is null or coalesce(i.lng, o.lng) is null then 'координаты' end,
    case when i.state is null then 'состояние' end,
    case when i.state in ('service', 'repair') and coalesce(trim(i.note), '') = '' then 'замечание' end,
    case when i.state in ('service', 'repair') and i.photo is null then 'фото' end
  ], null) as missing
from inspections i join objects o on o.code = i.object_code;
revoke all on inspection_list from public, anon, authenticated;
grant select on inspection_list to service_role;

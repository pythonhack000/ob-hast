-- Case 3: field inspection of water and drainage objects. A specialist records an object's state with
-- a remark, a photo and coordinates; an incomplete record stays a draft that says what is missing.
create type object_state as enum ('ok', 'service', 'repair');

create table objects (
  code text primary key,           -- '001'
  kind text not null,              -- задвижка, камера, дождеприёмник...
  address text not null,
  lat double precision,
  lng double precision,
  near text                        -- a school, hospital or kindergarten next to it puts its faults first
);

create table inspections (
  id bigint generated always as identity primary key,
  object_code text not null references objects (code),
  inspected_on date,
  inspector text,
  inspector_chat bigint,           -- set when the record came from the bot, so the dispatcher can ask for what is missing
  lat double precision,
  lng double precision,
  state object_state,
  note text,
  photo text,                      -- path in the 'work' bucket, or a picture shipped with the site
  source text not null default 'web' check (source in ('web', 'bot', 'training')),
  asked_at timestamptz,            -- the dispatcher asked the specialist to fill the gaps
  incident_id bigint references incidents (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on inspections (object_code);

alter table objects enable row level security;
alter table inspections enable row level security;
revoke all on objects, inspections from public, anon, authenticated;
grant select, insert, update on objects, inspections to service_role;

-- what a record still needs; a fault (service or repair) needs a remark and a photo to count as complete
create view inspection_list as
select i.*, o.kind, o.address, o.near, o.lat as object_lat, o.lng as object_lng,
  array_remove(array[
    case when i.inspected_on is null then 'дата' end,
    case when coalesce(trim(i.inspector), '') = '' then 'специалист' end,
    case when i.lat is null or i.lng is null then 'координаты' end,
    case when i.state is null then 'состояние' end,
    case when i.state in ('service', 'repair') and coalesce(trim(i.note), '') = '' then 'замечание' end,
    case when i.state in ('service', 'repair') and i.photo is null then 'фото' end
  ], null) as missing
from inspections i join objects o on o.code = i.object_code;
revoke all on inspection_list from public, anon, authenticated;
grant select on inspection_list to service_role;

-- the training set: six made-up objects and six records, three of them left incomplete on purpose
insert into objects (code, kind, address, lat, lng, near) values
  ('001', 'Камера водопроводного колодца', 'ул. Айни, 48', 38.57352, 68.78698, 'школа № 9'),
  ('002', 'Дождеприёмник', 'ул. Рудаки, у остановки «34 мкр»', 38.55612, 68.77405, null),
  ('003', 'Задвижка', 'ул. Шотемур, камера у дома 12', 38.58105, 68.77902, null),
  ('004', 'Пожарный гидрант', '82 мкр, у дома 7', 38.59211, 68.76488, 'больница № 2'),
  ('005', 'Канализационный колодец', 'Сино, ул. Хувайдуллоева, 3', 38.56497, 68.74811, null),
  ('006', 'Задвижка на вводе', '102 мкр, дом 15', 38.58002, 68.72013, 'детский сад № 41');

insert into inspections (object_code, inspected_on, inspector, lat, lng, state, note, photo, source) values
  ('001', '2026-12-10', 'Каримов А.', 38.57349, 68.78702, 'ok', 'Люк на месте, течи нет', null, 'training'),
  ('002', '2026-12-11', 'Назарова М.', 38.55615, 68.77401, 'service', 'Листья и мусор частично перекрывают решётку', 'inspect/o002.jpg', 'training'),
  ('003', '2026-12-11', 'Назарова М.', 38.58108, 68.77899, 'repair', 'На корпусе и фланцах видны следы коррозии', 'inspect/o003.jpg', 'training'),
  ('004', '2026-12-12', 'Каримов А.', null, null, 'repair', 'Крышка гидранта не открывается', null, 'training'),
  ('005', '2026-12-12', null, 38.56501, 68.74815, null, 'Запах из колодца, нужен повторный осмотр', null, 'training'),
  ('006', '2026-12-13', 'Рахимов Ф.', 38.58005, 68.72010, 'service', null, null, 'training');

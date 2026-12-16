-- the four sample crews from the first migration never had anyone; crews are made from the dispatcher's tab now
delete from crews c
where c.id in ('Б-1', 'Б-2', 'Б-3', 'Б-4') and c.name like 'Бригада %'
  and not exists (select 1 from crew_members m where m.crew_id = c.id)
  and not exists (select 1 from incidents i where i.crew_id = c.id)
  and not exists (select 1 from work_log w where w.crew_id = c.id);

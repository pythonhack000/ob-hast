-- 0 means the crew fixed it without shutting the water off, so residents are not told anything
alter table incidents drop constraint incidents_zone_m_check;
alter table incidents add constraint incidents_zone_m_check check (zone_m >= 0);
-- an accepted repair writes the object's new state, with the crew's photo from after the work
alter table inspections drop constraint inspections_source_check;
alter table inspections add constraint inspections_source_check check (source in ('web', 'bot', 'training', 'repair'));

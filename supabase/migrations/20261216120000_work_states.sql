-- A crew reaches the place, then hands the work in for the dispatcher to accept.
alter type incident_state add value if not exists 'on_site' after 'crew_sent';
alter type incident_state add value if not exists 'review' after 'on_site';
-- Breakdowns also come from crews who find them on the street and from pressure meters on the mains.
alter type report_source add value if not exists 'crew';
alter type report_source add value if not exists 'meter';

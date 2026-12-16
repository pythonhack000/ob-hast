-- This project does not grant table rights to the API roles by default. The edge functions run as
-- service_role, so they get exactly what they use; anon and authenticated keep only the map policies.
grant select on systems, incidents, live_incidents to service_role;
grant select, insert, update on subscribers to service_role;
grant update (state, crew_sent_at, fixed_at) on incidents to service_role;
grant execute on function file_report to service_role;
grant select on systems, incidents to anon, authenticated;

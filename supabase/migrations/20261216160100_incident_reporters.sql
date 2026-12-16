-- Reports keep only a hash of the resident's chat, so the dispatcher's reply finds them back through the subscribers.
create or replace function incident_reporters(p_incident bigint)
returns table (chat_id bigint, lang text)
language sql stable security definer set search_path = public, extensions as $$
  select distinct s.chat_id, s.lang::text
  from incidents i
  join reports r on r.system_id = i.system_id and r.kind = i.kind and r.created_at >= i.opened_at and r.source = 'resident'
  join subscribers s on encode(digest(s.chat_id::text, 'sha256'), 'hex') = r.reporter_hash
  where i.id = p_incident
$$;
revoke all on function incident_reporters(bigint) from public, anon, authenticated;
grant execute on function incident_reporters(bigint) to service_role;

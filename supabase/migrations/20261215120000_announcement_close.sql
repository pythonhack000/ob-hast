-- The personal messages a notice produced, so "work finished" can be sent as a reply to each one.
alter table announcements
  add column closed_at timestamptz,
  add column deliveries jsonb not null default '[]';

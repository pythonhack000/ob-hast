-- chats the bot ignores without a word: they cannot report, subscribe or join a crew
create table blocked_chats (
  chat_id bigint primary key,
  note text,
  created_at timestamptz not null default now()
);
alter table blocked_chats enable row level security;
revoke all on blocked_chats from public, anon, authenticated;
grant select on blocked_chats to service_role;

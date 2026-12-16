-- Join codes come from a cryptographic source, and every code in use is replaced by a fresh one.
alter table crews alter column join_code set default encode(extensions.gen_random_bytes(6), 'hex');
alter table crews alter column invite_code set default encode(extensions.gen_random_bytes(6), 'hex');
update crews set join_code = encode(extensions.gen_random_bytes(6), 'hex'), invite_code = encode(extensions.gen_random_bytes(6), 'hex');

-- Wrong PIN attempts per address; ops refuses an address after too many in a short window.
create table pin_failures (
  ip text not null,
  at timestamptz not null default now()
);
create index pin_failures_ip on pin_failures (ip, at);
alter table pin_failures enable row level security;
grant select, insert, delete on pin_failures to service_role;

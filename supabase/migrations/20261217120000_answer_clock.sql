-- The answer clock runs in the ops function; the database's scheduler calls it every five minutes.
-- The secret it sends lives in Vault under 'cron_secret' and in the function's CRON_SECRET, never in the repo.
create extension if not exists pg_cron;
create extension if not exists pg_net;

select cron.schedule('answer-clock', '*/5 * * * *', $$
  select net.http_post(
    url := 'https://zieioaimuosozshkvxfg.supabase.co/functions/v1/ops?tick',
    headers := jsonb_build_object('content-type', 'application/json',
      'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'cron_secret')),
    body := '{}'::jsonb)
$$);

-- the clock's own marks in the work log: a promised update sent, and a crew's missed time for the water
alter type work_step add value if not exists 'promised';
alter type work_step add value if not exists 'eta_missed';

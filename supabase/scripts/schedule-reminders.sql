-- Run once per project (production) after storing two vault secrets:
--   select vault.create_secret('<CRON_SECRET>', 'cron_secret');
--   select vault.create_secret('https://<project-ref>.supabase.co/functions/v1/send-reminders', 'reminders_url');
-- Calls the send-reminders edge function every 5 minutes ("starts now" pushes need to land on time).
create extension if not exists pg_cron;
create extension if not exists pg_net;

select cron.unschedule('send-reminders') where exists (select 1 from cron.job where jobname = 'send-reminders');

select cron.schedule(
  'send-reminders',
  '*/5 * * * *',
  $$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'reminders_url'),
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'cron_secret')
    ),
    body := '{}'::jsonb,
    -- a run that pushes to every phone takes longer than pg_net's 5 s default
    timeout_milliseconds := 60000
  );
  $$
);

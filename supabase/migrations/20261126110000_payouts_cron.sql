-- Agenda a Edge Function `repasse-criadores` a cada 2 minutos.
-- A função só envia repasses se `payouts_enabled = 1` e, para gerar novos lotes, só no dia
-- `payout_day_of_month`. Fora disso ela apenas reprocessa repasses pendentes (1 por execução,
-- pois a AbacatePay exige 30s entre envios).
--
-- Pré-requisito (uma vez, no SQL Editor — o valor é escolhido por você e nunca vai ao repositório):
--   select vault.create_secret('<SEGREDO_ALEATORIO>', 'payout_cron_secret');
--   e o MESMO valor em:  supabase secrets set PAYOUT_CRON_SECRET=<SEGREDO_ALEATORIO>
CREATE EXTENSION IF NOT EXISTS pg_cron;
CREATE EXTENSION IF NOT EXISTS pg_net;

SELECT cron.schedule(
  'creator-payouts',
  '*/2 * * * *',
  $job$
  SELECT net.http_post(
    url := 'https://zzpepelfgjusnnpkdbug.supabase.co/functions/v1/repasse-criadores',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-cron-secret', (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'payout_cron_secret')
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 20000
  );
  $job$
);

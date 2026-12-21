-- A Edge Function `send-push` usa a service_role, que neste projeto não recebe GRANT automático
-- em tabelas novas (mesmo caso de 20261219140000_fix_itinerary_reports_grants.sql).
-- Ela lê a notificação e as preferências e lê/atualiza/apaga tokens de aparelho.
GRANT SELECT ON TABLE public.notifications TO service_role;
GRANT SELECT ON TABLE public.notification_preferences TO service_role;
GRANT ALL ON TABLE public.push_tokens TO service_role;

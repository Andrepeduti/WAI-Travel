-- A Edge Function `send-push` confere o segredo do gatilho direto no Vault (`push_webhook_secret`),
-- em vez de comparar com uma cópia em `PUSH_WEBHOOK_SECRET`. Assim o segredo vive num lugar só.
-- Só o service_role (a própria Edge Function) pode chamar.
CREATE OR REPLACE FUNCTION public.push_webhook_secret_matches(p_secret text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT coalesce(length(p_secret), 0) > 0
     AND EXISTS (
       SELECT 1
       FROM vault.decrypted_secrets
       WHERE name = 'push_webhook_secret'
         AND decrypted_secret = p_secret
     );
$$;

REVOKE ALL ON FUNCTION public.push_webhook_secret_matches(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.push_webhook_secret_matches(text) TO service_role;

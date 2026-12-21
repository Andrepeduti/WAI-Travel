-- Push no celular (fase 2).
--
-- 1) `push_tokens`: um token por aparelho (iOS = token APNs, Android = token FCM).
--    O app grava/remove pelas RPCs abaixo; o mesmo aparelho passa para quem fez login por último.
-- 2) Todo INSERT em `notifications` chama a Edge Function `send-push` (pg_net), que confere as
--    preferências do usuário e envia para os aparelhos dele. A central e o push saem da mesma linha.
--
-- Pré-requisito (uma vez, no SQL Editor — o valor é escolhido por você e nunca vai ao repositório):
--   select vault.create_secret('<SEGREDO_ALEATORIO>', 'push_webhook_secret');
--   (a Edge Function confere esse valor direto no Vault: ver 20261221130000_push_webhook_secret_check.sql)
-- Sem o segredo no Vault o gatilho não faz nada (a notificação continua sendo gravada).
CREATE EXTENSION IF NOT EXISTS pg_net;

CREATE TABLE IF NOT EXISTS public.push_tokens (
  token text PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  platform text NOT NULL CHECK (platform IN ('ios', 'android')),
  -- iOS: ambiente APNs que aceitou o token ('production' | 'sandbox'); descoberto no 1º envio.
  apns_env text CHECK (apns_env IN ('production', 'sandbox')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_push_tokens_user ON public.push_tokens (user_id);

ALTER TABLE public.push_tokens ENABLE ROW LEVEL SECURITY;

-- Leitura só dos próprios tokens; escrita só pelas RPCs (SECURITY DEFINER) e pela Edge Function.
DROP POLICY IF EXISTS "Users can view their push tokens" ON public.push_tokens;
CREATE POLICY "Users can view their push tokens"
ON public.push_tokens
FOR SELECT TO authenticated
USING (auth.uid() = user_id);

GRANT SELECT ON public.push_tokens TO authenticated;

-- Registra o token do aparelho para o usuário logado.
CREATE OR REPLACE FUNCTION public.register_push_token(p_token text, p_platform text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Não autenticado';
  END IF;
  IF p_token IS NULL OR length(trim(p_token)) = 0 OR p_platform NOT IN ('ios', 'android') THEN
    RAISE EXCEPTION 'Token inválido';
  END IF;

  INSERT INTO public.push_tokens (token, user_id, platform, updated_at)
  VALUES (trim(p_token), auth.uid(), p_platform, now())
  ON CONFLICT (token) DO UPDATE
    SET user_id = EXCLUDED.user_id,
        platform = EXCLUDED.platform,
        updated_at = now();
END;
$$;

-- Remove o token do aparelho (logout). Só apaga se o token for do usuário logado.
CREATE OR REPLACE FUNCTION public.unregister_push_token(p_token text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  DELETE FROM public.push_tokens
  WHERE token = trim(p_token) AND user_id = auth.uid();
END;
$$;

REVOKE ALL ON FUNCTION public.register_push_token(text, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.unregister_push_token(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.register_push_token(text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.unregister_push_token(text) TO authenticated;

-- Dispara o push de cada notificação nova. Nunca impede o INSERT: qualquer falha vira WARNING.
CREATE OR REPLACE FUNCTION public.dispatch_push_notification()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_secret text;
BEGIN
  -- Sem aparelho registrado não há o que enviar.
  IF NOT EXISTS (SELECT 1 FROM public.push_tokens WHERE user_id = NEW.user_id) THEN
    RETURN NEW;
  END IF;

  SELECT decrypted_secret INTO v_secret
  FROM vault.decrypted_secrets
  WHERE name = 'push_webhook_secret'
  LIMIT 1;
  IF v_secret IS NULL THEN
    RETURN NEW;
  END IF;

  PERFORM net.http_post(
    url := 'https://zzpepelfgjusnnpkdbug.supabase.co/functions/v1/send-push',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-push-secret', v_secret),
    body := jsonb_build_object('notification_id', NEW.id),
    timeout_milliseconds := 10000
  );
  RETURN NEW;
EXCEPTION WHEN OTHERS THEN
  RAISE WARNING '[push] dispatch failed for notification %: %', NEW.id, SQLERRM;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_notifications_dispatch_push ON public.notifications;
CREATE TRIGGER trg_notifications_dispatch_push
AFTER INSERT ON public.notifications
FOR EACH ROW
EXECUTE FUNCTION public.dispatch_push_notification();

-- ============================================================
-- Sinal em tempo real por conta: o que o portal admin muda chega na hora ao app.
--  - UPDATE da linha (selo, acesso de criador): o app recarrega esses dados.
--  - DELETE da linha (conta excluída → CASCADE de auth.users): o app desloga.
-- O id da linha é aleatório e só o dono o conhece: eventos de DELETE chegam a
-- todos os inscritos só com a chave primária, então ninguém identifica a conta.
-- Depende de 20261219120000_admin_portal.sql.
-- ============================================================

CREATE TABLE IF NOT EXISTS public.account_signals (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    uuid NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  kind       text NOT NULL DEFAULT 'init',
  version    bigint NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.account_signals ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.account_signals FROM anon, authenticated;
GRANT SELECT ON public.account_signals TO authenticated;

DROP POLICY IF EXISTS "Users read own account signal" ON public.account_signals;
CREATE POLICY "Users read own account signal"
  ON public.account_signals FOR SELECT TO authenticated
  USING (auth.uid() = user_id);

DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.account_signals;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- O app garante a própria linha ao abrir e recebe o id (para reconhecer o DELETE).
CREATE OR REPLACE FUNCTION public.ensure_account_signal()
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_id uuid;
BEGIN
  IF auth.uid() IS NULL THEN RETURN NULL; END IF;
  INSERT INTO public.account_signals (user_id) VALUES (auth.uid())
  ON CONFLICT (user_id) DO NOTHING;
  SELECT id INTO v_id FROM public.account_signals WHERE user_id = auth.uid();
  RETURN v_id;
END;
$$;

REVOKE ALL ON FUNCTION public.ensure_account_signal() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.ensure_account_signal() TO authenticated;

-- Uso interno do portal: avisa o app do usuário que algo mudou.
CREATE OR REPLACE FUNCTION wai_admin.signal_account(p_user_id uuid, p_kind text)
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  INSERT INTO public.account_signals (user_id, kind, version)
  VALUES (p_user_id, p_kind, 1)
  ON CONFLICT (user_id) DO UPDATE
     SET kind = EXCLUDED.kind,
         version = public.account_signals.version + 1,
         updated_at = now();
$$;

REVOKE ALL ON FUNCTION wai_admin.signal_account(uuid, text) FROM PUBLIC, anon, authenticated;

-- ------------------------------------------------------------------ Portal: agora sinalizam o app
CREATE OR REPLACE FUNCTION public.admin_set_badge(p_token text, p_user_id uuid, p_value boolean)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_admin uuid := wai_admin.auth(p_token);
BEGIN
  UPDATE public.profiles SET has_badge = COALESCE(p_value, false) WHERE user_id = p_user_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'user_not_found'; END IF;

  PERFORM wai_admin.signal_account(p_user_id, 'badge');

  INSERT INTO wai_admin.audit_log (admin_id, action, target_id, details)
  VALUES (v_admin, 'set_badge', p_user_id, jsonb_build_object('value', COALESCE(p_value, false)));

  RETURN jsonb_build_object('ok', true, 'has_badge', COALESCE(p_value, false));
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_set_creator(
  p_token       text,
  p_user_id     uuid,
  p_enabled     boolean,
  p_grant_badge boolean DEFAULT true
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_admin   uuid := wai_admin.auth(p_token);
  v_enabled boolean := COALESCE(p_enabled, false);
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE user_id = p_user_id) THEN
    RAISE EXCEPTION 'user_not_found';
  END IF;

  INSERT INTO public.creator_access (user_id, enabled, enabled_at, note)
  VALUES (p_user_id, v_enabled, CASE WHEN v_enabled THEN now() END, 'via portal admin')
  ON CONFLICT (user_id) DO UPDATE
     SET enabled    = EXCLUDED.enabled,
         enabled_at = CASE WHEN EXCLUDED.enabled THEN now() ELSE public.creator_access.enabled_at END,
         note       = EXCLUDED.note;

  IF v_enabled AND COALESCE(p_grant_badge, true) THEN
    UPDATE public.profiles SET has_badge = true WHERE user_id = p_user_id;
  END IF;

  PERFORM wai_admin.signal_account(p_user_id, 'creator');

  INSERT INTO wai_admin.audit_log (admin_id, action, target_id, details)
  VALUES (v_admin, 'set_creator', p_user_id,
          jsonb_build_object('enabled', v_enabled, 'grant_badge', v_enabled AND COALESCE(p_grant_badge, true)));

  RETURN jsonb_build_object('ok', true, 'enabled', v_enabled);
END;
$$;

REVOKE ALL ON FUNCTION public.admin_set_badge(text, uuid, boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.admin_set_badge(text, uuid, boolean) TO anon, authenticated;
REVOKE ALL ON FUNCTION public.admin_set_creator(text, uuid, boolean, boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.admin_set_creator(text, uuid, boolean, boolean) TO anon, authenticated;

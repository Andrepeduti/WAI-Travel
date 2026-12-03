-- ============================================================
-- Onboarding v2
--  1) profiles.gender (opcional)
--  2) profiles.email imutável para o usuário logado (já foi verificado por código)
--  3) leitura das colunas gender/goals pelo dono
-- ============================================================

-- 1) Gênero (male | female | other). Opcional.
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS gender text;

ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS profiles_gender_check;
ALTER TABLE public.profiles
  ADD CONSTRAINT profiles_gender_check
  CHECK (gender IS NULL OR gender IN ('male', 'female', 'other'));

-- 2) E-mail do perfil não pode ser alterado por requisições do cliente.
--    auth.uid() é NULL em contextos de sistema (service_role, migrations, triggers
--    do auth), que continuam podendo sincronizar o e-mail.
CREATE OR REPLACE FUNCTION public.prevent_profile_email_change()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NEW.email IS DISTINCT FROM OLD.email AND auth.uid() IS NOT NULL THEN
    RAISE EXCEPTION 'profiles.email não pode ser alterado diretamente'
      USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.prevent_profile_email_change() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS profiles_prevent_email_change ON public.profiles;
CREATE TRIGGER profiles_prevent_email_change
  BEFORE UPDATE OF email ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_profile_email_change();

-- 3) Colunas lidas pelo próprio usuário (a leitura é restrita por colunas desde a migration de segurança).
GRANT SELECT (gender, goals) ON public.profiles TO authenticated;

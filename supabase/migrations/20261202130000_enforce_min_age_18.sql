-- ============================================================
-- Idade mínima: 18 anos no app todo.
-- A regra vale ao concluir o onboarding e ao alterar a data de nascimento depois.
-- birthdate é texto no formato DD/MM/AAAA. Contas antigas não são afetadas
-- enquanto não mudarem a data de nascimento.
-- ============================================================
CREATE OR REPLACE FUNCTION public.enforce_profile_min_age()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  v_birth date;
BEGIN
  -- Só valida quando está concluindo o onboarding ou mudando a data de nascimento.
  IF NEW.onboarding_completed IS NOT TRUE THEN
    RETURN NEW;
  END IF;
  IF TG_OP = 'UPDATE'
     AND OLD.onboarding_completed IS TRUE
     AND NEW.birthdate IS NOT DISTINCT FROM OLD.birthdate THEN
    RETURN NEW;
  END IF;
  -- Contextos de sistema (service_role, migrations) não passam por essa regra.
  IF auth.uid() IS NULL THEN
    RETURN NEW;
  END IF;

  IF NEW.birthdate !~ '^\d{2}/\d{2}/\d{4}$' THEN
    RAISE EXCEPTION 'Data de nascimento inválida' USING ERRCODE = '22023';
  END IF;

  BEGIN
    v_birth := to_date(NEW.birthdate, 'DD/MM/YYYY');
  EXCEPTION WHEN others THEN
    RAISE EXCEPTION 'Data de nascimento inválida' USING ERRCODE = '22023';
  END;

  IF to_char(v_birth, 'DD/MM/YYYY') <> NEW.birthdate OR v_birth > current_date THEN
    RAISE EXCEPTION 'Data de nascimento inválida' USING ERRCODE = '22023';
  END IF;

  IF age(current_date, v_birth) < interval '18 years' THEN
    RAISE EXCEPTION 'O WAI é para maiores de 18 anos' USING ERRCODE = '42501';
  END IF;

  RETURN NEW;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.enforce_profile_min_age() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS profiles_enforce_min_age ON public.profiles;
CREATE TRIGGER profiles_enforce_min_age
  BEFORE INSERT OR UPDATE OF birthdate, onboarding_completed ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_profile_min_age();

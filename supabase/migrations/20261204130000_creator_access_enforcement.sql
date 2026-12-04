-- ============================================================
-- Trava no banco: só criador com acesso liberado (creator_access.enabled)
-- consegue criar roteiro para venda ou colocar um roteiro na loja.
-- Sem isso, qualquer um chamando o Supabase direto burlaria a lista de espera.
--
-- Só vale para o próprio vendedor logado (auth.uid() = dono). SQL Editor,
-- service_role e funções que mexem em listing de terceiros (ex.: contagem de
-- vendas após uma compra) não são afetados.
-- ============================================================

CREATE OR REPLACE FUNCTION public.has_creator_access(p_user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.creator_access
    WHERE user_id = p_user_id AND enabled = true
  );
$$;

REVOKE ALL ON FUNCTION public.has_creator_access(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.has_creator_access(uuid) TO authenticated;

-- 1) Listing na loja: criar, ou reativar um listing 'inactive'.
CREATE OR REPLACE FUNCTION public.enforce_creator_access_on_listing()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL OR auth.uid() IS DISTINCT FROM NEW.seller_id THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE' THEN
    -- Só bloqueia quando está (re)ativando: sair da loja e editar rascunho continuam livres.
    IF NEW.status IS NOT DISTINCT FROM OLD.status OR COALESCE(NEW.status, 'active') = 'inactive' THEN
      RETURN NEW;
    END IF;
  ELSIF COALESCE(NEW.status, 'active') = 'inactive' THEN
    RETURN NEW;
  END IF;

  IF NOT public.has_creator_access(NEW.seller_id) THEN
    RAISE EXCEPTION 'creator_access_required: acesso de criador ainda não liberado'
      USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_enforce_creator_access_listing ON public.itinerary_store_listing;
CREATE TRIGGER trg_enforce_creator_access_listing
  BEFORE INSERT OR UPDATE ON public.itinerary_store_listing
  FOR EACH ROW EXECUTE FUNCTION public.enforce_creator_access_on_listing();

-- 2) Roteiro criado "para venda" (is_personal = false).
CREATE OR REPLACE FUNCTION public.enforce_creator_access_on_seller_itinerary()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.is_personal IS DISTINCT FROM false THEN
    RETURN NEW;
  END IF;
  IF TG_OP = 'UPDATE' AND OLD.is_personal IS NOT DISTINCT FROM false THEN
    RETURN NEW;
  END IF;
  IF auth.uid() IS NULL OR auth.uid() IS DISTINCT FROM NEW.user_id THEN
    RETURN NEW;
  END IF;

  IF NOT public.has_creator_access(NEW.user_id) THEN
    RAISE EXCEPTION 'creator_access_required: acesso de criador ainda não liberado'
      USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_enforce_creator_access_itinerary ON public.itineraries;
CREATE TRIGGER trg_enforce_creator_access_itinerary
  BEFORE INSERT OR UPDATE OF is_personal ON public.itineraries
  FOR EACH ROW EXECUTE FUNCTION public.enforce_creator_access_on_seller_itinerary();

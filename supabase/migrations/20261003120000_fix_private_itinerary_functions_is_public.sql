-- As policies de itineraries / itinerary_activities / itinerary_transports chamam as
-- funções do schema `private` (movidas de public nas migrations 202606xx), mas as
-- correções anteriores (20261002140000) só atualizaram as cópias em `public`.
-- As versões em `private` continuaram referenciando itineraries.is_public (coluna
-- removida em hard_refactor_itineraries) e quebravam toda leitura com 42703.
--
-- "Público" = listing ativo na loja ou roteiro com status 'published' (não excluído).

CREATE OR REPLACE FUNCTION private.is_itinerary_public(_itinerary_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.itinerary_store_listing
     WHERE itinerary_id = _itinerary_id AND status = 'active'
  ) OR EXISTS (
    SELECT 1 FROM public.itineraries
     WHERE id = _itinerary_id AND status = 'published' AND deleted_at IS NULL
  );
$$;

CREATE OR REPLACE FUNCTION private.can_view_itinerary(_itinerary_id uuid, _user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.itineraries WHERE id = _itinerary_id AND user_id = _user_id
  ) OR private.is_itinerary_public(_itinerary_id)
    OR EXISTS (
    SELECT 1 FROM public.itinerary_members WHERE itinerary_id = _itinerary_id AND user_id = _user_id
  );
$$;

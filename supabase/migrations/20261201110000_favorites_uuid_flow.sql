-- Favoritos de roteiros (fluxo real, por uuid)
-- A tabela `favorites` nasceu com ids numéricos legados (legacy_id + uuid sintético).
-- Agora o favorito aponta direto para itineraries.id.

-- 1) Remove favoritos legados (uuid sintético que não existe em itineraries)
DELETE FROM public.favorites f
WHERE NOT EXISTS (SELECT 1 FROM public.itineraries i WHERE i.id = f.itinerary_id);

-- 2) Remove a coluna legada
ALTER TABLE public.favorites DROP COLUMN IF EXISTS legacy_id;

-- 3) Integridade: favorito some junto com o roteiro
ALTER TABLE public.favorites
  DROP CONSTRAINT IF EXISTS favorites_itinerary_id_fkey;
ALTER TABLE public.favorites
  ADD CONSTRAINT favorites_itinerary_id_fkey
  FOREIGN KEY (itinerary_id) REFERENCES public.itineraries(id) ON DELETE CASCADE;

CREATE INDEX IF NOT EXISTS idx_favorites_itinerary_created
  ON public.favorites (itinerary_id, created_at DESC);

-- 4) Estatísticas para o vendedor (quadrante "Favoritados").
-- SECURITY DEFINER porque o RLS só deixa cada usuário ver os próprios favoritos;
-- a função só devolve contagens e só para o dono do roteiro.
CREATE OR REPLACE FUNCTION public.get_itinerary_favorite_stats(
  p_itinerary_id uuid,
  p_days integer DEFAULT 30
)
RETURNS TABLE (current_count integer, previous_count integer, total_count integer)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_owner uuid;
  v_days integer := GREATEST(COALESCE(p_days, 30), 1);
  v_start timestamptz;
  v_prev_start timestamptz;
BEGIN
  SELECT user_id INTO v_owner FROM public.itineraries WHERE id = p_itinerary_id;
  IF v_owner IS NULL OR v_owner IS DISTINCT FROM auth.uid() THEN
    RETURN QUERY SELECT 0, 0, 0;
    RETURN;
  END IF;

  -- Janela atual: de (hoje - (dias-1)) 00:00 até agora, igual ao filtro do dashboard.
  v_start := date_trunc('day', now()) - ((v_days - 1) * interval '1 day');
  v_prev_start := v_start - (v_days * interval '1 day');

  RETURN QUERY
  SELECT
    COUNT(*) FILTER (WHERE f.created_at >= v_start)::integer,
    COUNT(*) FILTER (WHERE f.created_at >= v_prev_start AND f.created_at < v_start)::integer,
    COUNT(*)::integer
  FROM public.favorites f
  WHERE f.itinerary_id = p_itinerary_id
    AND f.user_id <> v_owner; -- o próprio vendedor não infla o número
END;
$$;

REVOKE ALL ON FUNCTION public.get_itinerary_favorite_stats(uuid, integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_itinerary_favorite_stats(uuid, integer) TO authenticated;

-- 5) Contagem pública de favoritos por roteiro (usada na popularidade das recomendações).
CREATE OR REPLACE FUNCTION public.get_favorites_counts()
RETURNS TABLE (itinerary_id uuid, favorites_count integer)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT f.itinerary_id, COUNT(*)::integer
  FROM public.favorites f
  GROUP BY f.itinerary_id;
$$;

REVOKE ALL ON FUNCTION public.get_favorites_counts() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_favorites_counts() TO authenticated;

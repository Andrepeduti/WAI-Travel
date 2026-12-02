-- Tracking de visualizações e compartilhamentos de roteiros à venda
-- (quadrantes "Visualização" e "Compartilhamentos" do dashboard do criador).

-- 1) Tabela de eventos (somente-inserção, acessada só via RPC)
CREATE TABLE IF NOT EXISTS public.itinerary_events (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  itinerary_id uuid NOT NULL REFERENCES public.itineraries(id) ON DELETE CASCADE,
  user_id      uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  event_type   text NOT NULL CHECK (event_type IN ('view', 'share')),
  created_at   timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_itinerary_events_itinerary_type_created
  ON public.itinerary_events (itinerary_id, event_type, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_itinerary_events_dedupe
  ON public.itinerary_events (itinerary_id, user_id, event_type, created_at DESC);

-- RLS ligado e sem policies: ninguém lê/escreve direto; só as funções abaixo.
ALTER TABLE public.itinerary_events ENABLE ROW LEVEL SECURITY;

-- 2) Registro do evento
-- - exige usuário autenticado;
-- - ignora o próprio dono (não infla o número, igual aos favoritos);
-- - ignora roteiros inexistentes;
-- - view: no máximo 1 por usuário a cada 30 min; share: 1 por usuário a cada 1 min.
CREATE OR REPLACE FUNCTION public.record_itinerary_event(
  p_itinerary_id uuid,
  p_event_type text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_owner uuid;
  v_window interval;
BEGIN
  IF v_uid IS NULL OR p_event_type NOT IN ('view', 'share') THEN
    RETURN;
  END IF;

  SELECT user_id INTO v_owner FROM public.itineraries WHERE id = p_itinerary_id;
  IF v_owner IS NULL OR v_owner = v_uid THEN
    RETURN;
  END IF;

  v_window := CASE p_event_type WHEN 'view' THEN interval '30 minutes' ELSE interval '1 minute' END;

  IF EXISTS (
    SELECT 1 FROM public.itinerary_events e
    WHERE e.itinerary_id = p_itinerary_id
      AND e.user_id = v_uid
      AND e.event_type = p_event_type
      AND e.created_at > now() - v_window
  ) THEN
    RETURN;
  END IF;

  INSERT INTO public.itinerary_events (itinerary_id, user_id, event_type)
  VALUES (p_itinerary_id, v_uid, p_event_type);
END;
$$;

REVOKE ALL ON FUNCTION public.record_itinerary_event(uuid, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.record_itinerary_event(uuid, text) TO authenticated;

-- 3) Estatísticas para o dono (janela atual vs. anterior, mesma regra do dashboard)
CREATE OR REPLACE FUNCTION public.get_itinerary_engagement_stats(
  p_itinerary_id uuid,
  p_days integer DEFAULT 30
)
RETURNS TABLE (
  views_current integer,
  views_previous integer,
  shares_current integer,
  shares_previous integer
)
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
    RETURN QUERY SELECT 0, 0, 0, 0;
    RETURN;
  END IF;

  v_start := date_trunc('day', now()) - ((v_days - 1) * interval '1 day');
  v_prev_start := v_start - (v_days * interval '1 day');

  RETURN QUERY
  SELECT
    (COUNT(*) FILTER (WHERE e.event_type = 'view'  AND e.created_at >= v_start))::integer,
    (COUNT(*) FILTER (WHERE e.event_type = 'view'  AND e.created_at >= v_prev_start AND e.created_at < v_start))::integer,
    (COUNT(*) FILTER (WHERE e.event_type = 'share' AND e.created_at >= v_start))::integer,
    (COUNT(*) FILTER (WHERE e.event_type = 'share' AND e.created_at >= v_prev_start AND e.created_at < v_start))::integer
  FROM public.itinerary_events e
  WHERE e.itinerary_id = p_itinerary_id
    AND e.created_at >= v_prev_start;
END;
$$;

REVOKE ALL ON FUNCTION public.get_itinerary_engagement_stats(uuid, integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_itinerary_engagement_stats(uuid, integer) TO authenticated;

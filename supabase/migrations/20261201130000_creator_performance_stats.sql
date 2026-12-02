-- Desempenho do criador (tab "Desempenho" de "Suas vendas"):
-- visualizações, compartilhamentos e favoritos por roteiro, janela atual vs. anterior.
-- Só devolve roteiros do próprio usuário; eventos do próprio dono já nem são gravados.
CREATE OR REPLACE FUNCTION public.get_creator_performance_stats(p_days integer DEFAULT 30)
RETURNS TABLE (
  itinerary_id uuid,
  title text,
  cover_image_url text,
  duration_days integer,
  views_current integer,
  views_previous integer,
  shares_current integer,
  shares_previous integer,
  favs_current integer,
  favs_previous integer
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_days integer := GREATEST(COALESCE(p_days, 30), 1);
  v_start timestamptz;
  v_prev_start timestamptz;
BEGIN
  IF v_uid IS NULL THEN RETURN; END IF;

  v_start := date_trunc('day', now()) - ((v_days - 1) * interval '1 day');
  v_prev_start := v_start - (v_days * interval '1 day');

  RETURN QUERY
  WITH owned AS (
    SELECT i.id, i.title, i.cover_image_url, i.duration_days
    FROM public.itineraries i
    WHERE i.user_id = v_uid
  ),
  ev AS (
    SELECT e.itinerary_id,
      (COUNT(*) FILTER (WHERE e.event_type = 'view'  AND e.created_at >= v_start))::integer AS vc,
      (COUNT(*) FILTER (WHERE e.event_type = 'view'  AND e.created_at <  v_start))::integer AS vp,
      (COUNT(*) FILTER (WHERE e.event_type = 'share' AND e.created_at >= v_start))::integer AS sc,
      (COUNT(*) FILTER (WHERE e.event_type = 'share' AND e.created_at <  v_start))::integer AS sp
    FROM public.itinerary_events e
    WHERE e.itinerary_id IN (SELECT id FROM owned) AND e.created_at >= v_prev_start
    GROUP BY e.itinerary_id
  ),
  fav AS (
    SELECT f.itinerary_id,
      (COUNT(*) FILTER (WHERE f.created_at >= v_start))::integer AS fc,
      (COUNT(*) FILTER (WHERE f.created_at <  v_start))::integer AS fp
    FROM public.favorites f
    WHERE f.itinerary_id IN (SELECT id FROM owned)
      AND f.user_id <> v_uid
      AND f.created_at >= v_prev_start
    GROUP BY f.itinerary_id
  )
  SELECT o.id, o.title, o.cover_image_url, o.duration_days,
         COALESCE(ev.vc, 0), COALESCE(ev.vp, 0),
         COALESCE(ev.sc, 0), COALESCE(ev.sp, 0),
         COALESCE(fav.fc, 0), COALESCE(fav.fp, 0)
  FROM owned o
  LEFT JOIN ev  ON ev.itinerary_id  = o.id
  LEFT JOIN fav ON fav.itinerary_id = o.id
  WHERE COALESCE(ev.vc, 0) + COALESCE(ev.vp, 0) + COALESCE(ev.sc, 0) + COALESCE(ev.sp, 0)
        + COALESCE(fav.fc, 0) + COALESCE(fav.fp, 0) > 0
     OR EXISTS (SELECT 1 FROM public.itinerary_sales s WHERE s.itinerary_id = o.id AND s.status = 'completed');
END;
$$;

REVOKE ALL ON FUNCTION public.get_creator_performance_stats(integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_creator_performance_stats(integer) TO authenticated;

-- Destino em alta na plataforma (quadrante "Oportunidades" da tab Desempenho).
-- Interesse = visualizações + favoritos + vendas concluídas em roteiros ativos da loja,
-- agrupado por destino. Compara a janela atual com a anterior. Só devolve agregados
-- (nenhum dado de usuário) e exige volume mínimo para não destacar ruído.
CREATE OR REPLACE FUNCTION public.get_trending_destination(
  p_days integer DEFAULT 30,
  p_min_current integer DEFAULT 5
)
RETURNS TABLE (destination text, current_count integer, previous_count integer)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_days integer := GREATEST(COALESCE(p_days, 30), 1);
  v_start timestamptz;
  v_prev_start timestamptz;
BEGIN
  IF auth.uid() IS NULL THEN RETURN; END IF;

  v_start := date_trunc('day', now()) - ((v_days - 1) * interval '1 day');
  v_prev_start := v_start - (v_days * interval '1 day');

  RETURN QUERY
  WITH act AS (
    SELECT e.itinerary_id AS iid, e.created_at AS ts
      FROM public.itinerary_events e WHERE e.event_type = 'view' AND e.created_at >= v_prev_start
    UNION ALL
    SELECT f.itinerary_id, f.created_at
      FROM public.favorites f WHERE f.created_at >= v_prev_start
    UNION ALL
    SELECT s.itinerary_id, s.created_at
      FROM public.itinerary_sales s WHERE s.status = 'completed' AND s.created_at >= v_prev_start
  ),
  d AS (
    SELECT unnest(i.destinations) AS dest, a.ts
    FROM act a
    JOIN public.itineraries i ON i.id = a.iid
    JOIN public.itinerary_store_listing l ON l.itinerary_id = i.id AND l.status = 'active'
  )
  SELECT d.dest,
         (COUNT(*) FILTER (WHERE d.ts >= v_start))::integer,
         (COUNT(*) FILTER (WHERE d.ts <  v_start))::integer
  FROM d
  WHERE d.dest IS NOT NULL AND btrim(d.dest) <> ''
  GROUP BY d.dest
  HAVING COUNT(*) FILTER (WHERE d.ts >= v_start) >= GREATEST(p_min_current, 1)
     AND COUNT(*) FILTER (WHERE d.ts >= v_start) > COUNT(*) FILTER (WHERE d.ts < v_start)
  ORDER BY (COUNT(*) FILTER (WHERE d.ts >= v_start))::numeric
           / GREATEST(COUNT(*) FILTER (WHERE d.ts < v_start), 1) DESC,
           COUNT(*) FILTER (WHERE d.ts >= v_start) DESC
  LIMIT 1;
END;
$$;

REVOKE ALL ON FUNCTION public.get_trending_destination(integer, integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_trending_destination(integer, integer) TO authenticated;

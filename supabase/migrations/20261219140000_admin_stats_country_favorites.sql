-- ============================================================
-- Portal admin: ajustes de métricas (depende de 20261219120000_admin_portal.sql)
--  1) Roteiros por país: o banco não sabe o país (o app salva só "Paris").
--     Agora devolve os destinos (com o país do cadastro de cidades como dica) e
--     os conjuntos de destinos por roteiro; o portal resolve o país com o mesmo
--     tradutor do app (src/lib/countryResolver.ts).
--  2) Interações: quantidade de roteiros diferentes favoritados.
-- ============================================================

CREATE OR REPLACE FUNCTION public.admin_itinerary_stats(p_token text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_result jsonb;
BEGIN
  PERFORM wai_admin.auth(p_token);

  WITH it AS (
    SELECT i.id, i.destinations, (l.itinerary_id IS NOT NULL) AS in_store
      FROM public.itineraries i
      LEFT JOIN public.itinerary_store_listing l ON l.itinerary_id = i.id AND l.status = 'active'
     WHERE i.deleted_at IS NULL AND i.source_itinerary_id IS NULL
  ),
  d AS (
    SELECT DISTINCT it.id, it.in_store, btrim(dest) AS dest
      FROM it, unnest(it.destinations) AS dest
     WHERE btrim(dest) <> ''
  ),
  -- Um registro por roteiro: o conjunto (sem repetição) dos destinos dele.
  per_itinerary AS (
    SELECT id, bool_or(in_store) AS in_store,
           array_agg(DISTINCT lower(dest) ORDER BY lower(dest)) AS dests
      FROM d GROUP BY id
  ),
  dest_counts AS (
    SELECT min(dest) AS name,
           count(*) FILTER (WHERE in_store) AS store,
           count(*) AS total
      FROM d GROUP BY lower(dest)
  )
  SELECT jsonb_build_object(
    'by_destination', COALESCE((
      SELECT jsonb_agg(jsonb_build_object('name', dc.name, 'store', dc.store, 'total', dc.total, 'hint', h.country)
                       ORDER BY dc.total DESC, dc.name)
        FROM dest_counts dc
        LEFT JOIN LATERAL (
          SELECT NULLIF(btrim(ci.country), '') AS country
            FROM public.cities ci
           WHERE lower(ci.name) = lower(btrim(split_part(dc.name, ',', 1)))
             AND NULLIF(btrim(ci.country), '') IS NOT NULL
           LIMIT 1
        ) h ON true), '[]'::jsonb),
    'combos', COALESCE((
      SELECT jsonb_agg(jsonb_build_object('d', dests, 's', s, 't', t))
        FROM (SELECT dests,
                     count(*) FILTER (WHERE in_store) AS s,
                     count(*) AS t
                FROM per_itinerary
               GROUP BY dests
               ORDER BY count(*) DESC
               LIMIT 50000) c), '[]'::jsonb)
  ) INTO v_result;

  RETURN v_result;
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_engagement_stats(p_token text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_result jsonb;
BEGIN
  PERFORM wai_admin.auth(p_token);

  WITH sales AS (
    SELECT * FROM public.itinerary_sales WHERE status = 'completed'
  )
  SELECT jsonb_build_object(
    'follows',               (SELECT count(*) FROM public.profile_follows),
    'favorites',             (SELECT count(*) FROM public.favorites),
    'favorited_itineraries', (SELECT count(DISTINCT itinerary_id) FROM public.favorites),
    'sales_completed',       (SELECT count(*) FROM sales),
    'sales_revenue_cents',   (SELECT COALESCE(sum(COALESCE(charged_cents, gross_cents)), 0) FROM sales),
    'sales_refunded',        (SELECT count(*) FROM public.itinerary_sales WHERE status = 'refunded'),
    'itineraries_deleted',   (SELECT count(*) FROM public.itineraries WHERE deleted_at IS NOT NULL),
    'payment_methods',       COALESCE((SELECT jsonb_agg(jsonb_build_object('method', method, 'count', c) ORDER BY c DESC)
                                         FROM (SELECT COALESCE(payment_method, 'UNKNOWN') AS method, count(*) AS c
                                                 FROM sales GROUP BY 1) m), '[]'::jsonb),
    'coupon_sales',          (SELECT count(*) FROM sales WHERE NULLIF(btrim(coupon_code), '') IS NOT NULL),
    'coupon_discount_cents', (SELECT COALESCE(sum(discount_cents), 0) FROM sales
                               WHERE NULLIF(btrim(coupon_code), '') IS NOT NULL),
    'reviews_total',         (SELECT count(*) FROM public.itinerary_reviews),
    'reviews_avg',           (SELECT round(avg(rating)::numeric, 2) FROM public.itinerary_reviews),
    'reviews_by_star',       (SELECT jsonb_agg(jsonb_build_object('stars', s, 'count',
                                       (SELECT count(*) FROM public.itinerary_reviews r WHERE r.rating = s)) ORDER BY s DESC)
                                FROM generate_series(1, 5) AS s),
    'categories',            COALESCE((SELECT jsonb_agg(jsonb_build_object('tag', tag, 'count', c) ORDER BY c DESC)
                                         FROM (SELECT tag, count(*) AS c FROM public.category_search_events
                                                GROUP BY tag ORDER BY c DESC LIMIT 30) t), '[]'::jsonb),
    'categories_total',      (SELECT count(*) FROM public.category_search_events)
  ) INTO v_result;

  RETURN v_result;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_itinerary_stats(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.admin_itinerary_stats(text) TO anon, authenticated;
REVOKE ALL ON FUNCTION public.admin_engagement_stats(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.admin_engagement_stats(text) TO anon, authenticated;

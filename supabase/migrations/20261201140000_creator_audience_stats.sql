-- Público do criador (tab "Público" de "Suas vendas").
-- Só agregados: nunca devolve dados individuais de compradores. Com menos de 2 compradores (TESTE; valor final: 3)
-- no período a função devolve apenas a contagem (para não expor o perfil de uma única pessoa).

-- Data de nascimento (texto dd/mm/aaaa) → date, sem estourar erro em valores inválidos.
CREATE OR REPLACE FUNCTION public.safe_parse_birthdate(p text)
RETURNS date
LANGUAGE plpgsql
IMMUTABLE
AS $$
BEGIN
  IF p IS NULL OR p !~ '^\d{2}/\d{2}/\d{4}$' THEN RETURN NULL; END IF;
  RETURN to_date(p, 'DD/MM/YYYY');
EXCEPTION WHEN others THEN
  RETURN NULL;
END;
$$;

CREATE OR REPLACE FUNCTION public.get_creator_audience_stats(p_days integer DEFAULT 30)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_start timestamptz := date_trunc('day', now()) - ((GREATEST(COALESCE(p_days, 30), 1) - 1) * interval '1 day');
  v_buyers integer;
  v_result jsonb;
BEGIN
  IF v_uid IS NULL THEN RETURN jsonb_build_object('buyers', 0); END IF;

  SELECT COUNT(DISTINCT sale.buyer_id) INTO v_buyers
  FROM public.itinerary_sales sale
  WHERE sale.seller_id = v_uid AND sale.status = 'completed' AND sale.created_at >= v_start;

  IF v_buyers < 2 THEN  -- TESTE: mínimo temporário de 2 compradores (valor final: 3)
    RETURN jsonb_build_object('buyers', v_buyers);
  END IF;

  WITH a AS (
    SELECT
      sale.buyer_id,
      it.duration_days,
      CASE WHEN public.safe_parse_birthdate(p.birthdate) IS NULL THEN NULL
           ELSE date_part('year', age(public.safe_parse_birthdate(p.birthdate)))::integer END AS age,
      CASE EXTRACT(MONTH FROM c.start_date)::integer
        WHEN 12 THEN 'summer' WHEN 1 THEN 'summer' WHEN 2 THEN 'summer'
        WHEN 3 THEN 'autumn' WHEN 4 THEN 'autumn' WHEN 5 THEN 'autumn'
        WHEN 6 THEN 'winter' WHEN 7 THEN 'winter' WHEN 8 THEN 'winter'
        WHEN 9 THEN 'spring' WHEN 10 THEN 'spring' WHEN 11 THEN 'spring'
        ELSE NULL END AS season,
      p.interests
    FROM public.itinerary_sales sale
    JOIN public.itineraries it ON it.id = sale.itinerary_id
    LEFT JOIN public.profiles p ON p.user_id = sale.buyer_id
    LEFT JOIN LATERAL (
      SELECT c2.start_date FROM public.itineraries c2
      WHERE c2.source_itinerary_id = sale.itinerary_id
        AND c2.user_id = sale.buyer_id
        AND c2.deleted_at IS NULL
      LIMIT 1
    ) c ON true
    WHERE sale.seller_id = v_uid
      AND sale.status = 'completed'
      AND sale.created_at >= v_start
  )
  SELECT jsonb_build_object(
    'buyers', v_buyers,
    'duration', jsonb_build_object(
      'total',  COUNT(*) FILTER (WHERE duration_days IS NOT NULL),
      'd1_3',   COUNT(*) FILTER (WHERE duration_days BETWEEN 1 AND 3),
      'd4_6',   COUNT(*) FILTER (WHERE duration_days BETWEEN 4 AND 6),
      'd7_10',  COUNT(*) FILTER (WHERE duration_days BETWEEN 7 AND 10),
      'd11p',   COUNT(*) FILTER (WHERE duration_days >= 11)
    ),
    'age', jsonb_build_object(
      'total',   COUNT(*) FILTER (WHERE age IS NOT NULL),
      'a_ate24', COUNT(*) FILTER (WHERE age < 25),
      'a_25_34', COUNT(*) FILTER (WHERE age BETWEEN 25 AND 34),
      'a_35_44', COUNT(*) FILTER (WHERE age BETWEEN 35 AND 44),
      'a_45p',   COUNT(*) FILTER (WHERE age >= 45)
    ),
    'seasons', jsonb_build_object(
      'total',  COUNT(*) FILTER (WHERE season IS NOT NULL),
      'summer', COUNT(*) FILTER (WHERE season = 'summer'),
      'spring', COUNT(*) FILTER (WHERE season = 'spring'),
      'autumn', COUNT(*) FILTER (WHERE season = 'autumn'),
      'winter', COUNT(*) FILTER (WHERE season = 'winter')
    ),
    'interests_total', COUNT(*) FILTER (WHERE interests IS NOT NULL AND cardinality(interests) > 0),
    'interests', COALESCE((
      SELECT jsonb_object_agg(t.i, t.n)
      FROM (SELECT x.i, COUNT(*) AS n FROM a, LATERAL unnest(a.interests) AS x(i) GROUP BY x.i) t
    ), '{}'::jsonb)
  ) INTO v_result
  FROM a;

  RETURN v_result;
END;
$$;

REVOKE ALL ON FUNCTION public.get_creator_audience_stats(integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_creator_audience_stats(integer) TO authenticated;

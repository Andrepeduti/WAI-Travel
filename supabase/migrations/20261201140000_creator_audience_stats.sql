-- Público do criador (tab "Público" de "Suas vendas").
-- Visão geral de TODAS as vendas do criador no período (não só de um roteiro).
-- Duração, estação e estilo vêm do anúncio na loja (itinerary_store_listing: duration_days, seasons, tags),
-- ponderados por venda. A faixa etária vem do perfil dos compradores e só é devolvida com compradores
-- distintos suficientes (TESTE: mínimo 2; valor final: 3) para não expor uma única pessoa.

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
  v_sales integer;
  v_result jsonb;
BEGIN
  IF v_uid IS NULL THEN RETURN jsonb_build_object('buyers', 0, 'sales', 0); END IF;

  SELECT COUNT(DISTINCT sale.buyer_id), COUNT(*) INTO v_buyers, v_sales
  FROM public.itinerary_sales sale
  WHERE sale.seller_id = v_uid AND sale.status = 'completed' AND sale.created_at >= v_start;

  IF v_sales = 0 THEN
    RETURN jsonb_build_object('buyers', 0, 'sales', 0);
  END IF;

  WITH a AS (
    SELECT
      sale.id AS sale_id,
      COALESCE(l.duration_days, it.duration_days) AS duration_days,
      CASE WHEN public.safe_parse_birthdate(p.birthdate) IS NULL THEN NULL
           ELSE date_part('year', age(public.safe_parse_birthdate(p.birthdate)))::integer END AS age,
      COALESCE(l.seasons, '{}'::text[]) AS seasons,
      COALESCE(l.tags, '{}'::text[]) AS tags
    FROM public.itinerary_sales sale
    JOIN public.itineraries it ON it.id = sale.itinerary_id
    LEFT JOIN public.itinerary_store_listing l ON l.itinerary_id = sale.itinerary_id
    LEFT JOIN public.profiles p ON p.user_id = sale.buyer_id
    WHERE sale.seller_id = v_uid
      AND sale.status = 'completed'
      AND sale.created_at >= v_start
  )
  SELECT jsonb_build_object(
    'buyers', v_buyers,
    'sales', v_sales,
    'duration', jsonb_build_object(
      'total',  COUNT(*) FILTER (WHERE duration_days IS NOT NULL),
      'd1_3',   COUNT(*) FILTER (WHERE duration_days BETWEEN 1 AND 3),
      'd4_6',   COUNT(*) FILTER (WHERE duration_days BETWEEN 4 AND 6),
      'd7_10',  COUNT(*) FILTER (WHERE duration_days BETWEEN 7 AND 10),
      'd11p',   COUNT(*) FILTER (WHERE duration_days >= 11)
    ),
    -- Faixa etária: dado do comprador, só com compradores distintos suficientes.
    'age', CASE WHEN v_buyers >= 2 THEN jsonb_build_object(  -- TESTE: mínimo 2 (valor final: 3)
      'total',   COUNT(*) FILTER (WHERE age IS NOT NULL),
      'a_ate24', COUNT(*) FILTER (WHERE age < 25),
      'a_25_34', COUNT(*) FILTER (WHERE age BETWEEN 25 AND 34),
      'a_35_44', COUNT(*) FILTER (WHERE age BETWEEN 35 AND 44),
      'a_45p',   COUNT(*) FILTER (WHERE age >= 45)
    ) ELSE NULL END,
    -- Melhor época recomendada pelo vendedor (inclui "Qualquer época do ano").
    'seasons', jsonb_build_object(
      'total',  COUNT(*) FILTER (WHERE seasons && ARRAY['Verão','Primavera','Outono','Inverno','Qualquer época do ano']),
      'summer', COUNT(*) FILTER (WHERE 'Verão' = ANY(seasons)),
      'spring', COUNT(*) FILTER (WHERE 'Primavera' = ANY(seasons)),
      'autumn', COUNT(*) FILTER (WHERE 'Outono' = ANY(seasons)),
      'winter', COUNT(*) FILTER (WHERE 'Inverno' = ANY(seasons)),
      'any',    COUNT(*) FILTER (WHERE 'Qualquer época do ano' = ANY(seasons))
    ),
    -- Tags escolhidas pelo vendedor: nº de vendas cujo roteiro tem a tag.
    'tags_total', COUNT(*) FILTER (WHERE array_remove(tags, '_FLEXIBLE_DATES_') <> '{}'::text[]),
    'tags', COALESCE((
      SELECT jsonb_object_agg(t.tag, t.n)
      FROM (
        SELECT x.tag, COUNT(*) AS n
        FROM a, LATERAL unnest(a.tags) AS x(tag)
        WHERE x.tag <> '_FLEXIBLE_DATES_' AND btrim(x.tag) <> ''
        GROUP BY x.tag
      ) t
    ), '{}'::jsonb)
  ) INTO v_result
  FROM a;

  RETURN v_result;
END;
$$;

REVOKE ALL ON FUNCTION public.get_creator_audience_stats(integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_creator_audience_stats(integer) TO authenticated;

-- ============================================================
-- Portal Admin WAI
--  1) Selo do perfil (profiles.has_badge) — independente do acesso de criador
--  2) Rastreio do funil de onboarding (profiles.onboarding_step)
--  3) Rastreio das categorias buscadas (category_search_events)
--  4) Schema privado wai_admin: usuários do portal, sessões, tentativas de login, auditoria
--  5) RPCs admin_* (SECURITY DEFINER): exigem o token de sessão do portal
--
-- O usuário do portal NÃO é criado aqui (para não versionar a senha).
-- Crie no SQL Editor:
--   INSERT INTO wai_admin.users (username, password_hash)
--   VALUES ('<login>', extensions.crypt('<senha>', extensions.gen_salt('bf')));
-- ============================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA extensions;
CREATE EXTENSION IF NOT EXISTS pg_trgm WITH SCHEMA extensions;

-- ------------------------------------------------------------------ 1. Selo
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS has_badge boolean NOT NULL DEFAULT false;

-- Hoje o selo aparece para todo criador liberado: mantém quem já tem.
UPDATE public.profiles p
   SET has_badge = true
  FROM public.creator_access ca
 WHERE ca.user_id = p.user_id AND ca.enabled AND NOT p.has_badge;

-- Ninguém se dá o selo pelo app: só o portal (funções SECURITY DEFINER) altera.
CREATE OR REPLACE FUNCTION public.protect_profile_badge()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF current_user IN ('anon', 'authenticated') THEN
    IF TG_OP = 'INSERT' THEN
      NEW.has_badge := false;
    ELSIF NEW.has_badge IS DISTINCT FROM OLD.has_badge THEN
      NEW.has_badge := OLD.has_badge;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.protect_profile_badge() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS profiles_protect_badge ON public.profiles;
CREATE TRIGGER profiles_protect_badge
  BEFORE INSERT OR UPDATE OF has_badge ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.protect_profile_badge();

-- A leitura de profiles é restrita por colunas: o app lê o selo por esta função.
CREATE OR REPLACE FUNCTION public.has_profile_badge(p_user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE((SELECT has_badge FROM public.profiles WHERE user_id = p_user_id), false);
$$;

REVOKE ALL ON FUNCTION public.has_profile_badge(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.has_profile_badge(uuid) TO anon, authenticated;

-- ------------------------------------------------------------------ 2. Funil do onboarding
-- Índice (0..3) da última tela do onboarding aberta pelo usuário.
-- 0 = nome e nascimento, 1 = @, 2 = interesses, 3 = objetivos.
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS onboarding_step smallint;

CREATE OR REPLACE FUNCTION public.set_onboarding_step(p_step integer)
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  UPDATE public.profiles
     SET onboarding_step = LEAST(GREATEST(COALESCE(p_step, 0), 0), 10)
   WHERE user_id = auth.uid()
     AND onboarding_completed IS NOT TRUE
     AND onboarding_step IS DISTINCT FROM LEAST(GREATEST(COALESCE(p_step, 0), 0), 10);
$$;

REVOKE ALL ON FUNCTION public.set_onboarding_step(integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_onboarding_step(integer) TO authenticated;

-- ------------------------------------------------------------------ 3. Categorias buscadas
CREATE TABLE IF NOT EXISTS public.category_search_events (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  tag        text NOT NULL CHECK (char_length(tag) BETWEEN 1 AND 60),
  source     text NOT NULL DEFAULT 'search' CHECK (char_length(source) <= 30),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS category_search_events_tag_idx ON public.category_search_events (tag);

-- Sem policies: só a função abaixo grava, e só o portal lê.
ALTER TABLE public.category_search_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.category_search_events FROM anon, authenticated;

CREATE OR REPLACE FUNCTION public.log_category_search(p_tags text[], p_source text DEFAULT 'search')
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL OR p_tags IS NULL THEN RETURN; END IF;
  INSERT INTO public.category_search_events (user_id, tag, source)
  SELECT DISTINCT auth.uid(), left(btrim(t), 60), left(COALESCE(NULLIF(btrim(p_source), ''), 'search'), 30)
    FROM unnest(p_tags[1:10]) AS t
   WHERE btrim(t) <> '';
END;
$$;

REVOKE ALL ON FUNCTION public.log_category_search(text[], text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.log_category_search(text[], text) TO authenticated;

-- ------------------------------------------------------------------ 4. Schema privado do portal
-- Fora do schema public: a API (PostgREST) não expõe estas tabelas.
CREATE SCHEMA IF NOT EXISTS wai_admin;
REVOKE ALL ON SCHEMA wai_admin FROM PUBLIC, anon, authenticated;

CREATE TABLE IF NOT EXISTS wai_admin.users (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  username      text NOT NULL UNIQUE CHECK (username = lower(username)),
  password_hash text NOT NULL,
  active        boolean NOT NULL DEFAULT true,
  last_login_at timestamptz,
  created_at    timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS wai_admin.sessions (
  token_hash text PRIMARY KEY,
  admin_id   uuid NOT NULL REFERENCES wai_admin.users(id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS wai_admin.login_attempts (
  id         bigserial PRIMARY KEY,
  username   text NOT NULL,
  success    boolean NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS login_attempts_username_idx ON wai_admin.login_attempts (username, created_at DESC);

CREATE TABLE IF NOT EXISTS wai_admin.audit_log (
  id         bigserial PRIMARY KEY,
  admin_id   uuid REFERENCES wai_admin.users(id) ON DELETE SET NULL,
  action     text NOT NULL,
  target_id  uuid,
  details    jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Defesa extra: RLS ligada e sem policies. As funções do portal (SECURITY DEFINER,
-- donas das tabelas) continuam lendo/gravando; anon/authenticated não veem nada.
ALTER TABLE wai_admin.users          ENABLE ROW LEVEL SECURITY;
ALTER TABLE wai_admin.sessions       ENABLE ROW LEVEL SECURITY;
ALTER TABLE wai_admin.login_attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE wai_admin.audit_log      ENABLE ROW LEVEL SECURITY;

-- Busca de usuários por trecho do nome / @ / e-mail sem varrer a tabela inteira.
CREATE INDEX IF NOT EXISTS profiles_name_trgm_idx     ON public.profiles USING gin (lower(name) extensions.gin_trgm_ops);
CREATE INDEX IF NOT EXISTS profiles_username_trgm_idx ON public.profiles USING gin (username extensions.gin_trgm_ops);
CREATE INDEX IF NOT EXISTS profiles_email_trgm_idx    ON public.profiles USING gin (lower(email) extensions.gin_trgm_ops);

-- ------------------------------------------------------------------ 5. Autenticação do portal
-- Valida o token e devolve o id do admin. Uso interno (não exposto à API).
CREATE OR REPLACE FUNCTION wai_admin.auth(p_token text)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_admin uuid;
BEGIN
  IF p_token IS NULL OR length(p_token) < 32 THEN
    RAISE EXCEPTION 'not_authorized' USING ERRCODE = '28000';
  END IF;
  SELECT s.admin_id INTO v_admin
    FROM wai_admin.sessions s
    JOIN wai_admin.users u ON u.id = s.admin_id AND u.active
   WHERE s.token_hash = encode(extensions.digest(p_token, 'sha256'), 'hex')
     AND s.expires_at > now();
  IF v_admin IS NULL THEN
    RAISE EXCEPTION 'not_authorized' USING ERRCODE = '28000';
  END IF;
  RETURN v_admin;
END;
$$;

-- Confere a senha do admin logado (ações destrutivas pedem a senha de novo).
CREATE OR REPLACE FUNCTION wai_admin.check_password(p_admin uuid, p_password text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, extensions
AS $$
  SELECT EXISTS (
    SELECT 1 FROM wai_admin.users u
     WHERE u.id = p_admin AND u.active
       AND u.password_hash = extensions.crypt(COALESCE(p_password, ''), u.password_hash)
  );
$$;

REVOKE ALL ON ALL FUNCTIONS IN SCHEMA wai_admin FROM PUBLIC, anon, authenticated;
REVOKE ALL ON ALL TABLES IN SCHEMA wai_admin FROM PUBLIC, anon, authenticated;

-- Login: devolve { token, username, expires_at } ou { error }.
-- Bloqueia o usuário por 15 min após 5 senhas erradas.
CREATE OR REPLACE FUNCTION public.admin_login(p_username text, p_password text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_username text := lower(btrim(COALESCE(p_username, '')));
  v_user     wai_admin.users%ROWTYPE;
  v_fails    integer;
  v_token    text;
  v_expires  timestamptz := now() + interval '12 hours';
BEGIN
  SELECT count(*) INTO v_fails
    FROM wai_admin.login_attempts
   WHERE username = v_username AND NOT success AND created_at > now() - interval '15 minutes';
  IF v_fails >= 5 THEN
    RETURN jsonb_build_object('error', 'too_many_attempts');
  END IF;

  SELECT * INTO v_user FROM wai_admin.users WHERE username = v_username AND active;
  IF v_user.id IS NULL
     OR v_user.password_hash <> extensions.crypt(COALESCE(p_password, ''), v_user.password_hash) THEN
    INSERT INTO wai_admin.login_attempts (username, success) VALUES (v_username, false);
    RETURN jsonb_build_object('error', 'invalid_credentials');
  END IF;

  DELETE FROM wai_admin.sessions WHERE expires_at < now();
  DELETE FROM wai_admin.login_attempts WHERE created_at < now() - interval '30 days';

  v_token := encode(extensions.gen_random_bytes(32), 'hex');
  INSERT INTO wai_admin.sessions (token_hash, admin_id, expires_at)
  VALUES (encode(extensions.digest(v_token, 'sha256'), 'hex'), v_user.id, v_expires);
  INSERT INTO wai_admin.login_attempts (username, success) VALUES (v_username, true);
  UPDATE wai_admin.users SET last_login_at = now() WHERE id = v_user.id;

  RETURN jsonb_build_object('token', v_token, 'username', v_user.username, 'expires_at', v_expires);
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_logout(p_token text)
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
  DELETE FROM wai_admin.sessions
   WHERE token_hash = encode(extensions.digest(COALESCE(p_token, ''), 'sha256'), 'hex');
$$;

-- ------------------------------------------------------------------ 6. Métricas
-- Visão geral: usuários, perfis (loja / sem loja), roteiros, atividades, bloqueios.
CREATE OR REPLACE FUNCTION public.admin_overview(p_token text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_result jsonb;
BEGIN
  PERFORM wai_admin.auth(p_token);

  WITH prof AS (
    SELECT p.onboarding_completed IS TRUE AS completed,
           (COALESCE(ca.enabled, false) OR 'sell' = ANY (COALESCE(p.goals, '{}'))) AS store_icon
      FROM public.profiles p
      LEFT JOIN public.creator_access ca ON ca.user_id = p.user_id
  ),
  store AS (
    SELECT COALESCE(l.price_cents, 0) AS price
      FROM public.itinerary_store_listing l
      JOIN public.itineraries i ON i.id = l.itinerary_id
     WHERE l.status = 'active' AND i.deleted_at IS NULL
  )
  SELECT jsonb_build_object(
    'users_total',          (SELECT count(*) FROM auth.users),
    'users_completed',      (SELECT count(*) FROM prof WHERE completed),
    'with_store_icon',      (SELECT count(*) FROM prof WHERE completed AND store_icon),
    'without_store_icon',   (SELECT count(*) FROM prof WHERE completed AND NOT store_icon),
    'creators_approved',    (SELECT count(*) FROM public.creator_access WHERE enabled),
    'waitlist_pending',     (SELECT count(*) FROM public.creator_applications a
                              WHERE NOT EXISTS (SELECT 1 FROM public.creator_access c
                                                 WHERE c.user_id = a.user_id AND c.enabled)),
    'badges',               (SELECT count(*) FROM public.profiles WHERE has_badge),
    'blocked_users',        (SELECT count(DISTINCT blocked_id) FROM public.profile_blocks),
    'blocks_total',         (SELECT count(*) FROM public.profile_blocks),
    'store_free',           (SELECT count(*) FROM store WHERE price = 0),
    'store_paid',           (SELECT count(*) FROM store WHERE price > 0),
    'personal_itineraries', (SELECT count(*) FROM public.itineraries
                              WHERE is_personal AND deleted_at IS NULL AND source_itinerary_id IS NULL),
    'activities_total',     (SELECT count(*) FROM public.itinerary_activities WHERE type = 'activity'),
    'reports_pending',      (SELECT count(*) FROM public.profile_reports WHERE status = 'pending')
                          + (SELECT count(*) FROM public.itinerary_reports WHERE status = 'pending'),
    -- Assinaturas ainda não existem no banco: todo usuário é free por enquanto.
    'premium_users',        NULL
  ) INTO v_result;

  RETURN v_result;
END;
$$;

-- Funil do cadastro: quem chegou na Home e onde parou quem não chegou.
CREATE OR REPLACE FUNCTION public.admin_signup_funnel(p_token text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_result jsonb;
BEGIN
  PERFORM wai_admin.auth(p_token);

  WITH base AS (
    SELECT u.email_confirmed_at,
           p.onboarding_completed IS TRUE AS completed,
           p.onboarding_step
      FROM auth.users u
      LEFT JOIN public.profiles p ON p.user_id = u.id
  ),
  pending AS (
    SELECT CASE
             WHEN email_confirmed_at IS NULL THEN 'email'
             WHEN onboarding_step IS NULL THEN 'unknown'
             ELSE 'step_' || onboarding_step
           END AS stage
      FROM base
     WHERE NOT completed
  )
  SELECT jsonb_build_object(
    'total',         (SELECT count(*) FROM base),
    'completed',     (SELECT count(*) FROM base WHERE completed),
    'not_completed', (SELECT count(*) FROM pending),
    'stages',        COALESCE((SELECT jsonb_agg(jsonb_build_object('stage', stage, 'count', c) ORDER BY c DESC)
                                 FROM (SELECT stage, count(*) AS c FROM pending GROUP BY stage) s), '[]'::jsonb),
    'first_steps_started',  (SELECT count(*) FROM public.user_first_steps),
    'first_steps_finished', (SELECT count(*) FROM public.user_first_steps WHERE finished_at IS NOT NULL)
  ) INTO v_result;

  RETURN v_result;
END;
$$;

-- Roteiros por destino e por país (loja ativa x todos os roteiros não excluídos).
-- Cópias de roteiros comprados não entram (source_itinerary_id).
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
  dc AS (
    SELECT d.id, d.in_store,
           COALESCE(
             NULLIF(btrim(c.country), ''),
             CASE WHEN position(',' IN d.dest) > 0 THEN NULLIF(btrim(regexp_replace(d.dest, '^.*,', '')), '') END,
             'Não identificado'
           ) AS country
      FROM d
      LEFT JOIN LATERAL (
        SELECT ci.country FROM public.cities ci
         WHERE lower(ci.name) = lower(split_part(d.dest, ',', 1))
         LIMIT 1
      ) c ON true
  )
  SELECT jsonb_build_object(
    'by_destination', COALESCE((
      SELECT jsonb_agg(jsonb_build_object('name', name, 'store', store, 'total', total) ORDER BY total DESC, name)
        FROM (SELECT min(dest) AS name,
                     count(*) FILTER (WHERE in_store) AS store,
                     count(*) AS total
                FROM d GROUP BY lower(dest)
               ORDER BY count(*) DESC LIMIT 500) x), '[]'::jsonb),
    'by_country', COALESCE((
      SELECT jsonb_agg(jsonb_build_object('name', country, 'store', store, 'total', total) ORDER BY total DESC, country)
        FROM (SELECT country,
                     count(DISTINCT id) FILTER (WHERE in_store) AS store,
                     count(DISTINCT id) AS total
                FROM dc GROUP BY country) x), '[]'::jsonb)
  ) INTO v_result;

  RETURN v_result;
END;
$$;

-- Interações: follows, favoritos, vendas, pagamentos, cupons, excluídos, avaliações, categorias.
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
    'follows',             (SELECT count(*) FROM public.profile_follows),
    'favorites',           (SELECT count(*) FROM public.favorites),
    'sales_completed',     (SELECT count(*) FROM sales),
    'sales_revenue_cents', (SELECT COALESCE(sum(COALESCE(charged_cents, gross_cents)), 0) FROM sales),
    'sales_refunded',      (SELECT count(*) FROM public.itinerary_sales WHERE status = 'refunded'),
    'itineraries_deleted', (SELECT count(*) FROM public.itineraries WHERE deleted_at IS NOT NULL),
    'payment_methods',     COALESCE((SELECT jsonb_agg(jsonb_build_object('method', method, 'count', c) ORDER BY c DESC)
                                       FROM (SELECT COALESCE(payment_method, 'UNKNOWN') AS method, count(*) AS c
                                               FROM sales GROUP BY 1) m), '[]'::jsonb),
    'coupon_sales',        (SELECT count(*) FROM sales WHERE NULLIF(btrim(coupon_code), '') IS NOT NULL),
    'coupon_discount_cents', (SELECT COALESCE(sum(discount_cents), 0) FROM sales
                               WHERE NULLIF(btrim(coupon_code), '') IS NOT NULL),
    'reviews_total',       (SELECT count(*) FROM public.itinerary_reviews),
    'reviews_avg',         (SELECT round(avg(rating)::numeric, 2) FROM public.itinerary_reviews),
    'reviews_by_star',     (SELECT jsonb_agg(jsonb_build_object('stars', s, 'count',
                                     (SELECT count(*) FROM public.itinerary_reviews r WHERE r.rating = s)) ORDER BY s DESC)
                              FROM generate_series(1, 5) AS s),
    'categories',          COALESCE((SELECT jsonb_agg(jsonb_build_object('tag', tag, 'count', c) ORDER BY c DESC)
                                       FROM (SELECT tag, count(*) AS c FROM public.category_search_events
                                              GROUP BY tag ORDER BY c DESC LIMIT 30) t), '[]'::jsonb),
    'categories_total',    (SELECT count(*) FROM public.category_search_events)
  ) INTO v_result;

  RETURN v_result;
END;
$$;

-- Viajantes: interesses do onboarding e países visitados.
CREATE OR REPLACE FUNCTION public.admin_traveler_stats(p_token text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_result jsonb;
BEGIN
  PERFORM wai_admin.auth(p_token);

  SELECT jsonb_build_object(
    'interests', COALESCE((SELECT jsonb_agg(jsonb_build_object('name', name, 'count', c) ORDER BY c DESC, name)
                             FROM (SELECT btrim(i) AS name, count(DISTINCT p.user_id) AS c
                                     FROM public.profiles p, unnest(p.interests) AS i
                                    WHERE btrim(i) <> ''
                                    GROUP BY btrim(i)) x), '[]'::jsonb),
    'visited_countries', (SELECT count(DISTINCT upper(country_code)) FROM public.visited_places),
    'visited_places',    (SELECT count(*) FROM public.visited_places),
    'visited_travelers', (SELECT count(DISTINCT user_id) FROM public.visited_places),
    'visited_by_country', COALESCE((SELECT jsonb_agg(jsonb_build_object('code', code, 'users', users, 'places', places) ORDER BY users DESC, code)
                                      FROM (SELECT upper(country_code) AS code,
                                                   count(DISTINCT user_id) AS users,
                                                   count(*) AS places
                                              FROM public.visited_places GROUP BY 1) v), '[]'::jsonb)
  ) INTO v_result;

  RETURN v_result;
END;
$$;

-- ------------------------------------------------------------------ 7. Usuários
CREATE OR REPLACE FUNCTION wai_admin.like_pattern(p_search text)
RETURNS text
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT CASE
    WHEN NULLIF(btrim(COALESCE(p_search, '')), '') IS NULL THEN NULL
    ELSE '%' || replace(replace(replace(lower(ltrim(btrim(p_search), '@')), '\', '\\'), '%', '\%'), '_', '\_') || '%'
  END;
$$;
REVOKE ALL ON FUNCTION wai_admin.like_pattern(text) FROM PUBLIC, anon, authenticated;

-- Lista paginada (máx. 100 por página) com busca por nome, @ ou e-mail.
CREATE OR REPLACE FUNCTION public.admin_list_users(
  p_token  text,
  p_search text DEFAULT NULL,
  p_limit  integer DEFAULT 20,
  p_offset integer DEFAULT 0
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_pat    text := wai_admin.like_pattern(p_search);
  v_limit  integer := LEAST(GREATEST(COALESCE(p_limit, 20), 1), 100);
  v_offset integer := GREATEST(COALESCE(p_offset, 0), 0);
  v_total  bigint;
  v_items  jsonb;
BEGIN
  PERFORM wai_admin.auth(p_token);

  SELECT count(*) INTO v_total
    FROM public.profiles p
   WHERE v_pat IS NULL
      OR lower(p.name) LIKE v_pat OR p.username LIKE v_pat OR lower(p.email) LIKE v_pat;

  SELECT COALESCE(jsonb_agg(row_to_json(x)::jsonb ORDER BY x.created_at DESC), '[]'::jsonb) INTO v_items
    FROM (
      SELECT p.user_id, p.name, p.username, p.email, p.avatar_url, p.created_at,
             p.onboarding_completed IS TRUE AS onboarding_completed,
             p.has_badge,
             COALESCE(ca.enabled, false) AS is_creator,
             'sell' = ANY (COALESCE(p.goals, '{}')) AS wants_to_sell,
             u.last_sign_in_at
        FROM public.profiles p
        LEFT JOIN public.creator_access ca ON ca.user_id = p.user_id
        LEFT JOIN auth.users u ON u.id = p.user_id
       WHERE v_pat IS NULL
          OR lower(p.name) LIKE v_pat OR p.username LIKE v_pat OR lower(p.email) LIKE v_pat
       ORDER BY p.created_at DESC
       LIMIT v_limit OFFSET v_offset
    ) x;

  RETURN jsonb_build_object('total', v_total, 'items', v_items);
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_set_badge(p_token text, p_user_id uuid, p_value boolean)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_admin uuid := wai_admin.auth(p_token);
BEGIN
  UPDATE public.profiles SET has_badge = COALESCE(p_value, false) WHERE user_id = p_user_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'user_not_found'; END IF;

  INSERT INTO wai_admin.audit_log (admin_id, action, target_id, details)
  VALUES (v_admin, 'set_badge', p_user_id, jsonb_build_object('value', COALESCE(p_value, false)));

  RETURN jsonb_build_object('ok', true, 'has_badge', COALESCE(p_value, false));
END;
$$;

-- Exclusão definitiva: pede a senha do admin de novo. auth.users em CASCADE limpa o resto.
CREATE OR REPLACE FUNCTION public.admin_delete_user(p_token text, p_user_id uuid, p_password text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_admin   uuid := wai_admin.auth(p_token);
  v_profile jsonb;
BEGIN
  IF NOT wai_admin.check_password(v_admin, p_password) THEN
    RAISE EXCEPTION 'invalid_password' USING ERRCODE = '28P01';
  END IF;

  SELECT jsonb_build_object('name', name, 'username', username, 'email', email) INTO v_profile
    FROM public.profiles WHERE user_id = p_user_id;

  DELETE FROM auth.users WHERE id = p_user_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'user_not_found'; END IF;

  INSERT INTO wai_admin.audit_log (admin_id, action, target_id, details)
  VALUES (v_admin, 'delete_user', p_user_id, COALESCE(v_profile, '{}'::jsonb));

  RETURN jsonb_build_object('ok', true);
END;
$$;

-- ------------------------------------------------------------------ 8. Lista de espera de criadores
-- p_status: pending (padrão) | approved | all. Fila em ordem de chegada.
CREATE OR REPLACE FUNCTION public.admin_list_waitlist(
  p_token  text,
  p_status text DEFAULT 'pending',
  p_search text DEFAULT NULL,
  p_limit  integer DEFAULT 20,
  p_offset integer DEFAULT 0
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_status text := COALESCE(NULLIF(p_status, ''), 'pending');
  v_pat    text := wai_admin.like_pattern(p_search);
  v_limit  integer := LEAST(GREATEST(COALESCE(p_limit, 20), 1), 100);
  v_offset integer := GREATEST(COALESCE(p_offset, 0), 0);
  v_total  bigint;
  v_items  jsonb;
BEGIN
  PERFORM wai_admin.auth(p_token);

  SELECT count(*) INTO v_total
    FROM public.creator_applications a
    JOIN public.profiles p ON p.user_id = a.user_id
    LEFT JOIN public.creator_access ca ON ca.user_id = a.user_id
   WHERE (v_status = 'all'
          OR (v_status = 'approved' AND COALESCE(ca.enabled, false))
          OR (v_status = 'pending' AND NOT COALESCE(ca.enabled, false)))
     AND (v_pat IS NULL OR lower(p.name) LIKE v_pat OR p.username LIKE v_pat OR lower(p.email) LIKE v_pat);

  SELECT COALESCE(jsonb_agg(row_to_json(x)::jsonb ORDER BY x.applied_at), '[]'::jsonb) INTO v_items
    FROM (
      SELECT a.user_id, p.name, p.username, p.email, p.avatar_url,
             a.created_at AS applied_at,
             a.itinerary_types, a.social_network, a.social_handle, a.motivation, a.destinations,
             COALESCE(ca.enabled, false) AS approved,
             ca.enabled_at AS approved_at,
             p.has_badge
        FROM public.creator_applications a
        JOIN public.profiles p ON p.user_id = a.user_id
        LEFT JOIN public.creator_access ca ON ca.user_id = a.user_id
       WHERE (v_status = 'all'
              OR (v_status = 'approved' AND COALESCE(ca.enabled, false))
              OR (v_status = 'pending' AND NOT COALESCE(ca.enabled, false)))
         AND (v_pat IS NULL OR lower(p.name) LIKE v_pat OR p.username LIKE v_pat OR lower(p.email) LIKE v_pat)
       ORDER BY a.created_at
       LIMIT v_limit OFFSET v_offset
    ) x;

  RETURN jsonb_build_object('total', v_total, 'items', v_items);
END;
$$;

-- Libera (ou revoga) o acesso de criador. Ao liberar, dá o selo junto (p_grant_badge),
-- como era antes do portal: todo criador liberado tinha o selo.
CREATE OR REPLACE FUNCTION public.admin_set_creator(
  p_token       text,
  p_user_id     uuid,
  p_enabled     boolean,
  p_grant_badge boolean DEFAULT true
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_admin   uuid := wai_admin.auth(p_token);
  v_enabled boolean := COALESCE(p_enabled, false);
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE user_id = p_user_id) THEN
    RAISE EXCEPTION 'user_not_found';
  END IF;

  INSERT INTO public.creator_access (user_id, enabled, enabled_at, note)
  VALUES (p_user_id, v_enabled, CASE WHEN v_enabled THEN now() END, 'via portal admin')
  ON CONFLICT (user_id) DO UPDATE
     SET enabled    = EXCLUDED.enabled,
         enabled_at = CASE WHEN EXCLUDED.enabled THEN now() ELSE public.creator_access.enabled_at END,
         note       = EXCLUDED.note;

  IF v_enabled AND COALESCE(p_grant_badge, true) THEN
    UPDATE public.profiles SET has_badge = true WHERE user_id = p_user_id;
  END IF;

  INSERT INTO wai_admin.audit_log (admin_id, action, target_id, details)
  VALUES (v_admin, 'set_creator', p_user_id,
          jsonb_build_object('enabled', v_enabled, 'grant_badge', v_enabled AND COALESCE(p_grant_badge, true)));

  RETURN jsonb_build_object('ok', true, 'enabled', v_enabled);
END;
$$;

-- ------------------------------------------------------------------ 9. Denúncias
-- p_status: pending | resolved | dismissed | all.  p_kind: profile | itinerary | all.
-- Cada denúncia vem com insumos para a análise (dados do denunciante e do alvo).
CREATE OR REPLACE FUNCTION public.admin_list_reports(
  p_token  text,
  p_status text DEFAULT 'pending',
  p_kind   text DEFAULT 'all',
  p_limit  integer DEFAULT 20,
  p_offset integer DEFAULT 0
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_status text := COALESCE(NULLIF(p_status, ''), 'pending');
  v_kind   text := COALESCE(NULLIF(p_kind, ''), 'all');
  v_limit  integer := LEAST(GREATEST(COALESCE(p_limit, 20), 1), 100);
  v_offset integer := GREATEST(COALESCE(p_offset, 0), 0);
  v_total  bigint;
  v_items  jsonb;
BEGIN
  PERFORM wai_admin.auth(p_token);

  SELECT
    (CASE WHEN v_kind IN ('all', 'profile')
          THEN (SELECT count(*) FROM public.profile_reports WHERE v_status = 'all' OR status = v_status) ELSE 0 END)
  + (CASE WHEN v_kind IN ('all', 'itinerary')
          THEN (SELECT count(*) FROM public.itinerary_reports WHERE v_status = 'all' OR status = v_status) ELSE 0 END)
  INTO v_total;

  WITH r AS (
    SELECT pr.id, 'profile'::text AS kind, pr.reporter_id, pr.reason, pr.details, pr.status, pr.created_at,
           pr.reported_id AS target_user, NULL::uuid AS target_itinerary
      FROM public.profile_reports pr
     WHERE v_kind IN ('all', 'profile') AND (v_status = 'all' OR pr.status = v_status)
    UNION ALL
    SELECT ir.id, 'itinerary'::text, ir.reporter_id, ir.reason, ir.details, ir.status, ir.created_at,
           NULL::uuid, ir.itinerary_id
      FROM public.itinerary_reports ir
     WHERE v_kind IN ('all', 'itinerary') AND (v_status = 'all' OR ir.status = v_status)
  ),
  page AS (
    SELECT * FROM r ORDER BY created_at DESC LIMIT v_limit OFFSET v_offset
  )
  SELECT COALESCE(jsonb_agg(jsonb_build_object(
    'id', f.id,
    'kind', f.kind,
    'reason', f.reason,
    'details', f.details,
    'status', f.status,
    'created_at', f.created_at,
    'reporter', (
      SELECT jsonb_build_object(
        'user_id', p.user_id, 'name', p.name, 'username', p.username,
        'reports_made', (SELECT count(*) FROM public.profile_reports x WHERE x.reporter_id = p.user_id)
                      + (SELECT count(*) FROM public.itinerary_reports y WHERE y.reporter_id = p.user_id))
        FROM public.profiles p WHERE p.user_id = f.reporter_id),
    'profile', CASE WHEN f.kind = 'profile' THEN (
      SELECT jsonb_build_object(
        'user_id', p.user_id, 'name', p.name, 'username', p.username, 'email', p.email,
        'avatar_url', p.avatar_url, 'bio', p.bio, 'location', p.location,
        'instagram', p.instagram, 'website', p.website,
        'created_at', p.created_at, 'followers_count', p.followers_count,
        'has_badge', p.has_badge,
        'is_creator', COALESCE((SELECT enabled FROM public.creator_access c WHERE c.user_id = p.user_id), false),
        'reports_received', (SELECT count(*) FROM public.profile_reports x WHERE x.reported_id = p.user_id),
        'blocked_by', (SELECT count(*) FROM public.profile_blocks b WHERE b.blocked_id = p.user_id),
        'store_itineraries', (SELECT count(*) FROM public.itinerary_store_listing l
                               WHERE l.seller_id = p.user_id AND l.status = 'active'))
        FROM public.profiles p WHERE p.user_id = f.target_user) END,
    'itinerary', CASE WHEN f.kind = 'itinerary' THEN (
      SELECT jsonb_build_object(
        'id', i.id, 'title', i.title, 'destinations', i.destinations,
        'cover_image_url', i.cover_image_url, 'is_personal', i.is_personal,
        'created_at', i.created_at, 'deleted_at', i.deleted_at,
        'activities', (SELECT count(*) FROM public.itinerary_activities a WHERE a.itinerary_id = i.id),
        'reports_received', (SELECT count(*) FROM public.itinerary_reports x WHERE x.itinerary_id = i.id),
        'owner', (SELECT jsonb_build_object('user_id', o.user_id, 'name', o.name, 'username', o.username)
                    FROM public.profiles o WHERE o.user_id = i.user_id),
        'listing', (SELECT jsonb_build_object(
                      'title', l.listed_title, 'description', l.listed_description, 'tags', l.tags,
                      'price_cents', l.price_cents, 'status', l.status, 'avg_rating', l.avg_rating,
                      'review_count', l.review_count, 'sales_count', l.sales_count)
                      FROM public.itinerary_store_listing l WHERE l.itinerary_id = i.id))
        FROM public.itineraries i WHERE i.id = f.target_itinerary) END
  ) ORDER BY f.created_at DESC), '[]'::jsonb) INTO v_items
  FROM page f;

  RETURN jsonb_build_object('total', v_total, 'items', v_items);
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_set_report_status(
  p_token     text,
  p_kind      text,
  p_report_id uuid,
  p_status    text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_admin uuid := wai_admin.auth(p_token);
BEGIN
  IF p_status NOT IN ('pending', 'resolved', 'dismissed') THEN
    RAISE EXCEPTION 'invalid_status';
  END IF;

  -- (denunciante, alvo, status) é único: se já existe uma igual no status novo, esta vira duplicata.
  IF p_kind = 'profile' THEN
    BEGIN
      UPDATE public.profile_reports SET status = p_status WHERE id = p_report_id;
    EXCEPTION WHEN unique_violation THEN
      DELETE FROM public.profile_reports WHERE id = p_report_id;
    END;
  ELSIF p_kind = 'itinerary' THEN
    BEGIN
      UPDATE public.itinerary_reports SET status = p_status WHERE id = p_report_id;
    EXCEPTION WHEN unique_violation THEN
      DELETE FROM public.itinerary_reports WHERE id = p_report_id;
    END;
  ELSE
    RAISE EXCEPTION 'invalid_kind';
  END IF;

  INSERT INTO wai_admin.audit_log (admin_id, action, target_id, details)
  VALUES (v_admin, 'set_report_status', p_report_id, jsonb_build_object('kind', p_kind, 'status', p_status));

  RETURN jsonb_build_object('ok', true);
END;
$$;

-- ------------------------------------------------------------------ 10. Permissões das RPCs
-- O portal chama com a chave anon; quem protege é o token de sessão validado em cada função.
DO $$
DECLARE
  fn text;
BEGIN
  FOREACH fn IN ARRAY ARRAY[
    'public.admin_login(text, text)',
    'public.admin_logout(text)',
    'public.admin_overview(text)',
    'public.admin_signup_funnel(text)',
    'public.admin_itinerary_stats(text)',
    'public.admin_engagement_stats(text)',
    'public.admin_traveler_stats(text)',
    'public.admin_list_users(text, text, integer, integer)',
    'public.admin_set_badge(text, uuid, boolean)',
    'public.admin_delete_user(text, uuid, text)',
    'public.admin_list_waitlist(text, text, text, integer, integer)',
    'public.admin_set_creator(text, uuid, boolean, boolean)',
    'public.admin_list_reports(text, text, text, integer, integer)',
    'public.admin_set_report_status(text, text, uuid, text)'
  ] LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC', fn);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO anon, authenticated', fn);
  END LOOP;
END $$;

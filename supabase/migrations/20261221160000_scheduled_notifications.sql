-- Notificações (fase 3, 2ª entrega): eventos agendados (pg_cron) + marco de avaliações.
-- Textos e horários do Figma › Notification. Horários no fuso de Brasília (o banco não guarda
-- o fuso do destino nem do usuário); o cron roda em UTC (Brasília = UTC-3, sem horário de verão).
-- Toda função deduplica olhando a própria tabela `notifications`: rodar de novo não repete aviso.

-- ------------------------------------------------------------------ apoio
CREATE INDEX IF NOT EXISTS idx_notifications_user_type_created
  ON public.notifications (user_id, type, created_at DESC);

CREATE OR REPLACE FUNCTION public.notif_local_today()
RETURNS date LANGUAGE sql STABLE
AS $$ SELECT (now() AT TIME ZONE 'America/Sao_Paulo')::date; $$;

-- "Dia" de seguidores: das 20h de um dia às 20h do seguinte (o resumo sai às 20h).
CREATE OR REPLACE FUNCTION public.notif_follow_window_start()
RETURNS timestamptz LANGUAGE sql STABLE
AS $$
  SELECT (date_trunc('day', (now() AT TIME ZONE 'America/Sao_Paulo') - interval '20 hours')
          + interval '20 hours') AT TIME ZONE 'America/Sao_Paulo';
$$;

-- Dono + participantes de um roteiro pessoal.
CREATE OR REPLACE FUNCTION public.notif_itinerary_people(p_itinerary uuid)
RETURNS SETOF uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT user_id FROM public.itineraries WHERE id = p_itinerary
  UNION
  SELECT user_id FROM public.itinerary_members WHERE itinerary_id = p_itinerary;
$$;

-- "09:00" → "9h", "09:30" → "9h30"; vazio se não reconhecer.
CREATE OR REPLACE FUNCTION public.notif_hour(p_time text)
RETURNS text LANGUAGE sql IMMUTABLE
AS $$
  SELECT CASE
    WHEN COALESCE(p_time, '') ~ '^\d{1,2}:\d{2}' THEN
      (split_part(p_time, ':', 1))::integer || 'h' ||
      CASE WHEN left(split_part(p_time, ':', 2), 2) = '00' THEN '' ELSE left(split_part(p_time, ':', 2), 2) END
    ELSE ''
  END;
$$;

-- Roteiros de viagem candidatos a lembrete: pessoais, com data, não excluídos e fora da loja.
CREATE OR REPLACE VIEW public.notif_trip_itineraries AS
  SELECT i.id, i.title, i.cover_image_url, i.start_date,
         COALESCE(i.end_date, i.start_date) AS end_date,
         i.destinations, i.source_itinerary_id
    FROM public.itineraries i
   WHERE i.start_date IS NOT NULL
     AND i.deleted_at IS NULL
     AND NOT EXISTS (SELECT 1 FROM public.itinerary_store_listing l WHERE l.itinerary_id = i.id);
REVOKE ALL ON public.notif_trip_itineraries FROM PUBLIC, anon, authenticated;

REVOKE EXECUTE ON FUNCTION public.notif_itinerary_people(uuid) FROM PUBLIC, anon, authenticated;

-- ------------------------------------------------------------------ Compras: Pix expirando
-- A cada minuto. Pix gerado e não pago, faltando ≤ 10 min (o Pix vale 30 min).
CREATE OR REPLACE FUNCTION public.notify_pix_expiring()
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE r record; v_sent integer := 0;
BEGIN
  FOR r IN
    SELECT s.id, s.buyer_id, s.seller_id, s.itinerary_id, s.gross_cents,
           COALESCE(NULLIF(l.listed_title, ''), NULLIF(i.title, ''), 'seu roteiro') AS title,
           COALESCE(i.cover_image_url, '') AS cover, COALESCE(l.price_cents, s.gross_cents) AS price
      FROM public.itinerary_sales s
      JOIN public.itineraries i ON i.id = s.itinerary_id
      LEFT JOIN public.itinerary_store_listing l ON l.itinerary_id = s.itinerary_id
     WHERE s.status = 'pending' AND s.payment_method = 'PIX'
       AND s.expires_at > now() AND s.expires_at <= now() + interval '10 minutes'
       AND s.created_at <= now() - interval '5 minutes'
       AND NOT EXISTS (
         SELECT 1 FROM public.notifications n
          WHERE n.user_id = s.buyer_id AND n.type = 'pix_expiring' AND n.metadata->>'saleId' = s.id::text)
  LOOP
    PERFORM public.notify_user(
      r.buyer_id, NULL, 'pix_expiring',
      'Seu Pix expira em 10 minutos',
      'Conclua o pagamento para garantir o roteiro ' || public.notif_quote(r.title, 50) || '.',
      jsonb_build_object('saleId', r.id, 'itineraryId', r.itinerary_id, 'itineraryTitle', r.title,
        'itineraryCover', r.cover, 'priceCents', COALESCE(r.price, 0),
        'authorName', public.notif_display_name(r.seller_id), 'authorAvatar', public.notif_avatar(r.seller_id))
    );
    v_sent := v_sent + 1;
  END LOOP;
  RETURN v_sent;
END;
$$;

-- ------------------------------------------------------------------ Vendas: saldo liberado
-- Todo dia às 9h. Avisa quando alguma venda terminou a carência; o valor é o total disponível.
ALTER TABLE public.creator_ledger ADD COLUMN IF NOT EXISTS release_notified_at timestamptz;

-- Não avisar retroativamente o que já foi liberado antes desta migration.
UPDATE public.creator_ledger
   SET release_notified_at = now()
 WHERE release_notified_at IS NULL AND available_at <= now();

CREATE OR REPLACE FUNCTION public.notify_balance_released()
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE r record; v_sent integer := 0;
BEGIN
  FOR r IN
    SELECT creator_id FROM public.creator_ledger
     WHERE status IN ('pending_hold', 'available') AND available_at <= now()
       AND release_notified_at IS NULL AND net_cents > 0
     GROUP BY creator_id
  LOOP
    PERFORM public.notify_user(
      r.creator_id, NULL, 'balance_released',
      'Saldo liberado para resgate',
      'Você já pode resgatar ' || public.notif_brl(t.total) || ' das suas vendas.',
      jsonb_build_object('amountCents', t.total)
    )
    FROM (
      SELECT COALESCE(sum(net_cents), 0)::integer AS total FROM public.creator_ledger
       WHERE creator_id = r.creator_id AND net_cents > 0
         AND (status = 'available' OR (status = 'pending_hold' AND available_at <= now()))
    ) t
    WHERE t.total > 0;

    UPDATE public.creator_ledger SET release_notified_at = now()
     WHERE creator_id = r.creator_id AND release_notified_at IS NULL
       AND status IN ('pending_hold', 'available') AND available_at <= now();
    v_sent := v_sent + 1;
  END LOOP;
  RETURN v_sent;
END;
$$;

-- ------------------------------------------------------------------ Lembretes de viagem
-- 10h: 3 dias antes, com checklist incompleto.
CREATE OR REPLACE FUNCTION public.notify_trip_packing()
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE r record; v_user uuid; v_sent integer := 0;
BEGIN
  FOR r IN
    SELECT t.*, (SELECT count(*) FROM public.itinerary_checklist_items c
                  WHERE c.itinerary_id = t.id AND NOT c.checked)::integer AS pending
      FROM public.notif_trip_itineraries t
     WHERE t.start_date = public.notif_local_today() + 3
  LOOP
    CONTINUE WHEN r.pending = 0;
    FOR v_user IN SELECT * FROM public.notif_itinerary_people(r.id) LOOP
      CONTINUE WHEN EXISTS (
        SELECT 1 FROM public.notifications n
         WHERE n.user_id = v_user AND n.type = 'trip_packing'
           AND n.metadata->>'itineraryId' = r.id::text AND n.metadata->>'startDate' = r.start_date::text);
      PERFORM public.notify_user(
        v_user, NULL, 'trip_packing',
        'Já fez a mala?',
        public.notif_quote(r.title, 40) || ' começa em 3 dias e ainda ' ||
          CASE WHEN r.pending = 1 THEN 'falta 1 item' ELSE 'faltam ' || r.pending || ' itens' END || ' do checklist.',
        jsonb_build_object('itineraryId', r.id, 'itineraryTitle', COALESCE(NULLIF(r.title, ''), 'seu roteiro'),
          'itineraryCover', COALESCE(r.cover_image_url, ''), 'count', r.pending, 'startDate', r.start_date)
      );
      v_sent := v_sent + 1;
    END LOOP;
  END LOOP;
  RETURN v_sent;
END;
$$;

-- 19h: véspera da viagem.
CREATE OR REPLACE FUNCTION public.notify_trip_starts_tomorrow()
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE r record; v_user uuid; v_sent integer := 0;
BEGIN
  FOR r IN
    SELECT * FROM public.notif_trip_itineraries WHERE start_date = public.notif_local_today() + 1
  LOOP
    FOR v_user IN SELECT * FROM public.notif_itinerary_people(r.id) LOOP
      CONTINUE WHEN EXISTS (
        SELECT 1 FROM public.notifications n
         WHERE n.user_id = v_user AND n.type = 'trip_starts_tomorrow'
           AND n.metadata->>'itineraryId' = r.id::text AND n.metadata->>'startDate' = r.start_date::text);
      PERFORM public.notify_user(
        v_user, NULL, 'trip_starts_tomorrow',
        'Sua viagem começa amanhã ✈️',
        'Confira o que está planejado para o primeiro dia de ' || public.notif_quote(r.title, 45) || '.',
        jsonb_build_object('itineraryId', r.id, 'itineraryTitle', COALESCE(NULLIF(r.title, ''), 'seu roteiro'),
          'itineraryCover', COALESCE(r.cover_image_url, ''), 'startDate', r.start_date, 'dayNumber', 1)
      );
      v_sent := v_sent + 1;
    END LOOP;
  END LOOP;
  RETURN v_sent;
END;
$$;

-- 8h: todo dia da viagem.
CREATE OR REPLACE FUNCTION public.notify_trip_day()
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  r record; v_user uuid; v_sent integer := 0;
  v_day integer; v_places integer; v_first text; v_time text; v_city text; v_title text; v_body text;
BEGIN
  FOR r IN
    SELECT * FROM public.notif_trip_itineraries
     WHERE public.notif_local_today() BETWEEN start_date AND end_date
  LOOP
    v_day := public.notif_local_today() - r.start_date + 1;

    SELECT count(*) FILTER (WHERE a.type = 'activity')::integer INTO v_places
      FROM public.itinerary_activities a WHERE a.itinerary_id = r.id AND a.day = v_day;

    v_first := NULL; v_time := NULL; v_city := NULL;
    SELECT COALESCE(NULLIF(btrim(a.label), ''), NULLIF(btrim(p.name), ''), NULLIF(btrim(a.metadata->>'name'), '')),
           public.notif_hour(a.metadata->>'startTime'),
           COALESCE(NULLIF(btrim(a.metadata->>'city'), ''), NULLIF(btrim(p.city), ''))
      INTO v_first, v_time, v_city
      FROM public.itinerary_activities a
      LEFT JOIN public.places p ON p.id = a.place_id
     WHERE a.itinerary_id = r.id AND a.day = v_day AND a.type = 'activity'
     ORDER BY a.position
     LIMIT 1;

    v_city := COALESCE(v_city, NULLIF(btrim(r.destinations[1]), ''));
    v_title := CASE
      WHEN v_city IS NOT NULL AND length('Hoje é dia ' || v_day || ' em ' || v_city) <= 30
        THEN 'Hoje é dia ' || v_day || ' em ' || v_city
      ELSE 'Hoje é dia ' || v_day || ' da sua viagem' END;
    v_body := CASE
      WHEN COALESCE(v_places, 0) = 0 OR v_first IS NULL
        THEN 'Confira o que está planejado para hoje em ' || public.notif_quote(r.title, 45) || '.'
      ELSE
        CASE WHEN v_places = 1 THEN 'Você tem 1 lugar para conhecer: ' || left(v_first, 50)
             ELSE 'Você tem ' || v_places || ' lugares para conhecer. O primeiro é ' || left(v_first, 40) END ||
        CASE WHEN COALESCE(v_time, '') <> '' THEN ', às ' || v_time ELSE '' END || '.'
    END;

    FOR v_user IN SELECT * FROM public.notif_itinerary_people(r.id) LOOP
      CONTINUE WHEN EXISTS (
        SELECT 1 FROM public.notifications n
         WHERE n.user_id = v_user AND n.type = 'trip_day'
           AND n.metadata->>'itineraryId' = r.id::text
           AND n.metadata->>'tripDate' = public.notif_local_today()::text);
      PERFORM public.notify_user(
        v_user, NULL, 'trip_day', v_title, v_body,
        jsonb_build_object('itineraryId', r.id, 'itineraryTitle', COALESCE(NULLIF(r.title, ''), 'seu roteiro'),
          'itineraryCover', COALESCE(r.cover_image_url, ''), 'dayNumber', v_day,
          'destination', COALESCE(v_city, ''), 'count', COALESCE(v_places, 0),
          'tripDate', public.notif_local_today())
      );
      v_sent := v_sent + 1;
    END LOOP;
  END LOOP;
  RETURN v_sent;
END;
$$;

-- 10h: 2 dias depois do fim da viagem, para roteiro comprado ainda sem avaliação. Envio único.
CREATE OR REPLACE FUNCTION public.notify_review_request()
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE r record; v_sent integer := 0;
BEGIN
  FOR r IN
    SELECT DISTINCT ON (c.user_id, s.itinerary_id)
           c.user_id AS buyer_id, s.itinerary_id AS store_id, s.seller_id,
           COALESCE(NULLIF(l.listed_title, ''), NULLIF(si.title, ''), 'seu roteiro') AS title,
           COALESCE(si.cover_image_url, '') AS cover, COALESCE(l.price_cents, 0) AS price
      FROM public.notif_trip_itineraries t
      JOIN public.itineraries c ON c.id = t.id
      JOIN public.itinerary_sales s
        ON s.buyer_id = c.user_id AND s.itinerary_id = t.source_itinerary_id AND s.status = 'completed'
      JOIN public.itineraries si ON si.id = s.itinerary_id
      LEFT JOIN public.itinerary_store_listing l ON l.itinerary_id = s.itinerary_id
     WHERE t.end_date = public.notif_local_today() - 2
       AND NOT EXISTS (SELECT 1 FROM public.itinerary_reviews rv
                        WHERE rv.itinerary_id = s.itinerary_id AND rv.user_id = c.user_id)
       AND NOT EXISTS (SELECT 1 FROM public.notifications n
                        WHERE n.user_id = c.user_id AND n.type = 'review_request'
                          AND n.metadata->>'itineraryId' = s.itinerary_id::text)
  LOOP
    PERFORM public.notify_user(
      r.buyer_id, NULL, 'review_request',
      'Como foi a sua viagem?',
      'Avalie o roteiro ' || public.notif_quote(r.title, 45) || ' e ajude outras pessoas a escolher.',
      jsonb_build_object('itineraryId', r.store_id, 'itineraryTitle', r.title, 'itineraryCover', r.cover,
        'priceCents', r.price,
        'authorName', public.notif_display_name(r.seller_id), 'authorAvatar', public.notif_avatar(r.seller_id))
    );
    v_sent := v_sent + 1;
  END LOOP;
  RETURN v_sent;
END;
$$;

-- ------------------------------------------------------------------ Conta: seguidores
-- Até 3 seguidores no "dia" (20h→20h): aviso individual. A partir do 4º, só o resumo das 20h.
CREATE OR REPLACE FUNCTION public.handle_profile_follow_created()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE v_today integer;
BEGIN
  UPDATE public.profiles SET following_count = following_count + 1 WHERE user_id = NEW.follower_id;
  UPDATE public.profiles SET followers_count = followers_count + 1 WHERE user_id = NEW.following_id;

  SELECT count(*) INTO v_today FROM public.profile_follows
   WHERE following_id = NEW.following_id AND created_at >= public.notif_follow_window_start();

  IF v_today <= 3 AND NOT EXISTS (
    SELECT 1 FROM public.notifications
     WHERE user_id = NEW.following_id AND actor_id = NEW.follower_id
       AND type = 'follow' AND created_at > now() - interval '24 hours'
  ) THEN
    PERFORM public.notify_user(
      NEW.following_id, NEW.follower_id, 'follow',
      'Novo seguidor',
      public.notif_first_name(NEW.follower_id) || ' começou a seguir você. Veja o perfil.',
      jsonb_build_object('actorId', NEW.follower_id,
        'actorName', public.notif_display_name(NEW.follower_id), 'actorAvatar', public.notif_avatar(NEW.follower_id))
    );
  END IF;
  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.handle_profile_follow_created() FROM PUBLIC, anon, authenticated;

-- 20h: resumo de quem passou de 3 seguidores nas últimas 24 h.
CREATE OR REPLACE FUNCTION public.notify_followers_digest()
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_end timestamptz := public.notif_follow_window_start();
  v_start timestamptz := public.notif_follow_window_start() - interval '24 hours';
  r record; v_others integer; v_sent integer := 0;
BEGIN
  FOR r IN
    SELECT DISTINCT ON (f.following_id) f.following_id AS user_id, f.follower_id AS last_follower, c.total
      FROM public.profile_follows f
      JOIN (SELECT following_id, count(*)::integer AS total FROM public.profile_follows
             WHERE created_at >= v_start AND created_at < v_end
             GROUP BY following_id HAVING count(*) > 3) c ON c.following_id = f.following_id
     WHERE f.created_at >= v_start AND f.created_at < v_end
     ORDER BY f.following_id, f.created_at DESC
  LOOP
    CONTINUE WHEN EXISTS (
      SELECT 1 FROM public.notifications n
       WHERE n.user_id = r.user_id AND n.type = 'followers_digest' AND n.created_at >= v_end);
    v_others := r.total - 1;
    PERFORM public.notify_user(
      r.user_id, NULL, 'followers_digest',
      'Novos seguidores',
      public.notif_first_name(r.last_follower) || ' e mais ' || v_others ||
        CASE WHEN v_others = 1 THEN ' pessoa começaram' ELSE ' pessoas começaram' END || ' a seguir você hoje.',
      jsonb_build_object('actorId', r.last_follower, 'count', v_others,
        'actorName', public.notif_display_name(r.last_follower), 'actorAvatar', public.notif_avatar(r.last_follower))
    );
    v_sent := v_sent + 1;
  END LOOP;
  RETURN v_sent;
END;
$$;

-- ------------------------------------------------------------------ Vendas: marco de avaliações
CREATE OR REPLACE FUNCTION public.handle_review_milestone_notifications()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE v_count integer; v_owner uuid; v_title text; v_cover text; v_price integer;
BEGIN
  SELECT count(*) INTO v_count FROM public.itinerary_reviews WHERE itinerary_id = NEW.itinerary_id;
  IF v_count NOT IN (10, 25, 50, 100, 250, 500) THEN RETURN NEW; END IF;

  SELECT COALESCE(l.seller_id, i.user_id),
         COALESCE(NULLIF(l.listed_title, ''), NULLIF(i.title, ''), 'seu roteiro'),
         COALESCE(i.cover_image_url, ''), COALESCE(l.price_cents, 0)
    INTO v_owner, v_title, v_cover, v_price
    FROM public.itineraries i
    LEFT JOIN public.itinerary_store_listing l ON l.itinerary_id = i.id
   WHERE i.id = NEW.itinerary_id;

  IF EXISTS (SELECT 1 FROM public.notifications n
              WHERE n.user_id = v_owner AND n.type = 'review_milestone'
                AND n.metadata->>'itineraryId' = NEW.itinerary_id::text
                AND (n.metadata->>'count')::integer = v_count) THEN
    RETURN NEW;
  END IF;

  PERFORM public.notify_user(
    v_owner, NULL, 'review_milestone',
    'Seu roteiro tem ' || v_count || ' avaliações',
    public.notif_quote(v_title, 45) || ' chegou a ' || v_count || ' avaliações. Veja o que estão dizendo.',
    jsonb_build_object('itineraryId', NEW.itinerary_id, 'itineraryTitle', v_title, 'itineraryCover', v_cover,
      'priceCents', v_price, 'count', v_count,
      'authorName', public.notif_display_name(v_owner), 'authorAvatar', public.notif_avatar(v_owner))
  );
  RETURN NEW;
EXCEPTION WHEN OTHERS THEN
  RAISE WARNING '[notifications] review milestone % falhou: %', NEW.id, SQLERRM;
  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.handle_review_milestone_notifications() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS trg_review_milestone_notifications ON public.itinerary_reviews;
CREATE TRIGGER trg_review_milestone_notifications
AFTER INSERT ON public.itinerary_reviews
FOR EACH ROW EXECUTE FUNCTION public.handle_review_milestone_notifications();

-- ------------------------------------------------------------------ permissões
REVOKE EXECUTE ON FUNCTION public.notify_pix_expiring() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.notify_balance_released() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.notify_trip_packing() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.notify_trip_starts_tomorrow() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.notify_trip_day() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.notify_review_request() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.notify_followers_digest() FROM PUBLIC, anon, authenticated;

-- ------------------------------------------------------------------ agenda (UTC)
CREATE EXTENSION IF NOT EXISTS pg_cron;

SELECT cron.schedule('notif-pix-expiring',       '* * * * *',  $$SELECT public.notify_pix_expiring()$$);
SELECT cron.schedule('notif-trip-day',           '0 11 * * *', $$SELECT public.notify_trip_day()$$);             -- 8h
SELECT cron.schedule('notif-balance-released',   '0 12 * * *', $$SELECT public.notify_balance_released()$$);     -- 9h
SELECT cron.schedule('notif-trip-packing',       '0 13 * * *', $$SELECT public.notify_trip_packing()$$);         -- 10h
SELECT cron.schedule('notif-review-request',     '0 13 * * *', $$SELECT public.notify_review_request()$$);       -- 10h
SELECT cron.schedule('notif-trip-tomorrow',      '0 22 * * *', $$SELECT public.notify_trip_starts_tomorrow()$$); -- 19h
SELECT cron.schedule('notif-followers-digest',   '0 23 * * *', $$SELECT public.notify_followers_digest()$$);     -- 20h

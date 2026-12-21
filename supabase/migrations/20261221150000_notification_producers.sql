-- Notificações (fase 3, 1ª entrega): eventos imediatos gerando notificação na central + push.
--
-- Cada evento grava UMA linha em `notifications`:
--   title/body = texto do PUSH (Figma: título ≤ 30, texto ≤ 110, máx. 1 emoji);
--   metadata   = dados que a central usa para montar o texto rico (src/lib/notificationCatalog.ts).
-- O gatilho `trg_notifications_dispatch_push` (20261221120000) envia o push.
--
-- Eventos desta entrega:
--   Compras   → purchase_confirmed, payment_declined (cartão), refund_approved      (itinerary_sales)
--   Vendas    → itinerary_sold                                                         (itinerary_sales)
--              payout_sent                                                            (creator_payouts)
--              itinerary_reviewed                                                     (itinerary_reviews)
--   Criador   → creator_access_granted                                                 (creator_access)
--   Conta     → follow, itinerary_invite, itinerary_invite_accepted (novos textos)
--              invite_reward                                                          (referrals)
--   Descobertas → new_itinerary_for_sale (gatilho antigo foi removido na refatoração da loja)
-- Agendados (Pix expirando, lembretes de viagem, saldo liberado, resumo de seguidores...) ficam
-- para a próxima entrega.

-- ------------------------------------------------------------------ helpers

-- Grava a notificação. Nunca notifica a própria pessoa pelo que ela mesma fez.
CREATE OR REPLACE FUNCTION public.notify_user(
  p_user uuid,
  p_actor uuid,
  p_type text,
  p_title text,
  p_body text,
  p_metadata jsonb DEFAULT '{}'::jsonb
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF p_user IS NULL OR (p_actor IS NOT NULL AND p_actor = p_user) THEN
    RETURN;
  END IF;
  INSERT INTO public.notifications (user_id, actor_id, type, title, body, metadata)
  VALUES (p_user, p_actor, p_type, left(p_title, 30), left(p_body, 110), COALESCE(p_metadata, '{}'::jsonb));
END;
$$;

-- “Título” entre aspas curvas, encurtado com reticências para caber no push.
CREATE OR REPLACE FUNCTION public.notif_quote(p_text text, p_max integer DEFAULT 40)
RETURNS text
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT '“' || CASE
    WHEN length(btrim(COALESCE(p_text, ''))) = 0 THEN 'seu roteiro'
    WHEN length(btrim(p_text)) > p_max THEN rtrim(left(btrim(p_text), p_max - 1)) || '…'
    ELSE btrim(p_text)
  END || '”';
$$;

-- 2990 → 'R$ 29,90'; 150000 → 'R$ 1.500,00'.
CREATE OR REPLACE FUNCTION public.notif_brl(p_cents integer)
RETURNS text
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT 'R$ ' || translate(to_char(COALESCE(p_cents, 0) / 100.0, 'FM999,999,990.00'), ',.', '.,');
$$;

-- Nome de exibição (nome, senão username) e primeiro nome, para títulos curtos.
CREATE OR REPLACE FUNCTION public.notif_display_name(p_user uuid)
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(
    (SELECT COALESCE(NULLIF(btrim(name), ''), NULLIF(btrim(username), ''))
       FROM public.profiles WHERE user_id = p_user LIMIT 1),
    'Alguém'
  );
$$;

CREATE OR REPLACE FUNCTION public.notif_first_name(p_user uuid)
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT split_part(public.notif_display_name(p_user), ' ', 1);
$$;

CREATE OR REPLACE FUNCTION public.notif_avatar(p_user uuid)
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE((SELECT avatar_url FROM public.profiles WHERE user_id = p_user LIMIT 1), '');
$$;

REVOKE EXECUTE ON FUNCTION public.notify_user(uuid, uuid, text, text, text, jsonb) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.notif_display_name(uuid) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.notif_first_name(uuid) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.notif_avatar(uuid) FROM PUBLIC, anon, authenticated;

-- ------------------------------------------------------------------ Compras e vendas

CREATE OR REPLACE FUNCTION public.handle_sale_notifications()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_old_status text := CASE WHEN TG_OP = 'UPDATE' THEN OLD.status ELSE NULL END;
  v_title text;
  v_cover text;
  v_price integer;
  v_meta jsonb;
  v_buyer_name text;
BEGIN
  IF NEW.status IS NOT DISTINCT FROM v_old_status THEN
    RETURN NEW;
  END IF;
  IF NEW.status NOT IN ('completed', 'failed', 'refunded') THEN
    RETURN NEW;
  END IF;

  SELECT COALESCE(NULLIF(l.listed_title, ''), NULLIF(i.title, ''), 'seu roteiro'),
         COALESCE(i.cover_image_url, ''),
         COALESCE(l.price_cents, NEW.gross_cents)
    INTO v_title, v_cover, v_price
    FROM public.itineraries i
    LEFT JOIN public.itinerary_store_listing l ON l.itinerary_id = i.id
   WHERE i.id = NEW.itinerary_id;

  v_meta := jsonb_build_object(
    'saleId', NEW.id,
    'itineraryId', NEW.itinerary_id,
    'itineraryTitle', COALESCE(v_title, 'seu roteiro'),
    'itineraryCover', COALESCE(v_cover, '')
  );

  -- Pagamento aprovado (cartão ou Pix).
  IF NEW.status = 'completed' THEN
    PERFORM public.notify_user(
      NEW.buyer_id, NEW.seller_id, 'purchase_confirmed',
      'Compra confirmada',
      public.notif_quote(v_title, 45) || ' já está na sua conta. Que tal começar a planejar?',
      v_meta || jsonb_build_object(
        'actorId', NEW.seller_id,
        'actorName', public.notif_display_name(NEW.seller_id),
        'actorAvatar', public.notif_avatar(NEW.seller_id)
      )
    );

    v_buyer_name := public.notif_first_name(NEW.buyer_id);
    PERFORM public.notify_user(
      NEW.seller_id, NEW.buyer_id, 'itinerary_sold',
      'Você vendeu um roteiro 🎉',
      v_buyer_name || ' comprou ' || public.notif_quote(v_title, 30) || '. ' ||
        CASE WHEN COALESCE(NEW.net_cents, 0) > 0
          THEN 'Avisaremos quando os ' || public.notif_brl(NEW.net_cents) || ' estiverem liberados para resgate.'
          ELSE 'Veja suas vendas.'
        END,
      v_meta || jsonb_build_object(
        'actorId', NEW.buyer_id,
        'actorName', public.notif_display_name(NEW.buyer_id),
        'actorAvatar', public.notif_avatar(NEW.buyer_id),
        'amountCents', COALESCE(NEW.net_cents, 0)
      )
    );

  -- Cartão recusado depois do processamento (Pix que expira não entra aqui).
  ELSIF NEW.status = 'failed' AND v_old_status = 'pending' AND NEW.payment_method = 'CARD' THEN
    PERFORM public.notify_user(
      NEW.buyer_id, NULL, 'payment_declined',
      'Pagamento não aprovado',
      'A compra de ' || public.notif_quote(v_title, 40) || ' não foi concluída. Tente outro cartão ou pague com Pix.',
      v_meta || jsonb_build_object(
        'priceCents', COALESCE(v_price, 0),
        'authorName', public.notif_display_name(NEW.seller_id),
        'authorAvatar', public.notif_avatar(NEW.seller_id)
      )
    );

  -- Reembolso aprovado.
  ELSIF NEW.status = 'refunded' AND v_old_status IN ('completed', 'disputed') THEN
    PERFORM public.notify_user(
      NEW.buyer_id, NULL, 'refund_approved',
      'Reembolso aprovado',
      'Devolvemos ' || public.notif_brl(COALESCE(NEW.charged_cents, NEW.gross_cents)) || ' de ' ||
        public.notif_quote(v_title, 30) || '. O prazo para o valor aparecer depende do seu banco.',
      v_meta || jsonb_build_object('amountCents', COALESCE(NEW.charged_cents, NEW.gross_cents))
    );
  END IF;

  RETURN NEW;
EXCEPTION WHEN OTHERS THEN
  -- Notificação nunca pode derrubar o pagamento.
  RAISE WARNING '[notifications] sale % falhou: %', NEW.id, SQLERRM;
  RETURN NEW;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.handle_sale_notifications() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_sale_notifications ON public.itinerary_sales;
CREATE TRIGGER trg_sale_notifications
AFTER INSERT OR UPDATE OF status ON public.itinerary_sales
FOR EACH ROW EXECUTE FUNCTION public.handle_sale_notifications();

-- Resgate enviado (Pix do repasse concluído).
CREATE OR REPLACE FUNCTION public.handle_payout_notifications()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.status = 'completed' AND OLD.status IS DISTINCT FROM 'completed' THEN
    PERFORM public.notify_user(
      NEW.creator_id, NULL, 'payout_sent',
      'Resgate enviado',
      'Enviamos ' || public.notif_brl(NEW.amount_cents) || ' para a sua chave Pix. O valor deve chegar em instantes.',
      jsonb_build_object('payoutId', NEW.id, 'amountCents', NEW.amount_cents)
    );
  END IF;
  RETURN NEW;
EXCEPTION WHEN OTHERS THEN
  RAISE WARNING '[notifications] payout % falhou: %', NEW.id, SQLERRM;
  RETURN NEW;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.handle_payout_notifications() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_payout_notifications ON public.creator_payouts;
CREATE TRIGGER trg_payout_notifications
AFTER UPDATE OF status ON public.creator_payouts
FOR EACH ROW EXECUTE FUNCTION public.handle_payout_notifications();

-- Nova avaliação de um roteiro da loja → autor do roteiro.
CREATE OR REPLACE FUNCTION public.handle_review_notifications()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_owner uuid;
  v_title text;
  v_cover text;
  v_price integer;
BEGIN
  SELECT COALESCE(l.seller_id, i.user_id),
         COALESCE(NULLIF(l.listed_title, ''), NULLIF(i.title, ''), 'seu roteiro'),
         COALESCE(i.cover_image_url, ''),
         COALESCE(l.price_cents, 0)
    INTO v_owner, v_title, v_cover, v_price
    FROM public.itineraries i
    LEFT JOIN public.itinerary_store_listing l ON l.itinerary_id = i.id
   WHERE i.id = NEW.itinerary_id;

  PERFORM public.notify_user(
    v_owner, NEW.user_id, 'itinerary_reviewed',
    'Nova avaliação do seu roteiro',
    public.notif_first_name(NEW.user_id) || ' deu ' || NEW.rating ||
      CASE WHEN NEW.rating = 1 THEN ' estrela' ELSE ' estrelas' END ||
      ' para ' || public.notif_quote(v_title, 40) || '. Veja a avaliação.',
    jsonb_build_object(
      'reviewId', NEW.id,
      'itineraryId', NEW.itinerary_id,
      'itineraryTitle', v_title,
      'itineraryCover', v_cover,
      'priceCents', v_price,
      'rating', NEW.rating,
      'comment', COALESCE(left(btrim(NEW.comment), 280), ''),
      'actorId', NEW.user_id,
      'actorName', public.notif_display_name(NEW.user_id),
      'actorAvatar', public.notif_avatar(NEW.user_id),
      'authorName', public.notif_display_name(v_owner),
      'authorAvatar', public.notif_avatar(v_owner)
    )
  );
  RETURN NEW;
EXCEPTION WHEN OTHERS THEN
  RAISE WARNING '[notifications] review % falhou: %', NEW.id, SQLERRM;
  RETURN NEW;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.handle_review_notifications() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_review_notifications ON public.itinerary_reviews;
CREATE TRIGGER trg_review_notifications
AFTER INSERT ON public.itinerary_reviews
FOR EACH ROW EXECUTE FUNCTION public.handle_review_notifications();

-- ------------------------------------------------------------------ Programa de criadores

CREATE OR REPLACE FUNCTION public.handle_creator_access_notifications()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.enabled AND (TG_OP = 'INSERT' OR NOT COALESCE(OLD.enabled, false)) THEN
    PERFORM public.notify_user(
      NEW.user_id, NULL, 'creator_access_granted',
      'Acesso de criador liberado 🎉',
      'Agora você pode publicar seus roteiros na loja e ganhar a cada venda.',
      '{}'::jsonb
    );
  END IF;
  RETURN NEW;
EXCEPTION WHEN OTHERS THEN
  RAISE WARNING '[notifications] creator_access % falhou: %', NEW.user_id, SQLERRM;
  RETURN NEW;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.handle_creator_access_notifications() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_creator_access_notifications ON public.creator_access;
CREATE TRIGGER trg_creator_access_notifications
AFTER INSERT OR UPDATE OF enabled ON public.creator_access
FOR EACH ROW EXECUTE FUNCTION public.handle_creator_access_notifications();

-- ------------------------------------------------------------------ Conta e amigos

-- Novo seguidor (mantém a contagem de seguidores). Seguir/deixar de seguir/seguir de novo
-- não repete o aviso: no máximo 1 por pessoa a cada 24 h.
CREATE OR REPLACE FUNCTION public.handle_profile_follow_created()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE public.profiles
  SET following_count = following_count + 1
  WHERE user_id = NEW.follower_id;

  UPDATE public.profiles
  SET followers_count = followers_count + 1
  WHERE user_id = NEW.following_id;

  IF NOT EXISTS (
    SELECT 1 FROM public.notifications
     WHERE user_id = NEW.following_id AND actor_id = NEW.follower_id
       AND type = 'follow' AND created_at > now() - interval '24 hours'
  ) THEN
    PERFORM public.notify_user(
      NEW.following_id, NEW.follower_id, 'follow',
      'Novo seguidor',
      public.notif_first_name(NEW.follower_id) || ' começou a seguir você. Veja o perfil.',
      jsonb_build_object(
        'actorId', NEW.follower_id,
        'actorName', public.notif_display_name(NEW.follower_id),
        'actorAvatar', public.notif_avatar(NEW.follower_id)
      )
    );
  END IF;

  RETURN NEW;
END;
$$;

-- Roteiro compartilhado com a pessoa (convite direto).
CREATE OR REPLACE FUNCTION public.handle_itinerary_invite_created()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_title text;
  v_cover text;
BEGIN
  IF NEW.invitee_user_id IS NULL THEN
    RETURN NEW;
  END IF;

  SELECT COALESCE(NULLIF(title, ''), 'um roteiro'), COALESCE(cover_image_url, '')
    INTO v_title, v_cover
  FROM public.itineraries WHERE id = NEW.itinerary_id LIMIT 1;

  PERFORM public.notify_user(
    NEW.invitee_user_id, NEW.inviter_id, 'itinerary_invite',
    'Você recebeu um roteiro',
    public.notif_first_name(NEW.inviter_id) || ' compartilhou ' || public.notif_quote(v_title, 45) ||
      ' com você. Toque para ver.',
    jsonb_build_object(
      'inviteId', NEW.id,
      'itineraryId', NEW.itinerary_id,
      'itineraryTitle', COALESCE(v_title, 'um roteiro'),
      'itineraryCover', COALESCE(v_cover, ''),
      'role', NEW.role,
      'actorId', NEW.inviter_id,
      'actorName', public.notif_display_name(NEW.inviter_id),
      'actorAvatar', public.notif_avatar(NEW.inviter_id)
    )
  );

  RETURN NEW;
END;
$$;

-- Participante aceitou o convite → quem convidou.
CREATE OR REPLACE FUNCTION public.handle_itinerary_invite_accepted()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_title text;
  v_cover text;
BEGIN
  IF NEW.status <> 'accepted'::invite_status OR OLD.status = NEW.status OR NEW.invitee_user_id IS NULL THEN
    RETURN NEW;
  END IF;

  SELECT COALESCE(NULLIF(title, ''), 'um roteiro'), COALESCE(cover_image_url, '')
    INTO v_title, v_cover
  FROM public.itineraries WHERE id = NEW.itinerary_id LIMIT 1;

  PERFORM public.notify_user(
    NEW.inviter_id, NEW.invitee_user_id, 'itinerary_invite_accepted',
    'Convite aceito',
    public.notif_first_name(NEW.invitee_user_id) || ' entrou em ' || public.notif_quote(v_title, 40) ||
      CASE WHEN NEW.role = 'editor'::itinerary_role
        THEN ' e já pode editar o roteiro com você.'
        ELSE ' e já pode ver o roteiro com você.'
      END,
    jsonb_build_object(
      'inviteId', NEW.id,
      'itineraryId', NEW.itinerary_id,
      'itineraryTitle', COALESCE(v_title, 'um roteiro'),
      'itineraryCover', COALESCE(v_cover, ''),
      'role', NEW.role,
      'actorId', NEW.invitee_user_id,
      'actorName', public.notif_display_name(NEW.invitee_user_id),
      'actorAvatar', public.notif_avatar(NEW.invitee_user_id)
    )
  );

  RETURN NEW;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.handle_profile_follow_created() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.handle_itinerary_invite_created() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.handle_itinerary_invite_accepted() FROM PUBLIC, anon, authenticated;

-- Meta de convites: ao chegar em 6 indicações qualificadas (ainda não usadas) o cupom de 15% é
-- liberado (ver 20261120130000_create_referrals.sql). Avisa uma vez por ciclo.
CREATE OR REPLACE FUNCTION public.handle_referral_notifications()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_goal constant integer := 6;
  v_progress integer;
BEGIN
  IF NEW.qualified_at IS NULL OR OLD.qualified_at IS NOT NULL THEN
    RETURN NEW;
  END IF;

  SELECT count(*) INTO v_progress
    FROM public.referrals
   WHERE referrer_id = NEW.referrer_id AND qualified_at IS NOT NULL AND coupon_id IS NULL;

  IF v_progress = v_goal THEN
    PERFORM public.notify_user(
      NEW.referrer_id, NULL, 'invite_reward',
      'Você ganhou 15% de desconto',
      v_goal || ' amigos entraram no WAI com o seu convite. Seu cupom já está ativo.',
      jsonb_build_object('count', v_goal)
    );
  END IF;
  RETURN NEW;
EXCEPTION WHEN OTHERS THEN
  RAISE WARNING '[notifications] referral % falhou: %', NEW.id, SQLERRM;
  RETURN NEW;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.handle_referral_notifications() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_referral_notifications ON public.referrals;
CREATE TRIGGER trg_referral_notifications
AFTER UPDATE OF qualified_at ON public.referrals
FOR EACH ROW EXECUTE FUNCTION public.handle_referral_notifications();

-- ------------------------------------------------------------------ Descobertas

-- Criador seguido publicou um roteiro na loja → seguidores. Republicar não avisa de novo.
CREATE OR REPLACE FUNCTION public.handle_listing_published_notifications()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_first text;
  v_name text;
  v_avatar text;
  v_cover text;
  v_title text;
BEGIN
  IF NEW.status IS DISTINCT FROM 'active' THEN
    RETURN NEW;
  END IF;
  IF TG_OP = 'UPDATE' AND OLD.status IS NOT DISTINCT FROM 'active' THEN
    RETURN NEW;
  END IF;

  v_first := public.notif_first_name(NEW.seller_id);
  v_name := public.notif_display_name(NEW.seller_id);
  v_avatar := public.notif_avatar(NEW.seller_id);
  v_title := COALESCE(NULLIF(NEW.listed_title, ''), 'Novo roteiro');
  SELECT COALESCE(cover_image_url, '') INTO v_cover FROM public.itineraries WHERE id = NEW.itinerary_id;

  INSERT INTO public.notifications (user_id, actor_id, type, title, body, metadata)
  SELECT
    f.follower_id,
    NEW.seller_id,
    'new_itinerary_for_sale',
    left(left(v_first, 11) || ' publicou um roteiro', 30),
    left(public.notif_quote(v_title, 50) || ' já está na loja. Conheça o roteiro.', 110),
    jsonb_build_object(
      'itineraryId', NEW.itinerary_id,
      'itineraryTitle', v_title,
      'itineraryCover', COALESCE(v_cover, ''),
      'priceCents', COALESCE(NEW.price_cents, 0),
      'actorId', NEW.seller_id,
      'actorName', v_name,
      'actorAvatar', v_avatar
    )
  FROM public.profile_follows f
  WHERE f.following_id = NEW.seller_id
    AND f.follower_id <> NEW.seller_id
    AND NOT EXISTS (
      SELECT 1 FROM public.notifications n
       WHERE n.user_id = f.follower_id
         AND n.type = 'new_itinerary_for_sale'
         AND n.metadata->>'itineraryId' = NEW.itinerary_id::text
    );

  RETURN NEW;
EXCEPTION WHEN OTHERS THEN
  RAISE WARNING '[notifications] listing % falhou: %', NEW.id, SQLERRM;
  RETURN NEW;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.handle_listing_published_notifications() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_listing_published_notifications ON public.itinerary_store_listing;
CREATE TRIGGER trg_listing_published_notifications
AFTER INSERT OR UPDATE OF status ON public.itinerary_store_listing
FOR EACH ROW EXECUTE FUNCTION public.handle_listing_published_notifications();

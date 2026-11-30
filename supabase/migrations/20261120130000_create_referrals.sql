-- Indique um amigo (Configurações → Indique um amigo).
--
-- Fluxo:
--  1. Cada usuário tem um código de indicação (`referral_links`) usado no link /i/<codigo>.
--  2. Quem se cadastra pelo link é registrado em `referrals` (register_referral).
--  3. A indicação só "conta" (qualified_at) quando o indicado faz a 1ª compra paga
--     (trigger em itinerary_sales). Assinatura mensal: chamar qualify_referral() no
--     fluxo/webhook de assinatura quando existir.
--  4. Com 6 indicações qualificadas e ainda não consumidas, o usuário ganha um cupom de 15%
--     (`referral_coupons`), com código derivado do apelido (username) ou do 1º nome.
--  5. Ao usar o cupom (redeem_referral_coupon), ele é marcado como usado e consome as 6
--     indicações mais antigas: o contador volta a zero e um novo cupom é liberado ao chegar em 6 de novo.
--
-- Todas as escritas passam por funções SECURITY DEFINER; o cliente só lê as próprias linhas.

-- ---------------------------------------------------------------- tabelas

CREATE TABLE IF NOT EXISTS public.referral_links (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  code text NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.referral_coupons (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  code text NOT NULL,
  percent integer NOT NULL DEFAULT 15,
  created_at timestamptz NOT NULL DEFAULT now(),
  redeemed_at timestamptz
);

-- Um cupom ativo por usuário; o código só precisa ser único entre cupons ativos
-- (o mesmo código é gerado de novo depois que o cupom é usado).
CREATE UNIQUE INDEX IF NOT EXISTS referral_coupons_one_active_per_owner
  ON public.referral_coupons(owner_id) WHERE redeemed_at IS NULL;
CREATE UNIQUE INDEX IF NOT EXISTS referral_coupons_active_code
  ON public.referral_coupons(code) WHERE redeemed_at IS NULL;

CREATE TABLE IF NOT EXISTS public.referrals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  referrer_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  referred_id uuid NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  qualified_at timestamptz,
  coupon_id uuid REFERENCES public.referral_coupons(id) ON DELETE SET NULL,
  CONSTRAINT referrals_not_self CHECK (referrer_id <> referred_id)
);

CREATE INDEX IF NOT EXISTS referrals_referrer_idx ON public.referrals(referrer_id);

ALTER TABLE public.referral_links ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.referral_coupons ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.referrals ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their referral link"
  ON public.referral_links FOR SELECT TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY "Users can view their referral coupons"
  ON public.referral_coupons FOR SELECT TO authenticated
  USING (auth.uid() = owner_id);

CREATE POLICY "Users can view the referrals they made"
  ON public.referrals FOR SELECT TO authenticated
  USING (auth.uid() = referrer_id);

GRANT SELECT ON public.referral_links, public.referral_coupons, public.referrals TO authenticated;

-- ---------------------------------------------------------------- helpers

-- Código curto do link (sem caracteres ambíguos: 0/O, 1/I/L).
CREATE OR REPLACE FUNCTION public.generate_referral_code()
RETURNS text
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  alphabet constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  candidate text;
BEGIN
  LOOP
    candidate := '';
    FOR i IN 1..8 LOOP
      candidate := candidate || substr(alphabet, 1 + floor(random() * length(alphabet))::int, 1);
    END LOOP;
    EXIT WHEN NOT EXISTS (SELECT 1 FROM public.referral_links WHERE code = candidate);
  END LOOP;
  RETURN candidate;
END;
$$;

-- Código do cupom: APELIDO15 (ou 1ºNOME15), em maiúsculas e sem acento/símbolos.
-- Em caso de colisão com outro cupom ativo, acrescenta um número (ANDRE152, ...).
CREATE OR REPLACE FUNCTION public.build_referral_coupon_code(p_user_id uuid)
RETURNS text
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  v_base text;
  v_candidate text;
  v_n integer := 1;
BEGIN
  SELECT COALESCE(NULLIF(btrim(username), ''), split_part(btrim(name), ' ', 1))
    INTO v_base
    FROM public.profiles WHERE user_id = p_user_id;

  v_base := upper(regexp_replace(
    translate(COALESCE(v_base, ''),
      'áàâãäéèêëíìîïóòôõöúùûüçñÁÀÂÃÄÉÈÊËÍÌÎÏÓÒÔÕÖÚÙÛÜÇÑ',
      'aaaaaeeeeiiiiooooouuuucnAAAAAEEEEIIIIOOOOOUUUUCN'),
    '[^A-Za-z0-9]', '', 'g'));
  IF v_base = '' THEN v_base := 'WAI'; END IF;

  v_candidate := v_base || '15';
  WHILE EXISTS (SELECT 1 FROM public.referral_coupons WHERE code = v_candidate AND redeemed_at IS NULL) LOOP
    v_n := v_n + 1;
    v_candidate := v_base || '15' || v_n::text;
  END LOOP;
  RETURN v_candidate;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.generate_referral_code() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.build_referral_coupon_code(uuid) FROM PUBLIC, anon, authenticated;

-- ---------------------------------------------------------------- API

-- Estado da tela: link, progresso (indicações qualificadas ainda não consumidas) e cupom ativo.
-- Cria o código do link na 1ª chamada e libera o cupom quando o progresso chega a 6.
CREATE OR REPLACE FUNCTION public.get_referral_status()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_goal constant integer := 6;
  v_code text;
  v_progress integer;
  v_coupon public.referral_coupons;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'not authenticated';
  END IF;

  SELECT code INTO v_code FROM public.referral_links WHERE user_id = v_uid;
  IF v_code IS NULL THEN
    INSERT INTO public.referral_links (user_id, code)
    VALUES (v_uid, public.generate_referral_code())
    ON CONFLICT (user_id) DO NOTHING;
    SELECT code INTO v_code FROM public.referral_links WHERE user_id = v_uid;
  END IF;

  SELECT count(*) INTO v_progress
    FROM public.referrals
   WHERE referrer_id = v_uid AND qualified_at IS NOT NULL AND coupon_id IS NULL;

  SELECT * INTO v_coupon
    FROM public.referral_coupons WHERE owner_id = v_uid AND redeemed_at IS NULL;

  IF v_coupon.id IS NULL AND v_progress >= v_goal THEN
    INSERT INTO public.referral_coupons (owner_id, code)
    VALUES (v_uid, public.build_referral_coupon_code(v_uid))
    RETURNING * INTO v_coupon;
  END IF;

  RETURN jsonb_build_object(
    'code', v_code,
    'progress', v_progress,
    'goal', v_goal,
    'coupon', CASE WHEN v_coupon.id IS NULL THEN NULL
                   ELSE jsonb_build_object('code', v_coupon.code, 'percent', v_coupon.percent) END
  );
END;
$$;

-- Registra que o usuário logado entrou pelo link de `p_code`. Idempotente e silenciosa
-- (retorna false se o código não existe, é o próprio usuário, a conta não é nova ou já havia indicação).
CREATE OR REPLACE FUNCTION public.register_referral(p_code text)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_referrer uuid;
  v_created timestamptz;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'not authenticated';
  END IF;

  SELECT user_id INTO v_referrer FROM public.referral_links WHERE code = upper(btrim(p_code));
  IF v_referrer IS NULL OR v_referrer = v_uid THEN
    RETURN false;
  END IF;

  -- Só contas recém-criadas podem ser indicadas (evita "indicar" quem já usa o app).
  SELECT created_at INTO v_created FROM auth.users WHERE id = v_uid;
  IF v_created IS NULL OR v_created < now() - interval '7 days' THEN
    RETURN false;
  END IF;

  INSERT INTO public.referrals (referrer_id, referred_id)
  VALUES (v_referrer, v_uid)
  ON CONFLICT (referred_id) DO NOTHING;

  RETURN FOUND;
END;
$$;

-- Marca a indicação do usuário `p_referred` como qualificada (1ª compra paga ou assinatura mensal).
-- Só o backend chama (trigger abaixo / webhook de assinatura com service_role).
CREATE OR REPLACE FUNCTION public.qualify_referral(p_referred uuid)
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  UPDATE public.referrals
     SET qualified_at = now()
   WHERE referred_id = p_referred AND qualified_at IS NULL;
$$;

REVOKE EXECUTE ON FUNCTION public.qualify_referral(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.qualify_referral(uuid) TO service_role;

-- Usa o cupom do usuário logado: marca como usado e consome as 6 indicações mais antigas,
-- zerando o contador. Chamar no checkout quando o desconto for aplicado.
CREATE OR REPLACE FUNCTION public.redeem_referral_coupon(p_code text)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_coupon public.referral_coupons;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'not authenticated';
  END IF;

  SELECT * INTO v_coupon
    FROM public.referral_coupons
   WHERE owner_id = v_uid AND code = upper(btrim(p_code)) AND redeemed_at IS NULL
   FOR UPDATE;
  IF v_coupon.id IS NULL THEN
    RETURN false;
  END IF;

  UPDATE public.referral_coupons SET redeemed_at = now() WHERE id = v_coupon.id;

  UPDATE public.referrals SET coupon_id = v_coupon.id
   WHERE id IN (
     SELECT id FROM public.referrals
      WHERE referrer_id = v_uid AND qualified_at IS NOT NULL AND coupon_id IS NULL
      ORDER BY qualified_at
      LIMIT 6
   );

  RETURN true;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.get_referral_status() FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.register_referral(text) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.redeem_referral_coupon(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_referral_status() TO authenticated;
GRANT EXECUTE ON FUNCTION public.register_referral(text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.redeem_referral_coupon(text) TO authenticated;

-- ---------------------------------------------------------------- 1ª compra

-- Qualifica a indicação quando o indicado conclui uma compra paga de roteiro.
CREATE OR REPLACE FUNCTION public.itinerary_sales_qualify_referral()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.status = 'completed' AND NEW.gross_cents > 0 THEN
    PERFORM public.qualify_referral(NEW.buyer_id);
  END IF;
  RETURN NEW;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.itinerary_sales_qualify_referral() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS itinerary_sales_qualify_referral ON public.itinerary_sales;
CREATE TRIGGER itinerary_sales_qualify_referral
AFTER INSERT ON public.itinerary_sales
FOR EACH ROW EXECUTE FUNCTION public.itinerary_sales_qualify_referral();

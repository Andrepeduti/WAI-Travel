-- Pagamentos de roteiros (AbacatePay) — Fase 2: funções atômicas chamadas pelas Edge Functions.
-- Só o service_role executa (clientes nunca finalizam/estornam vendas).

-- Janela de arrependimento (reembolso pelo próprio comprador), em dias.
INSERT INTO public.platform_settings (key, value, description) VALUES
  ('refund_window_days', '7', 'Prazo (dias após o pagamento) em que o comprador pode pedir reembolso pelo app')
ON CONFLICT (key) DO NOTHING;

CREATE OR REPLACE FUNCTION public.platform_setting_int(p_key text, p_default integer)
RETURNS integer
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE((SELECT (value #>> '{}')::integer FROM public.platform_settings WHERE key = p_key), p_default);
$$;
REVOKE EXECUTE ON FUNCTION public.platform_setting_int(text, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.platform_setting_int(text, integer) TO service_role;

REVOKE EXECUTE ON FUNCTION public.get_platform_fee_bps(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_platform_fee_bps(uuid) TO service_role;

-- Consome o cupom de indicação de um usuário (versão server-side de redeem_referral_coupon,
-- que depende de auth.uid()).
CREATE OR REPLACE FUNCTION public.redeem_referral_coupon_for(p_user uuid, p_code text)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_coupon public.referral_coupons;
BEGIN
  SELECT * INTO v_coupon
    FROM public.referral_coupons
   WHERE owner_id = p_user AND code = upper(btrim(p_code)) AND redeemed_at IS NULL
   FOR UPDATE;
  IF v_coupon.id IS NULL THEN
    RETURN false;
  END IF;

  UPDATE public.referral_coupons SET redeemed_at = now() WHERE id = v_coupon.id;

  UPDATE public.referrals SET coupon_id = v_coupon.id
   WHERE id IN (
     SELECT id FROM public.referrals
      WHERE referrer_id = p_user AND qualified_at IS NOT NULL AND coupon_id IS NULL
      ORDER BY qualified_at
      LIMIT 6
   );
  RETURN true;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.redeem_referral_coupon_for(uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.redeem_referral_coupon_for(uuid, text) TO service_role;

-- Finaliza uma venda paga: marca como completed, congela comissão, cria o lançamento do
-- criador e consome o cupom. Idempotente.
-- Retorna: 'completed' (finalizada agora) | 'already' (já estava paga) | 'duplicate'
-- (comprador já tem este roteiro: o chamador deve reembolsar) | 'ignored' (status final).
CREATE OR REPLACE FUNCTION public.finalize_sale(
  p_sale_id uuid,
  p_gateway_fee_cents integer DEFAULT 0,
  p_paid_at timestamptz DEFAULT now()
)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_sale public.itinerary_sales;
  v_bps integer;
  v_fee integer;
  v_hold integer;
BEGIN
  SELECT * INTO v_sale FROM public.itinerary_sales WHERE id = p_sale_id FOR UPDATE;
  IF v_sale.id IS NULL THEN
    RAISE EXCEPTION 'sale % not found', p_sale_id;
  END IF;

  IF v_sale.status = 'completed' THEN RETURN 'already'; END IF;
  IF v_sale.status NOT IN ('pending', 'expired', 'failed') THEN RETURN 'ignored'; END IF;

  -- Já existe compra concluída deste roteiro pelo mesmo comprador (pagou duas vezes).
  IF EXISTS (
    SELECT 1 FROM public.itinerary_sales
     WHERE buyer_id = v_sale.buyer_id AND itinerary_id = v_sale.itinerary_id
       AND status = 'completed' AND id <> v_sale.id
  ) THEN
    RETURN 'duplicate';
  END IF;

  v_bps := public.get_platform_fee_bps(v_sale.seller_id);
  v_fee := round(v_sale.gross_cents::numeric * v_bps / 10000)::integer;
  v_hold := public.platform_setting_int('payout_hold_days', 7);

  UPDATE public.itinerary_sales
     SET status = 'completed',
         paid_at = p_paid_at,
         fee_cents = v_fee,
         net_cents = v_sale.gross_cents - v_fee
   WHERE id = v_sale.id;

  INSERT INTO public.creator_ledger (
    creator_id, sale_id, gross_cents, platform_fee_bps, platform_fee_cents,
    gateway_fee_cents, net_cents, status, available_at
  ) VALUES (
    v_sale.seller_id, v_sale.id, v_sale.gross_cents, v_bps, v_fee,
    COALESCE(p_gateway_fee_cents, 0), v_sale.gross_cents - v_fee, 'pending_hold',
    p_paid_at + make_interval(days => v_hold)
  ) ON CONFLICT (sale_id) DO NOTHING;

  IF v_sale.coupon_code IS NOT NULL THEN
    PERFORM public.redeem_referral_coupon_for(v_sale.buyer_id, v_sale.coupon_code);
  END IF;

  RETURN 'completed';
END;
$$;
REVOKE EXECUTE ON FUNCTION public.finalize_sale(uuid, integer, timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.finalize_sale(uuid, integer, timestamptz) TO service_role;

-- Reembolso / perda de disputa: reverte a venda e o lançamento do criador.
-- Retorna: 'reversed' | 'needs_clawback' (criador já recebeu: recuperar manualmente) | 'noop'.
CREATE OR REPLACE FUNCTION public.reverse_sale(p_sale_id uuid, p_new_status text DEFAULT 'refunded')
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_sale public.itinerary_sales;
  v_ledger public.creator_ledger;
BEGIN
  IF p_new_status NOT IN ('refunded', 'disputed') THEN
    RAISE EXCEPTION 'invalid status %', p_new_status;
  END IF;

  SELECT * INTO v_sale FROM public.itinerary_sales WHERE id = p_sale_id FOR UPDATE;
  IF v_sale.id IS NULL OR v_sale.status NOT IN ('completed', 'disputed') THEN
    RETURN 'noop';
  END IF;
  IF v_sale.status = p_new_status THEN RETURN 'noop'; END IF;
  IF v_sale.status = 'disputed' AND p_new_status = 'disputed' THEN RETURN 'noop'; END IF;

  UPDATE public.itinerary_sales
     SET status = p_new_status,
         refunded_at = CASE WHEN p_new_status = 'refunded' THEN now() ELSE refunded_at END
   WHERE id = v_sale.id;

  SELECT * INTO v_ledger FROM public.creator_ledger WHERE sale_id = v_sale.id FOR UPDATE;
  IF v_ledger.id IS NULL THEN RETURN 'reversed'; END IF;

  IF v_ledger.status = 'paid' THEN
    RETURN 'needs_clawback';
  END IF;

  IF p_new_status = 'refunded' THEN
    UPDATE public.creator_ledger SET status = 'reversed' WHERE id = v_ledger.id;
  ELSE
    -- Em disputa: congela o valor até a resolução.
    UPDATE public.creator_ledger
       SET status = 'pending_hold', available_at = 'infinity'
     WHERE id = v_ledger.id;
  END IF;
  RETURN 'reversed';
END;
$$;
REVOKE EXECUTE ON FUNCTION public.reverse_sale(uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reverse_sale(uuid, text) TO service_role;

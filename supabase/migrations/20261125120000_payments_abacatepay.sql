-- Pagamentos de roteiros (AbacatePay) — Fase 1: banco.
--
-- Reaproveita `itinerary_sales` como pedido. Fluxo de status:
--   pending → completed (pago) → refunded | disputed      (pending → expired | failed)
-- Só `completed` conta para sales_count, indicação (referral) e telas do criador.
-- Toda escrita de pedido/ledger/repasse é feita por Edge Functions (service role).

-- ------------------------------------------------------------------ 1. Configurações
-- Parâmetros ajustáveis sem deploy (edite a linha no Supabase).
CREATE TABLE IF NOT EXISTS public.platform_settings (
  key text PRIMARY KEY,
  value jsonb NOT NULL,
  description text,
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.platform_settings ENABLE ROW LEVEL SECURITY; -- sem policies: só service role

INSERT INTO public.platform_settings (key, value, description) VALUES
  ('platform_fee_bps',     '1000', 'Comissão padrão da WAI em basis points (1000 = 10%)'),
  ('payout_day_of_month',  '15',   'Dia do mês em que os repasses aos criadores são enviados'),
  ('payout_hold_days',     '7',    'Carência (dias após a compra) antes do valor ficar disponível para repasse'),
  ('min_payout_cents',     '0',    'Valor mínimo acumulado para gerar um repasse (centavos)')
ON CONFLICT (key) DO NOTHING;

-- Comissão diferenciada por criador (bônus). fee_bps = comissão da WAI para esse criador.
CREATE TABLE IF NOT EXISTS public.creator_fee_overrides (
  creator_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  fee_bps integer NOT NULL CHECK (fee_bps BETWEEN 0 AND 10000),
  valid_until timestamptz,            -- NULL = sem prazo
  reason text,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.creator_fee_overrides ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Creators can view their fee override"
  ON public.creator_fee_overrides FOR SELECT TO authenticated
  USING (auth.uid() = creator_id);

GRANT SELECT ON public.creator_fee_overrides TO authenticated;

-- Comissão vigente de um criador (override válido, senão a padrão).
CREATE OR REPLACE FUNCTION public.get_platform_fee_bps(p_creator uuid)
RETURNS integer
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(
    (SELECT fee_bps FROM public.creator_fee_overrides
      WHERE creator_id = p_creator
        AND (valid_until IS NULL OR valid_until > now())),
    (SELECT (value #>> '{}')::integer FROM public.platform_settings WHERE key = 'platform_fee_bps'),
    1000
  );
$$;

REVOKE EXECUTE ON FUNCTION public.get_platform_fee_bps(uuid) FROM PUBLIC, anon, authenticated;

-- ------------------------------------------------------------------ 2. Pedido (itinerary_sales)
ALTER TABLE public.itinerary_sales
  ADD COLUMN IF NOT EXISTS payment_provider   text,
  ADD COLUMN IF NOT EXISTS payment_method     text,
  ADD COLUMN IF NOT EXISTS provider_charge_id text,
  ADD COLUMN IF NOT EXISTS discount_cents     integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS coupon_code        text,
  ADD COLUMN IF NOT EXISTS installments       integer NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS charged_cents      integer,      -- total cobrado do comprador (com juros do parcelamento)
  ADD COLUMN IF NOT EXISTS paid_at            timestamptz,
  ADD COLUMN IF NOT EXISTS expires_at         timestamptz,
  ADD COLUMN IF NOT EXISTS refunded_at        timestamptz;

-- gross_cents = valor do roteiro após cupom (base do criador); charged_cents = o que o comprador pagou.
ALTER TABLE public.itinerary_sales
  ADD CONSTRAINT itinerary_sales_payment_method_check
    CHECK (payment_method IS NULL OR payment_method IN ('PIX', 'CARD')) NOT VALID,
  ADD CONSTRAINT itinerary_sales_status_check
    CHECK (status IN ('pending', 'completed', 'refunded', 'disputed', 'expired', 'failed')) NOT VALID;

CREATE UNIQUE INDEX IF NOT EXISTS itinerary_sales_provider_charge_uidx
  ON public.itinerary_sales (provider_charge_id) WHERE provider_charge_id IS NOT NULL;

-- Um comprador só tem uma compra concluída por roteiro.
CREATE UNIQUE INDEX IF NOT EXISTS itinerary_sales_one_completed_per_buyer
  ON public.itinerary_sales (buyer_id, itinerary_id) WHERE status = 'completed';

-- O cliente NÃO cria mais vendas: só a Edge Function (service role).
DROP POLICY IF EXISTS "Buyers can create purchases" ON public.itinerary_sales;
REVOKE INSERT, UPDATE, DELETE ON public.itinerary_sales FROM authenticated, anon;

-- A indicação qualifica quando a venda VIRA 'completed' (antes só no INSERT).
CREATE OR REPLACE FUNCTION public.itinerary_sales_qualify_referral()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.status = 'completed' AND NEW.gross_cents > 0
     AND (TG_OP = 'INSERT' OR OLD.status IS DISTINCT FROM 'completed') THEN
    PERFORM public.qualify_referral(NEW.buyer_id);
  END IF;
  RETURN NEW;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.itinerary_sales_qualify_referral() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS itinerary_sales_qualify_referral ON public.itinerary_sales;
CREATE TRIGGER itinerary_sales_qualify_referral
AFTER INSERT OR UPDATE OF status ON public.itinerary_sales
FOR EACH ROW EXECUTE FUNCTION public.itinerary_sales_qualify_referral();

-- ------------------------------------------------------------------ 3. Repasses
CREATE TABLE IF NOT EXISTS public.creator_payouts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  creator_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  amount_cents integer NOT NULL CHECK (amount_cents > 0),
  external_id text NOT NULL UNIQUE,           -- idempotência no POST /pix/send
  provider_transfer_id text,
  pix_key text NOT NULL,                      -- snapshot da chave usada
  status text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'processing', 'completed', 'failed')),
  failure_reason text,
  created_at timestamptz NOT NULL DEFAULT now(),
  paid_at timestamptz
);

CREATE INDEX IF NOT EXISTS idx_creator_payouts_creator ON public.creator_payouts (creator_id, created_at DESC);

ALTER TABLE public.creator_payouts ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Creators can view their payouts"
  ON public.creator_payouts FOR SELECT TO authenticated
  USING (auth.uid() = creator_id);

GRANT SELECT ON public.creator_payouts TO authenticated;

-- ------------------------------------------------------------------ 4. Ledger do criador
CREATE TABLE IF NOT EXISTS public.creator_ledger (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  creator_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  sale_id uuid NOT NULL UNIQUE REFERENCES public.itinerary_sales(id) ON DELETE RESTRICT,
  gross_cents integer NOT NULL,
  platform_fee_bps integer NOT NULL,          -- comissão congelada no momento da venda
  platform_fee_cents integer NOT NULL,
  gateway_fee_cents integer NOT NULL DEFAULT 0,
  net_cents integer NOT NULL,
  status text NOT NULL DEFAULT 'pending_hold'
    CHECK (status IN ('pending_hold', 'available', 'paid', 'reversed')),
  available_at timestamptz NOT NULL,          -- fim da carência
  payout_id uuid REFERENCES public.creator_payouts(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_creator_ledger_creator_status ON public.creator_ledger (creator_id, status);
CREATE INDEX IF NOT EXISTS idx_creator_ledger_available ON public.creator_ledger (available_at) WHERE status = 'pending_hold';

ALTER TABLE public.creator_ledger ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Creators can view their ledger"
  ON public.creator_ledger FOR SELECT TO authenticated
  USING (auth.uid() = creator_id);

GRANT SELECT ON public.creator_ledger TO authenticated;

-- ------------------------------------------------------------------ 5. Webhooks (idempotência)
CREATE TABLE IF NOT EXISTS public.webhook_events (
  id text PRIMARY KEY,                        -- id do evento (ou hash do corpo)
  provider text NOT NULL DEFAULT 'abacatepay',
  type text NOT NULL,
  payload jsonb NOT NULL,
  received_at timestamptz NOT NULL DEFAULT now(),
  processed_at timestamptz
);

ALTER TABLE public.webhook_events ENABLE ROW LEVEL SECURITY; -- sem policies: só service role

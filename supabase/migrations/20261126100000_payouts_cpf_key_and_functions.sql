-- Pagamentos de roteiros (AbacatePay) — Fase 4: repasse aos criadores.
--
-- 1) Conta de recebimento: a chave Pix é SEMPRE o CPF cadastrado (a AbacatePay não consulta
--    chaves Pix; uma chave do tipo CPF só pode pertencer ao titular daquele CPF).
-- 2) Funções atômicas de repasse (somente service_role).
-- 3) Resumo do criador para a tela de saldo.

-- ------------------------------------------------------------------ 1. Conta de recebimento
CREATE OR REPLACE FUNCTION public.is_valid_cpf(p text)
RETURNS boolean
LANGUAGE plpgsql
IMMUTABLE
AS $$
DECLARE
  d text := regexp_replace(coalesce(p, ''), '\D', '', 'g');
  s integer;
  r integer;
  i integer;
BEGIN
  IF length(d) <> 11 OR d ~ '^(\d)\1{10}$' THEN RETURN false; END IF;
  s := 0;
  FOR i IN 1..9 LOOP s := s + substr(d, i, 1)::integer * (11 - i); END LOOP;
  r := (s * 10) % 11;
  IF r = 10 THEN r := 0; END IF;
  IF r <> substr(d, 10, 1)::integer THEN RETURN false; END IF;
  s := 0;
  FOR i IN 1..10 LOOP s := s + substr(d, i, 1)::integer * (12 - i); END LOOP;
  r := (s * 10) % 11;
  IF r = 10 THEN r := 0; END IF;
  RETURN r = substr(d, 11, 1)::integer;
END;
$$;

ALTER TABLE public.payout_accounts
  ADD COLUMN IF NOT EXISTS pix_key_type text NOT NULL DEFAULT 'CPF';

-- Contas já cadastradas passam a usar o CPF como chave.
UPDATE public.payout_accounts SET pix_key = cpf WHERE pix_key IS DISTINCT FROM cpf;

ALTER TABLE public.payout_accounts
  ADD CONSTRAINT payout_accounts_key_is_cpf CHECK (pix_key_type = 'CPF' AND pix_key = cpf),
  ADD CONSTRAINT payout_accounts_cpf_valid CHECK (public.is_valid_cpf(cpf)) NOT VALID;

-- ------------------------------------------------------------------ 2. Repasses
INSERT INTO public.platform_settings (key, value, description) VALUES
  ('payouts_enabled', '0', 'Liga (1) ou desliga (0) o envio automático de repasses aos criadores')
ON CONFLICT (key) DO NOTHING;

ALTER TABLE public.creator_payouts
  ADD COLUMN IF NOT EXISTS gateway_fee_cents integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS end_to_end_id text,
  ADD COLUMN IF NOT EXISTS receipt_url text,
  ADD COLUMN IF NOT EXISTS sent_at timestamptz;

-- Data de hoje no Brasil (o dia do repasse é em horário de Brasília).
CREATE OR REPLACE FUNCTION public.payout_today()
RETURNS date
LANGUAGE sql
STABLE
AS $$ SELECT (now() AT TIME ZONE 'America/Sao_Paulo')::date; $$;

-- Dia efetivo do repasse num mês (meses curtos: usa o último dia).
CREATE OR REPLACE FUNCTION public.payout_day_in_month(p_month date)
RETURNS date
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT (date_trunc('month', p_month)::date
          + (LEAST(
               GREATEST(public.platform_setting_int('payout_day_of_month', 15), 1),
               extract(day FROM (date_trunc('month', p_month) + interval '1 month - 1 day'))::integer
             ) - 1));
$$;

-- Próxima data de repasse (hoje conta, se for o dia).
CREATE OR REPLACE FUNCTION public.next_payout_date()
RETURNS date
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT CASE
    WHEN public.payout_today() <= public.payout_day_in_month(public.payout_today())
      THEN public.payout_day_in_month(public.payout_today())
    ELSE public.payout_day_in_month((date_trunc('month', public.payout_today()) + interval '1 month')::date)
  END;
$$;

CREATE OR REPLACE FUNCTION public.payouts_due_today()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.platform_setting_int('payouts_enabled', 0) = 1
     AND public.payout_today() = public.payout_day_in_month(public.payout_today());
$$;

-- Libera o que já passou da carência e agrupa o saldo disponível de cada criador (com conta
-- cadastrada) em um repasse. Os lançamentos ficam reservados ('paid' + payout_id) e voltam a
-- 'available' se o repasse falhar. Seguro de rodar mais de uma vez.
CREATE OR REPLACE FUNCTION public.create_payout_batches()
RETURNS SETOF public.creator_payouts
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_min integer := GREATEST(public.platform_setting_int('min_payout_cents', 0), 100);
  r record;
  v_ids uuid[];
  v_total integer;
  v_id uuid;
  v_payout public.creator_payouts;
BEGIN
  UPDATE public.creator_ledger
     SET status = 'available'
   WHERE status = 'pending_hold' AND available_at <= now();

  FOR r IN
    SELECT DISTINCT l.creator_id
      FROM public.creator_ledger l
      JOIN public.payout_accounts a ON a.user_id = l.creator_id
     WHERE l.status = 'available' AND l.net_cents > 0
  LOOP
    SELECT array_agg(s.id), COALESCE(sum(s.net_cents), 0)
      INTO v_ids, v_total
      FROM (
        SELECT id, net_cents FROM public.creator_ledger
         WHERE creator_id = r.creator_id AND status = 'available' AND net_cents > 0
         FOR UPDATE SKIP LOCKED
      ) s;

    CONTINUE WHEN v_ids IS NULL OR v_total < v_min;

    v_id := gen_random_uuid();
    INSERT INTO public.creator_payouts (id, creator_id, amount_cents, external_id, pix_key, status)
    SELECT v_id, r.creator_id, v_total, 'wai-payout-' || v_id::text, a.pix_key, 'pending'
      FROM public.payout_accounts a
     WHERE a.user_id = r.creator_id
    RETURNING * INTO v_payout;

    UPDATE public.creator_ledger SET status = 'paid', payout_id = v_id WHERE id = ANY (v_ids);
    RETURN NEXT v_payout;
  END LOOP;
  RETURN;
END;
$$;

-- Gateway aceitou o envio (aguardando confirmação do banco).
CREATE OR REPLACE FUNCTION public.mark_payout_sent(
  p_external_id text,
  p_transfer_id text,
  p_fee_cents integer DEFAULT 0,
  p_receipt_url text DEFAULT NULL
)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE public.creator_payouts
     SET status = 'processing', provider_transfer_id = p_transfer_id,
         gateway_fee_cents = COALESCE(p_fee_cents, 0), receipt_url = COALESCE(p_receipt_url, receipt_url),
         sent_at = now()
   WHERE external_id = p_external_id AND status = 'pending';
  RETURN CASE WHEN FOUND THEN 'processing' ELSE 'noop' END;
END;
$$;

-- Banco confirmou (webhook transfer.completed). O evento pode chegar antes de mark_payout_sent.
CREATE OR REPLACE FUNCTION public.complete_payout(
  p_external_id text,
  p_transfer_id text DEFAULT NULL,
  p_end_to_end_id text DEFAULT NULL,
  p_receipt_url text DEFAULT NULL,
  p_fee_cents integer DEFAULT NULL
)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE public.creator_payouts
     SET status = 'completed', paid_at = now(), failure_reason = NULL,
         provider_transfer_id = COALESCE(p_transfer_id, provider_transfer_id),
         end_to_end_id = COALESCE(p_end_to_end_id, end_to_end_id),
         receipt_url = COALESCE(p_receipt_url, receipt_url),
         gateway_fee_cents = COALESCE(p_fee_cents, gateway_fee_cents)
   WHERE external_id = p_external_id AND status IN ('pending', 'processing');
  RETURN CASE WHEN FOUND THEN 'completed' ELSE 'noop' END;
END;
$$;

-- Falha definitiva: devolve os lançamentos ao saldo disponível (nova tentativa no próximo ciclo).
CREATE OR REPLACE FUNCTION public.fail_payout(p_external_id text, p_reason text DEFAULT NULL)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_id uuid;
BEGIN
  UPDATE public.creator_payouts
     SET status = 'failed', failure_reason = left(COALESCE(p_reason, 'Falha no envio'), 300)
   WHERE external_id = p_external_id AND status IN ('pending', 'processing', 'completed')
   RETURNING id INTO v_id;
  IF v_id IS NULL THEN RETURN 'noop'; END IF;

  UPDATE public.creator_ledger
     SET status = 'available', payout_id = NULL
   WHERE payout_id = v_id AND status = 'paid';
  RETURN 'failed';
END;
$$;

REVOKE EXECUTE ON FUNCTION public.payout_day_in_month(date), public.next_payout_date(),
  public.payouts_due_today(), public.create_payout_batches(),
  public.mark_payout_sent(text, text, integer, text),
  public.complete_payout(text, text, text, text, integer),
  public.fail_payout(text, text)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.payout_day_in_month(date), public.next_payout_date(),
  public.payouts_due_today(), public.create_payout_batches(),
  public.mark_payout_sent(text, text, integer, text),
  public.complete_payout(text, text, text, text, integer),
  public.fail_payout(text, text)
  TO service_role;

-- ------------------------------------------------------------------ 3. Resumo do criador
CREATE OR REPLACE FUNCTION public.get_my_payout_overview()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_result jsonb;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'not authenticated'; END IF;

  SELECT jsonb_build_object(
    'available_cents', COALESCE(sum(net_cents) FILTER (
        WHERE status = 'available' OR (status = 'pending_hold' AND available_at <= now())), 0),
    'pending_cents', COALESCE(sum(net_cents) FILTER (
        WHERE status = 'pending_hold' AND available_at > now() AND available_at <> 'infinity'), 0),
    'frozen_cents', COALESCE(sum(net_cents) FILTER (
        WHERE status = 'pending_hold' AND available_at = 'infinity'), 0)
  ) INTO v_result
  FROM public.creator_ledger WHERE creator_id = v_uid;

  RETURN v_result || jsonb_build_object(
    'in_transit_cents', COALESCE((SELECT sum(amount_cents) FROM public.creator_payouts
        WHERE creator_id = v_uid AND status IN ('pending', 'processing')), 0),
    'paid_cents', COALESCE((SELECT sum(amount_cents) FROM public.creator_payouts
        WHERE creator_id = v_uid AND status = 'completed'), 0),
    'has_account', EXISTS (SELECT 1 FROM public.payout_accounts WHERE user_id = v_uid),
    'payouts_enabled', public.platform_setting_int('payouts_enabled', 0) = 1,
    'next_payout_date', public.next_payout_date(),
    'min_payout_cents', GREATEST(public.platform_setting_int('min_payout_cents', 0), 100),
    'fee_bps', public.get_platform_fee_bps(v_uid)
  );
END;
$$;

REVOKE EXECUTE ON FUNCTION public.get_my_payout_overview() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_my_payout_overview() TO authenticated;

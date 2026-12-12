-- Validade opcional dos cupons de indicação.
--
-- `valid_until` é o último dia (inclusive, no horário de Brasília) em que o cupom pode ser
-- usado. NULL = sem data de validade: o cupom vale até ser utilizado (comportamento atual,
-- mantido para todos os cupons já existentes).
--
-- A checagem é feita ao cotar/criar a cobrança (supabase/functions/_shared/order.ts). O
-- resgate no pagamento confirmado não olha a validade: uma cobrança criada dentro do prazo
-- e paga depois dele continua com o desconto.

ALTER TABLE public.referral_coupons
  ADD COLUMN IF NOT EXISTS valid_until date;

COMMENT ON COLUMN public.referral_coupons.valid_until IS
  'Último dia de uso (inclusive, America/Sao_Paulo). NULL = sem validade, vale até ser usado.';

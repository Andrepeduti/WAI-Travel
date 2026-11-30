-- Bandeira e últimos 4 dígitos do cartão usado na compra (para o comprovante).
ALTER TABLE public.itinerary_sales
  ADD COLUMN IF NOT EXISTS card_brand     text,
  ADD COLUMN IF NOT EXISTS card_last_four text;

-- Cartões salvos para compras futuras (One click buy da AbacatePay).
-- O `card_token` e os dados do titular NUNCA vão para o navegador: o app só enxerga
-- id, bandeira, últimos 4 dígitos e nome. A cobrança é feita pela Edge Function criar-cobranca
-- (service_role), que lê o token aqui.
CREATE TABLE IF NOT EXISTS public.saved_cards (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  card_token  text NOT NULL,            -- cardToken da AbacatePay (sem prazo, só backend)
  brand       text NOT NULL DEFAULT 'UNKNOWN',
  last_four   text NOT NULL,
  holder_name text NOT NULL,
  tax_id      text NOT NULL,            -- CPF do titular (exigido em cada cobrança)
  cellphone   text NOT NULL,            -- idem
  created_at  timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, brand, last_four)
);

CREATE INDEX IF NOT EXISTS saved_cards_user_idx ON public.saved_cards (user_id);

ALTER TABLE public.saved_cards ENABLE ROW LEVEL SECURITY;

-- Cliente: só lê as colunas públicas dos próprios cartões e pode removê-los.
REVOKE ALL ON TABLE public.saved_cards FROM anon, authenticated;
GRANT SELECT (id, brand, last_four, holder_name, created_at) ON public.saved_cards TO authenticated;
GRANT DELETE ON public.saved_cards TO authenticated;

DROP POLICY IF EXISTS "saved_cards_select_own" ON public.saved_cards;
CREATE POLICY "saved_cards_select_own" ON public.saved_cards
  FOR SELECT TO authenticated USING (user_id = auth.uid());

DROP POLICY IF EXISTS "saved_cards_delete_own" ON public.saved_cards;
CREATE POLICY "saved_cards_delete_own" ON public.saved_cards
  FOR DELETE TO authenticated USING (user_id = auth.uid());

-- Edge Functions (service_role) gravam e leem o token.
GRANT ALL ON TABLE public.saved_cards TO service_role;

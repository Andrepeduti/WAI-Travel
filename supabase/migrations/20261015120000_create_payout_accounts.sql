-- Conta de recebimento do criador (Configurações → Conta de recebimento).
-- Guarda só CPF (apenas dígitos) e chave Pix. Banco/agência/conta entram
-- quando houver um provedor de pagamentos que consulte a chave Pix.
CREATE TABLE IF NOT EXISTS public.payout_accounts (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  cpf text NOT NULL CHECK (cpf ~ '^[0-9]{11}$'),
  pix_key text NOT NULL CHECK (length(trim(pix_key)) > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- O CPF é vinculado à conta WAI e não pode mudar depois do cadastro.
CREATE OR REPLACE FUNCTION public.payout_accounts_before_update()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NEW.cpf IS DISTINCT FROM OLD.cpf THEN
    RAISE EXCEPTION 'O CPF da conta de recebimento não pode ser alterado';
  END IF;
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS payout_accounts_before_update ON public.payout_accounts;
CREATE TRIGGER payout_accounts_before_update
BEFORE UPDATE ON public.payout_accounts
FOR EACH ROW EXECUTE FUNCTION public.payout_accounts_before_update();

ALTER TABLE public.payout_accounts ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their payout account"
ON public.payout_accounts
FOR SELECT TO authenticated
USING (auth.uid() = user_id);

CREATE POLICY "Users can insert their payout account"
ON public.payout_accounts
FOR INSERT TO authenticated
WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update their payout account"
ON public.payout_accounts
FOR UPDATE TO authenticated
USING (auth.uid() = user_id)
WITH CHECK (auth.uid() = user_id);

GRANT SELECT, INSERT, UPDATE ON public.payout_accounts TO authenticated;

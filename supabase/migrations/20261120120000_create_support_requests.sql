-- Pedidos de suporte enviados pelo app (Configurações → Ajuda).
-- type = 'contact' (Fale conosco) ou 'problem' (Reportar um problema).
-- A equipe consulta pelo painel do Supabase; o usuário só insere e vê os próprios.
CREATE TABLE IF NOT EXISTS public.support_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  type text NOT NULL CHECK (type IN ('contact', 'problem')),
  subject text CHECK (subject IS NULL OR length(subject) <= 200),
  where_happened text CHECK (where_happened IS NULL OR length(where_happened) <= 200),
  message text NOT NULL CHECK (length(trim(message)) > 0 AND length(message) <= 500),
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'in_progress', 'resolved')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS support_requests_user_id_idx ON public.support_requests (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS support_requests_status_idx ON public.support_requests (status, created_at DESC);

ALTER TABLE public.support_requests ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their support requests"
ON public.support_requests
FOR SELECT TO authenticated
USING (auth.uid() = user_id);

-- O usuário só cria pedidos novos (status 'open'); quem muda o status é a equipe.
CREATE POLICY "Users can create support requests"
ON public.support_requests
FOR INSERT TO authenticated
WITH CHECK (auth.uid() = user_id AND status = 'open');

GRANT SELECT, INSERT ON public.support_requests TO authenticated;

-- ============================================================
-- Fases de expansão: libera, por usuário, o acesso de criador (aba "Minha loja"
-- com criação/publicação de roteiros à venda). Por ora é liberado manualmente
-- (SQL Editor / painel do Supabase). O usuário só LÊ a própria linha: não existe
-- policy de INSERT/UPDATE, então ninguém consegue se auto-liberar pelo app.
-- ============================================================
CREATE TABLE IF NOT EXISTS public.creator_access (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  enabled boolean NOT NULL DEFAULT false,
  enabled_at timestamptz,
  note text,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.creator_access ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their creator access"
  ON public.creator_access FOR SELECT TO authenticated
  USING (auth.uid() = user_id);

GRANT SELECT ON public.creator_access TO authenticated;

-- Quem já vende hoje (roteiro publicado ou criado para a loja) mantém o acesso.
INSERT INTO public.creator_access (user_id, enabled, enabled_at, note)
SELECT DISTINCT u.user_id, true, now(), 'liberado automaticamente (já vendia antes das fases)'
FROM (
  SELECT seller_id AS user_id FROM public.itinerary_store_listing
  UNION
  SELECT user_id FROM public.itineraries WHERE is_personal = false
) u
WHERE u.user_id IS NOT NULL
ON CONFLICT (user_id) DO NOTHING;

-- Para liberar um criador manualmente:
--   INSERT INTO public.creator_access (user_id, enabled, enabled_at)
--   VALUES ('<uuid do usuário>', true, now())
--   ON CONFLICT (user_id) DO UPDATE SET enabled = true, enabled_at = now();
-- Para revogar:
--   UPDATE public.creator_access SET enabled = false WHERE user_id = '<uuid>';

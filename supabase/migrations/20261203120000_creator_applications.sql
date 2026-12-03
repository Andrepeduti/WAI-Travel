-- ============================================================
-- Onboarding de criador: respostas do formulário "Vamos começar seu perfil de criador".
-- Uma linha por usuário (user_id é a PK); reenviar atualiza a mesma linha.
-- ============================================================
CREATE TABLE IF NOT EXISTS public.creator_applications (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  -- [{ placeId, name, location, countryCode, flag }] (até 5)
  destinations jsonb NOT NULL DEFAULT '[]'::jsonb,
  -- ids dos tipos de roteiro escolhidos (ex.: 'budget', 'luxury', 'gastronomy')
  itinerary_types text[] NOT NULL DEFAULT '{}',
  social_network text,
  social_handle text,
  motivation text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT creator_applications_max_destinations
    CHECK (jsonb_typeof(destinations) = 'array' AND jsonb_array_length(destinations) <= 5)
);

ALTER TABLE public.creator_applications ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their creator application"
  ON public.creator_applications FOR SELECT TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert their creator application"
  ON public.creator_applications FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update their creator application"
  ON public.creator_applications FOR UPDATE TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- Privilégios da tabela (sem isso o PostgREST responde 42501 "permission denied").
GRANT SELECT, INSERT, UPDATE ON public.creator_applications TO authenticated;

-- Lugares visitados (perfil): cada linha é uma cidade/ponto turístico que o usuário já visitou.
CREATE TABLE IF NOT EXISTS public.visited_places (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id       uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  place_name    text NOT NULL CHECK (char_length(place_name) BETWEEN 1 AND 120),
  country_code  text NOT NULL CHECK (char_length(country_code) = 2),
  lat           double precision,
  lng           double precision,
  visited_at    date,                                   -- precisão de mês: sempre dia 1
  memory        text CHECK (memory IS NULL OR char_length(memory) <= 500),
  photos        text[] NOT NULL DEFAULT '{}',           -- URLs públicas (máx. 6)
  created_at    timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS visited_places_user_idx ON public.visited_places (user_id, visited_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS visited_places_unique_idx
  ON public.visited_places (user_id, lower(place_name), country_code);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.visited_places TO authenticated;
GRANT ALL ON public.visited_places TO service_role;

ALTER TABLE public.visited_places ENABLE ROW LEVEL SECURITY;

-- Perfis são públicos entre usuários logados: qualquer um lê, só o dono escreve.
DROP POLICY IF EXISTS "visited_places_select" ON public.visited_places;
CREATE POLICY "visited_places_select" ON public.visited_places
  FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "visited_places_insert_own" ON public.visited_places;
CREATE POLICY "visited_places_insert_own" ON public.visited_places
  FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "visited_places_update_own" ON public.visited_places;
CREATE POLICY "visited_places_update_own" ON public.visited_places
  FOR UPDATE TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "visited_places_delete_own" ON public.visited_places;
CREATE POLICY "visited_places_delete_own" ON public.visited_places
  FOR DELETE TO authenticated USING (auth.uid() = user_id);

-- Fotos enviadas pelo usuário: leitura pública, escrita só na própria pasta (<user_id>/...).
INSERT INTO storage.buckets (id, name, public)
VALUES ('visited-places', 'visited-places', true)
ON CONFLICT (id) DO UPDATE SET public = true;

DROP POLICY IF EXISTS "visited_places_photos_read" ON storage.objects;
CREATE POLICY "visited_places_photos_read" ON storage.objects
  FOR SELECT USING (bucket_id = 'visited-places');

DROP POLICY IF EXISTS "visited_places_photos_write" ON storage.objects;
CREATE POLICY "visited_places_photos_write" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'visited-places' AND (storage.foldername(name))[1] = auth.uid()::text);

DROP POLICY IF EXISTS "visited_places_photos_delete" ON storage.objects;
CREATE POLICY "visited_places_photos_delete" ON storage.objects
  FOR DELETE TO authenticated
  USING (bucket_id = 'visited-places' AND (storage.foldername(name))[1] = auth.uid()::text);

-- Migra os países já marcados: viram um lugar com o nome do país (sem coordenadas; o app usa o centro do país).
-- Os nomes são resolvidos no app; aqui o código ISO é guardado como nome provisório.
INSERT INTO public.visited_places (user_id, place_name, country_code, visited_at)
SELECT user_id, country_code, upper(country_code),
       CASE WHEN year IS NOT NULL THEN make_date(year, 1, 1) END
FROM public.visited_countries
ON CONFLICT DO NOTHING;

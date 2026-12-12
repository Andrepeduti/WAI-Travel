-- "Primeiros passos" da Home (substitui o tour guiado do primeiro acesso).
-- Uma linha por usuário, criada na primeira vez que o módulo registra algo.
--
--   done        passos concluídos (a conclusão é permanente, mesmo que o usuário desfaça a ação)
--   dismissed   passos dispensados no X do card (não voltam)
--   invited     já enviou (copiou) o link de convite — vale para "Convide amigos" e "Indique um amigo criador"
--   finished_at preenchido quando o módulo terminou para o usuário (todos os passos das trilhas
--               aplicáveis concluídos/dispensados). Com isso preenchido, o módulo NUNCA mais aparece,
--               em nenhum aparelho.
--
-- Ids de passo válidos:
--   Viajante: buy, follow, plan, invite
--   Criador:  profile, publish, earnings, inviteCreator

CREATE TABLE IF NOT EXISTS public.user_first_steps (
  user_id     uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  done        text[] NOT NULL DEFAULT '{}',
  dismissed   text[] NOT NULL DEFAULT '{}',
  invited     boolean NOT NULL DEFAULT false,
  finished_at timestamptz,
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT user_first_steps_done_valid CHECK (
    done <@ ARRAY['buy','follow','plan','invite','profile','publish','earnings','inviteCreator']::text[]
  ),
  CONSTRAINT user_first_steps_dismissed_valid CHECK (
    dismissed <@ ARRAY['buy','follow','plan','invite','profile','publish','earnings','inviteCreator']::text[]
  )
);

ALTER TABLE public.user_first_steps ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users read own first steps" ON public.user_first_steps;
CREATE POLICY "Users read own first steps"
  ON public.user_first_steps FOR SELECT TO authenticated
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users insert own first steps" ON public.user_first_steps;
CREATE POLICY "Users insert own first steps"
  ON public.user_first_steps FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users update own first steps" ON public.user_first_steps;
CREATE POLICY "Users update own first steps"
  ON public.user_first_steps FOR UPDATE TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

GRANT SELECT, INSERT, UPDATE ON public.user_first_steps TO authenticated;
GRANT ALL ON public.user_first_steps TO service_role;

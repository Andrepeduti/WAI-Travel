-- Perfil: permite saber se QUALQUER perfil é de criador.
-- Fonte única: creator_access.enabled (mesma regra do app em useIsSeller: quem pode vender de fato).
-- Qualquer caminho novo para virar criador só precisa liberar o acesso nessa tabela.
-- Função SECURITY DEFINER para expor apenas o booleano, sem abrir a tabela para leitura pública.

CREATE OR REPLACE FUNCTION public.is_profile_creator(p_user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(
    (SELECT enabled FROM public.creator_access WHERE user_id = p_user_id),
    false
  );
$$;

REVOKE ALL ON FUNCTION public.is_profile_creator(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_profile_creator(uuid) TO anon, authenticated;

import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { SELL_GOAL_ID } from '@/lib/goalOptions';
import { CREATOR_ACCESS_QUERY_KEY, USER_GOALS_QUERY_KEY } from '@/lib/queryKeys';

export { CREATOR_ACCESS_QUERY_KEY, USER_GOALS_QUERY_KEY };

/** Objetivos escolhidos no onboarding (profiles.goals): organize | discover | sell. */
export function useUserGoals() {
  return useUserGoalsQuery().goals;
}

/** Objetivos + estado de carregamento (para quem não pode decidir antes de saber os objetivos). */
export function useUserGoalsLoaded() {
  return useUserGoalsQuery();
}

function useUserGoalsQuery(): { goals: string[]; loading: boolean } {
  const { user } = useAuth();
  const userId = user?.id ?? null;

  const { data, isLoading } = useQuery({
    queryKey: [USER_GOALS_QUERY_KEY, userId],
    enabled: !!userId,
    staleTime: 5 * 60 * 1000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('profiles')
        .select('goals')
        .eq('user_id', userId!)
        .maybeSingle();
      if (error) throw error;
      return Array.isArray(data?.goals) ? (data!.goals as string[]) : [];
    },
  });

  return { goals: data ?? [], loading: !!userId && isLoading };
}

/**
 * Situação do usuário na fase de expansão de criadores:
 * - none: não quer vender (planejador/explorador) — sem aba "Minha loja"
 * - needs-form: quer vender, mas ainda não respondeu o formulário (clicou em "Fazer depois")
 * - waitlist: respondeu o formulário e aguarda análise
 * - approved: acesso liberado (creator_access.enabled) — pode criar/publicar roteiros à venda
 */
export type CreatorStatus = 'none' | 'needs-form' | 'waitlist' | 'approved';

export function useCreatorStatus(): { status: CreatorStatus; loading: boolean } {
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const { goals, loading: goalsLoading } = useUserGoalsQuery();

  const { data, isLoading } = useQuery({
    queryKey: [CREATOR_ACCESS_QUERY_KEY, userId],
    enabled: !!userId,
    staleTime: 60 * 1000,
    queryFn: async () => {
      const [access, application] = await Promise.all([
        supabase.from('creator_access').select('enabled').eq('user_id', userId!).maybeSingle(),
        supabase.from('creator_applications').select('user_id').eq('user_id', userId!).maybeSingle(),
      ]);
      if (access.error) throw access.error;
      if (application.error) throw application.error;
      return { enabled: access.data?.enabled === true, hasApplication: !!application.data };
    },
  });

  let status: CreatorStatus = 'none';
  if (data?.enabled) status = 'approved';
  else if (goals.includes(SELL_GOAL_ID)) status = data?.hasApplication ? 'waitlist' : 'needs-form';

  // Só está pronto quando os objetivos e o acesso de criador chegaram (senão o status oscila).
  return { status, loading: goalsLoading || (!!userId && isLoading) };
}

/** Vendedor = criador com acesso liberado. Só ele cria/publica roteiros na loja WAI. */
export function useIsSeller() {
  return useCreatorStatus().status === 'approved';
}

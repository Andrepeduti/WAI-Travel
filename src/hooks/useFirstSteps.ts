import { useCallback, useEffect, useMemo } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { useCurrentUser } from '@/hooks/use-current-user';
import { useMyItineraries } from '@/hooks/use-my-itineraries';
import { usePayoutAccount } from '@/hooks/usePayoutAccount';
import { useUserGoalsLoaded } from '@/hooks/useUserGoals';
import { SELL_GOAL_ID } from '@/lib/goalOptions';
import { ITINERARIES_CHANGED_EVENT } from '@/lib/itinerariesApi';
import { PURCHASES_CHANGED_EVENT } from '@/lib/purchasesApi';
import {
  EMPTY_FIRST_STEPS,
  FIRST_STEPS_BY_TRACK,
  FIRST_STEPS_CHANGED_EVENT,
  FIRST_STEPS_QUERY_KEY,
  dismissFirstStep,
  fetchFirstSteps,
  finishFirstSteps,
  markFirstStepsDone,
  type FirstStepId,
  type FirstStepsRow,
  type FirstStepsTrack,
} from '@/lib/firstSteps';

const QUERY_KEY = 'first-steps-flags';

export type FirstStepState = 'current' | 'pending' | 'done';

export interface FirstStep {
  id: FirstStepId;
  state: FirstStepState;
}

export interface FirstStepsResult {
  /** `null` = módulo oculto (carregando, concluído ou dispensado). */
  track: FirstStepsTrack | null;
  /** Pendentes primeiro (o 1º é o "atual"); concluídos por último. Dispensados não entram. */
  steps: FirstStep[];
  completedCount: number;
  total: number;
  /** Ainda decidindo se/como o módulo aparece — a Home mostra o shimmer. */
  loading: boolean;
  dismiss: (id: FirstStepId) => void;
}

/**
 * Estado do módulo "Primeiros passos" da Home: escolhe a trilha (Criador/Viajante),
 * detecta os passos concluídos pelas ações do usuário e aplica concluído/dispensado.
 */
export function useFirstSteps(): FirstStepsResult {
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const queryClient = useQueryClient();
  const { user: profile, loading: profileLoading } = useCurrentUser();
  const { itineraries, loading: itinerariesLoading } = useMyItineraries();
  const { account: payout, loading: payoutLoading } = usePayoutAccount();
  const { goals, loading: goalsLoading } = useUserGoalsLoaded();

  // Estado salvo no banco (tabela user_first_steps).
  const { data: storedRow, isLoading: storedLoading, isError: storedFailed } = useQuery({
    queryKey: [FIRST_STEPS_QUERY_KEY, userId],
    enabled: !!userId,
    staleTime: 60 * 1000,
    queryFn: () => fetchFirstSteps(userId!),
  });
  const stored = storedRow ?? EMPTY_FIRST_STEPS;
  useEffect(() => {
    const refresh = () => queryClient.invalidateQueries({ queryKey: [FIRST_STEPS_QUERY_KEY] });
    window.addEventListener(FIRST_STEPS_CHANGED_EVENT, refresh);
    return () => window.removeEventListener(FIRST_STEPS_CHANGED_EVENT, refresh);
  }, [queryClient]);

  const { data: flags, isLoading: flagsLoading } = useQuery({
    queryKey: [QUERY_KEY, userId],
    enabled: !!userId,
    queryFn: async () => {
      const [purchases, follows, listings] = await Promise.all([
        supabase.from('itinerary_sales').select('itinerary_id').eq('buyer_id', userId!).limit(1),
        (supabase as unknown as { from: (t: string) => any })
          .from('profile_follows').select('following_id').eq('follower_id', userId!).limit(1),
        supabase.from('itinerary_store_listing').select('itinerary_id').eq('seller_id', userId!).eq('status', 'active').limit(1),
      ]);
      if (purchases.error) throw purchases.error;
      if (follows.error) throw follows.error;
      if (listings.error) throw listings.error;
      return {
        bought: (purchases.data ?? []).length > 0,
        followed: (follows.data ?? []).length > 0,
        published: (listings.data ?? []).length > 0,
      };
    },
  });

  useEffect(() => {
    const invalidate = () => queryClient.invalidateQueries({ queryKey: [QUERY_KEY] });
    window.addEventListener(ITINERARIES_CHANGED_EVENT, invalidate);
    window.addEventListener(PURCHASES_CHANGED_EVENT, invalidate);
    return () => {
      window.removeEventListener(ITINERARIES_CHANGED_EVENT, invalidate);
      window.removeEventListener(PURCHASES_CHANGED_EVENT, invalidate);
    };
  }, [queryClient]);

  // Já terminou antes: não precisa carregar mais nada nem mostrar o módulo.
  const finished = !!stored.finishedAt;
  const loading = !userId || storedLoading || !storedRow
    || (!finished && (goalsLoading || profileLoading || itinerariesLoading || payoutLoading || flagsLoading || !flags));

  // Passos cumpridos agora (a conclusão é guardada para não "desfazer" se o usuário desfizer a ação).
  const doneNow = useMemo<FirstStepId[]>(() => {
    if (loading || finished || !flags) return [];
    const done: FirstStepId[] = [];
    if (flags.bought) done.push('buy');
    if (flags.followed) done.push('follow');
    if (itineraries.some((it) => it.userId === userId && it.sourceDatasetId == null && !it.isPublic && !it.deletedAt)) done.push('plan');
    if (stored.invited) done.push('invite', 'inviteCreator');
    if (profile.avatar && profile.bio.trim()) done.push('profile');
    if (flags.published) done.push('publish');
    if (payout?.pixKey) done.push('earnings');
    return done;
  }, [loading, finished, flags, itineraries, userId, stored.invited, profile.avatar, profile.bio, payout?.pixKey]);

  // Guarda no banco os passos recém-concluídos (a conclusão é permanente).
  useEffect(() => {
    if (!userId || loading || finished) return;
    if (doneNow.every((id) => stored.done.includes(id))) return;
    markFirstStepsDone(userId, doneNow).catch((e) => console.error('[useFirstSteps] save done failed', e));
  }, [userId, loading, finished, doneNow, stored.done]);

  const result = useMemo(() => {
    const empty = { track: null, steps: [] as FirstStep[], completedCount: 0, total: 4 };
    if (loading || finished) return empty;

    const doneSet = new Set<FirstStepId>([...stored.done, ...doneNow]);
    const dismissedSet = new Set(stored.dismissed);
    const isResolved = (id: FirstStepId) => doneSet.has(id) || dismissedSet.has(id);
    const trackResolved = (t: FirstStepsTrack) => FIRST_STEPS_BY_TRACK[t].every(isResolved);

    const wantsToSell = goals.includes(SELL_GOAL_ID);
    const hasTravelerGoal = goals.some((g) => g !== SELL_GOAL_ID);

    let track: FirstStepsTrack | null;
    if (!wantsToSell) track = 'traveler';
    else if (!trackResolved('creator')) track = 'creator';
    else track = hasTravelerGoal ? 'traveler' : null;

    if (!track || trackResolved(track)) return empty;

    const ids = FIRST_STEPS_BY_TRACK[track].filter((id) => !dismissedSet.has(id));
    const pending = ids.filter((id) => !doneSet.has(id));
    const completed = ids.filter((id) => doneSet.has(id));
    const steps: FirstStep[] = [
      ...pending.map((id, i): FirstStep => ({ id, state: i === 0 ? 'current' : 'pending' })),
      ...completed.map((id): FirstStep => ({ id, state: 'done' })),
    ];
    return {
      track,
      steps,
      completedCount: FIRST_STEPS_BY_TRACK[track].filter((id) => doneSet.has(id)).length,
      total: FIRST_STEPS_BY_TRACK[track].length,
    };
  }, [loading, finished, goals, stored, doneNow]);

  // Nada mais a mostrar (tudo concluído/dispensado): registra o fim para nunca mais voltar.
  // Só depois de os passos concluídos estarem gravados, para o fim nunca vir antes deles.
  useEffect(() => {
    if (!userId || loading || finished || result.track !== null) return;
    if (!doneNow.every((id) => stored.done.includes(id))) return;
    finishFirstSteps(userId).catch((e) => console.error('[useFirstSteps] finish failed', e));
  }, [userId, loading, finished, result.track, doneNow, stored.done]);

  const dismiss = useCallback((id: FirstStepId) => {
    if (!userId) return;
    // Otimista: o card some na hora; o banco confirma em seguida.
    queryClient.setQueryData<FirstStepsRow>([FIRST_STEPS_QUERY_KEY, userId], (cur) => {
      const row = cur ?? EMPTY_FIRST_STEPS;
      return row.dismissed.includes(id) ? row : { ...row, dismissed: [...row.dismissed, id] };
    });
    dismissFirstStep(userId, id).catch((e) => {
      console.error('[useFirstSteps] dismiss failed', e);
      queryClient.invalidateQueries({ queryKey: [FIRST_STEPS_QUERY_KEY] });
    });
  }, [userId, queryClient]);

  // Falha ao ler o banco: esconde o módulo em vez de deixar o shimmer girando para sempre.
  return { ...result, loading: loading && !storedFailed, dismiss };
}

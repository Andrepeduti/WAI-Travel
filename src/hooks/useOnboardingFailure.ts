import { useAuth } from '@/contexts/AuthContext';
import { useLoadFailure } from '@/hooks/useLoadFailure';

/** Falha ao carregar o status do perfil de quem está logado — sem ele não dá para abrir o app. */
export function useOnboardingFailure() {
  const { session, onboardingCompleted, onboardingError, refreshOnboardingStatus } = useAuth();
  return useLoadFailure({
    data: onboardingCompleted ?? undefined,
    isError: !!session && !!onboardingError,
    error: onboardingError,
    refetch: refreshOnboardingStatus,
  });
}

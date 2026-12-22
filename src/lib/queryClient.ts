import { QueryClient } from '@tanstack/react-query';
import { RequestError } from '@/lib/loadError';

/** O cliente do Supabase já tentou 4 vezes (~7s) nesses casos; repetir só atrasaria a tela de erro. */
const alreadyRetried = (error: unknown) =>
  error instanceof RequestError && [0, 503, 520].includes(error.status ?? -1);

/**
 * Instância única do React Query. Fica fora do App para que módulos não-React
 * (ex.: atualizações otimistas de roteiros) possam ler/escrever no mesmo cache.
 */
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      gcTime: 5 * 60_000,
      refetchOnWindowFocus: false,
      retry: (failures, error) => failures < 1 && !alreadyRetried(error),
    },
  },
});

import { useCallback, useEffect, useRef, useState } from 'react';
import { isOffline } from '@/lib/loadError';

export interface LoadFailure {
  error: unknown;
  /** Quantas vezes a pessoa já tentou de novo. */
  attempts: number;
  retrying: boolean;
  retry: () => void;
}

/** O que a falha precisa saber da consulta (compatível com o retorno do `useQuery`). */
interface QueryLike {
  data: unknown;
  isError: boolean;
  error: unknown;
  refetch: () => Promise<unknown>;
  /** `paused` = o React Query nem tentou, por estar sem internet. */
  fetchStatus?: 'fetching' | 'paused' | 'idle';
}

/**
 * Falha no carregamento inicial de uma tela, ou `null`. Com dados já em tela, um refetch que
 * falha não conta. Durante a nova tentativa a falha continua valendo, para a tela de erro não piscar.
 */
export function useLoadFailure({ data, isError, error, refetch, fetchStatus }: QueryLike): LoadFailure | null {
  const [attempts, setAttempts] = useState(0);
  const [retrying, setRetrying] = useState(false);
  const lastError = useRef<unknown>(null);
  if (isError) lastError.current = error;

  const hasData = data !== undefined;
  useEffect(() => {
    if (hasData) setAttempts(0);
  }, [hasData]);

  const retry = useCallback(async () => {
    // Sem internet o React Query deixaria a tentativa pendurada até a conexão voltar.
    if (isOffline()) return;
    setRetrying(true);
    try {
      await refetch();
    } finally {
      setAttempts((n) => n + 1);
      setRetrying(false);
    }
  }, [refetch]);

  if (hasData || !(isError || retrying || fetchStatus === 'paused')) return null;
  return { error: lastError.current, attempts, retrying, retry: () => void retry() };
}

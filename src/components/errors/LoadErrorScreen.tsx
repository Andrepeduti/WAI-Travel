import { useEffect, useRef } from 'react';
import { ErrorScreen } from '@/components/errors/ErrorScreen';
import { useGoHome } from '@/hooks/useGoHome';
import type { LoadFailure } from '@/hooks/useLoadFailure';
import { classifyLoadError } from '@/lib/loadError';

interface LoadErrorScreenProps {
  failure: LoadFailure;
  onClose?: () => void;
  /** Falha na abertura do app: não existe "tela inicial" para onde ir, só tentar de novo. */
  boot?: boolean;
}

/**
 * Falha ao carregar os dados de uma tela. Sem internet e servidor fora do ar têm telas próprias;
 * o resto oferece "tentar novamente" e, se falhar de novo, manda para a tela inicial.
 */
export function LoadErrorScreen({ failure, onClose, boot = false }: LoadErrorScreenProps) {
  const goHome = useGoHome();
  const { error, attempts, retrying, retry } = failure;
  const kind = classifyLoadError(error);

  // Voltou a internet: tenta de novo sozinho.
  const retryRef = useRef(retry);
  retryRef.current = retry;
  useEffect(() => {
    const onOnline = () => retryRef.current();
    window.addEventListener('online', onOnline);
    return () => window.removeEventListener('online', onOnline);
  }, []);

  if (kind === 'load-failed' && !boot && attempts > 0 && !retrying) {
    return <ErrorScreen variant="load-failed-final" onAction={goHome} onClose={onClose} />;
  }
  const variant = kind === 'load-failed' && boot ? 'instability' : kind;
  return <ErrorScreen variant={variant} onAction={retry} onClose={onClose} busy={retrying} />;
}

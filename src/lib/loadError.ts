import { isAuthRetryableFetchError } from '@supabase/supabase-js';

/** Falha ao falar com o servidor, com o status HTTP da resposta (0 = não houve resposta). */
export class RequestError extends Error {
  constructor(message: string, public status?: number) {
    super(message);
    this.name = 'RequestError';
  }
}

/** Converte o `{ error, status }` de uma consulta do Supabase em um erro que as telas sabem classificar. */
export function toRequestError(error: { message?: string } | null, status?: number): RequestError {
  return new RequestError(error?.message || 'Falha ao carregar', status);
}

/** Lança só quando o servidor de autenticação não respondeu (estar deslogado não é erro de carregamento). */
export function throwIfAuthUnreachable(error: unknown): void {
  if (isAuthRetryableFetchError(error)) throw toRequestError(error, error.status);
}

export const isOffline = () => typeof navigator !== 'undefined' && navigator.onLine === false;

const NETWORK_MESSAGE =
  /failed to fetch|load failed|networkerror|network request failed|failed to send a request|dynamically imported module|importing a module script failed/i;

const statusOf = (error: unknown) => (error as { status?: number } | null)?.status;
const messageOf = (error: unknown) => String((error as { message?: string } | null)?.message ?? '');

/** A requisição não chegou a ter resposta (queda de rede). */
export const isNetworkError = (error: unknown) => statusOf(error) === 0 || NETWORK_MESSAGE.test(messageOf(error));

export type LoadErrorKind = 'no-connection' | 'instability' | 'load-failed';

/** Qual tela de erro explica melhor uma falha de carregamento. */
export function classifyLoadError(error: unknown): LoadErrorKind {
  if (isOffline() || isNetworkError(error)) return 'no-connection';
  if ((statusOf(error) ?? 0) >= 500) return 'instability';
  return 'load-failed';
}

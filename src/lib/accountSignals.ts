import { supabase } from '@/integrations/supabase/client';
import { queryClient } from '@/lib/queryClient';
import {
  CREATOR_ACCESS_QUERY_KEY,
  PROFILE_BADGE_QUERY_KEY,
  PROFILE_QUERY_KEY,
  USER_GOALS_QUERY_KEY,
} from '@/lib/queryKeys';

/**
 * Sinal da conta em tempo real (tabela account_signals), disparado pelo portal admin:
 * - UPDATE/INSERT da minha linha → selo ou acesso de criador mudou: recarrega esses dados.
 * - DELETE da minha linha → a conta foi excluída: o app desloga.
 * Ao voltar do background (o WebSocket cai com o app em segundo plano) recarrega
 * os mesmos dados e confere no Auth se a conta ainda existe.
 */

/** Dados que o portal pode mudar: refeitos na próxima leitura (as telas abertas atualizam na hora). */
export function invalidateAccountQueries() {
  for (const key of [CREATOR_ACCESS_QUERY_KEY, USER_GOALS_QUERY_KEY, PROFILE_BADGE_QUERY_KEY, PROFILE_QUERY_KEY]) {
    void queryClient.invalidateQueries({ queryKey: [key] });
  }
}

/** false só quando o Auth confirma que a conta/sessão não vale mais (falha de rede não desloga). */
async function accountStillValid(): Promise<boolean> {
  const { error } = await supabase.auth.getUser();
  if (!error) return true;
  const status = (error as { status?: number }).status;
  return !(error.code === 'user_not_found' || error.code === 'session_not_found' || status === 403);
}

export function subscribeAccountSignals(userId: string, onRemoved: () => void): () => void {
  let closed = false;
  let removed = false;
  let signalId: string | null = null;
  let subscribedBefore = false;

  const fireRemoved = () => {
    if (closed || removed) return;
    removed = true;
    onRemoved();
  };
  const verify = async () => {
    if (closed) return;
    if (!(await accountStillValid())) fireRemoved();
  };

  const filter = `user_id=eq.${userId}`;
  const channel = supabase
    // Nome único por inscrição: o StrictMode monta duas vezes e o Supabase recusa canal repetido.
    .channel(`account-signals:${userId}:${Math.random().toString(36).slice(2)}`)
    .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'account_signals', filter }, () =>
      invalidateAccountQueries(),
    )
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'account_signals', filter }, () =>
      invalidateAccountQueries(),
    )
    // DELETE não aceita filtro e chega só com a chave primária: comparo com o id da minha linha.
    .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'account_signals' }, (payload) => {
      const oldId = (payload.old as { id?: string } | null)?.id;
      if (oldId && signalId && oldId === signalId) fireRemoved();
    })
    .subscribe((status) => {
      if (status !== 'SUBSCRIBED') return;
      // Reconectou (ex.: voltou do background): pode ter perdido eventos.
      if (subscribedBefore) {
        invalidateAccountQueries();
        void verify();
      }
      subscribedBefore = true;
    });

  supabase.rpc('ensure_account_signal').then(({ data, error }) => {
    if (closed) return;
    if (error) {
      // Ex.: conta excluída com o token ainda válido (a FK falha) — o Auth confirma.
      void verify();
      return;
    }
    signalId = (data as string | null) ?? null;
  });

  const onVisibility = () => {
    if (document.visibilityState !== 'visible') return;
    invalidateAccountQueries();
    void verify();
  };
  document.addEventListener('visibilitychange', onVisibility);

  return () => {
    closed = true;
    document.removeEventListener('visibilitychange', onVisibility);
    void supabase.removeChannel(channel);
  };
}

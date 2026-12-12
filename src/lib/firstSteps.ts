/**
 * "Primeiros passos" da Home (substitui o tour guiado do primeiro acesso).
 * Fonte: regras "Primeiros passos · Viajante (padrão)" e "Primeiros passos · Criador" (Figma WAI).
 *
 * - Criador (marcou "Publicar e vender meus roteiros") tem prioridade; ao concluir/dispensar
 *   os 4 passos, troca para Viajante se o usuário também marcou uma opção de viajante.
 * - Passos concluem sozinhos quando o usuário faz a ação; o card dispensado (X) não volta.
 * - Estado salvo no banco (tabela `user_first_steps`): `finished_at` preenchido = o módulo
 *   nunca mais aparece para o usuário.
 */
import { supabase } from '@/integrations/supabase/client';

export type FirstStepId =
  | 'buy' | 'follow' | 'plan' | 'invite'
  | 'profile' | 'publish' | 'earnings' | 'inviteCreator';

export type FirstStepsTrack = 'traveler' | 'creator';

export const FIRST_STEPS_BY_TRACK: Record<FirstStepsTrack, FirstStepId[]> = {
  traveler: ['buy', 'follow', 'plan', 'invite'],
  creator: ['profile', 'publish', 'earnings', 'inviteCreator'],
};

export const FIRST_STEPS_QUERY_KEY = 'first-steps-row';
export const FIRST_STEPS_CHANGED_EVENT = 'wai:first-steps-changed';

export interface FirstStepsRow {
  done: FirstStepId[];
  dismissed: FirstStepId[];
  /** Enviou (copiou) o link de convite — vale para "Convide amigos" e "Indique um amigo criador". */
  invited: boolean;
  /** ISO de quando o módulo terminou; preenchido = nunca mais aparece. */
  finishedAt: string | null;
}

export const EMPTY_FIRST_STEPS: FirstStepsRow = { done: [], dismissed: [], invited: false, finishedAt: null };

// A tabela ainda não está nos tipos gerados do Supabase.
const db = supabase as unknown as { from: (table: string) => any };

export async function fetchFirstSteps(userId: string): Promise<FirstStepsRow> {
  const { data, error } = await db
    .from('user_first_steps')
    .select('done, dismissed, invited, finished_at')
    .eq('user_id', userId)
    .maybeSingle();
  if (error) throw error;
  if (!data) return EMPTY_FIRST_STEPS;
  return {
    done: Array.isArray(data.done) ? data.done : [],
    dismissed: Array.isArray(data.dismissed) ? data.dismissed : [],
    invited: data.invited === true,
    finishedAt: data.finished_at ?? null,
  };
}

// Escritas em fila: cada uma lê o estado atual e grava o merge, sem uma sobrescrever a outra.
let writeQueue: Promise<unknown> = Promise.resolve();

function patchFirstSteps(
  userId: string,
  patch: (current: FirstStepsRow) => FirstStepsRow | null,
): Promise<FirstStepsRow | null> {
  const run = async () => {
    const current = await fetchFirstSteps(userId);
    const next = patch(current);
    if (!next) return null;
    const { error } = await db.from('user_first_steps').upsert(
      {
        user_id: userId,
        done: next.done,
        dismissed: next.dismissed,
        invited: next.invited,
        finished_at: next.finishedAt,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'user_id' },
    );
    if (error) throw error;
    window.dispatchEvent(new Event(FIRST_STEPS_CHANGED_EVENT));
    return next;
  };
  const result = writeQueue.then(run, run);
  writeQueue = result.catch(() => undefined);
  return result;
}

const union = <T,>(a: T[], b: T[]) => Array.from(new Set([...a, ...b]));

export function dismissFirstStep(userId: string, id: FirstStepId) {
  return patchFirstSteps(userId, (cur) =>
    cur.dismissed.includes(id) ? null : { ...cur, dismissed: [...cur.dismissed, id] });
}

export function markFirstStepsDone(userId: string, ids: FirstStepId[]) {
  return patchFirstSteps(userId, (cur) =>
    ids.every((id) => cur.done.includes(id)) ? null : { ...cur, done: union(cur.done, ids) });
}

/** Marca o módulo como terminado: a partir daqui ele não aparece mais para o usuário. */
export function finishFirstSteps(userId: string) {
  return patchFirstSteps(userId, (cur) =>
    cur.finishedAt ? null : { ...cur, finishedAt: new Date().toISOString() });
}

/** Chamado quando o usuário envia o primeiro convite (copia o link de indicação). */
export function markInviteSent(userId: string | null | undefined) {
  if (!userId) return Promise.resolve(null);
  return patchFirstSteps(userId, (cur) => (cur.invited ? null : { ...cur, invited: true }))
    .catch((e) => { console.error('[firstSteps] markInviteSent failed', e); return null; });
}

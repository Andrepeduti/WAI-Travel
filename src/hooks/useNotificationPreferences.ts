import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';

type PrefsClient = typeof supabase & { from: (table: string) => any };

const db = supabase as PrefsClient;

interface PreferencesState {
  enabled: boolean;
  /** Categoria ausente = ligada. */
  prefs: Record<string, boolean>;
}

const DEFAULT_STATE: PreferencesState = { enabled: true, prefs: {} };

/** Preferências de notificação do usuário logado (tabela `notification_preferences`). */
export function useNotificationPreferences() {
  const { user } = useAuth();
  const [state, setState] = useState<PreferencesState>(DEFAULT_STATE);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) { setState(DEFAULT_STATE); setLoading(false); return; }
    let cancelled = false;
    db.from('notification_preferences')
      .select('enabled, prefs')
      .eq('user_id', user.id)
      .maybeSingle()
      .then(({ data, error }: { data: { enabled: boolean; prefs: Record<string, boolean> } | null; error: unknown }) => {
        if (cancelled) return;
        if (error) console.error('[useNotificationPreferences] fetch failed', error);
        if (data) setState({ enabled: data.enabled, prefs: data.prefs ?? {} });
        setLoading(false);
      });
    return () => { cancelled = true; };
  }, [user]);

  const persist = useCallback(async (next: PreferencesState, previous: PreferencesState) => {
    if (!user) return;
    setState(next);
    const { error } = await db.from('notification_preferences').upsert(
      { user_id: user.id, enabled: next.enabled, prefs: next.prefs, updated_at: new Date().toISOString() },
      { onConflict: 'user_id' },
    );
    if (error) {
      console.error('[useNotificationPreferences] save failed', error);
      setState(previous);
      toast.error('Não foi possível salvar. Tente novamente.');
    }
  }, [user]);

  const setEnabled = (enabled: boolean) => persist({ ...state, enabled }, state);
  const setCategory = (key: string, value: boolean) =>
    persist({ ...state, prefs: { ...state.prefs, [key]: value } }, state);
  const isCategoryOn = (key: string) => state.prefs[key] !== false;

  return { enabled: state.enabled, loading, setEnabled, setCategory, isCategoryOn };
}

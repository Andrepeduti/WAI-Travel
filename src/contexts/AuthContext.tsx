import { createContext, useContext, useEffect, useState, ReactNode, useCallback, useRef } from 'react';
import { isAuthRetryableFetchError, type Session, type User } from '@supabase/supabase-js';
import { supabase } from '@/integrations/supabase/client';
import { clearNavStackPersistence } from '@/hooks/useNavStack';
import { clearPendingReferralCode, getPendingReferralCode } from '@/lib/referral';
import { subscribeAccountSignals } from '@/lib/accountSignals';
import { unregisterPushToken } from '@/lib/pushNotifications';
import { queryClient } from '@/lib/queryClient';
import { toRequestError } from '@/lib/loadError';
import { toast } from 'sonner';

interface AuthContextValue {
  session: Session | null;
  user: User | null;
  loading: boolean;
  onboardingCompleted: boolean | null;
  /** Por que `onboardingCompleted` não pôde ser carregado (rede/servidor), ou `null`. */
  onboardingError: Error | null;
  refreshOnboardingStatus: () => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [onboardingCompleted, setOnboardingCompleted] = useState<boolean | null>(null);
  const [onboardingError, setOnboardingError] = useState<Error | null>(null);
  const fetchSeqRef = useRef(0);

  const fetchOnboardingStatus = useCallback(async (userId: string | undefined) => {
    if (!userId) {
      setOnboardingCompleted(null);
      setOnboardingError(null);
      return;
    }
    const seq = ++fetchSeqRef.current;
    try {
      const { data, error, status } = await supabase
        .from('profiles')
        .select('onboarding_completed, username, name')
        .eq('user_id', userId)
        .maybeSingle();
      if (seq !== fetchSeqRef.current) return; // stale
      if (error) {
        console.error('[Auth] failed to load profile onboarding status:', error);
        setOnboardingCompleted(null);
        setOnboardingError(toRequestError(error, status));
        return;
      }
      const complete = !!data?.onboarding_completed && !!data?.username && !!data?.name;
      setOnboardingCompleted(complete);
      setOnboardingError(null);
    } catch (e) {
      if (seq !== fetchSeqRef.current) return;
      console.error('[Auth] threw loading profile onboarding status:', e);
      setOnboardingCompleted(null);
      setOnboardingError(e instanceof Error ? e : toRequestError(null));
    }
  }, []);

  const refreshOnboardingStatus = useCallback(async () => {
    await fetchOnboardingStatus(session?.user?.id);
  }, [fetchOnboardingStatus, session?.user?.id]);

  useEffect(() => {
    // 1. Subscribe FIRST so we never miss an event
    const { data: sub } = supabase.auth.onAuthStateChange((_event, newSession) => {
      setSession(newSession);
      setLoading(false);
    });

    // 2. Then read existing session and verify it
    const verifySession = async () => {
      const { data } = await supabase.auth.getSession();
      let activeSession = data.session;

      if (activeSession) {
        // Validate user against the auth server
        const { error } = await supabase.auth.getUser();
        
        // Sem resposta do servidor (offline/instável) não prova nada: mantém a pessoa logada.
        if (error && !isAuthRetryableFetchError(error)) {
          console.warn('[Auth] User validation failed. Session invalid or user deleted.', error);
          // Force logout if user is deleted or token is invalid
          try { await supabase.auth.signOut(); } catch { /* noop */ }
          try {
            Object.keys(localStorage).forEach((k) => {
              if (k.startsWith('sb-') || k.includes('supabase.auth') || k.startsWith('wai-travel-')) {
                localStorage.removeItem(k);
              }
            });
          } catch { /* noop */ }
          activeSession = null;
        }
      }

      setSession(activeSession);
      setLoading(false);
    };

    verifySession();

    return () => {
      sub.subscription.unsubscribe();
    };
  }, []);

  // Sempre que a sessão mudar, recalcule o status de onboarding.
  useEffect(() => {
    if (!session?.user?.id) {
      setOnboardingCompleted(null);
      setOnboardingError(null);
      // Sem sessão: descarta o histórico de telas guardado para não vazar para a próxima conta.
      clearNavStackPersistence();
      return;
    }
    fetchOnboardingStatus(session.user.id);

    // Veio por um link de indicação (/i/<codigo>)? Registra uma vez; o banco ignora contas antigas.
    const pendingReferral = getPendingReferralCode();
    if (pendingReferral) {
      (supabase as unknown as { rpc: (fn: string, args: Record<string, unknown>) => Promise<{ error: unknown }> })
        .rpc('register_referral', { p_code: pendingReferral })
        .then(({ error }) => {
          if (error) console.error('[Auth] register_referral failed', error);
          else clearPendingReferralCode();
        });
    }
  }, [session?.user?.id, fetchOnboardingStatus]);

  const signOut = async () => {
    // Antes de encerrar a sessão (a RPC precisa do usuário logado). Não trava o logout se a rede falhar.
    await Promise.race([
      unregisterPushToken().catch(() => {}),
      new Promise((resolve) => setTimeout(resolve, 3000)),
    ]);
    try {
      const { error } = await supabase.auth.signOut();
      if (error) console.error('[Auth] signOut error:', error);
    } catch (e) {
      console.error('[Auth] signOut threw:', e);
    } finally {
      // Limpa qualquer cache local que possa restaurar a sessão
      try {
        Object.keys(localStorage).forEach((k) => {
          if (k.startsWith('sb-') || k.includes('supabase.auth') || k.startsWith('wai-travel-')) {
            localStorage.removeItem(k);
          }
        });
      } catch { /* noop */ }
      setSession(null);
      setOnboardingCompleted(null);
    }
  };

  // Mudanças feitas pelo portal admin chegam em tempo real; conta excluída desloga na hora.
  useEffect(() => {
    const userId = session?.user?.id;
    if (!userId) return;
    return subscribeAccountSignals(userId, () => {
      toast.error('Sua conta foi removida pela equipe WAI.');
      // A conta já não existe no servidor: limpa só a sessão local.
      void supabase.auth.signOut({ scope: 'local' }).catch(() => {}).finally(() => {
        try {
          Object.keys(localStorage).forEach((k) => {
            if (k.startsWith('sb-') || k.includes('supabase.auth') || k.startsWith('wai-travel-')) {
              localStorage.removeItem(k);
            }
          });
        } catch { /* noop */ }
        queryClient.clear();
        setSession(null);
        setOnboardingCompleted(null);
        // Recarrega no login: descarta estado em memória e canais abertos da conta removida.
        setTimeout(() => window.location.replace('/login'), 1200);
      });
    });
  }, [session?.user?.id]);

  return (
    <AuthContext.Provider
      value={{
        session,
        user: session?.user ?? null,
        loading,
        onboardingCompleted,
        onboardingError,
        refreshOnboardingStatus,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}

import { useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import {
  enablePush,
  initPushListeners,
  registerPushIfGranted,
  syncPushPermission,
} from '@/lib/pushNotifications';

const askedKey = (userId: string) => `wai-push-asked:${userId}`;

/**
 * Registro do aparelho para push (montado uma vez no App). Não renderiza nada.
 * - A permissão do celular manda no interruptor geral de Configurações › Notificações
 *   (`syncPushPermission`), conferida no login e sempre que o app volta para a frente.
 * - Permissão concedida: registra o token a cada login.
 * - Ainda não perguntado: abre direto o pedido nativo do sistema na Home, uma única vez por conta.
 */
export function PushRegistration() {
  const { user, onboardingCompleted } = useAuth();
  const location = useLocation();
  const registeredFor = useRef<string | null>(null);
  const userId = user?.id ?? null;
  const ready = Boolean(userId) && onboardingCompleted === true;

  useEffect(() => {
    initPushListeners();
  }, []);

  // Logout apaga o token no banco: no próximo login (mesmo usuário) registra de novo.
  useEffect(() => {
    if (!userId) registeredFor.current = null;
  }, [userId]);

  // Voltou para o app (ex.: dos Ajustes do iPhone): a permissão pode ter mudado.
  useEffect(() => {
    if (!ready || !userId) return;
    const onVisible = () => {
      if (document.visibilityState !== 'visible') return;
      void syncPushPermission(userId).then((permission) => {
        if (permission === 'granted') void registerPushIfGranted();
      });
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [ready, userId]);

  useEffect(() => {
    if (!ready || !userId) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;

    void syncPushPermission(userId).then((permission) => {
      if (cancelled) return;
      if (permission === 'granted') {
        if (registeredFor.current !== userId) {
          registeredFor.current = userId;
          void registerPushIfGranted();
        }
        return;
      }
      if (permission !== 'prompt' || location.pathname !== '/home') return;
      if (localStorage.getItem(askedKey(userId))) return;
      // Espera a Home assentar antes de abrir o pedido do sistema.
      timer = setTimeout(() => {
        if (cancelled) return;
        localStorage.setItem(askedKey(userId), '1');
        registeredFor.current = userId;
        void enablePush().then(() => syncPushPermission(userId));
      }, 2500);
    });

    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [ready, userId, location.pathname]);

  return null;
}

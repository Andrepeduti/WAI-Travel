import { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { PermissionPrePrompt } from '@/components/permissions/PermissionPrePrompt';
import { enablePush, getPushPermission, initPushListeners, registerPushIfGranted } from '@/lib/pushNotifications';

const askedKey = (userId: string) => `wai-push-asked:${userId}`;

/**
 * Registro do aparelho para push (montado uma vez no App).
 * - Permissão já concedida: registra o token a cada login.
 * - Ainda não perguntado: mostra o pré-prompt na Home, uma única vez por conta
 *   (depois disso a pessoa liga em Configurações › Notificações).
 */
export function PushRegistration() {
  const { user, onboardingCompleted } = useAuth();
  const location = useLocation();
  const [open, setOpen] = useState(false);
  const registeredFor = useRef<string | null>(null);

  useEffect(() => {
    initPushListeners();
  }, []);

  useEffect(() => {
    // Logout apaga o token no banco: no próximo login (mesmo usuário) registra de novo.
    if (!user) registeredFor.current = null;
    if (!user || onboardingCompleted !== true) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;

    void getPushPermission().then((permission) => {
      if (cancelled) return;
      if (permission === 'granted') {
        if (registeredFor.current !== user.id) {
          registeredFor.current = user.id;
          void registerPushIfGranted();
        }
        return;
      }
      if (permission !== 'prompt' || location.pathname !== '/home') return;
      if (localStorage.getItem(askedKey(user.id))) return;
      // Espera a Home assentar antes de abrir o sheet.
      timer = setTimeout(() => { if (!cancelled) setOpen(true); }, 2500);
    });

    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [user, onboardingCompleted, location.pathname]);

  const close = () => {
    setOpen(false);
    if (user) localStorage.setItem(askedKey(user.id), '1');
  };

  return (
    <PermissionPrePrompt
      open={open}
      kind="notifications"
      onAllow={() => {
        close();
        void enablePush();
      }}
      onCancel={close}
    />
  );
}

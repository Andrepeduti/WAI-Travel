import { useEffect, useState } from 'react';
import { ErrorScreen } from '@/components/errors/ErrorScreen';
import { isOffline } from '@/lib/loadError';

/** Quedas mais curtas que isso (troca de Wi-Fi para 4G, por exemplo) não interrompem a pessoa. */
const GRACE_MS = 2500;

/**
 * Aviso global de "sem conexão". Fica por cima da tela atual, sem desmontá-la, e some sozinho
 * quando a internet volta. Fechado no X, só reaparece na próxima queda.
 */
export function OfflineOverlay() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    let timer: number | undefined;
    const schedule = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        // A própria tela já pode estar mostrando um erro: não empilha outro.
        if (isOffline() && !document.querySelector('[data-error-screen]')) setVisible(true);
      }, GRACE_MS);
    };
    const hide = () => {
      window.clearTimeout(timer);
      setVisible(false);
    };
    if (isOffline()) schedule();
    window.addEventListener('offline', schedule);
    window.addEventListener('online', hide);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('offline', schedule);
      window.removeEventListener('online', hide);
    };
  }, []);

  if (!visible) return null;
  return (
    <ErrorScreen
      variant="no-connection"
      onAction={() => {
        if (!isOffline()) setVisible(false);
      }}
      onClose={() => setVisible(false)}
    />
  );
}

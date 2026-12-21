/**
 * Push no celular (Capacitor). Só funciona no app nativo; no navegador tudo vira no-op.
 *
 * - iOS entrega o token APNs e Android o token FCM; os dois vão para `push_tokens` via RPC.
 * - Ao tocar num push, o app recebe `notificationId` e quem estiver ouvindo (`onPushOpen`)
 *   abre a tela certa. Toques que chegam antes de alguém ouvir (app fechado) ficam guardados.
 */
import { Capacitor } from '@capacitor/core';
import { PushNotifications } from '@capacitor/push-notifications';
import { supabase } from '@/integrations/supabase/client';

export type PushPermission = 'granted' | 'denied' | 'prompt' | 'unsupported';

// Não começa com "wai-travel-": sobrevive ao logout de propósito (o token é do aparelho).
const TOKEN_KEY = 'wai-push-token';

type RpcClient = { rpc: (fn: string, args: Record<string, unknown>) => Promise<{ error: unknown }> };
const rpc = supabase as unknown as RpcClient;

let listenersReady = false;
let pendingOpen: string | null = null;
const openListeners = new Set<(notificationId: string) => void>();

export const isPushSupported = () =>
  Capacitor.isNativePlatform() && Capacitor.isPluginAvailable('PushNotifications');

async function saveToken(token: string) {
  const { data } = await supabase.auth.getSession();
  if (!data.session) return;
  const { error } = await rpc.rpc('register_push_token', { p_token: token, p_platform: Capacitor.getPlatform() });
  if (error) console.error('[push] register_push_token failed', error);
}

/** Liga os ouvintes do plugin. Chamar cedo (antes do login) para não perder o toque que abriu o app. */
export function initPushListeners() {
  if (listenersReady || !isPushSupported()) return;
  listenersReady = true;

  void PushNotifications.addListener('registration', ({ value }) => {
    localStorage.setItem(TOKEN_KEY, value);
    void saveToken(value);
  });
  void PushNotifications.addListener('registrationError', (err) => {
    console.error('[push] registration error', err);
  });
  void PushNotifications.addListener('pushNotificationActionPerformed', ({ notification }) => {
    const id = notification.data?.notificationId;
    if (typeof id !== 'string' || !id) return;
    if (openListeners.size > 0) openListeners.forEach((listener) => listener(id));
    else pendingOpen = id;
  });
}

export async function getPushPermission(): Promise<PushPermission> {
  if (!isPushSupported()) return 'unsupported';
  const { receive } = await PushNotifications.checkPermissions();
  if (receive === 'granted') return 'granted';
  if (receive === 'denied') return 'denied';
  return 'prompt';
}

/** Pede a permissão nativa (depois do pré-prompt) e registra o aparelho. */
export async function enablePush(): Promise<boolean> {
  if (!isPushSupported()) return false;
  initPushListeners();
  let { receive } = await PushNotifications.checkPermissions();
  if (receive !== 'granted') ({ receive } = await PushNotifications.requestPermissions());
  if (receive !== 'granted') return false;
  await PushNotifications.register();
  return true;
}

/** Já tem permissão? Registra de novo (o token pode mudar e o usuário logado pode ser outro). */
export async function registerPushIfGranted() {
  if ((await getPushPermission()) !== 'granted') return;
  initPushListeners();
  await PushNotifications.register();
}

/** Logout: o aparelho para de receber push desta conta. Chamar ANTES de encerrar a sessão. */
export async function unregisterPushToken() {
  if (!isPushSupported()) return;
  const token = localStorage.getItem(TOKEN_KEY);
  if (!token) return;
  const { error } = await rpc.rpc('unregister_push_token', { p_token: token });
  if (error) console.error('[push] unregister_push_token failed', error);
}

/** Disparado quando `notification_preferences` muda fora da tela de Configurações. */
export const NOTIFICATION_PREFS_CHANGED_EVENT = 'notification-preferences:changed';

const lastPermissionKey = (userId: string) => `wai-push-permission:${userId}`;

/**
 * Casa o interruptor geral (Configurações › Notificações) com a permissão do celular:
 * permitiu → ligado; negou → desligado; mudou depois nos ajustes do aparelho → acompanha.
 * Só age quando a permissão MUDA, então desligar só no app (com permissão dada) é respeitado.
 * Devolve a permissão atual.
 */
export async function syncPushPermission(userId: string): Promise<PushPermission> {
  const permission = await getPushPermission();
  if (permission === 'unsupported' || permission === 'prompt') return permission;

  const key = lastPermissionKey(userId);
  if (localStorage.getItem(key) === permission) return permission;

  const db = supabase as unknown as { from: (table: string) => any };
  const { error } = await db.from('notification_preferences').upsert(
    { user_id: userId, enabled: permission === 'granted', updated_at: new Date().toISOString() },
    { onConflict: 'user_id' },
  );
  if (error) {
    console.error('[push] failed to sync notification preference', error);
    return permission; // tenta de novo na próxima vez
  }
  localStorage.setItem(key, permission);
  window.dispatchEvent(new Event(NOTIFICATION_PREFS_CHANGED_EVENT));
  return permission;
}

/** Ouve toques em push. Entrega na hora um toque que chegou antes (app aberto pelo push). */
export function onPushOpen(listener: (notificationId: string) => void): () => void {
  openListeners.add(listener);
  if (pendingOpen) {
    const id = pendingOpen;
    pendingOpen = null;
    listener(id);
  }
  return () => {
    openListeners.delete(listener);
  };
}

// Edge Function: send-push
// Chamada pelo gatilho `trg_notifications_dispatch_push` (pg_net, header x-push-secret conferido no
// Vault pela RPC `push_webhook_secret_matches`) a cada
// notificação nova, ou manualmente com `Authorization: Bearer <SERVICE_ROLE_KEY>`.
// Corpo: { "notification_id": "<uuid>" }.
//
// 1) Lê a notificação no banco (nunca confia no corpo além do id).
// 2) Confere as preferências: interruptor geral + categoria do tipo. Transacionais sempre vão.
// 3) Envia para cada aparelho do usuário (iOS → APNs, Android → FCM) e apaga tokens inválidos.
//
// O push leva só `notificationId` e `type`: ao tocar, o app busca a notificação e decide a tela
// pelo mesmo catálogo da central (src/lib/notificationCatalog.ts).
import { adminClient, json, safeEqual } from '../_shared/http.ts';
import { NOTIFICATION_CATEGORIES } from '../_shared/notificationCategories.ts';
import { sendApns, type ApnsEnv, type PushMessage, type SendResult } from '../_shared/apns.ts';
import { sendFcm } from '../_shared/fcm.ts';

// Regras do Figma: título até 30 caracteres, texto até 110.
const clip = (value: string, max: number) => (value.length > max ? `${value.slice(0, max - 1).trimEnd()}…` : value);

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json({ error: 'Método não permitido' }, 405);

  const admin = adminClient();

  // Gatilho: o segredo é conferido direto no Vault (push_webhook_secret), sem cópia em env.
  const bearer = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
  const isAdmin = safeEqual(bearer, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '');
  let isTrigger = false;
  const providedSecret = req.headers.get('x-push-secret') ?? '';
  if (!isAdmin && providedSecret) {
    const { data, error } = await admin.rpc('push_webhook_secret_matches', { p_secret: providedSecret });
    if (error) console.error('[send-push] secret check failed', error);
    isTrigger = data === true;
  }
  if (!isTrigger && !isAdmin) return json({ error: 'Unauthorized' }, 401);

  let notificationId = '';
  try {
    notificationId = String((await req.json())?.notification_id ?? '');
  } catch {
    /* corpo inválido */
  }
  if (!notificationId) return json({ error: 'notification_id obrigatório' }, 400);

  const { data: notification, error: notifError } = await admin
    .from('notifications')
    .select('id, user_id, type, title, body')
    .eq('id', notificationId)
    .maybeSingle();
  if (notifError) {
    console.error('[send-push] load notification', notifError);
    return json({ error: 'Falha ao ler notificação' }, 500);
  }
  if (!notification) return json({ skipped: 'notificação não encontrada' });

  const title = clip(String(notification.title ?? '').trim(), 30);
  const body = clip(String(notification.body ?? '').trim(), 110);
  if (!title && !body) return json({ skipped: 'sem texto' });

  // Preferências: categoria ausente em `prefs` = ligada. Transacional (null) ignora tudo.
  const category = notification.type in NOTIFICATION_CATEGORIES ? NOTIFICATION_CATEGORIES[notification.type] : null;
  if (category !== null) {
    const { data: prefs } = await admin
      .from('notification_preferences')
      .select('enabled, prefs')
      .eq('user_id', notification.user_id)
      .maybeSingle();
    if (prefs && (prefs.enabled === false || (prefs.prefs as Record<string, boolean> | null)?.[category] === false)) {
      return json({ skipped: `preferência desligada (${category})` });
    }
  }

  const { data: tokens, error: tokensError } = await admin
    .from('push_tokens')
    .select('token, platform, apns_env')
    .eq('user_id', notification.user_id);
  if (tokensError) {
    console.error('[send-push] load tokens', tokensError);
    return json({ error: 'Falha ao ler aparelhos' }, 500);
  }
  if (!tokens?.length) return json({ skipped: 'sem aparelhos' });

  const message: PushMessage = {
    title,
    body,
    data: { notificationId: notification.id, type: notification.type },
  };

  const results = await Promise.all(tokens.map(async (t) => {
    let result: SendResult;
    try {
      result = t.platform === 'ios'
        ? await sendApns(t.token, message, (t.apns_env as ApnsEnv | null) ?? null)
        : await sendFcm(t.token, message);
    } catch (e) {
      result = { ok: false, invalidToken: false, reason: e instanceof Error ? e.message : String(e) };
    }

    if (result.ok && result.env && result.env !== t.apns_env) {
      await admin.from('push_tokens').update({ apns_env: result.env }).eq('token', t.token);
    }
    if (!result.ok) {
      console.warn(`[send-push] ${t.platform} falhou: ${result.reason}`);
      if (result.invalidToken) await admin.from('push_tokens').delete().eq('token', t.token);
    }
    return result.ok;
  }));

  const sent = results.filter(Boolean).length;
  return json({ ok: true, sent, failed: results.length - sent });
});

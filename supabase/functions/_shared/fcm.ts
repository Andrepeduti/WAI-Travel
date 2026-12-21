// Envio pelo Firebase Cloud Messaging (API HTTP v1). Usado para aparelhos Android.
//
// Secret: FCM_SERVICE_ACCOUNT = JSON da conta de serviço do Firebase (Configurações do projeto › Contas de serviço).
import { signJwt } from './pushCrypto.ts';
import type { PushMessage, SendResult } from './apns.ts';

interface ServiceAccount {
  project_id: string;
  client_email: string;
  private_key: string;
}

let cachedAccess: { token: string; expiresAt: number } | null = null;

function serviceAccount(): ServiceAccount {
  const raw = Deno.env.get('FCM_SERVICE_ACCOUNT');
  if (!raw) throw new Error('FCM não configurado (FCM_SERVICE_ACCOUNT)');
  return JSON.parse(raw) as ServiceAccount;
}

async function accessToken(sa: ServiceAccount): Promise<string> {
  if (cachedAccess && cachedAccess.expiresAt > Date.now()) return cachedAccess.token;
  const now = Math.floor(Date.now() / 1000);
  const assertion = await signJwt('RS256', {}, {
    iss: sa.client_email,
    scope: 'https://www.googleapis.com/auth/firebase.messaging',
    aud: 'https://oauth2.googleapis.com/token',
    iat: now,
    exp: now + 3600,
  }, sa.private_key);
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion }),
  });
  if (!res.ok) throw new Error(`Google OAuth ${res.status}: ${await res.text()}`);
  const { access_token, expires_in } = await res.json() as { access_token: string; expires_in: number };
  cachedAccess = { token: access_token, expiresAt: Date.now() + (expires_in - 300) * 1000 };
  return access_token;
}

export async function sendFcm(deviceToken: string, message: PushMessage): Promise<SendResult> {
  const sa = serviceAccount();
  const res = await fetch(`https://fcm.googleapis.com/v1/projects/${sa.project_id}/messages:send`, {
    method: 'POST',
    headers: { authorization: `Bearer ${await accessToken(sa)}`, 'content-type': 'application/json' },
    body: JSON.stringify({
      message: {
        token: deviceToken,
        notification: { title: message.title, body: message.body },
        data: message.data,
        android: { priority: 'high', notification: { sound: 'default' } },
      },
    }),
  });
  if (res.ok) return { ok: true };
  const text = await res.text();
  // Token que o Firebase não reconhece mais (app desinstalado, token trocado).
  const invalidToken = res.status === 404 || /UNREGISTERED|registration token is not a valid/i.test(text);
  return { ok: false, invalidToken, reason: `${res.status} ${text.slice(0, 300)}` };
}

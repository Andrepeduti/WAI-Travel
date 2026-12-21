// Envio direto para a Apple (APNs, HTTP/2 + token .p8). Usado para aparelhos iOS.
//
// Secrets: APNS_KEY_ID, APNS_TEAM_ID, APNS_PRIVATE_KEY (conteúdo do .p8), APNS_BUNDLE_ID (padrão com.waitravel.app).
import { signJwt } from './pushCrypto.ts';

export type ApnsEnv = 'production' | 'sandbox';

export interface PushMessage {
  title: string;
  body: string;
  data: Record<string, string>;
}

export type SendResult = { ok: true; env?: ApnsEnv } | { ok: false; invalidToken: boolean; reason: string };

const HOSTS: Record<ApnsEnv, string> = {
  production: 'https://api.push.apple.com',
  sandbox: 'https://api.sandbox.push.apple.com',
};

// A Apple aceita o mesmo JWT por até 1 h e recusa renovações a cada poucos segundos: cache de 50 min.
let cachedJwt: { token: string; expiresAt: number } | null = null;

async function providerToken(): Promise<string> {
  if (cachedJwt && cachedJwt.expiresAt > Date.now()) return cachedJwt.token;
  const keyId = Deno.env.get('APNS_KEY_ID');
  const teamId = Deno.env.get('APNS_TEAM_ID');
  const privateKey = Deno.env.get('APNS_PRIVATE_KEY');
  if (!keyId || !teamId || !privateKey) throw new Error('APNs não configurado (APNS_KEY_ID/APNS_TEAM_ID/APNS_PRIVATE_KEY)');
  const token = await signJwt('ES256', { kid: keyId }, { iss: teamId, iat: Math.floor(Date.now() / 1000) }, privateKey);
  cachedJwt = { token, expiresAt: Date.now() + 50 * 60 * 1000 };
  return token;
}

async function sendTo(env: ApnsEnv, deviceToken: string, message: PushMessage): Promise<{ status: number; reason: string }> {
  const res = await fetch(`${HOSTS[env]}/3/device/${deviceToken}`, {
    method: 'POST',
    headers: {
      authorization: `bearer ${await providerToken()}`,
      'apns-topic': Deno.env.get('APNS_BUNDLE_ID') ?? 'com.waitravel.app',
      'apns-push-type': 'alert',
      'apns-priority': '10',
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      aps: { alert: { title: message.title, body: message.body }, sound: 'default' },
      ...message.data,
    }),
  });
  if (res.ok) return { status: res.status, reason: '' };
  const payload = await res.json().catch(() => ({}));
  return { status: res.status, reason: String((payload as { reason?: string }).reason ?? res.statusText) };
}

/**
 * Envia para um aparelho iOS. Sem ambiente conhecido tenta produção (TestFlight/App Store) e,
 * se a Apple disser que o token é de outro ambiente, tenta sandbox (build do Xcode).
 */
export async function sendApns(deviceToken: string, message: PushMessage, knownEnv: ApnsEnv | null): Promise<SendResult> {
  const order: ApnsEnv[] = knownEnv === 'sandbox' ? ['sandbox', 'production'] : ['production', 'sandbox'];
  let last = { status: 0, reason: '' };
  for (const env of order) {
    last = await sendTo(env, deviceToken, message);
    if (last.status === 200) return { ok: true, env };
    // Token de outro ambiente: tenta o próximo. Qualquer outro erro encerra.
    if (last.reason !== 'BadDeviceToken' && last.reason !== 'BadEnvironmentKeyInToken') break;
  }
  const invalidToken = last.status === 410 || last.reason === 'BadDeviceToken' || last.reason === 'Unregistered';
  return { ok: false, invalidToken, reason: `${last.status} ${last.reason}` };
}

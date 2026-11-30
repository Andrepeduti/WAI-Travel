/** Guarda o código de indicação (vindo do link /i/<codigo>) até a conta ser criada/logada. */
const STORAGE_KEY = 'wai-referral-code';

/** Mesmo alfabeto de `generate_referral_code()` no banco, mais tolerância a minúsculas. */
const CODE_PATTERN = /^[A-Za-z0-9]{4,16}$/;

export function isValidReferralCode(code: string | undefined | null): code is string {
  return !!code && CODE_PATTERN.test(code);
}

export function storePendingReferralCode(code: string) {
  try { localStorage.setItem(STORAGE_KEY, code.toUpperCase()); } catch { /* noop */ }
}

export function getPendingReferralCode(): string | null {
  try { return localStorage.getItem(STORAGE_KEY); } catch { return null; }
}

export function clearPendingReferralCode() {
  try { localStorage.removeItem(STORAGE_KEY); } catch { /* noop */ }
}

/** Link que o usuário copia e envia aos amigos. */
export function buildReferralLink(code: string): string {
  return `${window.location.origin}/i/${code}`;
}

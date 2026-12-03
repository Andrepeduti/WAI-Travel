import { supabase } from '@/integrations/supabase/client';

const USERNAME_RE = /^[a-z0-9_.]{3,20}$/;

export const isValidUsername = (v: string) => USERNAME_RE.test(v.trim().toLowerCase());

/** Remove acentos/símbolos e devolve palavras minúsculas ("Álex  Souza" -> ["alex","souza"]). */
function words(text: string): string[] {
  return text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .split(' ')
    .filter(Boolean);
}

const randomDigits = (n: number) =>
  String(Math.floor(Math.random() * 10 ** n)).padStart(n, '0');

/**
 * Gera candidatos de @ a partir do nome e do e-mail (sem checar se já existem).
 * Se `preferred` (um @ que o usuário digitou e já está em uso) for informado, as variações
 * dele vêm primeiro.
 */
export function buildUsernameCandidates(name: string, email: string, preferred = ''): string[] {
  const parts = words(name);
  const typed = preferred.toLowerCase().replace(/[^a-z0-9_.]/g, '');
  const first = parts[0] ?? '';
  const last = parts.length > 1 ? parts[parts.length - 1] : '';
  const emailLocal = (email.split('@')[0] ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9_.]/g, '');

  const bases: string[] = [];
  if (first && last) {
    bases.push(`${first}.${last}`, `${first}${last}`, `${first[0]}${last}`, `${first}_${last}`);
  }
  if (first) bases.push(first);
  if (emailLocal) bases.push(emailLocal);

  const fromTyped: string[] = [];
  if (typed.length >= 3) {
    fromTyped.push(`${typed}${randomDigits(2)}`, `${typed}_${randomDigits(2)}`, `${typed}${randomDigits(3)}`);
    if (first && first !== typed) fromTyped.push(`${typed}.${first}`, `${first}.${typed}`);
    if (last && last !== typed) fromTyped.push(`${typed}.${last}`);
    fromTyped.push(`${typed}.wai`, `${typed}_viaja`);
  }

  const candidates: string[] = [...fromTyped, ...bases];
  // Variações com números para quando as bases estiverem ocupadas.
  bases.slice(0, 3).forEach((b) => {
    candidates.push(`${b}${randomDigits(2)}`, `${b}${randomDigits(3)}`);
  });

  return Array.from(new Set(candidates.map((c) => c.slice(0, 20)))).filter(isValidUsername);
}

/** Devolve só os @ que ainda não existem (consulta profiles_public). */
export async function filterAvailableUsernames(candidates: string[], limit = 3): Promise<string[]> {
  if (candidates.length === 0) return [];
  const { data, error } = await supabase
    .from('profiles_public')
    .select('username')
    .in('username', candidates);
  if (error) return [];
  const taken = new Set((data ?? []).map((r) => (r.username ?? '').toLowerCase()));
  return candidates.filter((c) => !taken.has(c)).slice(0, limit);
}

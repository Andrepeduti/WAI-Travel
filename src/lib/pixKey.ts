/** Apenas os dígitos de um texto. */
export const onlyDigits = (value: string) => value.replace(/\D/g, '');

/** Formata progressivamente como 000.000.000-00. */
export const formatCpf = (value: string) =>
  onlyDigits(value)
    .slice(0, 11)
    .replace(/(\d{3})(\d)/, '$1.$2')
    .replace(/(\d{3})(\d)/, '$1.$2')
    .replace(/(\d{3})(\d{1,2})$/, '$1-$2');

/** Valida o CPF pelos dígitos verificadores. */
export function isValidCpf(value: string): boolean {
  const digits = onlyDigits(value);
  if (digits.length !== 11 || /^(\d)\1{10}$/.test(digits)) return false;
  const checkDigit = (length: number) => {
    const sum = digits
      .slice(0, length)
      .split('')
      .reduce((acc, d, i) => acc + Number(d) * (length + 1 - i), 0);
    const rest = (sum * 10) % 11;
    return rest === 10 ? 0 : rest;
  };
  return checkDigit(9) === Number(digits[9]) && checkDigit(10) === Number(digits[10]);
}

/** Mostra só os 2 últimos dígitos: ***.***.***-42 */
export const maskCpf = (value: string) => `***.***.***-${onlyDigits(value).slice(-2)}`;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const RANDOM_KEY_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Valida só o formato: e-mail, chave aleatória (UUID) ou número de 10/11 dígitos
 * (CPF ou telefone, indistinguíveis), com ou sem o 55 do país.
 */
export function isValidPixKey(raw: string): boolean {
  const value = raw.trim();
  if (!value) return false;
  if (EMAIL_RE.test(value) || RANDOM_KEY_RE.test(value)) return true;
  if (!/^[\d.\-\s()+]+$/.test(value)) return false;
  const digits = onlyDigits(value);
  return digits.length === 10 || digits.length === 11 || (digits.length === 13 && digits.startsWith('55'));
}

/** Contagens compactas em pt-BR: 950 → "950", 1.200 → "1,2 mil", 2.000.000 → "2M". */
export function formatCount(value: number): string {
  const n = Math.max(0, Math.floor(value));
  if (n >= 1_000_000) return `${trim(n / 1_000_000)}M`;
  if (n >= 1_000) return `${trim(n / 1_000)} mil`;
  return String(n);
}

function trim(value: number): string {
  return (Math.floor(value * 10) / 10).toString().replace('.', ',');
}

import { resolveCountryFromText } from '@/lib/countryResolver';
import type { CountRow, ItineraryStats } from './api';

export const UNIDENTIFIED = 'Não identificado';

/**
 * País de um destino, com o mesmo tradutor do app (src/lib/countryResolver.ts).
 * Ordem: a cidade ("Paris"), depois as partes depois da vírgula da direita para a esquerda
 * ignorando siglas de 2 letras ("Gramado, RS" não pode virar Sérvia), e por fim o país
 * do cadastro de cidades.
 */
export function resolveDestinationCountry(name: string, hint?: string | null): string | null {
  const parts = name.split(',').map((p) => p.trim()).filter(Boolean);
  const city = parts[0] ?? name;
  const byCity = resolveCountryFromText(city);
  if (byCity) return byCity;

  for (let i = parts.length - 1; i >= 1; i--) {
    if (parts[i].length <= 2) continue;
    const match = resolveCountryFromText(parts[i]);
    if (match) return match;
  }

  const h = hint?.trim();
  if (h && h.length > 2) return resolveCountryFromText(h) ?? h;
  return null;
}

/**
 * Roteiros por país: cada roteiro conta uma vez em cada país dos seus destinos.
 * Também devolve os destinos que ficaram sem país (para saber o que falta mapear).
 */
export function computeCountryStats(stats: ItineraryStats): { byCountry: CountRow[]; unresolved: CountRow[] } {
  const countryByDest = new Map<string, string | null>();
  const unresolved: CountRow[] = [];
  for (const d of stats.by_destination ?? []) {
    const country = resolveDestinationCountry(d.name, d.hint);
    countryByDest.set(d.name.trim().toLowerCase(), country);
    if (!country) unresolved.push({ name: d.name, store: d.store, total: d.total });
  }

  const totals = new Map<string, CountRow>();
  for (const combo of stats.combos ?? []) {
    const countries = new Set<string>();
    for (const dest of combo.d) countries.add(countryByDest.get(dest.trim().toLowerCase()) ?? UNIDENTIFIED);
    // Roteiro com um destino identificado e outro não: conta só no país conhecido.
    if (countries.size > 1) countries.delete(UNIDENTIFIED);
    for (const c of countries) {
      const row = totals.get(c) ?? { name: c, store: 0, total: 0 };
      row.store += combo.s;
      row.total += combo.t;
      totals.set(c, row);
    }
  }

  return { byCountry: Array.from(totals.values()), unresolved };
}

import { GENERIC_TRAVEL_PLACEHOLDER, resolveTripThumbnailImages } from '@/lib/coverImageResolver';
import type { VisitedPlace } from '@/types/visitedPlace';

/** Foto do usuário; sem foto, usa uma imagem do destino. */
export function getPlaceCover(place: Pick<VisitedPlace, 'name' | 'photos'>): string {
  return place.photos[0] || resolveTripThumbnailImages([place.name])[0] || GENERIC_TRAVEL_PLACEHOLDER;
}

const MONTHS = ['jan.', 'fev.', 'mar.', 'abr.', 'mai.', 'jun.', 'jul.', 'ago.', 'set.', 'out.', 'nov.', 'dez.'];
const MONTHS_LONG = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

const parse = (iso: string) => {
  const [year, month] = iso.split('-').map(Number);
  return { year, month: month - 1 };
};

/** "mar. 2024" */
export const formatVisitShort = (iso: string | null) => {
  if (!iso) return null;
  const { year, month } = parse(iso);
  return `${MONTHS[month]} ${year}`;
};

/** "março de 2024" */
export const formatVisitLong = (iso: string | null) => {
  if (!iso) return null;
  const { year, month } = parse(iso);
  return `${MONTHS_LONG[month]} de ${year}`;
};

/** "Março de 2024" (campo do formulário). */
export const formatVisitField = (month: string | null) => {
  const long = formatVisitLong(month ? `${month}-01` : null);
  return long ? long.charAt(0).toUpperCase() + long.slice(1) : '';
};

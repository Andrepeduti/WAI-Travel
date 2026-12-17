/** Lugar visitado, já com campos derivados para exibição. */
export interface VisitedPlace {
  id: string;
  userId: string;
  /** Nome exibido (cidade/ponto turístico). */
  name: string;
  countryCode: string;
  countryName: string;
  lat: number | null;
  lng: number | null;
  /** ISO `YYYY-MM-01`, ou null quando o usuário não informou. */
  visitedAt: string | null;
  memory: string;
  photos: string[];
  createdAt: string;
}

/** Dados editáveis de um lugar (adicionar/editar). */
export interface VisitedPlaceInput {
  name: string;
  countryCode: string;
  lat: number | null;
  lng: number | null;
  /** `YYYY-MM` ou null. */
  visitedMonth: string | null;
  memory: string;
  photos: string[];
}

export const MAX_PLACE_PHOTOS = 6;
export const MAX_PLACE_MEMORY = 500;
/** Total de países usado no cálculo de "% do mundo explorado". */
export const WORLD_COUNTRIES_TOTAL = 195;

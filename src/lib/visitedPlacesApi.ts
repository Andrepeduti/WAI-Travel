import { supabase } from '@/integrations/supabase/client';
import { ALL_COUNTRIES } from '@/data/countriesCatalog';
import { searchGooglePlacesAutocomplete, getGooglePlaceDetails } from '@/lib/googlePlacesApi';
import { MAX_PLACE_PHOTOS, type VisitedPlace, type VisitedPlaceInput } from '@/types/visitedPlace';

/** Disparado quando os lugares do usuário logado mudam (hooks recarregam). */
export const PLACES_CHANGED_EVENT = 'visited-places:changed';

const emitPlacesChanged = () => {
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(PLACES_CHANGED_EVENT));
};

const normalize = (value: string) =>
  value.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

const COUNTRY_BY_CODE = new Map(ALL_COUNTRIES.map((c) => [c.code.toUpperCase(), c]));
const COUNTRY_BY_NAME = new Map<string, string>();
ALL_COUNTRIES.forEach((c) => {
  COUNTRY_BY_NAME.set(normalize(c.name), c.code.toUpperCase());
  c.aliases?.forEach((alias) => COUNTRY_BY_NAME.set(normalize(alias), c.code.toUpperCase()));
});

export const getCountryName = (code: string) => COUNTRY_BY_CODE.get(code.toUpperCase())?.name ?? code;

/** Descobre o código ISO-2 a partir de um texto como "Paris, França". */
export function resolveCountryCode(text: string): string | null {
  const parts = text.split(',').map((p) => normalize(p)).reverse();
  for (const part of parts) {
    const code = COUNTRY_BY_NAME.get(part);
    if (code) return code;
  }
  return null;
}

// ===== Mapeamento linha do banco -> VisitedPlace =====

interface PlaceRow {
  id: string;
  user_id: string;
  place_name: string;
  country_code: string;
  lat: number | null;
  lng: number | null;
  visited_at: string | null;
  memory: string | null;
  photos: string[] | null;
  created_at: string;
}

function mapRow(row: PlaceRow): VisitedPlace {
  const code = row.country_code.toUpperCase();
  const countryName = getCountryName(code);
  // Países migrados de `visited_countries` guardam o código ISO como nome provisório.
  const isLegacyCountry = row.place_name.toUpperCase() === code;
  return {
    id: row.id,
    userId: row.user_id,
    name: isLegacyCountry ? countryName : row.place_name,
    countryCode: code,
    countryName,
    lat: row.lat,
    lng: row.lng,
    visitedAt: row.visited_at,
    memory: row.memory ?? '',
    photos: row.photos ?? [],
    createdAt: row.created_at,
  };
}

const toDate = (month: string | null) => (month ? `${month}-01` : null);

// ===== Consultas =====

export async function getVisitedPlaces(userId: string): Promise<VisitedPlace[]> {
  if (!userId) return [];
  const { data, error } = await supabase
    .from('visited_places')
    .select('*')
    .eq('user_id', userId)
    .order('visited_at', { ascending: false, nullsFirst: false })
    .order('created_at', { ascending: false });
  if (error) {
    console.error('[visitedPlacesApi] getVisitedPlaces error:', error);
    return [];
  }
  return (data as PlaceRow[]).map(mapRow);
}

async function currentUserId(): Promise<string> {
  const { data } = await supabase.auth.getUser();
  if (!data.user) throw new Error('Faça login para continuar.');
  return data.user.id;
}

/** Erro de lugar repetido (índice único user_id + nome + país). */
export class DuplicatePlaceError extends Error {
  constructor() {
    super('Você já adicionou esse lugar.');
  }
}

const isDuplicate = (error: { code?: string }) => error.code === '23505';

export async function addVisitedPlace(input: VisitedPlaceInput): Promise<VisitedPlace> {
  const userId = await currentUserId();
  const { data, error } = await supabase
    .from('visited_places')
    .insert({
      user_id: userId,
      place_name: input.name.trim(),
      country_code: input.countryCode.toUpperCase(),
      lat: input.lat,
      lng: input.lng,
      visited_at: toDate(input.visitedMonth),
      memory: input.memory.trim() || null,
      photos: input.photos.slice(0, MAX_PLACE_PHOTOS),
    })
    .select('*')
    .single();
  if (error) {
    if (isDuplicate(error)) throw new DuplicatePlaceError();
    throw error;
  }
  emitPlacesChanged();
  return mapRow(data as PlaceRow);
}

export async function updateVisitedPlace(id: string, input: VisitedPlaceInput): Promise<void> {
  const { error } = await supabase
    .from('visited_places')
    .update({
      place_name: input.name.trim(),
      country_code: input.countryCode.toUpperCase(),
      lat: input.lat,
      lng: input.lng,
      visited_at: toDate(input.visitedMonth),
      memory: input.memory.trim() || null,
      photos: input.photos.slice(0, MAX_PLACE_PHOTOS),
    })
    .eq('id', id);
  if (error) {
    if (isDuplicate(error)) throw new DuplicatePlaceError();
    throw error;
  }
  emitPlacesChanged();
}

export async function removeVisitedPlace(id: string): Promise<void> {
  const { error } = await supabase.from('visited_places').delete().eq('id', id);
  if (error) throw error;
  emitPlacesChanged();
}

// ===== Fotos =====

const ALLOWED_EXTENSIONS = ['jpg', 'jpeg', 'png', 'webp'];

/** Envia uma foto para o bucket `visited-places` e devolve a URL pública. */
export async function uploadPlacePhoto(file: File): Promise<string> {
  const userId = await currentUserId();
  const ext = (file.name.split('.').pop() || 'jpg').toLowerCase();
  const safeExt = ALLOWED_EXTENSIONS.includes(ext) ? ext : 'jpg';
  const path = `${userId}/${crypto.randomUUID()}.${safeExt}`;
  const { error } = await supabase.storage
    .from('visited-places')
    .upload(path, file, { contentType: file.type || 'image/jpeg' });
  if (error) throw error;
  return supabase.storage.from('visited-places').getPublicUrl(path).data.publicUrl;
}

// ===== Busca de lugar (Google Places) =====

export interface PlaceSuggestion {
  placeId: string;
  name: string;
  /** Ex.: "Paris, França". */
  label: string;
  countryCode: string | null;
}

export async function searchPlaceSuggestions(query: string): Promise<PlaceSuggestion[]> {
  const suggestions = await searchGooglePlacesAutocomplete(query);
  return suggestions.map((s) => ({
    placeId: s.placeId,
    name: s.name,
    label: s.fullText || s.name,
    countryCode: resolveCountryCode(s.fullText || s.location),
  }));
}

export async function getPlaceCoordinates(placeId: string): Promise<{ lat: number; lng: number } | null> {
  const details = await getGooglePlaceDetails(placeId);
  return details ? { lat: details.lat, lng: details.lng } : null;
}

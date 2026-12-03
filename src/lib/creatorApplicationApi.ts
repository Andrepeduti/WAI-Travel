import { supabase } from '@/integrations/supabase/client';
import { searchGooglePlacesAutocomplete } from '@/lib/googlePlacesApi';
import { ALL_COUNTRIES, iso2ToFlag } from '@/data/countriesCatalog';

/* ------------------------------- Destinos --------------------------------- */

export const MAX_CREATOR_DESTINATIONS = 5;

export interface CreatorDestination {
  placeId: string;
  /** Ex.: "Paris" */
  name: string;
  /** Ex.: "França" (vazio quando o próprio resultado é um país) */
  location: string;
  countryCode: string | null;
  flag: string;
}

const normalize = (s: string) =>
  s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

const COUNTRY_BY_NAME = (() => {
  const map = new Map<string, string>();
  for (const c of ALL_COUNTRIES) {
    map.set(normalize(c.name), c.code);
    c.aliases?.forEach((a) => {
      const key = normalize(a);
      if (!map.has(key)) map.set(key, c.code);
    });
  }
  return map;
})();

/** Descobre o país pelo texto do Google ("Paris, França" -> FR; "Portugal" -> PT). */
function resolveCountryCode(name: string, location: string): string | null {
  const lastSegment = location.split(',').pop() ?? '';
  return COUNTRY_BY_NAME.get(normalize(lastSegment)) ?? COUNTRY_BY_NAME.get(normalize(name)) ?? null;
}

/** Cidades, regiões e países (Google Places Autocomplete, mesma API usada no resto do app). */
export async function searchDestinations(query: string): Promise<CreatorDestination[]> {
  const suggestions = await searchGooglePlacesAutocomplete(query, [
    'locality',
    'administrative_area_level_1',
    'administrative_area_level_2',
    'country',
    'sublocality',
  ]);
  return suggestions.map((s) => {
    const countryCode = resolveCountryCode(s.name, s.location);
    return {
      placeId: s.placeId,
      name: s.name,
      location: s.location,
      countryCode,
      flag: countryCode ? iso2ToFlag(countryCode) : '🌍',
    };
  });
}

/** "Paris, França" */
export const destinationLabel = (d: CreatorDestination) => (d.location ? `${d.name}, ${d.location}` : d.name);

/* --------------------------- Tipos de roteiro ----------------------------- */

export const ITINERARY_TYPE_OPTIONS: { id: string; label: string }[] = [
  { id: 'budget', label: 'Roteiros econômicos' },
  { id: 'luxury', label: 'Roteiros de luxo' },
  { id: 'solo', label: 'Viagens solo' },
  { id: 'family', label: 'Viagens em família' },
  { id: 'couple', label: 'Viagens em casal' },
  { id: 'friends', label: 'Viagens com amigos' },
  { id: 'gastronomy', label: 'Gastronomia' },
  { id: 'culture', label: 'Cultura e história' },
  { id: 'adventure', label: 'Aventura e natureza' },
  { id: 'other', label: 'Outras experiências' },
];

/* ------------------------------- Persistência ----------------------------- */

export interface CreatorApplicationInput {
  destinations: CreatorDestination[];
  itineraryTypes: string[];
  socialNetwork: string | null;
  socialHandle: string;
  motivation: string;
}

export async function saveCreatorApplication(userId: string, input: CreatorApplicationInput): Promise<boolean> {
  const handle = input.socialHandle.trim().replace(/^@+/, '');
  const { error } = await supabase.from('creator_applications').upsert(
    {
      user_id: userId,
      destinations: input.destinations,
      itinerary_types: input.itineraryTypes,
      social_network: handle ? input.socialNetwork : null,
      social_handle: handle || null,
      motivation: input.motivation.trim(),
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'user_id' },
  );
  if (error) {
    console.error('[CreatorApplication] save error:', error);
    return false;
  }
  return true;
}

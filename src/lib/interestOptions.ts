export interface InterestOption {
  label: string;
  icon: string;
}

/** Interesses que o usuário pode escolher no perfil (máx. `MAX_INTERESTS`). */
export const INTEREST_OPTIONS: InterestOption[] = [
  { label: 'Cultura', icon: 'theater_comedy' },
  { label: 'História', icon: 'history_edu' },
  { label: 'Fotos', icon: 'photo_camera' },
  { label: 'Natureza', icon: 'eco' },
  { label: 'Espiritualidade', icon: 'church' },
  { label: 'Gastronomia', icon: 'restaurant' },
  { label: 'Praias', icon: 'beach_access' },
  { label: 'Aventura', icon: 'explore' },
  { label: 'Vida noturna', icon: 'nightlife' },
  { label: 'Compras', icon: 'shopping_bag' },
];

export const MAX_INTERESTS = 5;

/** Ícones de interesses antigos (onboarding anterior) ainda salvos em alguns perfis. */
const LEGACY_INTEREST_ICONS: Record<string, string> = {
  'Arte': 'palette',
  'Balada': 'nightlife',
  'Shopping': 'shopping_bag',
  'Andar': 'directions_walk',
  'Montanhas': 'landscape',
  'Escalada': 'hiking',
  'Bares': 'local_bar',
  'Música': 'music_note',
  'Ar livre': 'park',
  'Agitado': 'celebration',
  'Praia': 'beach_access',
  'Museus': 'museum',
  'Cultural': 'auto_stories',
  'Urbano': 'location_city',
  'Shows': 'music_note',
  'Esportes': 'sports_soccer',
  'Teatros': 'theater_comedy',
};

export function getInterestIcon(label: string): string {
  return INTEREST_OPTIONS.find((o) => o.label === label)?.icon ?? LEGACY_INTEREST_ICONS[label] ?? 'tag';
}

import { supabase } from '@/integrations/supabase/client';
import { toRequestError } from '@/lib/loadError';
import { UserItinerary, sanitizeListingTags } from './itinerariesApi';

export interface MarketplaceItinerary extends UserItinerary {
  authorName: string;
  authorUsername: string;
  authorAvatar: string;
  salesCount?: number;
}

export interface Review {
  id: string;
  userName: string;
  userUsername?: string;
  userImage: string;
  rating: number;
  date: string;
  comment: string;
}

/**
 * Busca os detalhes de um roteiro publicado no Marketplace, incluindo os dados do autor.
 */
/** `null` = o roteiro não existe ou saiu da loja; falha de rede/servidor lança. */
export async function getMarketplaceItinerary(id: string): Promise<MarketplaceItinerary | null> {
  const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  if (!uuidRegex.test(id)) return null;

  const { data, error, status } = await supabase
    .from('itineraries')
    .select('*')
    .eq('id', id)
    .is('deleted_at', null)
    .maybeSingle();

  if (error) {
    console.error('[marketplaceApi] getMarketplaceItinerary error', error);
    throw toRequestError(error, status);
  }
  if (!data) return null;

  // Perfil do autor e dados da loja não dependem um do outro: busca em paralelo.
  const [{ data: profile }, { data: listing, error: listingError }] = await Promise.all([
    supabase
      .from('profiles_public')
      .select('name, username, avatar_url')
      .eq('user_id', data.user_id)
      .maybeSingle(),
    supabase
      .from('itinerary_store_listing')
      .select('listed_description, tags, seasons, price_cents, sales_count')
      .eq('itinerary_id', id)
      .maybeSingle(),
  ]);

  if (listingError) console.error('[marketplaceApi] listing error', listingError);

  return {
    id: data.id,
    title: data.title ?? '',
    destinations: data.destinations ?? [],
    startDate: data.start_date ? String(data.start_date).slice(0, 10) : '',
    endDate: data.end_date ? String(data.end_date).slice(0, 10) : '',
    images: data.images ?? [],
    participants: data.participants ?? [],
    places: data.places_count ?? 0,
    sourceDatasetId: null,
    isPublic: false,
    priceCents: listing?.price_cents ?? null,
    description: listing?.listed_description ?? '',
    tags: sanitizeListingTags(listing?.tags),
    seasons: listing?.seasons ?? [],
    isFlexible: data.is_flexible ?? false,
    durationDays: data.duration_days ?? undefined,
    salesCount: listing?.sales_count ?? 0,
    userId: data.user_id,
    authorName: profile?.name || profile?.username || 'Viajante',
    authorUsername: profile?.username || '',
    authorAvatar: profile?.avatar_url || '',
    createdAt: data.created_at ? String(data.created_at) : undefined,
  };
}

/**
 * Busca as avaliações de um roteiro.
 */
export async function getItineraryReviews(itineraryId: string): Promise<Review[]> {
  const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  if (!uuidRegex.test(itineraryId)) return [];

  const { data, error } = await supabase
    .from('itinerary_reviews')
    .select('id, rating, comment, created_at, user_id')
    .eq('itinerary_id', itineraryId)
    .order('created_at', { ascending: false });

  if (error) {
    // Se a tabela não existir ainda (42P01 ou PGRST205), retorna array vazio
    if (error.code === '42P01' || error.code === 'PGRST205') return [];
    console.error('[marketplaceApi] getItineraryReviews error', error);
    return [];
  }

  const userIds = Array.from(new Set((data ?? []).map((row: any) => row.user_id)));
  let profilesMap: Record<string, any> = {};
  if (userIds.length > 0) {
    const { data: profiles } = await supabase
      .from('profiles_public')
      .select('user_id, name, username, avatar_url')
      .in('user_id', userIds);
    if (profiles) {
      profilesMap = Object.fromEntries(profiles.map(p => [p.user_id, p]));
    }
  }

  return (data ?? []).map((row: any) => {
    const profile = profilesMap[row.user_id];
    return {
      id: row.id,
      userName: profile?.name || profile?.username || 'Viajante',
      userUsername: profile?.username || undefined,
      userImage: profile?.avatar_url || '',
      rating: row.rating,
      date: new Date(row.created_at).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', year: 'numeric' }),
      comment: row.comment || '',
    };
  });
}

/**
 * Média das avaliações de vários roteiros numa única query.
 * Roteiros sem avaliação ficam fora do mapa.
 */
export async function getAverageRatings(itineraryIds: string[]): Promise<Record<string, number>> {
  if (itineraryIds.length === 0) return {};
  const { data, error } = await supabase
    .from('itinerary_reviews')
    .select('itinerary_id, rating')
    .in('itinerary_id', itineraryIds);
  if (error) {
    console.error('[marketplaceApi] getAverageRatings error', error);
    return {};
  }
  const totals: Record<string, { sum: number; count: number }> = {};
  for (const row of data ?? []) {
    const t = (totals[row.itinerary_id] ??= { sum: 0, count: 0 });
    t.sum += Number(row.rating);
    t.count += 1;
  }
  return Object.fromEntries(Object.entries(totals).map(([id, t]) => [id, t.sum / t.count]));
}

/**
 * Envia uma nova avaliação para um roteiro.
 */
export async function submitItineraryReview(itineraryId: string, rating: number, comment: string): Promise<boolean> {
  const { data: userData } = await supabase.auth.getUser();
  const userId = userData.user?.id;
  if (!userId) return false;

  const { error } = await supabase
    .from('itinerary_reviews')
    .upsert(
      {
        itinerary_id: itineraryId,
        user_id: userId,
        rating,
        comment,
      },
      { onConflict: 'itinerary_id,user_id' }
    );

  if (error) {
    console.error('[marketplaceApi] submitItineraryReview error', error);
    return false;
  }
  return true;
}

/**
 * Favoritos de roteiros à venda, persistidos no banco (tabela `favorites`).
 *
 * Cada linha liga um usuário a um roteiro (`itineraries.id`, uuid). Não existe
 * cópia dos dados do roteiro: a lista "Roteiros salvos" é sempre montada a
 * partir do roteiro atual (título, capa, preço…), e só mostra o que ainda está
 * à venda.
 */

import { supabase } from '@/integrations/supabase/client';
import { throwIfAuthUnreachable, toRequestError } from '@/lib/loadError';
import { rowToItinerary, type PublicItinerarySearchRow } from '@/lib/itinerariesApi';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const isItineraryUuid = (value: unknown): value is string =>
  typeof value === 'string' && UUID_RE.test(value);

async function currentUserId(): Promise<string | null> {
  const { data } = await supabase.auth.getUser();
  return data.user?.id ?? null;
}

/** Ids (uuid) de todos os roteiros favoritados pelo usuário logado. */
export async function listFavoriteIds(): Promise<string[]> {
  const userId = await currentUserId();
  if (!userId) return [];

  const { data, error } = await supabase
    .from('favorites')
    .select('itinerary_id')
    .eq('user_id', userId)
    .order('created_at', { ascending: false });

  if (error) {
    console.error('[favoritesApi] listFavoriteIds failed', error);
    throw error;
  }
  return (data ?? []).map((row: any) => row.itinerary_id as string);
}

/** Retorna true se salvou. Lança em caso de erro, para o chamador desfazer o estado otimista. */
export async function addFavorite(itineraryId: string): Promise<void> {
  const userId = await currentUserId();
  if (!userId) throw new Error('not-authenticated');

  const { error } = await supabase
    .from('favorites')
    .upsert([{ user_id: userId, itinerary_id: itineraryId }], { onConflict: 'user_id,itinerary_id' });
  if (error) {
    console.error('[favoritesApi] addFavorite failed', error);
    throw error;
  }
}

export async function removeFavorite(itineraryId: string): Promise<void> {
  const userId = await currentUserId();
  if (!userId) throw new Error('not-authenticated');

  const { error } = await supabase
    .from('favorites')
    .delete()
    .eq('user_id', userId)
    .eq('itinerary_id', itineraryId);
  if (error) {
    console.error('[favoritesApi] removeFavorite failed', error);
    throw error;
  }
}

/**
 * Roteiros salvos do usuário (mais recentes primeiro), já com os dados do
 * autor. Roteiros que saíram da loja ficam de fora (mas continuam salvos).
 */
export async function listFavoriteItineraries(): Promise<PublicItinerarySearchRow[]> {
  const { data: authData, error: authError } = await supabase.auth.getUser();
  throwIfAuthUnreachable(authError);
  const userId = authData.user?.id;
  if (!userId) return [];

  const { data: favs, error, status } = await supabase
    .from('favorites')
    .select('itinerary_id, created_at')
    .eq('user_id', userId)
    .order('created_at', { ascending: false });

  if (error) {
    console.error('[favoritesApi] listFavoriteItineraries failed', error);
    throw toRequestError(error, status);
  }
  const ids = (favs ?? []).map((f: any) => f.itinerary_id as string);
  if (ids.length === 0) return [];

  const { data: listings, error: listingsError, status: listingsStatus } = await supabase
    .from('itinerary_store_listing')
    .select('*, itineraries(*)')
    .in('itinerary_id', ids)
    .eq('status', 'active');
  if (listingsError) {
    console.error('[favoritesApi] listings failed', listingsError);
    throw toRequestError(listingsError, listingsStatus);
  }

  const rows = (listings ?? []).filter((r: any) => r.itineraries && !r.itineraries.deleted_at);
  const sellerIds = Array.from(new Set(rows.map((r: any) => r.seller_id))).filter(Boolean) as string[];

  const profileById = new Map<string, { name: string; username: string | null; avatar_url: string }>();
  if (sellerIds.length > 0) {
    const { data: profiles } = await supabase
      .from('profiles_public')
      .select('user_id, name, username, avatar_url')
      .in('user_id', sellerIds);
    (profiles ?? []).forEach((p: any) =>
      profileById.set(p.user_id, { name: p.name ?? '', username: p.username ?? null, avatar_url: p.avatar_url ?? '' }),
    );
  }

  const byId = new Map<string, PublicItinerarySearchRow>();
  for (const row of rows as any[]) {
    const base = rowToItinerary(row.itineraries);
    const profile = profileById.get(row.seller_id);
    byId.set(row.itinerary_id, {
      ...base,
      destinations: base.destinations ?? [],
      images: base.images ?? [],
      participants: base.participants ?? [],
      id: row.itinerary_id,
      title: row.listed_title,
      description: row.listed_description,
      priceCents: row.price_cents,
      tags: row.tags ?? [],
      isFlexible: row.is_flexible_dates,
      durationDays: row.duration_days,
      travelMonth: row.travel_month,
      authorName: profile?.name || profile?.username || 'Viajante',
      authorUsername: profile?.username || '',
      authorAvatar: profile?.avatar_url || '',
      updatedAt: row.updated_at ? String(row.updated_at) : null,
      publishedAt: row.published_at ? String(row.published_at) : null,
      boostedUntil: row.boosted_until ? String(row.boosted_until) : null,
      salesCount: row.sales_count ?? 0,
    });
  }

  // Mantém a ordem de "salvou por último".
  return ids.map((id) => byId.get(id)).filter((r): r is PublicItinerarySearchRow => !!r);
}

export interface FavoriteStats {
  /** Favoritos na janela atual (últimos N dias). */
  current: number;
  /** Favoritos na janela anterior de mesmo tamanho (para a variação %). */
  previous: number;
  total: number;
}

/** Números de favoritos de um roteiro — só retorna valores para o dono (checado no banco). */
export async function getItineraryFavoriteStats(itineraryId: string, days: number): Promise<FavoriteStats> {
  const empty = { current: 0, previous: 0, total: 0 };
  if (!isItineraryUuid(itineraryId)) return empty;

  const { data, error } = await supabase.rpc('get_itinerary_favorite_stats', {
    p_itinerary_id: itineraryId,
    p_days: days,
  });
  if (error) {
    console.error('[favoritesApi] getItineraryFavoriteStats failed', error);
    return empty;
  }
  const row = Array.isArray(data) ? data[0] : data;
  return {
    current: Number(row?.current_count ?? 0),
    previous: Number(row?.previous_count ?? 0),
    total: Number(row?.total_count ?? 0),
  };
}

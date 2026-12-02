import { supabase } from '@/integrations/supabase/client';

export interface ItineraryPerformance {
  id: string;
  title: string;
  coverUrl: string | null;
  durationDays: number | null;
  viewsCurrent: number;
  viewsPrevious: number;
  sharesCurrent: number;
  sharesPrevious: number;
  favsCurrent: number;
  favsPrevious: number;
}

export interface FollowerStats {
  current: number;
  previous: number;
}

export interface RatingStats {
  /** Média na janela (null quando não houve avaliações). */
  current: number | null;
  previous: number | null;
}

/** Visualizações/compartilhamentos/favoritos por roteiro do criador (RPC). */
export async function getCreatorPerformance(days: number): Promise<ItineraryPerformance[]> {
  const { data, error } = await supabase.rpc('get_creator_performance_stats' as any, { p_days: days });
  if (error || !Array.isArray(data)) {
    if (error) console.error('[creatorPerformanceApi] performance failed', error);
    return [];
  }
  return (data as any[]).map((r) => ({
    id: r.itinerary_id,
    title: r.title || 'Roteiro',
    coverUrl: r.cover_image_url ?? null,
    durationDays: r.duration_days ?? null,
    viewsCurrent: Number(r.views_current ?? 0),
    viewsPrevious: Number(r.views_previous ?? 0),
    sharesCurrent: Number(r.shares_current ?? 0),
    sharesPrevious: Number(r.shares_previous ?? 0),
    favsCurrent: Number(r.favs_current ?? 0),
    favsPrevious: Number(r.favs_previous ?? 0),
  }));
}

/** Novos seguidores do criador na janela atual vs. anterior (mesma regra de datas do dashboard). */
export async function getFollowerStats(userId: string, startISO: string, prevStartISO: string): Promise<FollowerStats> {
  const [cur, prev] = await Promise.all([
    supabase
      .from('profile_follows')
      .select('follower_id', { count: 'exact', head: true })
      .eq('following_id', userId)
      .gte('created_at', startISO),
    supabase
      .from('profile_follows')
      .select('follower_id', { count: 'exact', head: true })
      .eq('following_id', userId)
      .gte('created_at', prevStartISO)
      .lt('created_at', startISO),
  ]);
  return { current: cur.count ?? 0, previous: prev.count ?? 0 };
}

/** Média das avaliações recebidas pelos roteiros do criador, por janela. */
export async function getRatingStats(itineraryIds: string[], startISO: string, prevStartISO: string): Promise<RatingStats> {
  if (itineraryIds.length === 0) return { current: null, previous: null };
  const { data, error } = await supabase
    .from('itinerary_reviews')
    .select('rating, created_at')
    .in('itinerary_id', itineraryIds)
    .gte('created_at', prevStartISO);
  if (error || !data) return { current: null, previous: null };
  const avg = (rows: { rating: number }[]) =>
    rows.length ? rows.reduce((a, r) => a + r.rating, 0) / rows.length : null;
  const startMs = new Date(startISO).getTime();
  const cur = data.filter((r: any) => new Date(r.created_at).getTime() >= startMs);
  const prev = data.filter((r: any) => new Date(r.created_at).getTime() < startMs);
  return { current: avg(cur as any), previous: avg(prev as any) };
}

export interface TrendingDestination {
  destination: string;
  current: number;
  previous: number;
}

/** Destino com maior crescimento de interesse na plataforma (null se não houver volume mínimo). */
export async function getTrendingDestination(days: number): Promise<TrendingDestination | null> {
  const { data, error } = await supabase.rpc('get_trending_destination' as any, { p_days: days });
  if (error || !Array.isArray(data) || data.length === 0) {
    if (error) console.error('[creatorPerformanceApi] trending failed', error);
    return null;
  }
  const r: any = data[0];
  return {
    destination: r.destination,
    current: Number(r.current_count ?? 0),
    previous: Number(r.previous_count ?? 0),
  };
}

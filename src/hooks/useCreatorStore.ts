import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useLoadFailure } from '@/hooks/useLoadFailure';
import { listPublicItineraries, type PublicItinerarySearchRow } from '@/lib/itinerariesApi';

export interface CreatorStoreStats {
  itineraries: number;
  /** Média das avaliações dos roteiros à venda (0 = sem avaliações). */
  rating: number;
  buyers: number;
}

export interface CreatorStore {
  itineraries: PublicItinerarySearchRow[];
  /** Média das avaliações por roteiro (id → nota), para os cards. */
  ratingsById: Record<string, number>;
  stats: CreatorStoreStats;
}

const EMPTY_STORE: CreatorStore = {
  itineraries: [],
  ratingsById: {},
  stats: { itineraries: 0, rating: 0, buyers: 0 },
};

/** Roteiros à venda de um criador + os números do card "Destaques do criador". */
export function useCreatorStore(creatorUserId: string, enabled: boolean) {
  const query = useQuery({
    queryKey: ['creator-store', creatorUserId],
    enabled: enabled && !!creatorUserId,
    staleTime: 60 * 1000,
    queryFn: async (): Promise<CreatorStore> => {
      const itineraries = await listPublicItineraries(200, creatorUserId);
      if (itineraries.length === 0) return EMPTY_STORE;

      const { data: reviews } = await supabase
        .from('itinerary_reviews')
        .select('itinerary_id, rating')
        .in('itinerary_id', itineraries.map((it) => it.id));

      const byItinerary = new Map<string, number[]>();
      (reviews ?? []).forEach((r) => {
        const list = byItinerary.get(r.itinerary_id as string) ?? [];
        list.push(Number(r.rating));
        byItinerary.set(r.itinerary_id as string, list);
      });

      const average = (values: number[]) => values.reduce((sum, v) => sum + v, 0) / values.length;
      const ratingsById: Record<string, number> = {};
      byItinerary.forEach((values, id) => { ratingsById[id] = average(values); });
      const allRatings = Array.from(byItinerary.values()).flat();

      return {
        itineraries,
        ratingsById,
        stats: {
          itineraries: itineraries.length,
          rating: allRatings.length ? average(allRatings) : 0,
          buyers: itineraries.reduce((sum, it) => sum + it.salesCount, 0),
        },
      };
    },
  });

  const { data, isLoading } = query;
  const failure = useLoadFailure(query);

  return { store: data ?? EMPTY_STORE, loading: enabled && isLoading, failure };
}

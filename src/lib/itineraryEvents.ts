import { supabase } from '@/integrations/supabase/client';
import { isItineraryUuid } from '@/lib/favoritesApi';

export type ItineraryEventType = 'view' | 'share';

export interface EngagementStats {
  viewsCurrent: number;
  viewsPrevious: number;
  sharesCurrent: number;
  sharesPrevious: number;
}

/**
 * Registra uma visualização/compartilhamento. Fire-and-forget: nunca lança.
 * O servidor ignora o dono do roteiro e deduplica repetições.
 */
export async function recordItineraryEvent(itineraryId: unknown, type: ItineraryEventType): Promise<void> {
  if (!isItineraryUuid(itineraryId)) return;
  try {
    const { error } = await supabase.rpc('record_itinerary_event' as any, {
      p_itinerary_id: itineraryId,
      p_event_type: type,
    });
    if (error) console.warn('[itineraryEvents] record failed', error);
  } catch (err) {
    console.warn('[itineraryEvents] record failed', err);
  }
}

export async function getItineraryEngagementStats(itineraryId: string, days: number): Promise<EngagementStats> {
  const empty = { viewsCurrent: 0, viewsPrevious: 0, sharesCurrent: 0, sharesPrevious: 0 };
  if (!isItineraryUuid(itineraryId)) return empty;
  const { data, error } = await supabase.rpc('get_itinerary_engagement_stats' as any, {
    p_itinerary_id: itineraryId,
    p_days: days,
  });
  if (error) {
    console.error('[itineraryEvents] stats failed', error);
    return empty;
  }
  const row: any = Array.isArray(data) ? data[0] : data;
  return {
    viewsCurrent: Number(row?.views_current ?? 0),
    viewsPrevious: Number(row?.views_previous ?? 0),
    sharesCurrent: Number(row?.shares_current ?? 0),
    sharesPrevious: Number(row?.shares_previous ?? 0),
  };
}

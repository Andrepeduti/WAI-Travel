import { supabase } from '@/integrations/supabase/client';

export interface SellerSale {
  id: string;
  itinerary_id: string;
  gross_cents: number;
  net_cents: number;
  created_at: string;
}

export interface SellerItineraryInfo {
  id: string;
  title: string;
  coverUrl: string | null;
}

/** Vendas concluídas do criador desde `sinceISO` + dados dos roteiros vendidos. */
export async function getSellerSales(
  userId: string,
  sinceISO: string,
): Promise<{ sales: SellerSale[]; itineraries: Record<string, SellerItineraryInfo> }> {
  const { data, error } = await supabase
    .from('itinerary_sales')
    .select('id, itinerary_id, gross_cents, net_cents, created_at')
    .eq('seller_id', userId)
    .eq('status', 'completed')
    .gte('created_at', sinceISO)
    .order('created_at', { ascending: false });
  if (error || !data) {
    if (error) console.error('[salesReportApi] sales failed', error);
    return { sales: [], itineraries: {} };
  }
  const sales = data as SellerSale[];

  const ids = Array.from(new Set(sales.map((s) => s.itinerary_id)));
  const itineraries: Record<string, SellerItineraryInfo> = {};
  if (ids.length > 0) {
    const { data: its } = await supabase.from('itineraries').select('id, title, cover_image_url').in('id', ids);
    for (const it of (its ?? []) as any[]) {
      itineraries[it.id] = { id: it.id, title: it.title || 'Roteiro', coverUrl: it.cover_image_url ?? null };
    }
  }
  return { sales, itineraries };
}

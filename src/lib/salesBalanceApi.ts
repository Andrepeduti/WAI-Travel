import { supabase } from '@/integrations/supabase/client';

export interface PayoutOverview {
  availableCents: number;
  pendingCents: number;
  nextPayoutDate: string | null; // yyyy-mm-dd
  hasAccount: boolean;
  payoutsEnabled: boolean;
}

export interface BalanceHistoryItem {
  id: string;
  kind: 'sale' | 'payout';
  /** Positivo para venda, negativo para resgate. */
  amountCents: number;
  title: string;
  subtitle: string;
  imageUrl: string | null;
  createdAt: string;
}

export async function getPayoutOverview(): Promise<PayoutOverview> {
  const empty: PayoutOverview = {
    availableCents: 0,
    pendingCents: 0,
    nextPayoutDate: null,
    hasAccount: false,
    payoutsEnabled: false,
  };
  const { data, error } = await supabase.rpc('get_my_payout_overview' as any);
  if (error || !data) {
    if (error) console.error('[salesBalanceApi] overview failed', error);
    return empty;
  }
  const d: any = data;
  return {
    availableCents: Number(d.available_cents ?? 0),
    pendingCents: Number(d.pending_cents ?? 0),
    nextPayoutDate: d.next_payout_date ?? null,
    hasAccount: !!d.has_account,
    payoutsEnabled: !!d.payouts_enabled,
  };
}

/** Vendas concluídas (+) e resgates Pix (−) do criador, do mais recente para o mais antigo. */
export async function getBalanceHistory(userId: string, limit = 50): Promise<BalanceHistoryItem[]> {
  const [salesRes, payoutsRes] = await Promise.all([
    supabase
      .from('itinerary_sales')
      .select('id, itinerary_id, buyer_id, net_cents, created_at')
      .eq('seller_id', userId)
      .eq('status', 'completed')
      .order('created_at', { ascending: false })
      .limit(limit),
    supabase
      .from('creator_payouts')
      .select('id, amount_cents, status, created_at, paid_at')
      .eq('creator_id', userId)
      .in('status', ['pending', 'processing', 'completed'])
      .order('created_at', { ascending: false })
      .limit(limit),
  ]);

  const sales: any[] = salesRes.data ?? [];
  const payouts: any[] = payoutsRes.data ?? [];

  const itineraryIds = Array.from(new Set(sales.map((s) => s.itinerary_id)));
  const buyerIds = Array.from(new Set(sales.map((s) => s.buyer_id)));

  const [itsRes, buyersRes] = await Promise.all([
    itineraryIds.length
      ? supabase.from('itineraries').select('id, title, cover_image_url').in('id', itineraryIds)
      : Promise.resolve({ data: [] as any[] }),
    buyerIds.length
      ? supabase.from('profiles_public').select('user_id, name, username').in('user_id', buyerIds)
      : Promise.resolve({ data: [] as any[] }),
  ]);
  const itineraries = new Map<string, any>((itsRes.data ?? []).map((i: any) => [i.id, i]));
  const buyers = new Map<string, any>((buyersRes.data ?? []).map((b: any) => [b.user_id, b]));

  const items: BalanceHistoryItem[] = [
    ...sales.map((s): BalanceHistoryItem => {
      const it = itineraries.get(s.itinerary_id);
      const buyer = buyers.get(s.buyer_id);
      const handle = buyer?.username ? `@${String(buyer.username).replace(/^@/, '')}` : buyer?.name || 'Comprador';
      return {
        id: `sale-${s.id}`,
        kind: 'sale',
        amountCents: s.net_cents ?? 0,
        title: it?.title || 'Roteiro',
        subtitle: handle,
        imageUrl: it?.cover_image_url ?? null,
        createdAt: s.created_at,
      };
    }),
    ...payouts.map((p): BalanceHistoryItem => ({
      id: `payout-${p.id}`,
      kind: 'payout',
      amountCents: -(p.amount_cents ?? 0),
      title: 'Resgate via PIX',
      subtitle: p.status === 'completed' ? 'WAI' : 'WAI · em processamento',
      imageUrl: null,
      createdAt: p.paid_at ?? p.created_at,
    })),
  ];

  return items.sort((a, b) => +new Date(b.createdAt) - +new Date(a.createdAt)).slice(0, limit);
}

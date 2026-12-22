import { supabase } from '@/integrations/supabase/client';
import { throwIfAuthUnreachable, toRequestError } from '@/lib/loadError';
import { createItinerary } from '@/lib/itinerariesApi';
import { cloneItineraryContent } from '@/lib/plannerApi';
import { resolveCoverImage } from '@/lib/coverImageResolver';

/**
 * Compras de roteiros: leitura do histórico e liberação do roteiro comprado.
 * A venda (`itinerary_sales`) é criada e confirmada somente pelo servidor (Edge Functions +
 * webhook da AbacatePay); o cliente apenas lê.
 */

export const PURCHASES_CHANGED_EVENT = 'itinerary-sales:changed';

/**
 * Cancela uma compra que ainda aguarda pagamento (lixeira do Histórico de compras).
 * O servidor só aceita pedidos `pending` do próprio usuário. Retorna `false` se não havia
 * o que cancelar (ex.: o pagamento acabou de ser confirmado).
 */
export async function cancelPendingPurchase(saleId: string): Promise<boolean> {
  // A função ainda não está nos tipos gerados do Supabase.
  const rpc = supabase.rpc as unknown as (
    fn: 'cancel_pending_purchase',
    args: { p_sale_id: string },
  ) => Promise<{ data: boolean | null; error: { message: string } | null }>;
  const { data, error } = await rpc.call(supabase, 'cancel_pending_purchase', { p_sale_id: saleId });
  if (error) throw new Error('Não foi possível excluir a compra. Tente novamente.');
  return !!data;
}

/** Capa do roteiro; sem capa própria, a do destino (a mesma usada nas listas). */
function coverOf(coverUrl: string | null | undefined, destinations: string[] | null | undefined): string {
  return coverUrl && !coverUrl.includes('placeholder') ? coverUrl : resolveCoverImage(destinations ?? []).url;
}

/** Foto fixa que versões antigas gravavam na cópia quando o roteiro original não tinha capa. */
const OLD_FALLBACK_COVER = 'photo-1519677100203-a0e668c92439';

export function emitPurchasesChanged() {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new Event(PURCHASES_CHANGED_EVENT));
}

/**
 * Libera o roteiro comprado: cria (uma única vez) a cópia editável na conta do comprador,
 * ligada ao roteiro da loja por `source_itinerary_id`, e clona o conteúdo.
 * Só deve ser chamada depois que a venda estiver `completed` (confirmada pelo webhook).
 * Retorna o id da cópia, ou `null` se falhar.
 */
export async function ensureBuyerCopy(source: {
  sourceId: string;
  title: string;
  destinations: string[];
  image?: string;
  places?: number;
  isFlexible?: boolean;
  durationDays?: number;
}): Promise<string | null> {
  const { data: authData } = await supabase.auth.getUser();
  const buyerId = authData?.user?.id;
  if (!buyerId) return null;

  const { data: existing } = await supabase
    .from('itineraries')
    .select('id, cover_image_url')
    .eq('user_id', buyerId)
    .eq('source_itinerary_id', source.sourceId)
    .is('deleted_at', null)
    .limit(1)
    .maybeSingle();
  if (existing) {
    // Conserta cópias antigas que ficaram com a foto fixa em vez da capa do roteiro original.
    if (source.image && existing.cover_image_url?.includes(OLD_FALLBACK_COVER) && !source.image.includes(OLD_FALLBACK_COVER)) {
      await supabase.from('itineraries').update({ cover_image_url: source.image }).eq('id', existing.id);
    }
    emitPurchasesChanged();
    return existing.id as string;
  }

  const copy = await createItinerary({
    title: source.title,
    destinations: source.destinations,
    images: source.image ? [source.image] : [],
    places: source.places ?? 0,
    isPersonal: true,
    isPublic: false,
    sourceItineraryId: source.sourceId,
    status: 'draft',
    isFlexible: source.isFlexible ?? false,
    durationDays: source.durationDays,
  });
  if (!copy) return null;

  try {
    await cloneItineraryContent(source.sourceId, copy.id);
  } catch (e) {
    console.error('[purchasesApi] ensureBuyerCopy clone failed', e);
  }
  emitPurchasesChanged();
  return copy.id;
}

/** Roteiro da loja já comprado (venda concluída) → nome do autor. */
export interface OwnedPurchase {
  sellerName: string;
}

/**
 * Vendas concluídas do usuário, indexadas pelo id do roteiro da loja (`itinerary_id`).
 * Usado para marcar "Comprado de X" nas viagens e bloquear compra duplicada.
 */
export async function getOwnedPurchases(): Promise<Record<string, OwnedPurchase>> {
  const { data: authData } = await supabase.auth.getUser();
  const buyerId = authData?.user?.id;
  if (!buyerId) return {};

  const { data, error } = await supabase
    .from('itinerary_sales')
    .select('itinerary_id, seller_id')
    .eq('buyer_id', buyerId)
    .eq('status', 'completed');
  if (error || !data) return {};

  const sellerIds = Array.from(new Set(data.map((s) => s.seller_id).filter(Boolean)));
  let names: Record<string, string> = {};
  if (sellerIds.length > 0) {
    const { data: profiles } = await supabase
      .from('profiles_public')
      .select('user_id, name, username')
      .in('user_id', sellerIds);
    names = Object.fromEntries((profiles ?? []).map((p) => [p.user_id, p.name || p.username || '']));
  }

  return Object.fromEntries(
    data.map((s) => [s.itinerary_id, { sellerName: names[s.seller_id] ?? '' }]),
  );
}

export interface PurchasedItineraryView {
  id: string; // sale id
  itineraryId: string;
  sourceDatasetId: number | null;
  title: string;
  image: string;
  author: string;
  authorUsername: string;
  authorImage: string;
  price: number;
  purchaseDate: string;
  rating: number | null;
  review: string;
  /** Data da última edição da avaliação (quando houver). */
  reviewDate?: string;
  transactionId: string;
  paymentMethod: 'pix' | 'card';
  status: 'paid' | 'pending_payment';
  dueDate?: string;
}

/**
 * Busca todas as compras do usuário logado e cruza com a tabela de avaliações.
 */
export async function getUserPurchases(): Promise<PurchasedItineraryView[]> {
  const { data: authData, error: authError } = await supabase.auth.getUser();
  throwIfAuthUnreachable(authError);
  if (!authData?.user) return [];

  // Sem embed: o nome da FK não é garantido, e uma falha aqui esvaziava o histórico.
  const { data: sales, error, status } = await supabase
    .from('itinerary_sales')
    .select('id, created_at, gross_cents, status, payment_method, itinerary_id, seller_id')
    .eq('buyer_id', authData.user.id)
    // expired/failed são tentativas abandonadas, não compras.
    .in('status', ['completed', 'pending', 'refunded', 'disputed'])
    .order('created_at', { ascending: false });

  if (error || !sales) {
    console.error('[purchasesApi] getUserPurchases error', error);
    throw toRequestError(error, status);
  }

  const saleItineraryIds = Array.from(new Set(sales.map((s) => s.itinerary_id).filter(Boolean)));
  const itinMap: Record<string, any> = {};
  if (saleItineraryIds.length > 0) {
    const { data: itins, error: itinError } = await supabase
      .from('itineraries')
      .select('id, title, cover_image_url, destinations, user_id')
      .in('id', saleItineraryIds);
    if (itinError) console.error('[purchasesApi] getUserPurchases itineraries error', itinError);
    for (const it of itins ?? []) itinMap[it.id] = it;
  }
  const data = sales.map((s) => ({ ...s, itineraries: itinMap[s.itinerary_id] ?? null }));

  // Fetch reviews of the user for these itineraries
  const itineraryIds = data.map(s => s.itinerary_id).filter(Boolean);
  let reviewsMap: Record<string, any> = {};
  
  if (itineraryIds.length > 0) {
    const { data: revData } = await supabase
      .from('itinerary_reviews')
      .select('*')
      .eq('user_id', authData.user.id)
      .in('itinerary_id', itineraryIds);
      
    if (revData) {
      reviewsMap = revData.reduce((acc: any, row: any) => {
        acc[row.itinerary_id] = row;
        return acc;
      }, {});
    }
  }

  // Fetch profiles for the authors of these itineraries
  const authorIds = Array.from(new Set(data.map(s => s.seller_id ?? s.itineraries?.user_id).filter(Boolean)));
  let profilesMap: Record<string, any> = {};
  
  if (authorIds.length > 0) {
    const { data: profiles } = await supabase
      .from('profiles_public')
      .select('user_id, name, username, avatar_url')
      .in('user_id', authorIds);
      
    if (profiles) {
      profilesMap = Object.fromEntries(profiles.map(p => [p.user_id, p]));
    }
  }

  return data.map((sale: any) => {
    const itinerary = sale.itineraries;
    const authorProfile = profilesMap[sale.seller_id ?? itinerary?.user_id];
    const reviewData = reviewsMap[sale.itinerary_id];

    return {
      id: sale.id,
      itineraryId: sale.itinerary_id,
      sourceDatasetId: null,
      title: itinerary?.title || 'Roteiro Comprado',
      image: coverOf(itinerary?.cover_image_url, itinerary?.destinations),
      author: authorProfile?.name || authorProfile?.username || 'Autor',
      authorUsername: authorProfile?.username ? `@${String(authorProfile.username).replace(/^@/, '')}` : '',
      authorImage: authorProfile?.avatar_url || '',
      price: (sale.gross_cents ?? 0) / 100,
      purchaseDate: sale.created_at,
      rating: reviewData?.rating || null,
      review: reviewData?.comment || '',
      reviewDate: reviewData?.updated_at || reviewData?.created_at || undefined,
      transactionId: sale.id.split('-')[0].toUpperCase(),
      paymentMethod: sale.payment_method === 'CARD' ? 'card' : 'pix',
      status: sale.status === 'completed' ? 'paid' : 'pending_payment',
    };
  });
}


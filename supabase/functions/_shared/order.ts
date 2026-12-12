import type { SupabaseClient } from 'npm:@supabase/supabase-js@2';

/** Menor valor aceito pelo gateway (R$ 1,00). */
export const MIN_CHARGE_CENTS = 100;

/** Taxa fixa da AbacatePay por Pix (R$ 0,80), repassada ao comprador somando-a ao valor cobrado. */
export const PIX_FEE_CENTS = 80;

/** Data de hoje em Brasília no formato do Postgres `date` (YYYY-MM-DD), comparável como texto. */
function todayInBrazil(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());
}

export class OrderError extends Error {
  constructor(message: string, public status = 400) {
    super(message);
  }
}

export interface ResolvedOrder {
  itineraryId: string;
  sellerId: string;
  /** Preço cadastrado do roteiro. */
  priceCents: number;
  discountCents: number;
  couponCode: string | null;
  /** Valor do roteiro após o cupom — base do criador e do `amount` enviado ao gateway. */
  grossCents: number;
}

/**
 * Calcula o pedido NO SERVIDOR: preço vem do cadastro do roteiro e o cupom é validado
 * contra o banco. Nada que o cliente mande define valor.
 */
export async function resolveOrder(
  admin: SupabaseClient,
  buyerId: string,
  itineraryId: string,
  couponCode?: string | null,
): Promise<ResolvedOrder> {
  const { data: itinerary, error: itineraryError } = await admin
    .from('itineraries')
    .select('id, user_id, status, deleted_at')
    .eq('id', itineraryId)
    .maybeSingle();
  if (itineraryError) {
    console.error('[order] erro ao ler roteiro', itineraryId, itineraryError);
    throw new OrderError(`Falha ao ler o roteiro: ${itineraryError.message}`, 500);
  }
  if (!itinerary) {
    console.error('[order] roteiro não encontrado', itineraryId);
    throw new OrderError('Roteiro não encontrado', 404);
  }
  if (itinerary.deleted_at || itinerary.status !== 'published') {
    console.error('[order] roteiro indisponível', itineraryId, itinerary.status, itinerary.deleted_at);
    throw new OrderError(`Roteiro indisponível para venda (status: ${itinerary.status})`, 404);
  }
  if (itinerary.user_id === buyerId) throw new OrderError('Você não pode comprar o seu próprio roteiro');

  const { data: listing } = await admin
    .from('itinerary_store_listing')
    .select('price_cents')
    .eq('itinerary_id', itineraryId)
    .maybeSingle();
  const priceCents = listing?.price_cents ?? 0;
  if (priceCents < MIN_CHARGE_CENTS) throw new OrderError('Roteiro sem preço válido para venda');

  const { data: owned } = await admin
    .from('itinerary_sales')
    .select('id')
    .eq('buyer_id', buyerId)
    .eq('itinerary_id', itineraryId)
    .eq('status', 'completed')
    .limit(1)
    .maybeSingle();
  if (owned) throw new OrderError('Você já comprou este roteiro', 409);

  let discountCents = 0;
  let appliedCode: string | null = null;
  const code = couponCode?.trim().toUpperCase();
  if (code) {
    const { data: coupon } = await admin
      .from('referral_coupons')
      .select('code, percent, valid_until')
      .eq('owner_id', buyerId)
      .eq('code', code)
      .is('redeemed_at', null)
      .maybeSingle();
    if (!coupon) throw new OrderError('Cupom inválido ou expirado');
    // Validade opcional: NULL = vale até ser usado; data = último dia de uso (inclusive).
    if (coupon.valid_until && todayInBrazil() > coupon.valid_until) {
      throw new OrderError('Cupom inválido ou expirado');
    }
    discountCents = Math.round((priceCents * coupon.percent) / 100);
    appliedCode = coupon.code;
  }

  const grossCents = priceCents - discountCents;
  if (grossCents < MIN_CHARGE_CENTS) throw new OrderError('Valor final abaixo do mínimo permitido');

  return {
    itineraryId,
    sellerId: itinerary.user_id,
    priceCents,
    discountCents,
    couponCode: appliedCode,
    grossCents,
  };
}

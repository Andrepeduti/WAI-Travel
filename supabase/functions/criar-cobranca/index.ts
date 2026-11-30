// Edge Function: criar-cobranca
// Cria o pedido (itinerary_sales = pending) e a cobrança na AbacatePay (Pix ou cartão).
// Preço e cupom são sempre recalculados aqui; o cliente só escolhe o método.
import { adminClient, getCaller, json, preflight } from '../_shared/http.ts';
import { resolveOrder, OrderError, PIX_FEE_CENTS } from '../_shared/order.ts';
import { AbacateError, createCardCharge, createPixCharge } from '../_shared/abacatepay.ts';

const PIX_TTL_SECONDS = 30 * 60;

interface Body {
  itineraryId?: string;
  couponCode?: string;
  method?: 'PIX' | 'CARD';
  /** Token ctok_ gerado pelo abacatepay.js (só cartão). */
  cardToken?: string;
  /** Cartão salvo do usuário (tabela saved_cards): cobra sem token novo e sem 3DS. */
  savedCardId?: string;
  /** Com `cardToken`: guarda o cartão para compras futuras (só se o pagamento for aceito). */
  saveCard?: boolean;
  installments?: number;
  customer?: { name?: string; email?: string; taxId?: string; cellphone?: string };
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return preflight();
  if (req.method !== 'POST') return json({ error: 'Método não permitido' }, 405);

  const user = await getCaller(req);
  if (!user) return json({ error: 'Não autenticado' }, 401);

  let body: Body;
  try {
    body = await req.json();
  } catch {
    return json({ error: 'Corpo inválido' }, 400);
  }
  if (!body.itineraryId || (body.method !== 'PIX' && body.method !== 'CARD')) {
    return json({ error: 'itineraryId e method (PIX|CARD) são obrigatórios' }, 400);
  }

  const installments = Math.min(12, Math.max(1, Math.floor(body.installments ?? 1)));
  if (body.method === 'CARD' && !body.savedCardId) {
    const c = body.customer;
    if (!body.cardToken || !c?.name || !c.email || !c.taxId || !c.cellphone) {
      return json({ error: 'Dados do cartão e do titular incompletos' }, 400);
    }
  }

  const admin = adminClient();
  let saleId: string | null = null;

  try {
    const order = await resolveOrder(admin, user.id, body.itineraryId, body.couponCode);

    // Pedidos pendentes antigos deste comprador/roteiro ficam expirados (o pagamento tardio
    // de um deles ainda é tratado pelo webhook).
    await admin
      .from('itinerary_sales')
      .update({ status: 'expired' })
      .eq('buyer_id', user.id)
      .eq('itinerary_id', order.itineraryId)
      .eq('status', 'pending');

    const expiresAt =
      body.method === 'PIX' ? new Date(Date.now() + PIX_TTL_SECONDS * 1000).toISOString() : null;

    const { data: sale, error: saleError } = await admin
      .from('itinerary_sales')
      .insert({
        itinerary_id: order.itineraryId,
        buyer_id: user.id,
        seller_id: order.sellerId,
        gross_cents: order.grossCents,
        fee_cents: 0,
        net_cents: 0,
        status: 'pending',
        payment_provider: 'abacatepay',
        payment_method: body.method,
        discount_cents: order.discountCents,
        coupon_code: order.couponCode,
        installments: body.method === 'CARD' ? installments : 1,
        expires_at: expiresAt,
      })
      .select('id')
      .single();
    if (saleError || !sale) {
      console.error('[criar-cobranca] insert sale', saleError);
      return json({ error: 'Não foi possível criar o pedido' }, 500);
    }
    saleId = sale.id;
    const metadata = { saleId: sale.id, buyerId: user.id, itineraryId: order.itineraryId };

    // ---------------------------------------------------------------- Pix
    if (body.method === 'PIX') {
      const charge = await createPixCharge({
        // Taxa do Pix repassada ao comprador: a AbacatePay desconta os R$ 0,80 e o roteiro entra inteiro.
        amountCents: order.grossCents + PIX_FEE_CENTS,
        expiresInSeconds: PIX_TTL_SECONDS,
        externalId: sale.id,
        metadata,
      });
      await admin
        .from('itinerary_sales')
        .update({
          provider_charge_id: charge.id,
          charged_cents: charge.amount,
          expires_at: charge.expiresAt ?? expiresAt,
        })
        .eq('id', sale.id);

      return json({
        saleId: sale.id,
        method: 'PIX',
        status: 'pending',
        totalCents: charge.amount,
        pix: { brCode: charge.brCode, brCodeBase64: charge.brCodeBase64, expiresAt: charge.expiresAt ?? expiresAt },
      });
    }

    // ------------------------------------------------------------- Cartão
    let charge;
    let savedBrand: string | null = null;
    let savedLastFour: string | null = null;
    if (body.savedCardId) {
      // Cartão salvo: token e dados do titular vêm do banco, nunca do cliente.
      const { data: saved } = await admin
        .from('saved_cards')
        .select('card_token, holder_name, tax_id, cellphone, brand, last_four')
        .eq('id', body.savedCardId)
        .eq('user_id', user.id)
        .maybeSingle();
      if (!saved) {
        await admin.from('itinerary_sales').update({ status: 'failed' }).eq('id', sale.id);
        return json({ error: 'Cartão salvo não encontrado. Escolha outro cartão.' }, 404);
      }
      savedBrand = saved.brand;
      savedLastFour = saved.last_four;
      charge = await createCardCharge({
        amountCents: order.grossCents,
        cardToken: saved.card_token,
        installments,
        customer: { name: saved.holder_name, email: user.email ?? '', taxId: saved.tax_id, cellphone: saved.cellphone },
        metadata,
      });
    } else {
      const c = body.customer!;
      charge = await createCardCharge({
        amountCents: order.grossCents,
        token: body.cardToken!,
        installments,
        customer: { name: c.name!, email: c.email!, taxId: c.taxId!, cellphone: c.cellphone! },
        metadata,
      });
    }

    await admin
      .from('itinerary_sales')
      .update({
        provider_charge_id: charge.id,
        charged_cents: charge.amount,
        card_brand: charge.brand ?? savedBrand,
        card_last_four: charge.lastFour ?? savedLastFour,
      })
      .eq('id', sale.id);

    const approved = charge.status === 'APPROVED' || charge.status === 'PAID';

    // Guarda o cartão para compras futuras (com o consentimento do cliente) se a cobrança passou.
    if (body.saveCard && !body.savedCardId && charge.cardToken && (approved || charge.status === 'PENDING')) {
      const c = body.customer!;
      const { error: saveError } = await admin.from('saved_cards').upsert(
        {
          user_id: user.id,
          card_token: charge.cardToken,
          brand: charge.brand ?? 'UNKNOWN',
          last_four: charge.lastFour ?? '----',
          holder_name: c.name!,
          tax_id: c.taxId!,
          cellphone: c.cellphone!,
        },
        { onConflict: 'user_id,brand,last_four' },
      );
      if (saveError) console.error('[criar-cobranca] salvar cartão', saveError); // não derruba a compra
    }
    if (approved) {
      // O webhook também finaliza; finalize_sale é idempotente.
      await admin.rpc('finalize_sale', { p_sale_id: sale.id });
      return json({ saleId: sale.id, method: 'CARD', status: 'paid', totalCents: charge.amount });
    }
    if (charge.status === 'PENDING') {
      return json({ saleId: sale.id, method: 'CARD', status: 'pending', totalCents: charge.amount });
    }

    await admin.from('itinerary_sales').update({ status: 'failed' }).eq('id', sale.id);
    return json({ error: 'Pagamento recusado. Confira os dados ou use outro cartão.' }, 402);
  } catch (e) {
    if (e instanceof OrderError) return json({ error: e.message }, e.status);
    if (saleId) await admin.from('itinerary_sales').update({ status: 'failed' }).eq('id', saleId).eq('status', 'pending');
    if (e instanceof AbacateError) {
      console.error('[criar-cobranca] gateway', e.status, e.message);
      // Mensagens do gateway sobre cartão são genéricas e seguras de repassar.
      return json({ error: body.method === 'CARD' ? e.message : 'Não foi possível gerar a cobrança' }, 402);
    }
    console.error('[criar-cobranca]', e);
    return json({ error: 'Falha ao criar a cobrança' }, 500);
  }
});

// Edge Function: cotar-cobranca
// Devolve, para o checkout, o valor de cada método calculado NO SERVIDOR:
//  - Pix: valor do roteiro com cupom + taxa fixa do Pix (paga pelo comprador);
//  - Cartão: total de cada opção de parcela (juros por conta do comprador).
import { adminClient, getCaller, json, preflight } from '../_shared/http.ts';
import { resolveOrder, OrderError, PIX_FEE_CENTS } from '../_shared/order.ts';
import { quoteCard } from '../_shared/abacatepay.ts';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return preflight();
  if (req.method !== 'POST') return json({ error: 'Método não permitido' }, 405);

  const user = await getCaller(req);
  if (!user) return json({ error: 'Não autenticado' }, 401);

  let body: { itineraryId?: string; couponCode?: string };
  try {
    body = await req.json();
  } catch {
    return json({ error: 'Corpo inválido' }, 400);
  }
  if (!body.itineraryId) return json({ error: 'itineraryId obrigatório' }, 400);

  try {
    const order = await resolveOrder(adminClient(), user.id, body.itineraryId, body.couponCode);

    let card: { installments: unknown[] } | null = null;
    let cardError: string | null = null;
    try {
      const q = await quoteCard(order.grossCents);
      card = { installments: q.installments };
    } catch (e) {
      cardError = e instanceof Error ? e.message : 'Cotação do cartão indisponível';
      console.error('[cotar-cobranca] quote card', cardError);
    }

    return json({
      priceCents: order.priceCents,
      discountCents: order.discountCents,
      couponCode: order.couponCode,
      pix: { totalCents: order.grossCents + PIX_FEE_CENTS, feeCents: PIX_FEE_CENTS },
      card,
      cardError,
    });
  } catch (e) {
    if (e instanceof OrderError) return json({ error: e.message }, e.status);
    console.error('[cotar-cobranca]', e);
    return json({ error: 'Falha ao cotar' }, 500);
  }
});

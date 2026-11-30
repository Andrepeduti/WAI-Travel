// Edge Function: reembolso
// Reembolso TOTAL de uma compra paga (Pix ou cartão) e reversão do ledger do criador.
//  - Comprador (JWT): só dentro da janela `refund_window_days` e antes do repasse ao criador.
//  - Suporte/admin: enviar `Authorization: Bearer <SERVICE_ROLE_KEY>` (sem as restrições acima).
import { adminClient, getCaller, json, preflight, safeEqual } from '../_shared/http.ts';
import { AbacateError, refundCharge } from '../_shared/abacatepay.ts';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return preflight();
  if (req.method !== 'POST') return json({ error: 'Método não permitido' }, 405);

  let body: { saleId?: string; reason?: string };
  try {
    body = await req.json();
  } catch {
    return json({ error: 'Corpo inválido' }, 400);
  }
  if (!body.saleId) return json({ error: 'saleId obrigatório' }, 400);

  const bearer = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
  const isAdmin = safeEqual(bearer, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '');
  const user = isAdmin ? null : await getCaller(req);
  if (!isAdmin && !user) return json({ error: 'Não autenticado' }, 401);

  const admin = adminClient();
  const { data: sale } = await admin
    .from('itinerary_sales')
    .select('id, buyer_id, status, provider_charge_id, paid_at')
    .eq('id', body.saleId)
    .maybeSingle();
  if (!sale || (!isAdmin && sale.buyer_id !== user!.id)) return json({ error: 'Compra não encontrada' }, 404);
  if (sale.status !== 'completed' || !sale.provider_charge_id) {
    return json({ error: 'Esta compra não pode ser reembolsada' }, 409);
  }

  if (!isAdmin) {
    const { data: windowDays } = await admin.rpc('platform_setting_int', { p_key: 'refund_window_days', p_default: 7 });
    const limit = new Date(sale.paid_at).getTime() + Number(windowDays ?? 7) * 86_400_000;
    if (Date.now() > limit) return json({ error: 'O prazo de reembolso desta compra terminou' }, 409);

    const { data: ledger } = await admin.from('creator_ledger').select('status').eq('sale_id', sale.id).maybeSingle();
    if (ledger?.status === 'paid') return json({ error: 'Fale com o suporte para reembolsar esta compra' }, 409);
  }

  try {
    await refundCharge(sale.provider_charge_id, body.reason);
  } catch (e) {
    console.error('[reembolso] gateway', e);
    const msg = e instanceof AbacateError ? e.message : 'Falha no reembolso';
    return json({ error: msg }, 402);
  }

  // O webhook transparent.refunded repete isto; reverse_sale é idempotente.
  const { data: result, error } = await admin.rpc('reverse_sale', { p_sale_id: sale.id, p_new_status: 'refunded' });
  if (error) {
    console.error('[reembolso] reverse_sale', error);
    return json({ ok: true, warning: 'Reembolsado no gateway; a reversão local será concluída pelo webhook' });
  }
  if (result === 'needs_clawback') console.error('[reembolso] REPASSE JÁ PAGO — recuperar do criador', sale.id);
  return json({ ok: true, ledger: result });
});

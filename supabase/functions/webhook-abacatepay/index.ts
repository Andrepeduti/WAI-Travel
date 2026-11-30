// Edge Function: webhook-abacatepay
// Recebe os eventos da AbacatePay. Precisa de verify_jwt = false (ver supabase/config.toml).
// Segurança: (1) secret na URL/header (prova de origem) e (2) HMAC-SHA256 do corpo bruto.
// Idempotência: webhook_events guarda cada evento; reentregas são ignoradas.
import { adminClient, json, safeEqual } from '../_shared/http.ts';
import { refundCharge } from '../_shared/abacatepay.ts';

// Chave pública de assinatura da AbacatePay (igual para todas as contas, não é segredo).
// Fonte: https://docs.abacatepay.com/pages/notificacoes/seguranca
const ABACATEPAY_SIGNING_KEY =
  't9dXRhHHo3yDEj5pVDYz0frf7q6bMKyMRmxxCPIPp3RCplBfXRxqlC6ZpiWmOqj4L63qEaeUOtrCI8P0VMUgo6iIga2ri9ogaHFs0WIIywSMg0q7RmBfybe1E5XJcfC4IW3alNqym0tXoAKkzvfEjZxV6bE0oG2zJrNNYmUCKZyV0KZ3JS8Votf9EAWWYdiDkMkpbMdPggfh1EqHlVkMiTady6jOR3hyzGEHrIz2Ret0xHKMbiqkr9HS1JhNHDX9';

async function hmacBase64(key: string, data: string): Promise<string> {
  const k = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(key),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const sig = new Uint8Array(await crypto.subtle.sign('HMAC', k, new TextEncoder().encode(data)));
  let bin = '';
  sig.forEach((b) => (bin += String.fromCharCode(b)));
  return btoa(bin);
}

async function sha256Hex(data: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(data));
  return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');
}

interface TransparentEvent {
  id?: string;
  event: string;
  data?: {
    transfer?: {
      id?: string;
      externalId?: string | null;
      platformFee?: number;
      receiptUrl?: string;
      endToEndIdentifier?: string | null;
    };
    transparent?: {
      id?: string;
      status?: string;
      platformFee?: number;
      metadata?: Record<string, string>;
    };
  };
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json({ error: 'Método não permitido' }, 405);

  const expectedSecret = Deno.env.get('ABACATEPAY_WEBHOOK_SECRET');
  if (!expectedSecret) {
    console.error('[webhook-abacatepay] ABACATEPAY_WEBHOOK_SECRET não configurado');
    return json({ error: 'Webhook não configurado' }, 500);
  }

  // 1) Origem
  const url = new URL(req.url);
  const receivedSecret = req.headers.get('X-Webhook-Secret') ?? url.searchParams.get('webhookSecret') ?? '';
  if (!safeEqual(receivedSecret, expectedSecret)) return json({ error: 'Unauthorized' }, 401);

  // 2) Integridade (corpo bruto, antes de qualquer parse)
  const raw = await req.text();
  const signature = req.headers.get('X-Webhook-Signature') ?? '';
  if (!safeEqual(await hmacBase64(ABACATEPAY_SIGNING_KEY, raw), signature)) {
    return json({ error: 'Unauthorized' }, 401);
  }

  let evt: TransparentEvent;
  try {
    evt = JSON.parse(raw);
  } catch {
    return json({ error: 'Corpo inválido' }, 400);
  }

  const admin = adminClient();
  const eventId = evt.id ?? (await sha256Hex(raw));

  // 3) Idempotência
  const { data: existing } = await admin.from('webhook_events').select('processed_at').eq('id', eventId).maybeSingle();
  if (existing?.processed_at) return json({ ok: true, duplicate: true });
  if (!existing) {
    const { error: insErr } = await admin
      .from('webhook_events')
      .insert({ id: eventId, type: evt.event, payload: evt });
    if (insErr && insErr.code !== '23505') {
      console.error('[webhook-abacatepay] insert event', insErr);
      return json({ error: 'Falha ao registrar evento' }, 500);
    }
  }

  try {
    await handle(admin, evt);
  } catch (e) {
    // 5xx => a AbacatePay tenta de novo; processed_at continua nulo.
    console.error('[webhook-abacatepay] handle', evt.event, e);
    return json({ error: 'Falha ao processar' }, 500);
  }

  await admin.from('webhook_events').update({ processed_at: new Date().toISOString() }).eq('id', eventId);
  return json({ ok: true });
});

async function findSaleId(
  admin: ReturnType<typeof adminClient>,
  chargeId?: string,
  metadataSaleId?: string,
): Promise<string | null> {
  if (chargeId) {
    const { data } = await admin.from('itinerary_sales').select('id').eq('provider_charge_id', chargeId).maybeSingle();
    if (data) return data.id;
  }
  // O webhook pode chegar antes de `provider_charge_id` ser gravado (pagamento muito rápido).
  if (metadataSaleId) {
    const { data } = await admin.from('itinerary_sales').select('id').eq('id', metadataSaleId).maybeSingle();
    if (data) {
      if (chargeId) {
        await admin
          .from('itinerary_sales')
          .update({ provider_charge_id: chargeId })
          .eq('id', data.id)
          .is('provider_charge_id', null);
      }
      return data.id;
    }
  }
  return null;
}

/** Confirmação do banco para os repasses aos criadores (Pix enviado por /pix/send). */
async function handleTransfer(admin: ReturnType<typeof adminClient>, evt: TransparentEvent) {
  const t = evt.data?.transfer;
  const externalId = t?.externalId ?? '';
  if (!externalId.startsWith('wai-payout-')) {
    console.log('[webhook-abacatepay] transferência que não é repasse WAI', evt.event, t?.id);
    return;
  }
  if (evt.event === 'transfer.completed') {
    const { error } = await admin.rpc('complete_payout', {
      p_external_id: externalId,
      p_transfer_id: t?.id ?? null,
      p_end_to_end_id: t?.endToEndIdentifier ?? null,
      p_receipt_url: t?.receiptUrl ?? null,
      p_fee_cents: t?.platformFee ?? null,
    });
    if (error) throw error;
  } else {
    const { error } = await admin.rpc('fail_payout', {
      p_external_id: externalId,
      p_reason: 'O banco recusou o Pix. Confira se o seu CPF está cadastrado como chave Pix.',
    });
    if (error) throw error;
  }
}

async function handle(admin: ReturnType<typeof adminClient>, evt: TransparentEvent) {
  if (evt.event === 'transfer.completed' || evt.event === 'transfer.failed') {
    await handleTransfer(admin, evt);
    return;
  }
  if (!evt.event.startsWith('transparent.')) {
    console.log('[webhook-abacatepay] evento ignorado', evt.event);
    return;
  }

  const t = evt.data?.transparent;
  const saleId = await findSaleId(admin, t?.id, t?.metadata?.saleId);
  if (!saleId) {
    console.warn('[webhook-abacatepay] venda não encontrada', evt.event, t?.id);
    return; // 2xx: evento de cobrança que não é nossa
  }

  switch (evt.event) {
    case 'transparent.completed': {
      const { data: result, error } = await admin.rpc('finalize_sale', {
        p_sale_id: saleId,
        p_gateway_fee_cents: t?.platformFee ?? 0,
      });
      if (error) throw error;
      if (result === 'duplicate' && t?.id) {
        // Pagou duas vezes o mesmo roteiro: devolve o pagamento repetido.
        await refundCharge(t.id, 'Compra em duplicidade');
        await admin.from('itinerary_sales').update({ status: 'refunded', refunded_at: new Date().toISOString() }).eq('id', saleId);
      }
      break;
    }
    case 'transparent.refunded':
    case 'transparent.lost': {
      const { data: result, error } = await admin.rpc('reverse_sale', { p_sale_id: saleId, p_new_status: 'refunded' });
      if (error) throw error;
      if (result === 'needs_clawback') console.error('[webhook-abacatepay] REEMBOLSO COM REPASSE JÁ PAGO — recuperar do criador', saleId);
      break;
    }
    case 'transparent.disputed': {
      // O status da cobrança mostra a fase da disputa.
      const status = (t?.status ?? '').toUpperCase();
      if (status === 'LOST' || status === 'REFUNDED') {
        await admin.rpc('reverse_sale', { p_sale_id: saleId, p_new_status: 'refunded' });
      } else {
        const { error } = await admin.rpc('reverse_sale', { p_sale_id: saleId, p_new_status: 'disputed' });
        if (error) throw error;
        console.warn('[webhook-abacatepay] disputa aberta/atualizada', saleId, status);
      }
      break;
    }
    default:
      console.log('[webhook-abacatepay] evento transparent não tratado', evt.event);
  }
}

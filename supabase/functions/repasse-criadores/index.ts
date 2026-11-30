// Edge Function: repasse-criadores
// Chamada pelo pg_cron a cada 2 minutos (header x-cron-secret) ou manualmente com
// `Authorization: Bearer <SERVICE_ROLE_KEY>` (corpo opcional: { "force": true }).
//
// A cada execução:
//  1) se `payouts_enabled = 1` e hoje é o dia de repasse (ou force), cria os lotes (idempotente);
//  2) envia UM repasse pendente (a AbacatePay exige 30s entre envios; o cron reexecuta).
// A confirmação do banco chega pelo webhook (transfer.completed / transfer.failed).
import { adminClient, json, safeEqual } from '../_shared/http.ts';
import { AbacateError, sendPix } from '../_shared/abacatepay.ts';

// Erros temporários: o repasse continua 'pending' e é tentado de novo na próxima execução.
const TRANSIENT = /saldo insuficiente|limite|aguarde|temporariamente|função não habilitada|rate|timeout/i;

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json({ error: 'Método não permitido' }, 405);

  const cronSecret = Deno.env.get('PAYOUT_CRON_SECRET') ?? '';
  const bearer = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
  const isCron = cronSecret !== '' && safeEqual(req.headers.get('x-cron-secret') ?? '', cronSecret);
  const isAdmin = safeEqual(bearer, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '');
  if (!isCron && !isAdmin) return json({ error: 'Unauthorized' }, 401);

  let force = false;
  try {
    const body = await req.json();
    force = isAdmin && body?.force === true;
  } catch {
    /* corpo vazio */
  }

  const admin = adminClient();

  const { data: enabledRaw } = await admin.rpc('platform_setting_int', { p_key: 'payouts_enabled', p_default: 0 });
  if (Number(enabledRaw) !== 1) return json({ skipped: 'repasses desativados' });

  // 1) Lotes (só no dia do repasse)
  let created = 0;
  const { data: due } = await admin.rpc('payouts_due_today');
  if (due === true || force) {
    const { data: batches, error } = await admin.rpc('create_payout_batches');
    if (error) {
      console.error('[repasse] create_payout_batches', error);
      return json({ error: 'Falha ao gerar lotes' }, 500);
    }
    created = (batches ?? []).length;
  }

  // 2) Um envio por execução
  const { data: next } = await admin
    .from('creator_payouts')
    .select('id, creator_id, amount_cents, external_id')
    .eq('status', 'pending')
    .order('created_at', { ascending: true })
    .limit(1)
    .maybeSingle();
  if (!next) return json({ ok: true, created, sent: 0 });

  // O CPF vem da conta de recebimento (a chave Pix é sempre o CPF).
  const { data: account } = await admin
    .from('payout_accounts')
    .select('cpf')
    .eq('user_id', next.creator_id)
    .maybeSingle();
  if (!account) {
    await admin.rpc('fail_payout', { p_external_id: next.external_id, p_reason: 'Conta de recebimento não encontrada' });
    return json({ ok: true, created, sent: 0, failed: next.external_id });
  }

  try {
    const transfer = await sendPix({
      amountCents: next.amount_cents,
      externalId: next.external_id,
      cpf: account.cpf,
    });
    if ((transfer.status ?? '').toUpperCase() === 'FAILED') {
      await admin.rpc('fail_payout', { p_external_id: next.external_id, p_reason: 'O banco recusou o envio' });
      return json({ ok: true, created, sent: 0, failed: next.external_id });
    }
    await admin.rpc('mark_payout_sent', {
      p_external_id: next.external_id,
      p_transfer_id: transfer.id,
      p_fee_cents: transfer.platformFee ?? 0,
      p_receipt_url: transfer.receiptUrl ?? null,
    });
    return json({ ok: true, created, sent: 1 });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    const status = e instanceof AbacateError ? e.status : 0;
    // 5xx, rede e limites: tenta de novo depois. Erro de negócio (ex.: chave inexistente): falha definitiva.
    if (status === 0 || status >= 500 || status === 429 || TRANSIENT.test(msg)) {
      console.warn('[repasse] erro temporário', next.external_id, msg);
      return json({ ok: true, created, sent: 0, retry: next.external_id });
    }
    console.error('[repasse] falha definitiva', next.external_id, msg);
    await admin.rpc('fail_payout', { p_external_id: next.external_id, p_reason: msg });
    return json({ ok: true, created, sent: 0, failed: next.external_id });
  }
});

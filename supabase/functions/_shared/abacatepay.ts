// Cliente mínimo da API v2 da AbacatePay. A chave secreta vem só de secrets do Supabase.
const BASE_URL = 'https://api.abacatepay.com/v2';

export class AbacateError extends Error {
  constructor(message: string, public status: number) {
    super(message);
  }
}

async function call<T>(path: string, init: RequestInit = {}): Promise<T> {
  const key = Deno.env.get('ABACATEPAY_API_KEY');
  if (!key) throw new AbacateError('ABACATEPAY_API_KEY não configurada', 500);

  const res = await fetch(`${BASE_URL}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${key}`,
      'Content-Type': 'application/json',
      ...(init.headers ?? {}),
    },
  });

  let body: { data?: T; success?: boolean; error?: string | null } = {};
  try {
    body = await res.json();
  } catch {
    /* corpo vazio */
  }
  if (!res.ok || body.success === false || body.data === undefined) {
    throw new AbacateError(String(body.error ?? `AbacatePay respondeu ${res.status}`), res.status || 502);
  }
  return body.data;
}

export interface QuoteInstallment {
  installmentCount: number;
  installmentAmount: number;
  customerFee: number;
  total: number;
}

/** Total de cada parcela, com os juros repassados ao comprador. */
export function quoteCard(amountCents: number): Promise<{ installments: QuoteInstallment[] }> {
  const qs = new URLSearchParams({ amount: String(amountCents), passFeesToCustomer: 'true' });
  return call(`/transparents/quote?${qs}`);
}

export interface PixCharge {
  id: string;
  amount: number;
  status: string;
  brCode: string;
  brCodeBase64: string;
  platformFee?: number;
  expiresAt: string;
}

export function createPixCharge(input: {
  amountCents: number;
  expiresInSeconds: number;
  externalId: string;
  metadata: Record<string, string>;
}): Promise<PixCharge> {
  return call('/transparents/create', {
    method: 'POST',
    body: JSON.stringify({
      method: 'PIX',
      data: {
        amount: input.amountCents,
        expiresIn: input.expiresInSeconds,
        description: 'Roteiro WAI Travel',
        externalId: input.externalId,
        metadata: input.metadata,
      },
    }),
  });
}

export interface CardCharge {
  id: string;
  /** Total que passou no cartão (com juros repassados). */
  amount: number;
  status: string;
  brand?: string;
  lastFour?: string;
  installmentCount?: number;
  /** Token reutilizável do cartão (One click buy). Só backend. */
  cardToken?: string;
}

/** Cobra com `token` (ctok_, 60s, uso único) OU com `cardToken` (cartão salvo, sem 3DS). */
export function createCardCharge(input: {
  amountCents: number;
  token?: string;
  cardToken?: string;
  installments: number;
  customer: { name: string; email: string; taxId: string; cellphone: string };
  metadata: Record<string, string>;
}): Promise<CardCharge> {
  return call('/transparents/create', {
    method: 'POST',
    body: JSON.stringify({
      method: 'CARD',
      data: {
        amount: input.amountCents,
        ...(input.cardToken ? { cardToken: input.cardToken } : { token: input.token }),
        installmentCount: input.installments,
        passFeesToCustomer: true,
        customer: input.customer,
        metadata: input.metadata,
      },
    }),
  });
}

export interface PixTransfer {
  id: string;
  /** COMPLETE = enviado (banco ainda pode recusar); FAILED = recusado. */
  status: string;
  amount: number;
  platformFee?: number;
  receiptUrl?: string;
  externalId?: string;
}

/**
 * Envia um Pix a um terceiro (repasse ao criador). `externalId` é a idempotência: repetir a
 * chamada com o mesmo id e valor devolve o envio existente. A taxa do gateway é descontada
 * do valor enviado. Só funciona em produção (não existe em modo de teste).
 */
export function sendPix(input: {
  amountCents: number;
  externalId: string;
  cpf: string;
  description?: string;
}): Promise<PixTransfer> {
  return call('/pix/send', {
    method: 'POST',
    body: JSON.stringify({
      amount: input.amountCents,
      externalId: input.externalId,
      description: input.description ?? 'Repasse WAI Travel',
      pix: { type: 'CPF', key: input.cpf },
    }),
  });
}

export function refundCharge(id: string, reason?: string): Promise<unknown> {
  return call('/transparents/refund', {
    method: 'POST',
    body: JSON.stringify({ id, ...(reason ? { reason: reason.slice(0, 500) } : {}) }),
  });
}

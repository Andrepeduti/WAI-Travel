/**
 * Camada de pagamento do checkout de roteiros (gateway: AbacatePay).
 *
 * A UI conversa SOMENTE com este módulo. Preço, cupom e cobrança são calculados e
 * executados nas Edge Functions (`cotar-cobranca`, `criar-cobranca`); o cliente nunca
 * define valores. O pagamento é confirmado pelo webhook, que atualiza `itinerary_sales`.
 *
 * Métodos: Pix e cartão. O IAP da Apple entra aqui no futuro (`'iap'`), com preço da
 * faixa e sem cupom — ver a lista de opções em `CheckoutScreen`.
 */
import { supabase } from '@/integrations/supabase/client';
import { toRequestError } from '@/lib/loadError';

export type PaymentMethod = 'pix' | 'card';

export const PAYMENT_METHOD_LABEL: Record<PaymentMethod, string> = {
  pix: 'Pix',
  card: 'Cartão de crédito',
};

/** O que aconteceu com a cobrança, quando dá para saber. */
export type PaymentErrorReason =
  /** Banco/3DS recusou o cartão. */
  | 'declined'
  /** O pedido falhou ou expirou antes de ser pago (confirmado pelo servidor). */
  | 'not-completed';

export class PaymentError extends Error {
  constructor(
    message: string,
    /** Status HTTP da Edge Function (0 = sem resposta). */
    public status?: number,
    public reason?: PaymentErrorReason,
  ) {
    super(message);
  }
}

export type PaymentFailureScreen =
  | 'payment-declined'
  | 'purchase-failed'
  | 'itinerary-unavailable'
  | 'no-connection'
  | 'instability';

/**
 * Tela de erro para uma cobrança que falhou, ou `null` quando a mensagem do erro já diz o que
 * corrigir (dados do cartão, cupom, roteiro já comprado…) e basta um toast.
 *
 * "Nenhuma cobrança foi concluída" só aparece quando isso é certo: no cartão, sem resposta do
 * servidor (rede ou 5xx) não dá para saber se o banco cobrou, então a tela não afirma nada.
 */
export function paymentFailureScreen(error: unknown, method: PaymentMethod): PaymentFailureScreen | null {
  if (!(error instanceof PaymentError)) return null;
  const { status, reason } = error;
  if (reason === 'declined') return 'payment-declined';
  if (reason === 'not-completed' || status === 402) return method === 'card' ? 'payment-declined' : 'purchase-failed';
  if (status === 0) return 'no-connection';
  // 404 também vem de "Cartão salvo não encontrado", que se resolve escolhendo outro cartão.
  if (status === 404 && !/cartão/i.test(error.message)) return 'itinerary-unavailable';
  if (status !== undefined && status >= 500) return method === 'card' ? 'instability' : 'purchase-failed';
  return null;
}

export interface PaymentReceipt {
  transactionId: string;
  method: PaymentMethod;
  /** Rótulo amigável (ex.: "Cartão de crédito · 3x"). */
  methodLabel: string;
  /** Total pago pelo comprador (inclui a taxa do parcelamento, se houver). */
  amountBRL: number;
  discountBRL: number;
  /** Taxa do parcelamento paga pelo comprador. */
  feeBRL: number;
  paidAt: string; // ISO
  /** Cupom aplicado (se houver). */
  couponCode: string | null;
  installments: number;
  /** Cartão usado (só em compras no cartão). */
  cardBrand: string | null;
  cardLastFour: string | null;
}

export interface AppliedCoupon {
  code: string;
  discountBRL: number;
}

export interface CardInstallment {
  count: number;
  installmentCents: number;
  totalCents: number;
  /** Acréscimo (taxa/juros) pago pelo comprador nesta opção. */
  feeCents: number;
}

export interface CheckoutQuote {
  priceCents: number;
  discountCents: number;
  couponCode: string | null;
  /** Total no Pix (roteiro com cupom + taxa do Pix). */
  pixTotalCents: number;
  /** Taxa de transação do Pix paga pelo comprador. */
  pixFeeCents: number;
  installments: CardInstallment[];
  /** Preenchido quando o cartão não pôde ser cotado. */
  cardError: string | null;
}

export interface PixCharge {
  saleId: string;
  /** Código "copia e cola". */
  code: string;
  /** Imagem do QR Code (data URL). */
  qrImage: string;
  totalCents: number;
  /** ISO — limite para pagar. */
  expiresAt: string;
}

export interface CardCustomer {
  name: string;
  email: string;
  taxId: string;
  cellphone: string;
}

export function formatBRL(value: number): string {
  return `R$ ${value.toFixed(2).replace('.', ',')}`;
}

export function formatCents(cents: number): string {
  return formatBRL(cents / 100);
}

// ----------------------------------------------------------------- Edge Functions

async function invoke<T>(name: string, body: unknown): Promise<T> {
  const { data, error } = await supabase.functions.invoke(name, { body });
  if (error) {
    let message = 'Não foi possível concluir. Tente novamente.';
    const ctx = (error as { context?: Response }).context;
    // Sem `Response` no contexto, a função nem chegou a responder.
    const status = typeof ctx?.status === 'number' ? ctx.status : 0;
    if (ctx && typeof ctx.json === 'function') {
      try {
        const payload = await ctx.json();
        if (payload?.error) message = String(payload.error);
      } catch {
        /* corpo sem JSON */
      }
    }
    throw new PaymentError(message, status);
  }
  return data as T;
}

/** Valor de cada método para este roteiro (com cupom opcional). */
export async function quoteCheckout(input: { itineraryId: string; couponCode?: string | null }): Promise<CheckoutQuote> {
  const r = await invoke<{
    priceCents: number;
    discountCents: number;
    couponCode: string | null;
    pix: { totalCents: number; feeCents?: number };
    card: { installments: { installmentCount: number; installmentAmount: number; customerFee: number; total: number }[] } | null;
    cardError: string | null;
  }>('cotar-cobranca', { itineraryId: input.itineraryId, couponCode: input.couponCode ?? undefined });

  return {
    priceCents: r.priceCents,
    discountCents: r.discountCents,
    couponCode: r.couponCode,
    pixTotalCents: r.pix.totalCents,
    pixFeeCents: r.pix.feeCents ?? 0,
    installments: (r.card?.installments ?? []).map((i) => ({
      count: i.installmentCount,
      installmentCents: i.installmentAmount,
      totalCents: i.total,
      feeCents: i.customerFee,
    })),
    cardError: r.cardError,
  };
}

/** Valida um cupom no servidor e devolve o desconto. `null` se for inválido. */
export async function validateCoupon(code: string, itineraryId: string): Promise<AppliedCoupon | null> {
  try {
    const q = await quoteCheckout({ itineraryId, couponCode: code });
    if (!q.couponCode) return null;
    return { code: q.couponCode, discountBRL: q.discountCents / 100 };
  } catch {
    return null;
  }
}

/** Pix: cria o pedido e a cobrança (QR + copia e cola). */
export async function startPixCharge(input: { itineraryId: string; couponCode?: string | null }): Promise<PixCharge> {
  const r = await invoke<{
    saleId: string;
    totalCents: number;
    pix: { brCode: string; brCodeBase64: string; expiresAt: string };
  }>('criar-cobranca', { itineraryId: input.itineraryId, couponCode: input.couponCode ?? undefined, method: 'PIX' });
  return {
    saleId: r.saleId,
    code: r.pix.brCode,
    qrImage: r.pix.brCodeBase64,
    totalCents: r.totalCents,
    expiresAt: r.pix.expiresAt,
  };
}

/** Cartão salvo (só dados de exibição; o token fica no servidor). */
export interface SavedCard {
  id: string;
  brand: string;
  lastFour: string;
  holderName: string;
}

export function formatBrand(brand: string): string {
  const b = brand.toUpperCase();
  if (b === 'VISA') return 'Visa';
  if (b === 'MASTERCARD') return 'Mastercard';
  if (b === 'UNKNOWN' || !b) return 'Cartão';
  return b.charAt(0) + b.slice(1).toLowerCase();
}

/** Cartões salvos do usuário logado (tabela `saved_cards`, RLS + colunas públicas). */
export async function fetchSavedCards(): Promise<SavedCard[]> {
  const db = supabase as typeof supabase & { from: (table: string) => any };
  const { data, error, status } = await db
    .from('saved_cards')
    .select('id, brand, last_four, holder_name')
    .order('created_at', { ascending: false });
  if (error || !data) throw toRequestError(error, status);
  return (data as { id: string; brand: string; last_four: string; holder_name: string }[]).map((r) => ({
    id: r.id,
    brand: r.brand,
    lastFour: r.last_four,
    holderName: r.holder_name,
  }));
}

export interface UserCoupon {
  code: string;
  percent: number;
  /** Último dia de uso (YYYY-MM-DD, inclusive). `null` = sem validade, vale até ser usado. */
  validUntil: string | null;
}

/** Hoje em Brasília (YYYY-MM-DD) — mesma regra do servidor para a validade do cupom. */
function todayInBrazil(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());
}

/** "2026-12-31" → "31/12/2026" (sem conversão de fuso: é uma data, não um instante). */
export function formatCouponDate(isoDate: string): string {
  const [y, m, d] = isoDate.split('-');
  return `${d}/${m}/${y}`;
}

/**
 * Cupons disponíveis do usuário logado: não usados e dentro da validade (quando houver).
 * `referral_coupons`, RLS só devolve os próprios.
 */
export async function fetchMyCoupons(): Promise<UserCoupon[]> {
  // `referral_coupons` ainda não está nos tipos gerados do Supabase.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const db = supabase as typeof supabase & { from: (table: string) => any };
  const { data, error } = await db
    .from('referral_coupons')
    .select('code, percent, valid_until')
    .is('redeemed_at', null)
    .order('created_at', { ascending: false });
  if (error || !data) return [];
  const today = todayInBrazil();
  return (data as { code: string; percent: number; valid_until: string | null }[])
    .filter((c) => !c.valid_until || c.valid_until >= today)
    .map((c) => ({ code: c.code, percent: c.percent, validUntil: c.valid_until }));
}

/** Remove um cartão salvo do usuário logado (RLS só permite os próprios). */
export async function deleteSavedCard(id: string): Promise<void> {
  const db = supabase as typeof supabase & { from: (table: string) => any };
  const { error } = await db.from('saved_cards').delete().eq('id', id);
  if (error) throw new PaymentError('Não foi possível remover o cartão. Tente novamente.');
}

/**
 * Cartão: cobra com o token `ctok_` do abacatepay.js (cartão novo, `saveCard` guarda para depois)
 * ou com um cartão salvo (`savedCardId`, sem 3DS). Devolve o comprovante quando aprovado.
 */
export async function startCardCharge(input: {
  itineraryId: string;
  couponCode?: string | null;
  installments: number;
  signal?: AbortSignal;
} & (
  | { cardToken: string; customer: CardCustomer; saveCard?: boolean; savedCardId?: undefined }
  | { savedCardId: string; cardToken?: undefined; customer?: undefined; saveCard?: undefined }
)): Promise<PaymentReceipt> {
  const r = await invoke<{ saleId: string; status: 'paid' | 'pending' }>('criar-cobranca', {
    itineraryId: input.itineraryId,
    couponCode: input.couponCode ?? undefined,
    method: 'CARD',
    cardToken: input.cardToken,
    savedCardId: input.savedCardId,
    saveCard: input.saveCard,
    installments: input.installments,
    customer: input.customer,
  });
  if (r.status === 'paid') return fetchReceipt(r.saleId);
  return waitForPayment(r.saleId, input.signal ?? new AbortController().signal);
}

// ----------------------------------------------------------------- Comprovante

interface SaleRow {
  id: string;
  status: string;
  paid_at: string | null;
  gross_cents: number;
  discount_cents: number | null;
  charged_cents: number | null;
  payment_method: string | null;
  installments: number | null;
  coupon_code: string | null;
  card_brand: string | null;
  card_last_four: string | null;
}

async function readSale(saleId: string): Promise<SaleRow> {
  // Colunas novas (coupon/cartão) ainda não estão nos tipos gerados do Supabase.
  const db = supabase as typeof supabase & { from: (table: string) => any };
  const { data, error } = await db
    .from('itinerary_sales')
    .select(
      'id, status, paid_at, gross_cents, discount_cents, charged_cents, payment_method, installments, coupon_code, card_brand, card_last_four',
    )
    .eq('id', saleId)
    .maybeSingle();
  if (error || !data) throw new PaymentError('Não foi possível confirmar o pagamento.');
  return data as SaleRow;
}

function toReceipt(s: SaleRow): PaymentReceipt {
  const method: PaymentMethod = s.payment_method === 'CARD' ? 'card' : 'pix';
  const charged = s.charged_cents ?? s.gross_cents;
  const n = s.installments ?? 1;
  return {
    transactionId: s.id.split('-')[0].toUpperCase(),
    method,
    methodLabel: method === 'card' ? `Cartão de crédito${n > 1 ? ` · ${n}x` : ''}` : 'Pix',
    amountBRL: charged / 100,
    discountBRL: (s.discount_cents ?? 0) / 100,
    feeBRL: Math.max(0, charged - s.gross_cents) / 100,
    paidAt: s.paid_at ?? new Date().toISOString(),
    couponCode: s.coupon_code,
    installments: n,
    cardBrand: s.card_brand,
    cardLastFour: s.card_last_four,
  };
}

export async function fetchReceipt(saleId: string): Promise<PaymentReceipt> {
  return toReceipt(await readSale(saleId));
}

/**
 * Aguarda o webhook confirmar o pagamento (consulta leve a cada 3s). Resolve com o
 * comprovante; rejeita se o pedido falhar/expirar ou se `signal` for abortado.
 */
export function waitForPayment(saleId: string, signal: AbortSignal, intervalMs = 3000): Promise<PaymentReceipt> {
  return new Promise((resolve, reject) => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const abort = () => {
      if (timer) clearTimeout(timer);
      reject(new DOMException('aborted', 'AbortError'));
    };
    if (signal.aborted) return abort();
    signal.addEventListener('abort', abort, { once: true });

    const tick = async () => {
      try {
        const sale = await readSale(saleId);
        if (signal.aborted) return;
        if (sale.status === 'completed') {
          signal.removeEventListener('abort', abort);
          return resolve(toReceipt(sale));
        }
        if (['failed', 'expired', 'refunded', 'disputed'].includes(sale.status)) {
          signal.removeEventListener('abort', abort);
          return reject(new PaymentError('O pagamento não foi concluído.', undefined, 'not-completed'));
        }
      } catch {
        /* falha de rede momentânea: tenta de novo */
      }
      timer = setTimeout(tick, intervalMs);
    };
    void tick();
  });
}

// ----------------------------------------------------------------- Dados do pagador

export const onlyDigits = (v: string) => v.replace(/\D/g, '');

export function maskCpf(v: string): string {
  const d = onlyDigits(v).slice(0, 11);
  return d
    .replace(/^(\d{3})(\d)/, '$1.$2')
    .replace(/^(\d{3})\.(\d{3})(\d)/, '$1.$2.$3')
    .replace(/\.(\d{3})(\d)/, '.$1-$2');
}

export function maskPhone(v: string): string {
  const d = onlyDigits(v).slice(0, 11);
  if (d.length <= 2) return d;
  if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
  if (d.length <= 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
}

export function isValidCpf(value: string): boolean {
  const d = onlyDigits(value);
  if (d.length !== 11 || /^(\d)\1{10}$/.test(d)) return false;
  const calc = (len: number) => {
    let sum = 0;
    for (let i = 0; i < len; i++) sum += Number(d[i]) * (len + 1 - i);
    const r = (sum * 10) % 11;
    return r === 10 ? 0 : r;
  };
  return calc(9) === Number(d[9]) && calc(10) === Number(d[10]);
}

export const isValidPhone = (v: string) => {
  const n = onlyDigits(v).length;
  return n === 10 || n === 11;
};

export const isValidEmail = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim());

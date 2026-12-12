import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { PixLogo } from '@phosphor-icons/react/dist/csr/PixLogo';
import { CreditCard } from '@phosphor-icons/react/dist/csr/CreditCard';
import { SealPercent } from '@phosphor-icons/react/dist/csr/SealPercent';
import { CaretRight } from '@phosphor-icons/react/dist/csr/CaretRight';
import { CaretDown } from '@phosphor-icons/react/dist/csr/CaretDown';
import { CheckSquare } from '@phosphor-icons/react/dist/csr/CheckSquare';
import { Square } from '@phosphor-icons/react/dist/csr/Square';
import { Plus } from '@phosphor-icons/react/dist/csr/Plus';
import { Info } from '@phosphor-icons/react/dist/csr/Info';
import { Ticket } from '@phosphor-icons/react/dist/csr/Ticket';
import { X } from '@phosphor-icons/react/dist/csr/X';
import appleLogo from '@/assets/payment/apple-logo.png';
import mastercardLogo from '@/assets/payment/mastercard-logo.svg';
import { BackButton } from '@/components/ui/BackButton';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { PixPaymentScreen } from '@/components/screens/PixPaymentScreen';
import { PurchaseProcessingScreen } from '@/components/screens/PurchaseProcessingScreen';
import { AbacateCardForm, type AbacateCardFormHandle } from '@/components/payment/AbacateCardForm';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import {
  formatBRL,
  formatCents,
  deleteSavedCard,
  fetchMyCoupons,
  fetchSavedCards,
  formatCouponDate,
  formatBrand,
  isValidCpf,
  isValidEmail,
  isValidPhone,
  maskCpf,
  maskPhone,
  quoteCheckout,
  startCardCharge,
  validateCoupon,
  type AppliedCoupon,
  type CheckoutQuote,
  type PaymentMethod,
  type PaymentReceipt,
  type SavedCard,
  type UserCoupon,
} from '@/lib/payment';
import { toast } from 'sonner';

export interface CheckoutItinerary {
  /** UUID do roteiro publicado. */
  id: string;
  title: string;
  image: string;
  author: string;
  authorImage: string;
  duration: string;
  cities: number;
  places: number;
  price: number;
}

interface CheckoutScreenProps {
  itinerary: CheckoutItinerary;
  onBack: () => void;
  /** Chamado quando o pagamento foi confirmado. */
  onPaid: (receipt: PaymentReceipt) => void;
}

type Step = 'cart' | 'pix';

/** Valores de `cardChoice` além do id de um cartão salvo. */
const NEW_CARD = '__new__';

/** Métodos do checkout: os cobrados pela WAI + compra pela Apple (ainda não disponível). */
type CheckoutMethod = PaymentMethod | 'apple';

function MethodIcon({ method }: { method: CheckoutMethod }) {
  if (method === 'apple') {
    return (
      <span className="w-6 h-6 flex items-center justify-center flex-shrink-0">
        <img src={appleLogo} alt="" aria-hidden="true" className="w-[17px] h-[21px] object-contain" />
      </span>
    );
  }
  const Glyph = method === 'pix' ? PixLogo : CreditCard;
  return <Glyph size={24} weight="fill" color="#141530" className="flex-shrink-0" aria-hidden="true" />;
}

/** Radio do Figma: anel de 19,5px (24px de caixa); marcado fica verde. */
function Radio({ checked }: { checked: boolean }) {
  return (
    <span className="w-6 h-6 flex items-center justify-center flex-shrink-0">
      <span
        className="w-[19.5px] h-[19.5px] rounded-full transition-all"
        style={{ border: checked ? '6px solid #9DCC36' : '1.5px solid #646464' }}
      />
    </span>
  );
}

/** Rótulo do input do Figma: 12px cinza + asterisco vermelho. */
function FieldLabel({ htmlFor, children }: { htmlFor?: string; children: React.ReactNode }) {
  return (
    <label htmlFor={htmlFor} className="block text-xs font-medium leading-4 text-[#7F7F7F] truncate">
      {children}
      <span className="text-[#D00004]">*</span>
    </label>
  );
}

/** Input do Figma: fundo #F6F6F6, cantos 12px, rótulo dentro da caixa. */
function Field({
  label,
  value,
  onChange,
  error,
  id,
  ...rest
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  error?: string;
} & Omit<React.InputHTMLAttributes<HTMLInputElement>, 'onChange' | 'value'>) {
  const inputId = id ?? `field-${label.toLowerCase().replace(/\s+/g, '-')}`;
  return (
    <div className="min-w-0">
      <div
        className="rounded-xl border bg-[#F6F6F6] p-4 flex flex-col gap-1"
        style={{ borderColor: error ? '#D00004' : '#F6F6F6' }}
      >
        <FieldLabel htmlFor={inputId}>{label}</FieldLabel>
        <input
          {...rest}
          id={inputId}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="w-full h-4 p-0 text-[14px] font-medium leading-4 text-[#141530] placeholder:text-[#646464] bg-transparent border-0 outline-none"
        />
      </div>
      {error && <p className="text-xs mt-1 mb-0" style={{ color: '#D00004' }}>{error}</p>}
    </div>
  );
}

/** Selo da bandeira (28×18) como no Figma; bandeiras sem selo próprio mostram o nome. */
function BrandBadge({ brand }: { brand: string }) {
  const b = brand.toUpperCase();
  if (b === 'MASTERCARD') {
    return (
      <span className="w-7 h-[18px] rounded border border-[#E7E7EE] bg-white flex items-center justify-center flex-shrink-0 overflow-hidden">
        <img src={mastercardLogo} alt="Mastercard" width={16} height={12.4} />
      </span>
    );
  }
  const solid: Record<string, { bg: string; label: string }> = {
    VISA: { bg: '#1A1F71', label: 'VISA' },
    ELO: { bg: '#121212', label: 'elo' },
  };
  const s = solid[b];
  if (s) {
    return (
      <span
        className="w-7 h-[18px] rounded flex items-center justify-center flex-shrink-0 overflow-hidden text-[8px] font-bold text-white"
        style={{ background: s.bg }}
      >
        {s.label}
      </span>
    );
  }
  return (
    <span className="w-7 h-[18px] rounded border border-[#E7E7EE] bg-white flex items-center justify-center flex-shrink-0">
      <CreditCard size={14} color="#141530" aria-hidden="true" />
    </span>
  );
}

/** Checkbox do Figma (CheckSquare 24px). */
function CheckboxRow({ checked, onToggle, label }: { checked: boolean; onToggle: () => void; label: string }) {
  return (
    <button
      type="button"
      onClick={onToggle}
      className="flex items-center gap-2 py-2 text-left active:opacity-80"
      role="checkbox"
      aria-checked={checked}
    >
      {checked ? (
        <CheckSquare size={24} weight="fill" color="#9DCC36" className="flex-shrink-0" aria-hidden="true" />
      ) : (
        <Square size={24} color="#646464" className="flex-shrink-0" aria-hidden="true" />
      )}
      <span className="text-[14px] font-medium leading-4 text-[#646464]">{label}</span>
    </button>
  );
}

/**
 * Carrinho / pagamento de um roteiro (Figma "Carrinho").
 * Os valores de cada método vêm do servidor (`cotar-cobranca`); o resumo e o total mudam
 * conforme o método escolhido. Opções: Pix e cartão. O IAP da Apple entra como terceira
 * opção em `options` (preço da faixa, sem cupom) quando for implementado.
 */
// Info "i" com explicação da taxa (Popover: funciona com toque no mobile).
function FeeInfo({ text }: { text: string }) {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button type="button" aria-label="Sobre esta taxa" className="inline-flex items-center active:opacity-70">
          <Info size={16} color="#141530" aria-hidden="true" />
        </button>
      </PopoverTrigger>
      <PopoverContent side="top" className="w-60 p-3 text-[12px] leading-snug text-[#141530]">
        {text}
      </PopoverContent>
    </Popover>
  );
}

export function CheckoutScreen({ itinerary, onBack, onPaid }: CheckoutScreenProps) {
  const { user } = useAuth();
  const [step, setStep] = useState<Step>('cart');
  const [method, setMethod] = useState<CheckoutMethod | null>(null);

  const [quote, setQuote] = useState<CheckoutQuote | null>(null);
  const [quoteError, setQuoteError] = useState('');
  const [quoteLoaded, setQuoteLoaded] = useState(false); // true após a 1ª resposta (ok ou erro)
  const [coupon, setCoupon] = useState<AppliedCoupon | null>(null);
  const [couponSheet, setCouponSheet] = useState(false);
  const [couponInput, setCouponInput] = useState('');
  const [couponError, setCouponError] = useState('');
  const [couponLoading, setCouponLoading] = useState(false);
  // "Seus cupons" do bottom sheet (cupons de indicação ainda não usados).
  const [myCoupons, setMyCoupons] = useState<UserCoupon[]>([]);

  useEffect(() => {
    let cancelled = false;
    void fetchMyCoupons().then((list) => {
      if (!cancelled) setMyCoupons(list);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const closeCouponSheet = useCallback(() => {
    setCouponSheet(false);
    setCouponError('');
  }, []);

  const [installments, setInstallments] = useState(1);
  const [cardReady, setCardReady] = useState(false);
  const cardRef = useRef<AbacateCardFormHandle>(null);
  const [submitting, setSubmitting] = useState(false);
  const [processing, setProcessing] = useState(false);

  // Cartões salvos (null = ainda carregando) e escolha atual: id salvo ou NEW_CARD.
  const [savedCards, setSavedCards] = useState<SavedCard[] | null>(null);
  const [cardChoice, setCardChoice] = useState<string | null>(null);
  // Cartão novo: dados do titular + opção de guardar o cartão para as próximas compras.
  const [customer, setCustomer] = useState({ name: '', email: '', cpf: '', phone: '' });
  const [saveCard, setSaveCard] = useState(false);
  const [touched, setTouched] = useState(false);

  // Dados do pagador: e-mail/nome da conta; CPF só se a pessoa já tiver conta de recebimento.
  // Só são guardados (com o cartão) se ela marcar "Salvar cartão para compras futuras".
  useEffect(() => {
    if (!user) return;
    const meta = (user.user_metadata ?? {}) as Record<string, string | undefined>;
    setCustomer((c) => ({ ...c, email: c.email || user.email || '', name: c.name || meta.name || meta.full_name || '' }));
    void supabase
      .from('payout_accounts')
      .select('cpf')
      .eq('user_id', user.id)
      .maybeSingle()
      .then(({ data }) => {
        if (data?.cpf) setCustomer((c) => (c.cpf ? c : { ...c, cpf: maskCpf(data.cpf as string) }));
      });
  }, [user]);

  useEffect(() => {
    let cancelled = false;
    void fetchSavedCards().then((cards) => {
      if (!cancelled) setSavedCards(cards);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // Cupom só vale (e só aparece) para Pix e cartão de crédito; outros métodos o escondem e o ignoram.
  const couponAllowed = method === 'pix' || method === 'card';
  const couponCode = couponAllowed ? coupon?.code ?? null : null;

  // Cotação vinda do servidor (refeita quando o cupom muda).
  useEffect(() => {
    let cancelled = false;
    setQuoteError('');
    quoteCheckout({ itineraryId: itinerary.id, couponCode })
      .then((q) => {
        if (!cancelled) {
          setQuote(q);
          setQuoteLoaded(true);
        }
      })
      .catch((e: unknown) => {
        if (!cancelled) {
          setQuoteError(e instanceof Error ? e.message : 'Não foi possível carregar os valores.');
          setQuoteLoaded(true);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [itinerary.id, couponCode]);

  const installmentOption = useMemo(
    () => quote?.installments.find((i) => i.count === installments) ?? quote?.installments[0],
    [quote, installments],
  );
  const cardAvailable = !!quote && quote.installments.length > 0;

  // Sem método escolhido: subtotal = roteiro com cupom, sem nenhuma taxa de transação.
  const totalCents =
    method === 'card'
      ? installmentOption?.totalCents
      : method === 'pix'
        ? quote?.pixTotalCents
        : quote
          ? quote.priceCents - quote.discountCents
          : undefined;
  const cardFeeCents = method === 'card' ? installmentOption?.feeCents ?? 0 : 0;

  // Tudo (roteiro, valores e cartões salvos) aparece junto, depois do loading.
  const pageReady = quoteLoaded && savedCards !== null;
  const hasSavedCards = (savedCards?.length ?? 0) > 0;
  const savedChoice = savedCards?.find((c) => c.id === cardChoice) ?? null;
  const isNewCard = method === 'card' && cardChoice === NEW_CARD;

  const errors = {
    name: customer.name.trim().split(/\s+/).length < 2 ? 'Informe nome e sobrenome' : '',
    email: isValidEmail(customer.email) ? '' : 'E-mail inválido',
    cpf: isValidCpf(customer.cpf) ? '' : 'CPF inválido',
    phone: isValidPhone(customer.phone) ? '' : 'Celular inválido',
  };
  const customerValid = !errors.name && !errors.email && !errors.cpf && !errors.phone;

  const canConfirm =
    !!quote &&
    !submitting &&
    (method === 'pix' ||
      (method === 'card' && cardAvailable && (!!savedChoice || (cardChoice === NEW_CARD && cardReady && customerValid))));

  /** Escolhe um cartão salvo ou "adicionar novo cartão" (mostra os campos na própria tela). */
  const chooseCard = (value: string) => {
    setConfirmRemove(false);
    setCardChoice(value);
  };

  const selectMethod = (next: CheckoutMethod) => {
    setMethod(next);
    if (next !== 'card' || savedChoice || cardChoice === NEW_CARD) return;
    // Primeira vez no cartão: o primeiro salvo; sem nenhum, os campos do cartão novo.
    setCardChoice(hasSavedCards ? savedCards![0].id : NEW_CARD);
  };

  const [confirmRemove, setConfirmRemove] = useState(false);
  const [removing, setRemoving] = useState(false);

  const removeSavedCard = async () => {
    if (!savedChoice) return;
    setRemoving(true);
    try {
      await deleteSavedCard(savedChoice.id);
      const rest = (savedCards ?? []).filter((c) => c.id !== savedChoice.id);
      setSavedCards(rest);
      setConfirmRemove(false);
      toast.success('Cartão removido');
      // Sem cartões salvos, mostra os campos do cartão novo.
      setCardChoice(rest.length > 0 ? rest[0].id : NEW_CARD);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Não foi possível remover o cartão.');
    } finally {
      setRemoving(false);
    }
  };

  /** Aplica o código digitado ou, quando passado, um dos "Seus cupons". */
  const applyCoupon = async (picked?: string) => {
    const code = (picked ?? couponInput).trim();
    if (!code || couponLoading) return;
    setCouponLoading(true);
    setCouponError('');
    const result = await validateCoupon(code, itinerary.id);
    setCouponLoading(false);
    if (!result) {
      setCouponError('Cupom inválido ou expirado');
      return;
    }
    setCoupon(result);
    setCouponSheet(false);
    setCouponInput('');
  };

  const handleBack = useCallback(() => {
    if (!submitting && !processing) onBack();
  }, [onBack, submitting, processing]);

  const handleConfirm = async () => {
    if (!method || !canConfirm) return;
    if (method === 'pix') {
      setStep('pix');
      return;
    }
    if (!installmentOption) return;
    if (!savedChoice) {
      setTouched(true);
      if (!customerValid) return;
    }

    setSubmitting(true);
    try {
      let receipt: PaymentReceipt;
      if (savedChoice) {
        // Cartão salvo: o servidor cobra com o token guardado (sem digitar nada, sem 3DS).
        setProcessing(true);
        receipt = await startCardCharge({
          itineraryId: itinerary.id,
          couponCode,
          installments: installmentOption.count,
          savedCardId: savedChoice.id,
        });
      } else {
        const holder = {
          name: customer.name.trim(),
          email: customer.email.trim(),
          taxId: customer.cpf,
          cellphone: customer.phone,
        };
        const cardToken = await cardRef.current!.tokenize(holder);
        setProcessing(true);
        receipt = await startCardCharge({
          itineraryId: itinerary.id,
          couponCode,
          installments: installmentOption.count,
          cardToken,
          customer: holder,
          saveCard,
        });
      }
      onPaid(receipt);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Não foi possível concluir o pagamento. Tente novamente.');
      setProcessing(false);
      setSubmitting(false);
    }
  };

  if (step === 'pix') {
    if (processing) return <PurchaseProcessingScreen />;
    return (
      <PixPaymentScreen
        itineraryId={itinerary.id}
        couponCode={couponCode}
        onBack={() => setStep('cart')}
        onExpired={() => {
          toast.error('O tempo do Pix expirou. Gere um novo código.');
          setStep('cart');
        }}
        onPaid={(receipt) => {
          setProcessing(true);
          // pequena pausa para a tela "Finalizando sua compra…"
          setTimeout(() => onPaid(receipt), 900);
        }}
      />
    );
  }

  // Primeira carga: loading em tela cheia (sem cabeçalho nem rodapé); a tela de pagamento
  // só aparece com tudo (roteiro, valores e cartões salvos) já carregado.
  if (!pageReady) {
    return (
      <div className="min-h-[100dvh] bg-[#F2F2F2] flex items-center justify-center" role="status" aria-label="Carregando">
        <div className="w-8 h-8 border-[3px] border-[#9DCC36] border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  // 'apple' (compra pela Apple) aparece como opção, mas ainda não confirma: falta integrar o IAP.
  const options: { id: CheckoutMethod; label: string; desc: string; disabled?: boolean }[] = [
    {
      id: 'pix',
      label: 'PIX',
      desc: 'Aprovação imediata',
    },
    {
      id: 'card',
      label: 'Cartão de crédito',
      desc: quote && !cardAvailable ? 'Indisponível no momento' : 'Parcele em até 12x',
      disabled: !!quote && !cardAvailable,
    },
    {
      id: 'apple',
      label: 'Pela Apple Store',
      desc: 'Pagamento processado pela Apple',
    },
  ];

  const installmentLabel = (i: CheckoutQuote['installments'][number]) =>
    i.feeCents > 0
      ? `${i.count}x de ${formatCents(i.installmentCents)} (total ${formatCents(i.totalCents)})`
      : `${i.count}x de ${formatCents(i.installmentCents)} sem juros`;

  // Seletor de parcelas no estilo de input do Figma (o <select> invisível cobre a caixa toda).
  const installmentsField = quote && installmentOption && (
    <div className="relative rounded-xl border border-[#F6F6F6] bg-[#F6F6F6] p-4 flex items-center gap-1">
      <div className="flex-1 min-w-0 flex flex-col gap-1">
        <FieldLabel htmlFor="checkout-installments">Parcelas</FieldLabel>
        <span className="text-[14px] font-medium leading-4 text-[#646464] truncate">{installmentLabel(installmentOption)}</span>
      </div>
      <CaretDown size={16} color="#141530" className="flex-shrink-0" aria-hidden="true" />
      <select
        id="checkout-installments"
        value={installmentOption.count}
        onChange={(e) => setInstallments(Number(e.target.value))}
        className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
      >
        {quote.installments.map((i) => (
          <option key={i.count} value={i.count}>
            {installmentLabel(i)}
          </option>
        ))}
      </select>
    </div>
  );

  return (
    <>
      <div className={processing ? 'hidden' : 'min-h-[100dvh] bg-[#F2F2F2] flex flex-col'}>
        <header className="sticky top-0 z-20 bg-[#F2F2F2] px-4 pb-3">
          <div className="flex items-center gap-2" style={{ paddingTop: 'calc(max(16px, env(safe-area-inset-top)) + 12px)' }}>
            <BackButton onClick={handleBack} />
            <h1 className="text-base font-semibold text-[#141530] my-0">Pagamento</h1>
          </div>
        </header>

        <div className="flex-1 overflow-y-auto px-4 pt-4 pb-44 space-y-4">
          {/* Resumo do roteiro */}
          <div className="flex items-stretch">
            <img src={itinerary.image} alt={itinerary.title} className="w-[121px] min-h-[112px] object-cover flex-shrink-0 rounded-l-lg" />
            <div className="flex-1 min-w-0 p-4 flex flex-col justify-center gap-4 bg-white rounded-r-2xl">
              <div className="flex flex-col gap-2 min-w-0">
                <h3 className="font-semibold text-[14px] text-[#141530] truncate my-0">{itinerary.title}</h3>
                <p className="flex items-center gap-2 text-[14px] font-medium text-[#646464] my-0">
                  <span>{itinerary.duration}</span>
                  <span className="w-px h-[11px] bg-[#646464]" aria-hidden="true" />
                  <span>{itinerary.cities} {itinerary.cities === 1 ? 'cidade' : 'cidades'}</span>
                </p>
              </div>
              <div className="flex items-center gap-2 min-w-0">
                {itinerary.authorImage && <img src={itinerary.authorImage} alt="" className="w-[22px] h-[22px] rounded-full object-cover" />}
                <span className="text-[14px] font-medium text-[#141530] truncate">{itinerary.author}</span>
              </div>
            </div>
          </div>

          {/* Forma de pagamento */}
          <div className="rounded-2xl bg-white p-4 flex flex-col gap-6">
            <h3 className="text-base font-semibold text-[#171F2C] my-0">Como deseja pagar?</h3>
            <div className="flex flex-col gap-4">
              {options.map((opt, index) => {
                const selected = method === opt.id;
                return (
                  <Fragment key={opt.id}>
                  {index > 0 && <div className="h-px bg-[#F2F2F2]" aria-hidden="true" />}
                  <div style={{ opacity: opt.disabled ? 0.5 : 1 }}>
                    <button
                      onClick={() => selectMethod(opt.id)}
                      disabled={opt.disabled}
                      className="w-full flex items-center gap-4 text-left active:opacity-80 transition-opacity"
                    >
                      <span className="py-2 flex-shrink-0">
                        <Radio checked={selected} />
                      </span>
                      <span className="flex-1 min-w-0 flex items-center gap-2">
                        <MethodIcon method={opt.id} />
                        <span className="flex-1 min-w-0 flex flex-col gap-1">
                          <span className="text-[14px] font-semibold text-[#1A1C40]">{opt.label}</span>
                          <span className="text-xs font-medium text-[#646464] leading-4">{opt.desc}</span>
                        </span>
                      </span>
                    </button>

                    {opt.id === 'card' && selected && quote && cardAvailable && (
                      <div className="pt-4 flex flex-col gap-2">
                        {/* Cartões salvos: o escolhido fica com borda verde e mostra as parcelas */}
                        {savedCards!.map((c) => {
                          const active = cardChoice === c.id;
                          return (
                            <div
                              key={c.id}
                              className="rounded-xl border bg-white p-3 flex flex-col gap-3 transition-colors"
                              style={{ borderColor: active ? '#86B61F' : '#E7E7EE' }}
                            >
                              <button
                                type="button"
                                onClick={() => chooseCard(c.id)}
                                className="w-full flex items-center gap-[10px] text-left"
                                aria-pressed={active}
                              >
                                <BrandBadge brand={c.brand} />
                                <span className="flex-1 min-w-0 flex flex-col gap-0.5">
                                  <span className="text-[14px] font-semibold text-[#1A1C40]">•••• {c.lastFour}</span>
                                  <span className="text-xs font-medium text-[#646464] truncate">{formatBrand(c.brand)}</span>
                                </span>
                                <span className="py-2 flex-shrink-0">
                                  <Radio checked={active} />
                                </span>
                              </button>

                              {active && (
                                <>
                                  {installmentsField}
                                  {!confirmRemove ? (
                                    <button
                                      type="button"
                                      onClick={() => setConfirmRemove(true)}
                                      className="self-start text-xs font-medium underline text-[#646464]"
                                    >
                                      Remover este cartão
                                    </button>
                                  ) : (
                                    <div className="flex items-center gap-3 text-xs">
                                      <span className="text-[#141530]">Remover este cartão?</span>
                                      <button
                                        type="button"
                                        onClick={() => setConfirmRemove(false)}
                                        disabled={removing}
                                        className="font-medium text-[#646464]"
                                      >
                                        Cancelar
                                      </button>
                                      <button
                                        type="button"
                                        onClick={removeSavedCard}
                                        disabled={removing}
                                        className="font-bold"
                                        style={{ color: '#D00004' }}
                                      >
                                        {removing ? 'Removendo…' : 'Remover'}
                                      </button>
                                    </div>
                                  )}
                                </>
                              )}
                            </div>
                          );
                        })}

                        {/* Cartão novo: caixa com borda verde, parcelas, dados do titular e do cartão */}
                        {isNewCard ? (
                          <div className="rounded-xl border border-[#86B61F] bg-white p-3 flex flex-col gap-3">
                            {hasSavedCards && (
                              <button
                                type="button"
                                onClick={() => chooseCard(savedCards![0].id)}
                                className="w-full flex items-center gap-[10px] text-left"
                                aria-label="Cancelar novo cartão"
                              >
                                <BrandBadge brand="" />
                                <span className="flex-1 min-w-0 text-[14px] font-semibold text-[#1A1C40]">Novo cartão</span>
                                <span className="py-2 flex-shrink-0">
                                  <Radio checked />
                                </span>
                              </button>
                            )}
                            {installmentsField}
                            <Field
                              label="Nome completo"
                              value={customer.name}
                              onChange={(v) => setCustomer((c) => ({ ...c, name: v }))}
                              error={touched || customer.name ? errors.name : ''}
                              autoComplete="name"
                            />
                            <Field
                              label="E-mail"
                              value={customer.email}
                              onChange={(v) => setCustomer((c) => ({ ...c, email: v }))}
                              error={touched || customer.email ? errors.email : ''}
                              type="email"
                              autoComplete="email"
                            />
                            <div className="grid grid-cols-2 gap-4">
                              <Field
                                label="CPF"
                                value={customer.cpf}
                                onChange={(v) => setCustomer((c) => ({ ...c, cpf: maskCpf(v) }))}
                                error={touched || customer.cpf ? errors.cpf : ''}
                                inputMode="numeric"
                                placeholder="000.000.000-00"
                              />
                              <Field
                                label="Celular"
                                value={customer.phone}
                                onChange={(v) => setCustomer((c) => ({ ...c, phone: maskPhone(v) }))}
                                error={touched || customer.phone ? errors.phone : ''}
                                inputMode="tel"
                                placeholder="(00) 00000-0000"
                              />
                            </div>

                            {/* Número, nome, validade e CVV: campos seguros da AbacatePay (iframe).
                                Recriado quando o total muda (o valor é fixado na criação). */}
                            <AbacateCardForm
                              ref={cardRef}
                              amountCents={installmentOption?.totalCents ?? quote.pixTotalCents}
                              onReadyChange={setCardReady}
                            />

                            <CheckboxRow
                              checked={saveCard}
                              onToggle={() => setSaveCard((v) => !v)}
                              label="Salvar cartão para compras futuras"
                            />
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => chooseCard(NEW_CARD)}
                            className="self-start min-h-8 py-2 flex items-center gap-2 rounded-xl active:opacity-70"
                          >
                            <Plus size={16} color="#141530" aria-hidden="true" />
                            <span className="text-xs font-bold text-[#141530]">Adicionar outro</span>
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                  </Fragment>
                );
              })}
            </div>
          </div>

          {/* Cupom: abaixo do método; só para Pix e cartão de crédito */}
          {couponAllowed && (
            <button
              onClick={() => setCouponSheet(true)}
              className="w-full flex items-center gap-4 rounded-2xl bg-white p-4 text-left active:scale-[0.99] transition-transform"
            >
              <span className="flex-1 min-w-0 flex items-start gap-2">
                <SealPercent size={16} color="#141530" className="flex-shrink-0 mt-0.5" aria-hidden="true" />
                <span className="flex-1 min-w-0 flex flex-col gap-2">
                  <span className="text-[14px] leading-[1.4] font-medium text-[#141530] truncate">Cupom de desconto</span>
                  {coupon && (
                    <span className="text-[14px] leading-[1.4] font-medium text-[#3C8622] truncate">
                      {(() => {
                        const pct = myCoupons.find((c) => c.code === coupon.code)?.percent;
                        return pct ? `${coupon.code} (${pct}%)` : `${coupon.code} (-${formatBRL(coupon.discountBRL)})`;
                      })()}
                    </span>
                  )}
                </span>
              </span>
              <span className="w-12 h-12 -my-3 flex items-center justify-center flex-shrink-0">
                <CaretRight size={24} color="#141530" aria-hidden="true" />
              </span>
            </button>
          )}

          {/* Resumo da compra: muda conforme o método escolhido */}
          <div className="rounded-2xl bg-white p-4">
            <h3 className="text-base font-semibold text-[#171F2C] mb-4 mt-0">Resumo da compra</h3>
            <div className="flex flex-col gap-3 text-[14px] text-[#141530]">
              <div className="flex justify-between">
                <span className="font-medium">Roteiro</span>
                <span className="font-semibold">{quote ? formatCents(quote.priceCents) : '…'}</span>
              </div>
              {method === 'pix' && quote && quote.pixFeeCents > 0 && (
                <div className="flex items-center justify-between">
                  <span className="font-medium flex items-center gap-1">
                    Taxas
                    <FeeInfo text="Taxa cobrada pelo processamento do pagamento via Pix." />
                  </span>
                  <span className="font-semibold">{formatCents(quote.pixFeeCents)}</span>
                </div>
              )}
              {method === 'card' && cardFeeCents > 0 && (
                <div className="flex items-center justify-between">
                  <span className="font-medium flex items-center gap-1">
                    Taxas
                    <FeeInfo text="Taxa cobrada pelo processamento do pagamento no cartão de crédito. Em compras parceladas, ela aumenta conforme o número de parcelas." />
                  </span>
                  <span className="font-semibold">{formatCents(cardFeeCents)}</span>
                </div>
              )}
              {quote && quote.discountCents > 0 && (
                <div className="flex justify-between">
                  <span className="font-medium">Desconto ({quote.couponCode})</span>
                  <span className="font-semibold text-[#3C8622]">-{formatCents(quote.discountCents)}</span>
                </div>
              )}
              <div className="h-px bg-[#F2F2F2]" aria-hidden="true" />
              <div className="flex justify-between font-bold">
                <span>Total</span>
                <span>{totalCents !== undefined ? formatCents(totalCents) : '…'}</span>
              </div>
            </div>
          </div>

          <div className="flex items-start gap-3 rounded-xl bg-[#FEFEFE] p-4">
            <Info size={16} color="#141530" className="flex-shrink-0" aria-hidden="true" />
            <p className="flex-1 text-xs font-medium text-[#141530] my-0">
              Pagamentos via PIX e cartão de crédito são processados pela WAI. Compras pela App Store são processadas pela Apple.
            </p>
          </div>

          <p className="text-xs font-medium text-[#646464] my-0">
            Ao confirmar, você concorda com os <span className="text-[#3587F2] underline">Termos de uso.</span>
          </p>
        </div>

        {/* Rodapé fixo: total + botão */}
        <div
          className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full bg-white border-t border-[#B6B6B6] z-30 px-4 pt-4 flex items-center gap-8"
          style={{ paddingBottom: 'max(16px, env(safe-area-inset-bottom))' }}
        >
          <div className="flex flex-col gap-1 shrink-0">
            <span className="text-[14px] font-medium text-[#646464] leading-normal">{method ? 'Total a pagar' : 'Total'}</span>
            <span className="text-[20px] font-bold leading-normal text-[#141530]">{totalCents !== undefined ? formatCents(totalCents) : '…'}</span>
          </div>
          <button
            onClick={handleConfirm}
            disabled={!canConfirm}
            className="flex-1 min-w-0 min-h-[48px] px-6 py-3 rounded-[16px] font-bold text-[16px] leading-tight transition-all active:scale-[0.98] disabled:cursor-not-allowed"
            style={canConfirm ? { background: '#9DCC36', color: '#141530' } : { background: '#B6B6B6', color: '#7F7F7F' }}
          >
            {quoteError
              ? quoteError
              : submitting
                ? 'Processando…'
                : method === 'apple'
                  ? 'Apple em breve'
                  : 'Confirmar pagamento'}
          </button>
        </div>

        {/* Sheet do cupom (Figma "Coupon - Add") */}
        <BottomSheet
          open={couponSheet}
          onClose={closeCouponSheet}
          hideHandle
          showClose={false}
          bodyClassName="px-0 pb-0"
          maxHeight="90dvh"
        >
          <div className="bg-white rounded-t-3xl">
            <div className="flex justify-end px-6 pt-6 pb-3">
              <button type="button" onClick={closeCouponSheet} aria-label="Fechar" className="active:opacity-70">
                <X size={24} color="#141530" aria-hidden="true" />
              </button>
            </div>

            <div className="px-4 pt-4 flex flex-col gap-10">
              <div className="flex flex-col gap-6">
                <div className="flex flex-col gap-2">
                  <h3 className="text-[22px] font-bold text-[#141530] my-0">Adicionar cupom</h3>
                  <p className="text-[14px] font-medium leading-[1.45] text-[#646464] my-0">
                    Digite o código ou escolha um dos seus cupons disponíveis.
                  </p>
                </div>

                <div>
                  <div
                    className="rounded-xl border bg-[#F6F6F6] p-4 flex flex-col gap-1"
                    style={{ borderColor: couponError ? '#D00004' : '#F6F6F6' }}
                  >
                    <div className="flex items-center gap-2">
                      <Ticket size={16} color="#141530" className="flex-shrink-0" aria-hidden="true" />
                      <FieldLabel htmlFor="checkout-coupon">Código do cupom</FieldLabel>
                    </div>
                    <input
                      id="checkout-coupon"
                      value={couponInput}
                      onChange={(e) => { setCouponInput(e.target.value.toUpperCase()); setCouponError(''); }}
                      onKeyDown={(e) => { if (e.key === 'Enter') void applyCoupon(); }}
                      placeholder="Ex.: WAI10"
                      autoCapitalize="characters"
                      autoComplete="off"
                      className="w-full h-4 p-0 text-[14px] font-medium leading-4 text-[#141530] placeholder:text-[#646464] bg-transparent border-0 outline-none uppercase placeholder:normal-case"
                    />
                  </div>
                  {couponError && <p className="text-xs mt-1 mb-0" style={{ color: '#D00004' }}>{couponError}</p>}
                </div>

                {myCoupons.length > 0 && (
                  <div className="flex flex-col gap-3">
                    <p className="text-base font-semibold text-[#141530] my-0">Seus cupons</p>
                    {myCoupons.map((c) => (
                      <button
                        key={c.code}
                        type="button"
                        onClick={() => void applyCoupon(c.code)}
                        disabled={couponLoading}
                        className="w-full rounded-2xl border border-[#EBEBEB] bg-white px-4 py-6 flex items-center gap-4 text-left active:scale-[0.99] transition-transform disabled:opacity-60"
                      >
                        <span className="flex-1 min-w-0 flex items-start gap-[13px]">
                          <Ticket size={16} color="#141530" className="flex-shrink-0" aria-hidden="true" />
                          <span className="flex-1 min-w-0 flex flex-col gap-3">
                            <span className="text-base font-semibold leading-none text-[#1A1C40] truncate">{c.code}</span>
                            <span className="text-[14px] font-medium leading-4 text-[#676767]">
                              {c.percent}% de desconto
                              {c.validUntil ? ` · válido até ${formatCouponDate(c.validUntil)}` : ''}
                            </span>
                          </span>
                        </span>
                        <CaretRight size={24} color="#141530" className="flex-shrink-0" aria-hidden="true" />
                      </button>
                    ))}
                  </div>
                )}

                {coupon && (
                  <button
                    type="button"
                    onClick={() => { setCoupon(null); closeCouponSheet(); }}
                    className="self-start text-[14px] font-medium underline text-[#646464]"
                  >
                    Remover cupom {coupon.code}
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={() => void applyCoupon()}
                disabled={!couponInput.trim() || couponLoading}
                className="w-full min-h-[48px] px-6 py-3 rounded-[16px] font-bold text-[16px] text-[#141530] bg-[#9DCC36] active:scale-[0.98] transition-transform disabled:opacity-50"
              >
                {couponLoading ? 'Verificando…' : 'Aplicar cupom'}
              </button>
            </div>
          </div>
        </BottomSheet>
      </div>

      {processing && <PurchaseProcessingScreen />}
    </>
  );
}

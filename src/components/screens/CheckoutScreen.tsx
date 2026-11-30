import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Check, Percent } from 'lucide-react';
import { Icon } from '@/components/ui/Icon';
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
  fetchSavedCards,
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
      <svg width="22" height="22" viewBox="0 0 24 24" fill="#141530" aria-hidden="true">
        <path d="M12.152 6.896c-.948 0-2.415-1.078-3.96-1.04-2.04.027-3.91 1.183-4.961 3.014-2.117 3.675-.546 9.103 1.519 12.09 1.013 1.454 2.208 3.09 3.792 3.039 1.52-.065 2.09-.987 3.935-.987 1.831 0 2.35.987 3.96.948 1.637-.026 2.676-1.48 3.676-2.948 1.156-1.688 1.636-3.325 1.662-3.415-.039-.013-3.182-1.221-3.22-4.857-.026-3.04 2.48-4.494 2.597-4.559-1.429-2.09-3.623-2.324-4.39-2.376-2-.156-3.675 1.09-4.61 1.09zM15.53 3.83c.843-1.012 1.4-2.427 1.245-3.83-1.207.052-2.662.805-3.532 1.818-.68.727-1.338 2.208-1.143 3.61 1.35.105 2.623-.624 3.43-1.598z" />
      </svg>
    );
  }
  return <Icon name={method === 'pix' ? 'pix' : 'credit_card'} size={22} style={{ color: '#1A1C40' }} />;
}

function Radio({ checked }: { checked: boolean }) {
  return (
    <div
      className="w-[22px] h-[22px] rounded-full flex-shrink-0 transition-all"
      style={{ border: checked ? '6px solid #9DCC36' : '2px solid #D1D5DB' }}
    />
  );
}

function Field({
  label,
  value,
  onChange,
  error,
  ...rest
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  error?: string;
} & Omit<React.InputHTMLAttributes<HTMLInputElement>, 'onChange' | 'value'>) {
  return (
    <div>
      <label className="text-xs text-muted-foreground mb-1 block">{label}</label>
      <input
        {...rest}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full h-11 px-3 rounded-lg border text-[14px] text-foreground bg-transparent outline-none"
        style={{ borderColor: error ? '#EF4444' : '#E5E7EB' }}
      />
      {error && <p className="text-xs mt-1" style={{ color: '#EF4444' }}>{error}</p>}
    </div>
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
        <button type="button" aria-label="Sobre esta taxa" className="inline-flex items-center align-middle ml-1.5 active:opacity-70">
          <Icon name="info" size={16} style={{ color: '#646464' }} />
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

  const applyCoupon = async () => {
    const code = couponInput.trim();
    if (!code) return;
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
      desc: quote && !cardAvailable ? 'Indisponível no momento' : 'Em até 12x',
      disabled: !!quote && !cardAvailable,
    },
    {
      id: 'apple',
      label: 'Pela Apple Store',
      desc: 'Pagamento processado pela Apple',
    },
  ];

  return (
    <>
      <div className={processing ? 'hidden' : 'min-h-[100dvh] bg-[#F2F2F2] flex flex-col'}>
        <header className="sticky top-0 z-20 bg-[#F2F2F2] px-4 pb-3">
          <div className="flex items-center gap-2" style={{ paddingTop: 'calc(max(16px, env(safe-area-inset-top)) + 12px)' }}>
            <BackButton onClick={handleBack} />
            <h1 className="text-base font-semibold text-[#141530] my-0">Pagamento</h1>
          </div>
        </header>

        {/* Primeira carga: mostra tudo junto (roteiro + valores) quando a cotação chegar */}
        {!pageReady && (
          <div className="flex-1 flex items-center justify-center pb-36" role="status" aria-label="Carregando">
            <div className="w-8 h-8 border-[3px] border-[#9DCC36] border-t-transparent rounded-full animate-spin" />
          </div>
        )}

        <div className={pageReady ? 'flex-1 overflow-y-auto px-4 pt-4 pb-44 space-y-4' : 'hidden'}>
          {/* Resumo do roteiro */}
          <div className="flex items-stretch">
            <img src={itinerary.image} alt={itinerary.title} className="w-[121px] min-h-[112px] object-cover flex-shrink-0 rounded-l-lg" />
            <div className="flex-1 min-w-0 p-4 flex flex-col justify-center gap-4 bg-white rounded-r-2xl">
              <div className="flex flex-col gap-2 min-w-0">
                <h3 className="font-semibold text-[14px] text-[#141530] truncate my-0">{itinerary.title}</h3>
                <p className="text-[14px] font-medium text-[#646464] my-0">
                  {itinerary.duration} | {itinerary.cities} {itinerary.cities === 1 ? 'cidade' : 'cidades'}
                </p>
              </div>
              <div className="flex items-center gap-2 min-w-0">
                {itinerary.authorImage && <img src={itinerary.authorImage} alt="" className="w-[22px] h-[22px] rounded-full object-cover" />}
                <span className="text-[14px] font-medium text-[#141530] truncate">{itinerary.author}</span>
              </div>
            </div>
          </div>

          {/* Forma de pagamento */}
          <div className="rounded-2xl bg-white p-4">
            <h3 className="text-base font-semibold text-[#171F2C] mb-4 mt-0">Como você quer pagar?</h3>
            <div className="space-y-3">
              {options.map((opt) => {
                const selected = method === opt.id;
                return (
                  <div
                    key={opt.id}
                    className="rounded-2xl overflow-hidden transition-all"
                    style={{
                      border: selected ? '1px solid #9DCC36' : '1px solid #E7E7EE',
                      background: '#FFFFFF',
                      opacity: opt.disabled ? 0.5 : 1,
                    }}
                  >
                    <button
                      onClick={() => selectMethod(opt.id)}
                      disabled={opt.disabled}
                      className="w-full flex items-center gap-3 p-4 text-left active:scale-[0.99] transition-transform"
                    >
                      <Radio checked={selected} />
                      <MethodIcon method={opt.id} />
                      <div className="flex-1 min-w-0 flex flex-col gap-1">
                        <p className="text-[14px] font-semibold text-[#1A1C40] my-0">{opt.label}</p>
                        <p className="text-xs font-medium text-[#646464] leading-4 my-0">{opt.desc}</p>
                      </div>
                    </button>

                    {opt.id === 'card' && selected && quote && cardAvailable && (
                      <div className="px-4 pb-4 space-y-3">
                        <div>
                          <label className="text-xs text-muted-foreground mb-1 block">Parcelas</label>
                          <div className="relative">
                            <select
                              value={installmentOption?.count ?? 1}
                              onChange={(e) => setInstallments(Number(e.target.value))}
                              className="w-full h-11 px-3 rounded-lg border border-border text-[14px] text-foreground bg-transparent outline-none"
                              style={{ WebkitAppearance: 'none', appearance: 'none' }}
                            >
                              {quote.installments.map((i) => (
                                <option key={i.count} value={i.count}>
                                  {i.count === 1
                                    ? `À vista · ${formatCents(i.totalCents)}`
                                    : `${i.count}x de ${formatCents(i.installmentCents)} · total ${formatCents(i.totalCents)}`}
                                </option>
                              ))}
                            </select>
                            <Icon name="expand_more" size={18} className="absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none text-muted-foreground" />
                          </div>
                          {installmentOption && (
                            <p className="text-xs text-muted-foreground mt-1.5">
                              Você pagará {formatCents(installmentOption.totalCents)} no total
                              {installmentOption.feeCents > 0 ? ` (inclui ${formatCents(installmentOption.feeCents)} de taxa)` : ''}.
                            </p>
                          )}
                        </div>

                        {/* Cartões salvos (se houver): o último item abre os campos de um cartão novo */}
                        {hasSavedCards && (
                          <div>
                            <label className="text-xs text-muted-foreground mb-1 block">Cartão</label>
                            <div className="relative">
                              <select
                                value={cardChoice ?? ''}
                                onChange={(e) => chooseCard(e.target.value)}
                                className="w-full h-11 px-3 rounded-lg border border-border text-[14px] text-foreground bg-transparent outline-none"
                                style={{ WebkitAppearance: 'none', appearance: 'none' }}
                              >
                                {savedCards!.map((c) => (
                                  <option key={c.id} value={c.id}>
                                    {formatBrand(c.brand)} •••• {c.lastFour}
                                  </option>
                                ))}
                                <option value={NEW_CARD}>+ Adicionar novo cartão</option>
                              </select>
                              <Icon name="expand_more" size={18} className="absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none text-muted-foreground" />
                            </div>

                            {savedChoice && !confirmRemove && (
                              <button
                                type="button"
                                onClick={() => setConfirmRemove(true)}
                                className="mt-2 text-xs font-medium underline text-[#646464]"
                              >
                                Remover este cartão
                              </button>
                            )}
                            {savedChoice && confirmRemove && (
                              <div className="mt-2 flex items-center gap-3 text-xs">
                                <span className="text-[#141530]">
                                  Remover {formatBrand(savedChoice.brand)} •••• {savedChoice.lastFour}?
                                </span>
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
                          </div>
                        )}

                        {/* Cartão novo: campos na própria tela */}
                        {isNewCard && (
                          <>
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
                            <div className="grid grid-cols-2 gap-3">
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

                            <div>
                              <label className="text-xs text-muted-foreground mb-1 block">Cartão</label>
                              {/* Recriado quando o total muda (o valor é fixado na criação). */}
                              <AbacateCardForm
                                ref={cardRef}
                                amountCents={installmentOption?.totalCents ?? quote.pixTotalCents}
                                onReadyChange={setCardReady}
                              />
                            </div>

                            <button
                              type="button"
                              onClick={() => setSaveCard((v) => !v)}
                              className="flex items-center gap-3 text-left active:opacity-80"
                              role="checkbox"
                              aria-checked={saveCard}
                            >
                              <span
                                className="w-5 h-5 rounded-[6px] flex items-center justify-center flex-shrink-0 transition-colors"
                                style={{ background: saveCard ? '#9DCC36' : '#FFFFFF', border: saveCard ? '1.5px solid #9DCC36' : '1.5px solid #B6B6B6' }}
                              >
                                {saveCard && <Check size={14} color="#141530" strokeWidth={3} />}
                              </span>
                              <span className="text-[14px] font-medium text-[#141530]">Salvar cartão para compras futuras</span>
                            </button>
                          </>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Cupom: abaixo do método; só para Pix e cartão de crédito */}
          {couponAllowed && (
            <button
              onClick={() => setCouponSheet(true)}
              className="w-full flex items-center gap-2 rounded-2xl bg-white p-4 text-left active:scale-[0.99] transition-transform"
            >
              <Percent size={16} color="#141530" />
              <span className="text-[14px] font-medium text-[#141530] flex-1">
                {coupon ? `Cupom ${coupon.code}` : 'Cupom de desconto'}
              </span>
              <span className="text-[14px] font-bold" style={{ color: coupon ? '#2E7D32' : '#141530' }}>
                {coupon ? `- ${formatBRL(coupon.discountBRL)}` : 'Adicionar'}
              </span>
              <Icon name="chevron_right" size={16} style={{ color: '#1A1C40' }} />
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
              {quote && quote.discountCents > 0 && (
                <div className="flex justify-between">
                  <span className="font-medium">Desconto ({quote.couponCode})</span>
                  <span className="font-semibold" style={{ color: '#2E7D32' }}>- {formatCents(quote.discountCents)}</span>
                </div>
              )}
              {method === 'pix' && quote && quote.pixFeeCents > 0 && (
                <div className="flex justify-between">
                  <span className="font-medium">
                    Taxas
                    <FeeInfo text="Taxa cobrada pelo processamento do pagamento via Pix." />
                  </span>
                  <span className="font-semibold">{formatCents(quote.pixFeeCents)}</span>
                </div>
              )}
              {method === 'card' && cardFeeCents > 0 && (
                <div className="flex justify-between">
                  <span className="font-medium">
                    Taxas
                    <FeeInfo text="Taxa cobrada pelo processamento do pagamento no cartão de crédito. Em compras parceladas, ela aumenta conforme o número de parcelas." />
                  </span>
                  <span className="font-semibold">{formatCents(cardFeeCents)}</span>
                </div>
              )}
              <div className="border-t border-[#E7E7EE]" />
              <div className="flex justify-between font-bold">
                <span>Total</span>
                <span>{totalCents !== undefined ? formatCents(totalCents) : '…'}</span>
              </div>
            </div>
          </div>

          <div className="flex items-start gap-3 rounded-xl bg-[#FEFEFE] p-4">
            <Icon name="info" size={16} style={{ color: '#141530' }} />
            <p className="flex-1 text-xs font-medium text-[#141530] my-0">
              PIX e cartão não são métodos oficiais da Apple. A cobrança é feita pela WAI.
            </p>
          </div>

          <p className="text-[14px] text-[#646464] my-0">
            Ao confirmar, você concorda com os <span className="text-[#3587F2] underline">Termos de uso</span>.
          </p>
        </div>

        {/* Rodapé fixo: total + botão */}
        <div
          className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full bg-white border-t border-[#B6B6B6] z-30 px-5 pt-4 flex items-center gap-5"
          style={{ paddingBottom: 'max(16px, env(safe-area-inset-bottom))' }}
        >
          <div className="flex flex-col shrink-0">
            <span className="text-[14px] text-[#646464] leading-tight">{method ? 'Total a pagar' : 'Total'}</span>
            <span className="text-[22px] font-bold leading-tight text-[#141530]">{totalCents !== undefined ? formatCents(totalCents) : '…'}</span>
          </div>
          <button
            onClick={handleConfirm}
            disabled={!canConfirm}
            className="flex-1 min-w-0 h-12 px-3 rounded-[16px] font-bold text-[16px] leading-tight transition-all active:scale-[0.98] disabled:cursor-not-allowed"
            style={canConfirm ? { background: '#9DCC36', color: '#141530' } : { background: '#B6B6B6', color: '#7F7F7F' }}
          >
            {quoteError
              ? quoteError
              : submitting
                ? 'Processando…'
                : method === 'apple'
                  ? 'Apple em breve'
                  : 'Comprar'}
          </button>
        </div>

        {/* Sheet do cupom */}
        <BottomSheet
          open={couponSheet}
          onClose={() => { setCouponSheet(false); setCouponError(''); }}
          title="Cupom de desconto"
          footer={
            <button
              onClick={applyCoupon}
              disabled={!couponInput.trim() || couponLoading}
              className="w-full h-12 rounded-2xl font-bold text-sm disabled:opacity-50"
              style={{ background: '#9DCC36', color: '#141530' }}
            >
              {couponLoading ? 'Verificando…' : 'Aplicar cupom'}
            </button>
          }
        >
          <input
            value={couponInput}
            onChange={(e) => { setCouponInput(e.target.value.toUpperCase()); setCouponError(''); }}
            placeholder="Digite o código"
            className="w-full h-12 px-4 rounded-xl border-2 text-[15px] outline-none uppercase bg-transparent"
            style={{ borderColor: couponError ? '#EF4444' : '#E5E7EB' }}
          />
          {couponError && <p className="text-xs mt-1.5" style={{ color: '#EF4444' }}>{couponError}</p>}
          <p className="text-xs text-muted-foreground mt-2">Cupom válido para Pix e cartão.</p>
          {coupon && (
            <button
              onClick={() => { setCoupon(null); setCouponSheet(false); }}
              className="mt-4 text-sm font-medium underline"
              style={{ color: '#1A1C40' }}
            >
              Remover cupom {coupon.code}
            </button>
          )}
        </BottomSheet>
      </div>

      {processing && <PurchaseProcessingScreen />}
    </>
  );
}

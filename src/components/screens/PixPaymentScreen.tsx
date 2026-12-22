import { useState, useEffect, useCallback, useRef } from 'react';
import { Clock } from '@phosphor-icons/react/dist/csr/Clock';
import { Copy } from '@phosphor-icons/react/dist/csr/Copy';
import { Check } from '@phosphor-icons/react/dist/csr/Check';
import pixLogo from '@/assets/payment/pix-logo-color.svg';
import { BackButton } from '@/components/ui/BackButton';
import {
  formatCents,
  startPixCharge,
  waitForPayment,
  type PaymentReceipt,
  type PixCharge,
} from '@/lib/payment';
import { toast } from 'sonner';

interface PixPaymentScreenProps {
  itineraryId: string;
  couponCode: string | null;
  onBack: () => void;
  onExpired: () => void;
  /** A cobrança não pôde ser gerada ou o pedido falhou. */
  onError: (error: unknown) => void;
  onPaid: (receipt: PaymentReceipt) => void;
}

/** mm:ss do tempo restante. */
function formatRemaining(ms: number) {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const mm = String(Math.floor(total / 60)).padStart(2, '0');
  const ss = String(total % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}

/** "Aguardando pagamento" do Pix (Figma "Pix - Awaiting payment"): copia e cola, confirmação via webhook. */
export function PixPaymentScreen({ itineraryId, couponCode, onBack, onExpired, onError, onPaid }: PixPaymentScreenProps) {
  const [charge, setCharge] = useState<PixCharge | null>(null);
  const [copied, setCopied] = useState(false);
  // Momento em que o código chegou: base da barra de tempo (o servidor só manda o limite).
  const [startedAt, setStartedAt] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  // Uma única cobrança por abertura da tela (o StrictMode monta o efeito duas vezes em dev).
  const chargeRequest = useRef<Promise<PixCharge> | null>(null);

  useEffect(() => {
    let cancelled = false;
    const controller = new AbortController();
    chargeRequest.current ??= startPixCharge({ itineraryId, couponCode });

    chargeRequest.current
      .then(async (c) => {
        if (cancelled) return;
        setCharge(c);
        setStartedAt(Date.now());
        const receipt = await waitForPayment(c.saleId, controller.signal);
        if (!cancelled) onPaid(receipt);
      })
      .catch((e: unknown) => {
        if (cancelled || (e as { name?: string })?.name === 'AbortError') return;
        onError(e);
      });

    return () => {
      cancelled = true;
      controller.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [itineraryId, couponCode]);

  // Expiração da cobrança.
  useEffect(() => {
    if (!charge) return;
    const ms = new Date(charge.expiresAt).getTime() - Date.now();
    const t = setTimeout(onExpired, Math.max(0, ms));
    return () => clearTimeout(t);
  }, [charge, onExpired]);

  // Relógio da contagem regressiva.
  useEffect(() => {
    if (!charge) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [charge]);

  const handleCopy = useCallback(() => {
    if (!charge) return;
    navigator.clipboard.writeText(charge.code).then(() => {
      setCopied(true);
      toast.success('Código Pix copiado');
      setTimeout(() => setCopied(false), 2500);
    });
  }, [charge]);

  // Loading em tela cheia até o código chegar: a tela abre já com tudo preenchido.
  if (!charge) {
    return (
      <div className="min-h-[100dvh] bg-[#F2F2F2] flex items-center justify-center" role="status" aria-label="Gerando código Pix">
        <div className="w-8 h-8 border-[3px] border-[#9DCC36] border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  const expiresAt = new Date(charge.expiresAt).getTime();
  const remainingMs = Math.max(0, expiresAt - now);
  const totalMs = Math.max(1, expiresAt - startedAt);
  const progress = Math.min(1, remainingMs / totalMs);

  return (
    <div className="min-h-[100dvh] bg-[#F2F2F2] flex flex-col">
      <header className="sticky top-0 z-20 bg-[#F2F2F2] px-4 pb-3">
        <div className="flex items-center gap-2" style={{ paddingTop: 'calc(max(16px, env(safe-area-inset-top)) + 12px)' }}>
          <BackButton onClick={onBack} />
          <h1 className="text-base font-semibold text-[#141530] my-0">Pagamento via PIX</h1>
        </div>
      </header>

      <div className="flex-1 overflow-y-auto px-4 pt-4 pb-36 flex flex-col gap-6">
        <div className="flex flex-col gap-4">
          <Clock size={40} color="#141530" aria-hidden="true" />
          <div className="flex flex-col gap-2">
            <h2 className="text-[24px] font-semibold text-black my-0">Aguardando pagamento</h2>
            <p className="text-[14px] font-medium text-[#646464] my-0">Copie o código e pague no app do seu banco.</p>
          </div>
        </div>

        <div className="flex flex-col gap-4">
          {/* Tempo para pagar */}
          <div className="rounded-2xl bg-white p-4 flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <span className="text-[14px] font-medium text-[#646464]">O código expira em</span>
              <span className="text-[14px] font-bold text-[#141530] tabular-nums">{formatRemaining(remainingMs)}</span>
            </div>
            <div
              className="h-2 rounded-lg bg-[#F2F2F2] overflow-hidden"
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(progress * 100)}
            >
              <div className="h-full rounded-lg bg-[#9DCC36] transition-[width] duration-1000 ease-linear" style={{ width: `${progress * 100}%` }} />
            </div>
            <p className="text-xs text-[#646464] my-0">Depois desse tempo, gere um novo código para pagar.</p>
          </div>

          {/* Valor */}
          <div className="rounded-2xl bg-white p-4 flex flex-col gap-2">
            <span className="text-[14px] font-medium leading-[1.4] text-[#646464]">Valor</span>
            <span className="text-base font-semibold leading-[1.4] text-[#141530]">{formatCents(charge.totalCents)}</span>
          </div>

          {/* Copia e cola */}
          <button
            type="button"
            onClick={handleCopy}
            aria-label="Copiar código Pix"
            className="w-full rounded-2xl bg-white px-4 py-6 flex items-center gap-4 text-left active:scale-[0.99] transition-transform"
          >
            <img src={pixLogo} alt="" aria-hidden="true" width={23} height={23} className="flex-shrink-0" />
            <span className="flex-1 min-w-0 text-[14px] font-medium leading-[1.4] text-[#141530] truncate">{charge.code}</span>
            {copied ? (
              <Check size={24} color="#9DCC36" className="flex-shrink-0" aria-hidden="true" />
            ) : (
              <Copy size={24} color="#9DCC36" className="flex-shrink-0" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      {/* Rodapé fixo */}
      <div
        className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full bg-white border-t border-[#B6B6B6] z-30 px-4 pt-4"
        style={{ paddingBottom: 'max(16px, env(safe-area-inset-bottom))' }}
      >
        <button
          type="button"
          onClick={handleCopy}
          className="w-full min-h-[48px] px-6 py-3 rounded-[16px] font-bold text-[16px] leading-tight text-[#141530] bg-[#9DCC36] active:scale-[0.98] transition-transform"
        >
          {copied ? 'Código copiado!' : 'Copiar código PIX'}
        </button>
      </div>
    </div>
  );
}

import { useState, useEffect, useCallback, useRef } from 'react';
import { Smartphone, CheckCircle2, Clock } from 'lucide-react';
import { Icon } from '@/components/ui/Icon';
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
  onPaid: (receipt: PaymentReceipt) => void;
}

const STEPS = [
  { icon: Smartphone, title: 'Acesse seu banco', desc: 'Abra o app do seu banco e escolha a opção Pix Copia e Cola.' },
  { icon: CheckCircle2, title: 'Confirme o pagamento', desc: 'Cole o código, confira os dados e confirme a transação.' },
  { icon: Clock, title: 'Aguarde a confirmação', desc: 'Após a confirmação do pagamento, sua compra será confirmada.' },
];

function formatDeadline(iso: string) {
  const d = new Date(iso);
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const mi = String(d.getMinutes()).padStart(2, '0');
  return `${dd}/${mm} às ${hh}:${mi}`;
}

/** "Aguardando pagamento" do Pix: QR Code + copia e cola, confirmação via webhook. */
export function PixPaymentScreen({ itineraryId, couponCode, onBack, onExpired, onPaid }: PixPaymentScreenProps) {
  const [charge, setCharge] = useState<PixCharge | null>(null);
  const [copied, setCopied] = useState(false);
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
        const receipt = await waitForPayment(c.saleId, controller.signal);
        if (!cancelled) onPaid(receipt);
      })
      .catch((e: unknown) => {
        if (cancelled || (e as { name?: string })?.name === 'AbortError') return;
        toast.error(e instanceof Error ? e.message : 'Não foi possível gerar o Pix.');
        onBack();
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

  const handleCopy = useCallback(() => {
    if (!charge) return;
    navigator.clipboard.writeText(charge.code).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    });
  }, [charge]);

  return (
    <div className="min-h-[100dvh] bg-[#F2F2F2] flex flex-col">
      <header className="px-4 pb-1">
        <div style={{ paddingTop: 'calc(max(16px, env(safe-area-inset-top)) + 12px)' }}>
          <BackButton onClick={onBack} />
        </div>
      </header>

      <div className="flex-1 overflow-y-auto px-4 pt-3 pb-10">
        <Icon name="schedule" size={36} style={{ color: '#1A1C40' }} />
        <h2 className="text-[22px] font-bold text-foreground mt-4 mb-1">Aguardando pagamento</h2>
        <p className="text-sm text-muted-foreground mb-5">Pague via Pix para confirmar sua compra.</p>

        <div className="grid grid-cols-2 gap-3 mb-3">
          <div className="rounded-2xl bg-white p-4">
            <p className="text-xs text-muted-foreground mb-1">Valor</p>
            <p className="text-[15px] font-medium text-foreground">{charge ? formatCents(charge.totalCents) : '—'}</p>
          </div>
          <div className="rounded-2xl bg-white p-4">
            <p className="text-xs text-muted-foreground mb-1">Pague até</p>
            <p className="text-[15px] font-medium text-foreground">{charge ? formatDeadline(charge.expiresAt) : '—'}</p>
          </div>
        </div>

        {charge?.qrImage && (
          <div className="rounded-2xl bg-white p-4 mb-3 flex justify-center">
            <img src={charge.qrImage} alt="QR Code do Pix" className="w-48 h-48" />
          </div>
        )}

        <button
          onClick={handleCopy}
          disabled={!charge}
          className="w-full rounded-2xl bg-white p-4 flex items-center gap-3 mb-3 active:scale-[0.99] transition-transform text-left"
        >
          <Icon name="pix" size={22} style={{ color: '#32BCAD' }} />
          <span className="text-sm text-foreground truncate flex-1">{charge ? charge.code : 'Gerando código…'}</span>
          <Icon name={copied ? 'check' : 'content_copy'} size={18} style={{ color: '#9DCC36' }} />
        </button>

        <button
          onClick={handleCopy}
          disabled={!charge}
          className="w-full h-12 rounded-2xl text-sm font-semibold border-2 active:scale-[0.98] transition-transform mb-5 disabled:opacity-50"
          style={{ borderColor: '#1A1C40', color: '#1A1C40' }}
        >
          {copied ? 'Código copiado!' : 'Copiar código PIX'}
        </button>

        <div className="rounded-2xl bg-white p-4">
          <h3 className="text-base font-semibold text-foreground mb-3">Como pagar com Pix</h3>
          {STEPS.map(({ icon: StepIcon, title, desc }, i) => (
            <div key={title} className={i < STEPS.length - 1 ? 'pb-3 mb-3 border-b border-border' : ''}>
              <div className="flex items-start gap-3">
                <StepIcon size={20} color="#3B82F6" className="mt-0.5 flex-shrink-0" />
                <div>
                  <p className="text-[14px] font-medium text-foreground">{title}</p>
                  <p className="text-xs text-muted-foreground mt-0.5">{desc}</p>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

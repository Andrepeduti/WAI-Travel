import { Check } from 'lucide-react';
import { toast } from 'sonner';
import { Icon } from '@/components/ui/Icon';
import { useBackHandler } from '@/lib/backStack';
import { formatBRL, type PaymentReceipt } from '@/lib/payment';

interface PurchaseSuccessScreenProps {
  itinerary: { title: string; image: string; author: string; authorImage?: string; price: number };
  receipt: PaymentReceipt;
  onViewItinerary: () => void;
  onClose: () => void;
}

/** "27 de nov 2026" */
function formatDate(iso: string) {
  const d = new Date(iso);
  const month = d.toLocaleDateString('pt-BR', { month: 'short' }).replace('.', '');
  return `${String(d.getDate()).padStart(2, '0')} de ${month} ${d.getFullYear()}`;
}

function BrandLogo({ brand }: { brand: string | null }) {
  const b = (brand ?? '').toUpperCase();
  if (b === 'MASTERCARD') {
    return (
      <span className="flex" aria-label="Mastercard">
        <span className="w-[14px] h-[14px] rounded-full bg-[#EB001B]" />
        <span className="w-[14px] h-[14px] rounded-full bg-[#F79E1B] -ml-[5px] opacity-95" />
      </span>
    );
  }
  if (b === 'VISA') {
    return (
      <span className="text-[13px] font-extrabold italic tracking-tight text-[#1A1F71]" aria-label="Visa">
        VISA
      </span>
    );
  }
  return <Icon name="credit_card" size={18} style={{ color: '#141530' }} />;
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4 text-[14px]">
      <span className="text-[#141530] whitespace-nowrap">{label}</span>
      <span className="text-[#646464] font-medium text-right min-w-0">{children}</span>
    </div>
  );
}

const Separator = () => <div className="h-px w-full bg-[#E7E7EE]" />;

/** "Tudo certo com sua compra!" (Figma "Compra confirmada"). */
export function PurchaseSuccessScreen({ itinerary, receipt, onViewItinerary, onClose }: PurchaseSuccessScreenProps) {
  // Fechar (X / gesto de voltar) leva para fora do checkout.
  useBackHandler(onClose, true);

  const isCard = receipt.method === 'card';
  const hasDiscount = receipt.discountBRL > 0;
  const hasFee = receipt.feeBRL > 0;

  const copyId = async () => {
    try {
      await navigator.clipboard.writeText(receipt.transactionId);
      toast.success('ID copiado');
    } catch {
      toast.error('Não foi possível copiar');
    }
  };

  return (
    <div className="min-h-[100dvh] bg-[#F2F2F2] flex flex-col">
      <header className="px-4">
        <div className="flex justify-end" style={{ paddingTop: 'calc(max(16px, env(safe-area-inset-top)) + 12px)' }}>
          <button onClick={onClose} aria-label="Fechar" className="w-10 h-10 flex items-center justify-center active:scale-95">
            <Icon name="close" size={24} style={{ color: '#141530' }} />
          </button>
        </div>
      </header>

      <div className="flex-1 overflow-y-auto px-4 pt-4 pb-40 flex flex-col gap-6">
        <div className="flex flex-col gap-4">
          <div className="w-16 h-16 rounded-full flex items-center justify-center" style={{ background: '#3C8622' }}>
            <Check size={34} color="#fff" strokeWidth={3} />
          </div>
          <div className="flex flex-col gap-2">
            <h1 className="text-[24px] font-bold text-[#141530] leading-tight my-0">Tudo certo com sua compra!</h1>
            <p className="text-[16px] font-medium text-[#646464] my-0">Seu roteiro já está disponível.</p>
          </div>
        </div>

        <div className="flex flex-col gap-4">
          {/* Roteiro */}
          <div className="rounded-2xl bg-white p-4 flex items-center gap-4">
            <img src={itinerary.image} alt={itinerary.title} className="w-[88px] h-[88px] rounded-xl object-cover flex-shrink-0" />
            <div className="flex-1 min-w-0 flex flex-col gap-3">
              <p className="text-[16px] font-semibold text-[#141530] my-0 line-clamp-2">{itinerary.title}</p>
              <div className="flex items-center gap-2 min-w-0">
                {itinerary.authorImage && (
                  <img src={itinerary.authorImage} alt="" className="w-[22px] h-[22px] rounded-full object-cover flex-shrink-0" />
                )}
                <span className="text-[14px] text-[#141530] truncate">{itinerary.author}</span>
              </div>
            </div>
          </div>

          {/* Resumo da compra */}
          <div className="rounded-2xl bg-white p-4 flex flex-col gap-6">
            <h2 className="text-[16px] font-semibold text-[#141530] my-0">Resumo da compra</h2>
            <div className="flex flex-col gap-4">
              <Row label="Valor do roteiro">{formatBRL(itinerary.price)}</Row>
              {hasDiscount && (
                <>
                  <Separator />
                  <Row label={`Desconto${receipt.couponCode ? ` (${receipt.couponCode})` : ''}`}>
                    <span style={{ color: '#516D12' }}>-{formatBRL(receipt.discountBRL)}</span>
                  </Row>
                </>
              )}
              <Separator />
              <Row label="Taxas">
                {formatBRL(receipt.feeBRL)}
              </Row>
              <Separator />
              <Row label="Total pago">
                <span className="font-bold text-[#141530]">{formatBRL(receipt.amountBRL)}</span>
              </Row>
            </div>
          </div>

          {/* Detalhes do pagamento */}
          <div className="rounded-2xl bg-white p-4 flex flex-col gap-6">
            <h2 className="text-[16px] font-semibold text-[#141530] my-0">Detalhes do pagamento</h2>
            <div className="flex flex-col gap-4">
              <Row label="Forma de pagamento">
                {isCard ? (
                  <span className="inline-flex items-center gap-2">
                    Crédito
                    <BrandLogo brand={receipt.cardBrand} />
                    {receipt.cardLastFour && <span>(••••{receipt.cardLastFour})</span>}
                  </span>
                ) : (
                  'Pix'
                )}
              </Row>
              {isCard && (
                <>
                  <Separator />
                  <Row label="Parcelas">
                    {receipt.installments}x{!hasFee ? ' sem juros' : ''}
                  </Row>
                </>
              )}
              <Separator />
              <Row label="Data da compra">{formatDate(receipt.paidAt)}</Row>
              <Separator />
              <Row label="ID da transação">
                <span className="inline-flex items-center gap-2 min-w-0">
                  <span className="truncate">{receipt.transactionId}</span>
                  <button type="button" onClick={copyId} aria-label="Copiar ID" className="flex-shrink-0 active:opacity-70">
                    <Icon name="content_copy" size={16} style={{ color: '#9DCC36' }} />
                  </button>
                </span>
              </Row>
            </div>
          </div>
        </div>
      </div>

      <div
        className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full bg-[#F2F2F2] border-t border-[#B6B6B6] z-30 px-4 pt-4"
        style={{ paddingBottom: 'max(16px, env(safe-area-inset-bottom))' }}
      >
        <button
          onClick={onViewItinerary}
          className="w-full h-12 rounded-2xl font-bold text-base active:scale-[0.98] transition-transform"
          style={{ background: '#9DCC36', color: '#141530' }}
        >
          Acessar roteiro
        </button>
      </div>
    </div>
  );
}

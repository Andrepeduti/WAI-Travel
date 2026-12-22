import { useRef } from 'react';
import { X } from '@phosphor-icons/react/dist/csr/X';
import { cn } from '@/lib/utils';
import { useBackHandler } from '@/lib/backStack';
import instability from '@/assets/errors/instability.svg';
import itineraryUnavailable from '@/assets/errors/itinerary-unavailable.svg';
import loadFailed from '@/assets/errors/load-failed.svg';
// Embutida no bundle: é a única que precisa aparecer sem internet.
import noConnection from '@/assets/errors/no-connection.webp?inline';
import notFound from '@/assets/errors/not-found.svg';
import paymentDeclined from '@/assets/errors/payment-declined.svg';
import purchaseFailed from '@/assets/errors/purchase-failed.svg';

export type ErrorVariant =
  | 'instability'
  | 'no-connection'
  | 'load-failed'
  | 'load-failed-final'
  | 'generic'
  | 'not-found'
  | 'payment-declined'
  | 'purchase-failed'
  | 'itinerary-unavailable';

interface VariantContent {
  image: string;
  /** Tamanho da ilustração e margens dela na caixa do Figma (px). */
  imageClass: string;
  title: string;
  description: string;
  action: string;
}

const RETRY = 'Tentar novamente';
const GO_HOME = 'Ir para tela inicial';

const INSTABILITY_IMAGE = { image: instability, imageClass: 'ml-[4.5px] my-px w-[90.42px] h-[118px]' };
const LOAD_FAILED_IMAGE = { image: loadFailed, imageClass: 'ml-[5px] my-px w-[87.42px] h-[118px]' };

/** Textos e ilustrações do Figma (seção "Error - ..."). */
const CONTENT: Record<ErrorVariant, VariantContent> = {
  instability: {
    ...INSTABILITY_IMAGE,
    title: 'Desculpe, estamos passando por instabilidade',
    description: 'Por favor, tente novamente em alguns minutos',
    action: RETRY,
  },
  'no-connection': {
    image: noConnection,
    imageClass: 'w-[111px] h-[133px]',
    title: 'Parece que perdemos a conexão',
    description: 'Confira se está tudo certo com sua internet e tente novamente',
    action: RETRY,
  },
  'load-failed': {
    ...LOAD_FAILED_IMAGE,
    title: 'Tivemos um problema para carregar as informações',
    description: 'Você pode tentar novamente',
    action: RETRY,
  },
  'load-failed-final': {
    ...LOAD_FAILED_IMAGE,
    title: 'Desculpe, não conseguimos carregar as informações',
    description: 'Estamos verificando o que aconteceu. Por favor, volte mais tarde',
    action: GO_HOME,
  },
  generic: {
    ...INSTABILITY_IMAGE,
    title: 'Ops! Algo deu errado',
    description: 'Tivemos um problema inesperado. Tente novamente em alguns instantes.',
    action: RETRY,
  },
  'not-found': {
    image: notFound,
    imageClass: 'w-[80px] h-[120px]',
    title: 'Parece que você se perdeu',
    description: 'A página que você procura não existe ou não está mais disponível.',
    action: GO_HOME,
  },
  'payment-declined': {
    image: paymentDeclined,
    imageClass: 'w-[95px] h-[80px]',
    title: 'Pagamento não aprovado',
    description: 'Verifique com seu banco ou tente outra forma de pagamento.',
    action: RETRY,
  },
  'purchase-failed': {
    image: purchaseFailed,
    imageClass: 'w-[93px] h-[80px]',
    title: 'Não foi possível concluir sua compra',
    description: 'Nenhuma cobrança foi concluída. Tente novamente.',
    action: RETRY,
  },
  'itinerary-unavailable': {
    image: itineraryUnavailable,
    imageClass: 'w-[66px] h-[80px]',
    title: 'Este roteiro não está disponível',
    description: 'O roteiro pode ter sido removido ou não estar mais à venda.',
    action: GO_HOME,
  },
};

interface ErrorScreenProps {
  variant: ErrorVariant;
  /** Botão principal: tentar de novo ou ir para a tela inicial, conforme o texto da variante. */
  onAction: () => void;
  /** "X" e gesto de voltar. Sem ele, o X não aparece (não há para onde voltar). */
  onClose?: () => void;
  /** Tentativa em andamento: trava o botão. */
  busy?: boolean;
}

/** Tela de erro em tela cheia. Não usa rotas nem contextos: também serve ao ErrorBoundary. */
export function ErrorScreen({ variant, onAction, onClose, busy = false }: ErrorScreenProps) {
  const ref = useRef<HTMLDivElement>(null);
  useBackHandler(() => onClose?.(), !!onClose, () => ref.current);
  const { image, imageClass, title, description, action } = CONTENT[variant];

  return (
    <div
      ref={ref}
      data-error-screen={variant}
      // Um sheet aberto por baixo desliga os toques do body e se fecharia com um toque "fora" dele.
      onPointerDown={(e) => e.stopPropagation()}
      className="pointer-events-auto fixed inset-0 z-[3000] flex flex-col bg-white"
    >
      <div className="px-4 pb-6" style={{ paddingTop: 'calc(max(16px, env(safe-area-inset-top)) + 24px)' }}>
        <div className="flex h-[38px] items-center justify-end">
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar"
              className="-mr-2 flex h-10 w-10 items-center justify-center active:opacity-70"
            >
              <X size={24} color="#141530" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      <div className="flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto px-4 pb-6">
        <img src={image} alt="" aria-hidden="true" className={cn('max-w-none shrink-0 self-start', imageClass)} />
        <div role="alert" className="flex flex-col gap-2">
          <h1 className="my-0 text-[24px] font-semibold leading-[1.2] text-[#141530]">{title}</h1>
          <p className="my-0 text-[16px] font-medium leading-[1.2] text-[#7F7F7F]">{description}</p>
        </div>
      </div>

      <div className="ml-4 border-t border-[#E7E7EE]" />
      <div className="px-4 pt-6" style={{ paddingBottom: 'max(24px, env(safe-area-inset-bottom))' }}>
        <button
          type="button"
          onClick={onAction}
          disabled={busy}
          aria-busy={busy}
          className="min-h-[48px] w-full rounded-[16px] bg-[#9DCC36] px-6 py-3 text-[16px] font-bold leading-[1.2] text-[#141530] transition-transform active:scale-[0.98] disabled:opacity-60"
        >
          {action}
        </button>
      </div>
    </div>
  );
}

import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { PaymentError, type CardCustomer } from '@/lib/payment';

/**
 * Formulário de cartão do abacatepay.js (campos em iframes da AbacatePay: o número do
 * cartão nunca passa pelo nosso app nem pelos nossos servidores).
 *
 * O `amount` é fixado na criação do checkout e precisa ser igual ao total cobrado, então o
 * formulário é recriado quando o valor muda (ex.: troca do número de parcelas).
 */

const SCRIPT_SRC = 'https://abacatepay.com/abacatepay.js';
const PUBLIC_KEY = import.meta.env.VITE_ABACATEPAY_PUBLIC_KEY as string | undefined;

/* eslint-disable @typescript-eslint/no-explicit-any */
type AbacatePayCheckout = {
  mount: (target: HTMLElement) => Promise<void>;
  tokenize: (customer: { name: string; email: string; taxId: string; cellphone?: string }) => Promise<{ token: string }>;
  destroy: () => void;
  /** `true` quando o cartão está completo e válido. */
  readonly canTokenize?: boolean;
};

/**
 * Visual dos inputs do app (Field do checkout): caixa #F6F6F6, cantos 12px, padding 16px,
 * rótulo 12px cinza com asterisco vermelho dentro da caixa e valor 14px #141530 em Urbanist.
 */
const FONT_URL = 'https://fonts.googleapis.com/css2?family=Urbanist:wght@400;500;600;700&display=swap';
const FONT_FAMILY = 'Urbanist, system-ui, sans-serif';
const COLORS = { box: '#F6F6F6', label: '#7F7F7F', text: '#141530', placeholder: '#646464', error: '#D00004' };

/**
 * Produção: os campos ficam no iframe do provedor (Evervault, via Rinne) e só aceitam estilo
 * pelo tema. `styles` estende o preset "clean" com o visual dos inputs do app.
 */
const CARD_THEME = {
  fonts: [FONT_URL],
  styles: {
    body: { fontFamily: FONT_FAMILY, color: COLORS.text },
    fieldset: { gap: '16px' },
    '.field': {
      background: COLORS.box,
      border: `1px solid ${COLORS.box}`,
      borderRadius: '12px',
      padding: '16px',
      gap: '4px',
      boxShadow: 'none',
    },
    '.field:focus-within': { borderColor: COLORS.box, boxShadow: 'none' },
    '.field[ev-valid="false"]': { borderColor: COLORS.error },
    '.field label': {
      fontFamily: FONT_FAMILY,
      fontSize: '12px',
      fontWeight: '500',
      lineHeight: '16px',
      color: COLORS.label,
      margin: '0',
    },
    '.field label::after': { content: '"*"', color: COLORS.error },
    '.field input': {
      fontFamily: FONT_FAMILY,
      fontSize: '14px',
      fontWeight: '500',
      lineHeight: '16px',
      height: '16px',
      color: COLORS.text,
      background: 'transparent',
      border: 'none',
      borderRadius: '0',
      padding: '0',
      boxShadow: 'none',
      outline: 'none',
    },
    '.field input:focus': { border: 'none', boxShadow: 'none', outline: 'none' },
    '.field input::placeholder': { color: COLORS.placeholder },
    '.field .error': { fontSize: '12px', color: COLORS.error },
  },
};

/**
 * Modo teste (devMock): o abacatepay.js desenha inputs comuns no nosso DOM, com estilo inline.
 * Estas regras (escopadas ao host) sobrescrevem esse estilo com o mesmo visual. Em produção o
 * host só contém o iframe, então nada aqui o afeta.
 */
const DEV_MOCK_CSS = `
.abacate-card-host div:has(> label) { gap: 16px !important; font-family: inherit !important; color: ${COLORS.text} !important; }
.abacate-card-host label {
  display: grid !important; grid-template-columns: auto 1fr; row-gap: 4px; min-width: 0;
  background: ${COLORS.box}; border: 1px solid ${COLORS.box}; border-radius: 12px; padding: 16px;
  font-size: 12px; font-weight: 500; line-height: 16px; color: ${COLORS.label};
}
.abacate-card-host label::after { content: '*'; color: ${COLORS.error}; justify-self: start; }
.abacate-card-host label > input {
  grid-column: 1 / -1; grid-row: 2;
  width: 100% !important; height: 16px !important; margin: 0 !important; padding: 0 !important;
  border: 0 !important; border-radius: 0 !important; background: transparent !important; outline: none;
  font-family: inherit !important; font-size: 14px !important; font-weight: 500 !important; line-height: 16px !important;
  color: ${COLORS.text} !important;
}
.abacate-card-host label > input::placeholder { color: ${COLORS.placeholder}; }
.abacate-card-host p { color: ${COLORS.label} !important; font-family: inherit !important; }
`;

let scriptPromise: Promise<void> | null = null;
function loadScript(): Promise<void> {
  if ((window as any).AbacatePay) return Promise.resolve();
  if (!scriptPromise) {
    scriptPromise = new Promise<void>((resolve, reject) => {
      const s = document.createElement('script');
      s.src = SCRIPT_SRC;
      s.async = true;
      s.onload = () => resolve();
      s.onerror = () => {
        scriptPromise = null;
        s.remove();
        reject(new Error('script'));
      };
      document.head.appendChild(s);
    });
  }
  return scriptPromise;
}

export interface AbacateCardFormHandle {
  /** Valida o cartão, faz o 3DS se o banco exigir e devolve o token `ctok_` (vale 60s, uso único). */
  tokenize: (customer: CardCustomer) => Promise<string>;
}

interface Props {
  amountCents: number;
  /** `true` quando o cartão está completo e válido. */
  onReadyChange: (canTokenize: boolean) => void;
}

export const AbacateCardForm = forwardRef<AbacateCardFormHandle, Props>(function AbacateCardForm(
  { amountCents, onReadyChange },
  ref,
) {
  const hostRef = useRef<HTMLDivElement>(null);
  const checkoutRef = useRef<AbacatePayCheckout | null>(null);
  const onReadyRef = useRef(onReadyChange);
  onReadyRef.current = onReadyChange;
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');

  useImperativeHandle(ref, () => ({
    async tokenize(customer) {
      const checkout = checkoutRef.current;
      if (!checkout) throw new PaymentError('O formulário do cartão ainda não está pronto.');
      try {
        const res = await checkout.tokenize({
          name: customer.name,
          email: customer.email,
          taxId: customer.taxId,
          cellphone: customer.cellphone,
        });
        return res.token;
      } catch (e) {
        const code = (e as { code?: string }).code;
        if (code === 'THREE_DS_FAILED') throw new PaymentError('Não foi possível autenticar o cartão. Tente novamente.', undefined, 'declined');
        throw new PaymentError((e as Error).message || 'Confira os dados do cartão.');
      }
    },
  }));

  useEffect(() => {
    let disposed = false;
    setStatus('loading');
    onReadyRef.current(false);

    (async () => {
      try {
        if (!PUBLIC_KEY) throw new Error('missing key');
        await loadScript();
        if (disposed || !hostRef.current) return;
        const checkout: AbacatePayCheckout = (window as any).AbacatePay.create({
          publicKey: PUBLIC_KEY,
          amount: amountCents,
          locale: 'pt',
          theme: CARD_THEME,
          onCardChange: (s: { canTokenize?: boolean }) => onReadyRef.current(!!s.canTokenize),
        });
        checkoutRef.current = checkout;
        await checkout.mount(hostRef.current);
        if (!disposed) {
          setStatus('ready');
          // O formulário de teste já vem preenchido e pode não emitir `onCardChange`
          // até alguém digitar: lê o estado atual logo após montar.
          onReadyRef.current(!!checkout.canTokenize);
        }
      } catch {
        if (!disposed) setStatus('error');
      }
    })();

    return () => {
      disposed = true;
      try {
        checkoutRef.current?.destroy();
      } catch {
        /* já destruído */
      }
      checkoutRef.current = null;
      onReadyRef.current(false);
    };
  }, [amountCents]);

  return (
    <div>
      {status === 'loading' && <p className="text-xs text-muted-foreground py-3">Carregando formulário do cartão…</p>}
      {status === 'error' && (
        <p className="text-xs py-3" style={{ color: '#DC2626' }}>
          Não foi possível carregar o formulário do cartão. Verifique sua conexão e tente novamente.
        </p>
      )}
      <style>{DEV_MOCK_CSS}</style>
      <div ref={hostRef} className="abacate-card-host" />
    </div>
  );
});

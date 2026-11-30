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
        if (code === 'THREE_DS_FAILED') throw new PaymentError('Não foi possível autenticar o cartão. Tente novamente.');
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
      <div ref={hostRef} />
    </div>
  );
});

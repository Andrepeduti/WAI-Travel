import { CaretLeft } from '@phosphor-icons/react/dist/csr/CaretLeft';
import { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { Loader2, Timer } from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { cn } from '@/lib/utils';

const CODE_LENGTH = 6;
const RESEND_SECONDS = 60;

interface EmailOtpScreenProps {
  email: string;
  /** Se o e-mail ainda não recebeu código (ex.: login de conta não confirmada), envia um agora. */
  sendOnMount?: boolean;
  onBack: () => void;
  onVerified: () => void;
}

/** Confirmação de e-mail por código de 6 dígitos (Supabase `verifyOtp` tipo `signup`). */
export function EmailOtpScreen({ email, sendOnMount = false, onBack, onVerified }: EmailOtpScreenProps) {
  const [code, setCode] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [secondsLeft, setSecondsLeft] = useState(RESEND_SECONDS);
  const inputRef = useRef<HTMLInputElement>(null);
  const sentOnMountRef = useRef(false);

  const resend = async (silent = false) => {
    const { error: resendError } = await supabase.auth.resend({ type: 'signup', email });
    if (resendError) {
      const msg = resendError.message.toLowerCase();
      toast.error(
        msg.includes('rate') || msg.includes('seconds')
          ? 'Aguarde um pouco antes de pedir outro código.'
          : 'Não foi possível reenviar o código. Tente novamente.',
      );
      return;
    }
    setSecondsLeft(RESEND_SECONDS);
    if (!silent) toast.success('Enviamos um novo código para o seu e-mail.');
  };

  useEffect(() => {
    if (sendOnMount && !sentOnMountRef.current) {
      sentOnMountRef.current = true;
      void resend(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (secondsLeft <= 0) return;
    const t = window.setTimeout(() => setSecondsLeft((s) => s - 1), 1000);
    return () => window.clearTimeout(t);
  }, [secondsLeft]);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const verify = async (token: string) => {
    if (verifying || token.length !== CODE_LENGTH) return;
    setVerifying(true);
    setError(null);
    const { error: verifyError } = await supabase.auth.verifyOtp({ email, token, type: 'signup' });
    setVerifying(false);
    if (verifyError) {
      setError('Código inválido ou expirado. Confira e tente novamente.');
      setCode('');
      inputRef.current?.focus();
      return;
    }
    onVerified();
  };

  const handleChange = (raw: string) => {
    const digits = raw.replace(/\D/g, '').slice(0, CODE_LENGTH);
    setCode(digits);
    if (error) setError(null);
    if (digits.length === CODE_LENGTH) void verify(digits);
  };

  return (
    <motion.div
      initial={{ opacity: 0, x: 24 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: -24 }}
      transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
      className="absolute inset-0 flex flex-col bg-white"
    >
      <div className="pt-[max(env(safe-area-inset-top),16px)] px-4">
        <button
          type="button"
          onClick={onBack}
          aria-label="Voltar"
          className="w-10 h-10 -ml-1 rounded-full flex items-center justify-center text-[#131535] active:bg-[#131535]/5"
        >
          <CaretLeft size={22} />
        </button>
      </div>

      <div className="flex-1 px-6 pt-4">
        <h1 className="text-[24px] leading-[1.15] font-bold tracking-[-0.02em] text-[#131535]">
          Digite o código que te enviamos
        </h1>
        <p className="mt-2 text-[14px] leading-snug text-[#131535]/65">
          Enviamos um código de 6 dígitos para
          <br />
          <span className="font-semibold text-[#131535] break-all">{email}</span>
        </p>

        <div className="relative mt-8">
          <input
            ref={inputRef}
            value={code}
            onChange={(e) => handleChange(e.target.value)}
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={CODE_LENGTH}
            aria-label="Código de verificação"
            placeholder="000000"
            className={cn(
              'w-full h-[72px] rounded-2xl bg-[#F5F5F5] text-center text-[28px] font-semibold text-[#131535] placeholder:text-[#131535]/25 outline-none border transition-colors',
              error ? 'border-[#D92D20] bg-white' : 'border-transparent focus:border-[#131535]/40 focus:bg-white',
            )}
            style={{ letterSpacing: '0.5em', paddingLeft: '0.5em' }}
          />
          {verifying && (
            <Loader2 className="absolute right-4 top-1/2 -translate-y-1/2 w-5 h-5 animate-spin text-[#131535]/50" />
          )}
        </div>
        {error && <p className="mt-2 text-[13px] font-medium text-[#D92D20]">{error}</p>}

        <div className="mt-5 flex items-center gap-2 text-[13px] font-semibold text-[#131535]/55">
          <Timer size={16} />
          {secondsLeft > 0 ? (
            <span>Reenviar em {secondsLeft}s</span>
          ) : (
            <button type="button" onClick={() => void resend()} className="text-[#131535] underline underline-offset-2">
              Reenviar código
            </button>
          )}
        </div>
      </div>

      <div className="px-5 pt-4 pb-[max(env(safe-area-inset-bottom),24px)] border-t border-[#131535]/10">
        <button
          type="button"
          onClick={() => void verify(code)}
          disabled={code.length !== CODE_LENGTH || verifying}
          className={cn(
            'w-full h-14 rounded-2xl font-bold text-[16px] tracking-[-0.01em] transition-all flex items-center justify-center gap-2',
            code.length === CODE_LENGTH && !verifying
              ? 'bg-[#9DCC36] text-[#0A0A0A] active:scale-[0.99]'
              : 'bg-[#E6E8DC] text-[#0A0A0A]/30 cursor-not-allowed',
          )}
        >
          {verifying && <Loader2 size={16} className="animate-spin" />}
          Continuar
        </button>
      </div>
    </motion.div>
  );
}

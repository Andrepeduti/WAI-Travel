import { CaretLeft } from '@phosphor-icons/react/dist/csr/CaretLeft';
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { motion } from 'framer-motion';
import { Eye, EyeOff, Loader2, Mail, RotateCw } from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { cn } from '@/lib/utils';
import { markHomeEntrance } from '@/lib/homeEntrance';
import { EMAIL_RE, SIGNUP_PASSWORD_MIN } from '@/lib/authValidation';
import { AuthField } from './AuthField';

const CODE_LENGTH = 6;
const RESEND_SECONDS = 60;

type Step = 'email' | 'code' | 'password';

interface ForgotPasswordFlowProps {
  initialEmail: string;
  /** Sai do fluxo (volta ao login). */
  onBack: () => void;
  /**
   * Avisa que há uma sessão de recuperação em andamento: o código validado cria uma sessão e a
   * AuthPage não pode mandá-la para a Home antes de a nova senha ser definida.
   */
  onRecoveryChange: (active: boolean) => void;
  /** Senha redefinida: o usuário já está autenticado e segue para a Home. */
  onSuccess: () => void;
}

/** Esqueceu a senha: e-mail → código de 6 dígitos → nova senha. */
export function ForgotPasswordFlow({ initialEmail, onBack, onRecoveryChange, onSuccess }: ForgotPasswordFlowProps) {
  const [step, setStep] = useState<Step>('email');
  const [email, setEmail] = useState(initialEmail);
  const [resendAt, setResendAt] = useState(0);
  const verifiedRef = useRef(false);

  const normalizedEmail = email.trim().toLowerCase();

  const sendCode = async (): Promise<boolean> => {
    const { error } = await supabase.auth.resetPasswordForEmail(normalizedEmail);
    if (error) {
      const msg = error.message.toLowerCase();
      if (msg.includes('rate') || msg.includes('limit') || msg.includes('too many') || msg.includes('seconds')) {
        toast.error('Muitas tentativas. Aguarde um pouco e tente novamente.');
        return false;
      }
      if (!navigator.onLine || /failed to fetch|network/i.test(error.message)) {
        toast.error('Sem conexão.');
        return false;
      }
      // Demais erros seguem como sucesso para não revelar se a conta existe.
      console.error('[ForgotPassword] reset error:', error);
    }
    setResendAt(Date.now());
    return true;
  };

  const leave = async () => {
    if (verifiedRef.current) {
      try {
        await supabase.auth.signOut();
      } catch {
        /* noop */
      }
    }
    onRecoveryChange(false);
    onBack();
  };

  const back = () => {
    if (step === 'email') void leave();
    else if (step === 'code') setStep('email');
    else void leave();
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.3 }}
      className="absolute inset-0"
    >
      {step === 'email' && (
        <EmailStep
          email={email}
          onEmailChange={setEmail}
          onBack={back}
          onSubmit={async () => {
            if (!(await sendCode())) return;
            onRecoveryChange(true);
            setStep('code');
          }}
        />
      )}
      {step === 'code' && (
        <CodeStep
          email={normalizedEmail}
          sentAt={resendAt}
          onBack={back}
          onResend={sendCode}
          onVerified={() => {
            verifiedRef.current = true;
            setStep('password');
          }}
        />
      )}
      {step === 'password' && (
        <PasswordStep
          onBack={back}
          onDone={() => {
            // A sessão criada pelo código vira o login: segue para a Home.
            verifiedRef.current = false;
            markHomeEntrance();
            toast.success('Senha redefinida.', {
              style: { background: '#3C8A20', color: '#fff', border: 'none', borderRadius: 12 },
            });
            onRecoveryChange(false);
            onSuccess();
          }}
        />
      )}
    </motion.div>
  );
}

/* -------------------------------- LAYOUT ---------------------------------- */

function StepLayout({
  title,
  subtitle,
  onBack,
  onSubmit,
  footer,
  children,
}: {
  title: string;
  subtitle: ReactNode;
  onBack: () => void;
  onSubmit: (e: FormEvent) => void;
  footer: ReactNode;
  children: ReactNode;
}) {
  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col w-full h-full bg-white">
      <div className="pt-[max(env(safe-area-inset-top),16px)] px-4">
        <button
          type="button"
          onClick={onBack}
          aria-label="Voltar"
          className="w-10 h-10 -ml-2 rounded-full flex items-center justify-center text-[#141530] active:bg-[#141530]/5"
        >
          <CaretLeft size={24} />
        </button>
      </div>
      <div className="flex-1 min-h-0 overflow-y-auto px-4 pt-2">
        <h1 className="text-[24px] leading-[1.2] font-semibold text-[#141530]">{title}</h1>
        <p className="mt-2 text-[14px] leading-snug text-[#646464]">{subtitle}</p>
        <div className="mt-6">{children}</div>
      </div>
      <div className="shrink-0 border-t border-[#E7E7EE] px-4 pt-4 pb-[max(env(safe-area-inset-bottom),16px)]">
        {footer}
      </div>
    </form>
  );
}

function PrimaryButton({ enabled, loading, children }: { enabled: boolean; loading: boolean; children: ReactNode }) {
  return (
    <button
      type="submit"
      disabled={!enabled || loading}
      className={cn(
        'w-full min-h-[48px] px-6 py-3 rounded-[16px] font-bold text-[16px] transition-all flex items-center justify-center gap-2',
        enabled && !loading
          ? 'bg-[#9DCC36] text-[#141530] active:scale-[0.97]'
          : 'bg-[#F5F5F5] text-[#141530]/50 cursor-not-allowed',
      )}
    >
      {loading && <Loader2 size={16} className="animate-spin" />}
      {children}
    </button>
  );
}

/* --------------------------------- E-MAIL --------------------------------- */

function EmailStep({
  email,
  onEmailChange,
  onBack,
  onSubmit,
}: {
  email: string;
  onEmailChange: (v: string) => void;
  onBack: () => void;
  onSubmit: () => Promise<void>;
}) {
  const [touched, setTouched] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const valid = EMAIL_RE.test(email.trim().toLowerCase());

  const handle = async (e: FormEvent) => {
    e.preventDefault();
    setTouched(true);
    if (!valid || submitting) return;
    setSubmitting(true);
    try {
      await onSubmit();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <StepLayout
      title="Esqueceu a senha?"
      subtitle="Digite o e-mail da sua conta e enviaremos um código para você redefinir sua senha."
      onBack={onBack}
      onSubmit={handle}
      footer={
        <PrimaryButton enabled={valid} loading={submitting}>
          Enviar código
        </PrimaryButton>
      }
    >
      <AuthField
        variant="sheet"
        label="E-mail"
        required
        type="email"
        inputMode="email"
        autoComplete="email"
        autoCapitalize="none"
        value={email}
        onValueChange={onEmailChange}
        onBlur={() => setTouched(true)}
        icon={<Mail size={16} />}
        error={touched && email.length > 0 && !valid ? 'E-mail inválido.' : null}
      />
    </StepLayout>
  );
}

/* --------------------------------- CÓDIGO --------------------------------- */

function CodeStep({
  email,
  sentAt,
  onBack,
  onResend,
  onVerified,
}: {
  email: string;
  sentAt: number;
  onBack: () => void;
  onResend: () => Promise<boolean>;
  onVerified: () => void;
}) {
  const [code, setCode] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [secondsLeft, setSecondsLeft] = useState(() =>
    Math.max(0, RESEND_SECONDS - Math.floor((Date.now() - sentAt) / 1000)),
  );
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  useEffect(() => {
    if (secondsLeft <= 0) return;
    const t = window.setTimeout(() => setSecondsLeft((s) => s - 1), 1000);
    return () => window.clearTimeout(t);
  }, [secondsLeft]);

  const verify = async (token: string) => {
    if (verifying || token.length !== CODE_LENGTH) return;
    setVerifying(true);
    setError(null);
    const { error: verifyError } = await supabase.auth.verifyOtp({ email, token, type: 'recovery' });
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

  const resend = async () => {
    if (await onResend()) {
      setSecondsLeft(RESEND_SECONDS);
      toast.success('Enviamos um novo código para o seu e-mail.');
    }
  };

  const complete = code.length === CODE_LENGTH;

  return (
    <StepLayout
      title="Digite o código"
      subtitle={
        <>
          Se <span className="font-semibold text-[#141530] break-all">{email}</span> estiver cadastrado no WAI, você vai
          receber um código de 6 dígitos em instantes. Não achou? Confira também a caixa de spam.
        </>
      }
      onBack={onBack}
      onSubmit={(e) => {
        e.preventDefault();
        void verify(code);
      }}
      footer={
        <PrimaryButton enabled={complete} loading={verifying}>
          Continuar
        </PrimaryButton>
      }
    >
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
          'w-full h-[72px] rounded-[12px] bg-[#F5F5F5] text-center text-[24px] font-medium text-[#141530] placeholder:text-[#141530]/30 outline-none border transition-colors',
          error ? 'border-[#D00004] bg-white' : 'border-transparent focus:border-[#9DCC36] focus:bg-white',
        )}
        style={{ letterSpacing: '0.5em', paddingLeft: '0.5em' }}
      />
      {error && <p className="mt-1.5 text-[13px] font-medium text-[#D00004]">{error}</p>}

      <div className="mt-5 flex items-center gap-2 text-[14px] font-semibold text-[#141530]">
        <RotateCw size={14} className="text-[#646464]" />
        {secondsLeft > 0 ? (
          <span className="text-[#646464]">Reenviar em {secondsLeft}s</span>
        ) : (
          <button type="button" onClick={() => void resend()}>
            Reenviar código
          </button>
        )}
      </div>
    </StepLayout>
  );
}

/* ------------------------------- NOVA SENHA ------------------------------- */

function PasswordStep({ onBack, onDone }: { onBack: () => void; onDone: () => void }) {
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [show, setShow] = useState(false);
  const [touched, setTouched] = useState({ password: false, confirm: false });
  const [serverError, setServerError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const passwordValid = password.length >= SIGNUP_PASSWORD_MIN;
  const confirmValid = confirm.length > 0 && confirm === password;
  const canSubmit = passwordValid && confirmValid;

  const passwordError =
    serverError ?? (touched.password && !passwordValid ? `Mínimo de ${SIGNUP_PASSWORD_MIN} caracteres` : null);
  const confirmError =
    touched.confirm && !confirmValid
      ? confirm.length === 0
        ? 'Confirme sua senha.'
        : 'As senhas não são iguais.'
      : null;

  const handle = async (e: FormEvent) => {
    e.preventDefault();
    setTouched({ password: true, confirm: true });
    if (!canSubmit || submitting) return;
    setSubmitting(true);
    const { error } = await supabase.auth.updateUser({ password });
    if (error) {
      setSubmitting(false);
      const msg = error.message.toLowerCase();
      if (msg.includes('same') || msg.includes('different')) {
        setServerError('A nova senha precisa ser diferente da anterior.');
      } else if (msg.includes('weak') || msg.includes('pwned') || msg.includes('compromised')) {
        setServerError('Essa senha não é segura. Escolha outra.');
      } else {
        toast.error(`Não foi possível alterar a senha: ${error.message}`);
      }
      return;
    }
    onDone();
  };

  const toggle = (
    <button
      type="button"
      onClick={() => setShow((v) => !v)}
      aria-label={show ? 'Ocultar senha' : 'Mostrar senha'}
      className="w-9 h-9 rounded-full flex items-center justify-center text-[#141530]"
    >
      {show ? <EyeOff size={16} /> : <Eye size={16} />}
    </button>
  );

  return (
    <StepLayout
      title="Crie uma nova senha"
      subtitle="Sua nova senha precisa ser diferente da anterior."
      onBack={onBack}
      onSubmit={handle}
      footer={
        <PrimaryButton enabled={canSubmit} loading={submitting}>
          Redefinir senha
        </PrimaryButton>
      }
    >
      <div className="flex flex-col gap-4">
        <AuthField
          variant="sheet"
          label="Senha"
          required
          type={show ? 'text' : 'password'}
          autoComplete="new-password"
          value={password}
          onValueChange={(v) => {
            setPassword(v);
            setServerError(null);
          }}
          onBlur={() => setTouched((t) => ({ ...t, password: true }))}
          valid={passwordValid}
          error={passwordError}
          helper={`Mínimo de ${SIGNUP_PASSWORD_MIN} caracteres`}
          rightSlot={toggle}
        />
        <AuthField
          variant="sheet"
          label="Confirmar senha"
          required
          type={show ? 'text' : 'password'}
          autoComplete="new-password"
          value={confirm}
          onValueChange={setConfirm}
          onBlur={() => setTouched((t) => ({ ...t, confirm: true }))}
          valid={confirmValid}
          error={confirmError}
          rightSlot={toggle}
        />
      </div>
    </StepLayout>
  );
}

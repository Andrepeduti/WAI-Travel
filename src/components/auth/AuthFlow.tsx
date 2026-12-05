import { CaretLeft } from '@phosphor-icons/react/dist/csr/CaretLeft';
import { useState, type ReactNode } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Loader2, Mail } from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { lovable } from '@/integrations/lovable';
import { getRedirectUrl } from '@/lib/utils';
import { EMAIL_RE } from '@/lib/authValidation';
import { markHomeEntrance } from '@/lib/homeEntrance';
import { AuthScreen, type AuthTab } from './AuthScreen';
import { AuthField } from './AuthField';
import { EmailOtpScreen } from './EmailOtpScreen';

type Mode = 'auth' | 'forgot' | 'verify';

interface AuthFlowProps {
  onLoginSuccess: () => void;
  onSignupSuccess: () => void;
}

export function AuthFlow({ onLoginSuccess, onSignupSuccess }: AuthFlowProps) {
  const [mode, setMode] = useState<Mode>('auth');
  const [tab, setTab] = useState<AuthTab>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  // E-mail que está aguardando confirmação por código.
  const [verifyEmail, setVerifyEmail] = useState('');
  const [sendCodeOnVerify, setSendCodeOnVerify] = useState(false);
  // E-mail cujo cadastro já foi enviado: ao voltar e tocar em "Criar conta" de novo, reabrimos a
  // tela de código sem chamar signUp outra vez (o Supabase limita um novo envio a cada 60 s).
  const [pendingSignupEmail, setPendingSignupEmail] = useState('');

  const handleOAuth = async (provider: 'google' | 'apple') => {
    const label = provider === 'google' ? 'Google' : 'a Apple';
    try {
      const result = await lovable.auth.signInWithOAuth(provider, {
        redirect_uri: `${window.location.origin}/login`,
      });
      if (result.error) {
        console.error(`${provider} Auth Error:`, result.error);
        toast.error(`Erro ao entrar com ${label}: ${result.error.message || 'Tente novamente.'}`);
        return;
      }
      // Se redirecionou, o navegador está saindo; senão os tokens já foram setados.
      // O gate global de onboarding decide o destino com base no perfil.
      if (!result.redirected) {
        markHomeEntrance();
        onLoginSuccess();
      }
    } catch {
      toast.error(`Erro inesperado ao entrar com ${label}.`);
    }
  };

  const goVerify = (targetEmail: string, sendCode: boolean) => {
    setVerifyEmail(targetEmail);
    if (!sendCode) setPendingSignupEmail(targetEmail);
    setSendCodeOnVerify(sendCode);
    setMode('verify');
  };

  return (
    <div className="relative w-full h-full overflow-hidden bg-white">
      <AnimatePresence mode="wait" initial={false}>
        {mode === 'auth' && (
          <motion.div
            key="auth"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.3 }}
            className="absolute inset-0"
          >
            <AuthScreen
              tab={tab}
              onTabChange={setTab}
              email={email}
              onEmailChange={setEmail}
              password={password}
              onPasswordChange={setPassword}
              onForgot={() => setMode('forgot')}
              onLoginSuccess={onLoginSuccess}
              onSignupSuccess={onSignupSuccess}
              onNeedsVerification={goVerify}
              pendingSignupEmail={pendingSignupEmail}
              onGoogle={() => handleOAuth('google')}
              onApple={() => handleOAuth('apple')}
            />
          </motion.div>
        )}

        {mode === 'forgot' && (
          <motion.div
            key="forgot"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.3 }}
            className="absolute inset-0"
          >
            <ForgotPassword initialEmail={email} onBack={() => setMode('auth')} />
          </motion.div>
        )}

        {mode === 'verify' && (
          <EmailOtpScreen
            key="verify"
            email={verifyEmail}
            sendOnMount={sendCodeOnVerify}
            onBack={() => setMode('auth')}
            onVerified={onSignupSuccess}
          />
        )}
      </AnimatePresence>
    </div>
  );
}

/* ------------------------------- SHELL ------------------------------------ */

/** Topo cinza com logo + título e folha branca arredondada com o conteúdo. */
function AuthShell({
  title,
  subtitle,
  onBack,
  children,
}: {
  title: string;
  subtitle: string;
  onBack?: () => void;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col w-full h-full bg-[#F0F0F0]">
      <div className="pt-[max(env(safe-area-inset-top),16px)] px-4">
        {onBack && (
          <button
            type="button"
            onClick={onBack}
            aria-label="Voltar"
            className="w-10 h-10 -ml-1 rounded-full flex items-center justify-center text-[#131535] active:bg-[#131535]/5"
          >
            <CaretLeft size={22} />
          </button>
        )}
      </div>

      <div className="flex-1 min-h-0 flex flex-col justify-end px-6 pb-8">
        <img src="/Wai.svg" alt="WAI" className="w-10 h-10" draggable={false} />
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={title}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.18 }}
          >
            <h1 className="mt-4 text-[24px] leading-[1.15] font-bold tracking-[-0.02em] text-[#131535]">
              {title}
            </h1>
            <p className="mt-1.5 text-[16px] leading-snug text-[#131535]/65">{subtitle}</p>
          </motion.div>
        </AnimatePresence>
      </div>

      <div className="bg-white rounded-t-[32px] px-5 pt-6 pb-[max(env(safe-area-inset-bottom),24px)] max-h-[72dvh] overflow-y-auto">
        {children}
      </div>
    </div>
  );
}

/* --------------------------- FORGOT PASSWORD ------------------------------ */

function ForgotPassword({ initialEmail, onBack }: { initialEmail: string; onBack: () => void }) {
  const [email, setEmail] = useState(initialEmail);
  const [touched, setTouched] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [sent, setSent] = useState(false);

  const normalizedEmail = email.trim().toLowerCase();
  const emailValid = EMAIL_RE.test(normalizedEmail);
  const emailError = touched && !emailValid ? 'Insira um e-mail válido.' : null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setTouched(true);
    if (!emailValid || submitting) return;
    setSubmitting(true);
    const { error } = await supabase.auth.resetPasswordForEmail(normalizedEmail, {
      redirectTo: getRedirectUrl('reset-password'),
    });
    setSubmitting(false);
    if (error) {
      const msg = error.message.toLowerCase();
      if (msg.includes('rate') || msg.includes('limit') || msg.includes('too many')) {
        toast.error('Muitas tentativas. Aguarde alguns minutos e tente novamente.');
        return;
      }
      // Demais erros mostram a mesma mensagem de sucesso para não revelar se a conta existe.
      console.error('[ForgotPassword] reset error:', error);
    }
    setSent(true);
  };

  return (
    <AuthShell
      title={sent ? 'Verifique seu e-mail' : 'Esqueceu sua senha?'}
      subtitle={
        sent
          ? 'Se existir uma conta com esse e-mail, enviaremos um link para criar uma nova senha.'
          : 'Informe seu e-mail e enviaremos um link para você criar uma nova senha.'
      }
      onBack={onBack}
    >
      {sent ? (
        <>
          <p className="text-[13px] text-[#131535]/65 leading-relaxed">
            Enviamos para <span className="font-semibold text-[#131535]">{normalizedEmail}</span>. O link vale por 1 hora.
            Não recebeu? Verifique o spam ou tente de novo em alguns minutos.
          </p>
          <button
            type="button"
            onClick={onBack}
            className="w-full h-14 mt-6 rounded-full bg-[#9DCC36] text-[#0A0A0A] font-bold text-[16px] active:scale-[0.99] transition-transform"
          >
            Voltar para o login
          </button>
        </>
      ) : (
        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          <AuthField
            label="E-mail"
            required
            type="email"
            inputMode="email"
            autoComplete="email"
            autoCapitalize="none"
            value={email}
            onValueChange={setEmail}
            onBlur={() => setTouched(true)}
            icon={<Mail size={18} />}
            error={emailError}
          />
          <button
            type="submit"
            disabled={submitting}
            className="w-full h-14 rounded-full bg-[#9DCC36] text-[#0A0A0A] font-bold text-[16px] active:scale-[0.99] transition-transform flex items-center justify-center gap-2"
          >
            {submitting && <Loader2 size={16} className="animate-spin" />}
            Enviar link de recuperação
          </button>
        </form>
      )}
    </AuthShell>
  );
}

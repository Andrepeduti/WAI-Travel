import { CaretLeft } from '@phosphor-icons/react/dist/csr/CaretLeft';
import { useState, type ReactNode } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Check, Eye, EyeOff, Loader2, Lock, Mail } from 'lucide-react';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { lovable } from '@/integrations/lovable';
import { getRedirectUrl } from '@/lib/utils';
import { WelcomeCarousel } from './WelcomeCarousel';
import { AuthField } from './AuthField';
import { EmailOtpScreen } from './EmailOtpScreen';

type Mode = 'welcome' | 'auth' | 'forgot' | 'verify';
type Tab = 'login' | 'signup';

interface AuthFlowProps {
  onLoginSuccess: () => void;
  onSignupSuccess: () => void;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PASSWORD_MIN = 6;
const SIGNUP_PASSWORD_MIN = 8;

export function AuthFlow({ onLoginSuccess, onSignupSuccess }: AuthFlowProps) {
  const [mode, setMode] = useState<Mode>('welcome');
  const [tab, setTab] = useState<Tab>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  // E-mail que está aguardando confirmação por código.
  const [verifyEmail, setVerifyEmail] = useState('');
  const [sendCodeOnVerify, setSendCodeOnVerify] = useState(false);
  // E-mail cujo cadastro já foi enviado: ao voltar e tocar em "Criar conta" de novo, reabrimos a
  // tela de código sem chamar signUp outra vez (o Supabase limita um novo envio a cada 60 s).
  const [pendingSignupEmail, setPendingSignupEmail] = useState('');

  const openAuth = (nextTab: Tab) => {
    setTab(nextTab);
    setMode('auth');
  };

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
      if (!result.redirected) onLoginSuccess();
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
        {mode === 'welcome' && (
          <motion.div
            key="welcome"
            exit={{ opacity: 0 }}
            transition={{ duration: 0.3 }}
            className="absolute inset-0"
          >
            <WelcomeCarousel onSignup={() => openAuth('signup')} onLogin={() => openAuth('login')} />
          </motion.div>
        )}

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

/* ----------------------------- LOGIN / SIGNUP ----------------------------- */

interface AuthScreenProps {
  tab: Tab;
  onTabChange: (tab: Tab) => void;
  email: string;
  onEmailChange: (v: string) => void;
  password: string;
  onPasswordChange: (v: string) => void;
  onForgot: () => void;
  onLoginSuccess: () => void;
  onSignupSuccess: () => void;
  onNeedsVerification: (email: string, sendCode: boolean) => void;
  pendingSignupEmail: string;
  onGoogle: () => void;
  onApple: () => void;
}

function AuthScreen({
  tab,
  onTabChange,
  email,
  onEmailChange,
  password,
  onPasswordChange,
  onForgot,
  onLoginSuccess,
  onSignupSuccess,
  onNeedsVerification,
  pendingSignupEmail,
  onGoogle,
  onApple,
}: AuthScreenProps) {
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [confirmPassword, setConfirmPassword] = useState('');
  const [touched, setTouched] = useState({ email: false, password: false, confirm: false });

  const isLogin = tab === 'login';
  const normalizedEmail = email.trim().toLowerCase();
  const emailValid = EMAIL_RE.test(normalizedEmail);
  // No login só exige o mínimo antigo (contas existentes); no cadastro valem todos os requisitos.
  const requirements = [
    { label: `Mínimo de ${SIGNUP_PASSWORD_MIN} caracteres`, met: password.length >= SIGNUP_PASSWORD_MIN },
    { label: 'Pelo menos uma letra', met: /[A-Za-z]/.test(password) },
    { label: 'Pelo menos um número', met: /\d/.test(password) },
  ];
  const passwordValid = isLogin ? password.length >= PASSWORD_MIN : requirements.every((r) => r.met);
  const confirmValid = isLogin || (confirmPassword.length > 0 && confirmPassword === password);
  const confirmError =
    !isLogin && touched.confirm && !confirmValid
      ? confirmPassword.length === 0
        ? 'Confirme sua senha.'
        : 'As senhas não coincidem.'
      : null;

  const emailError = touched.email
    ? normalizedEmail.length === 0
      ? 'Informe seu e-mail.'
      : !emailValid
        ? 'Insira um e-mail válido.'
        : null
    : null;
  const passwordError = touched.password && !passwordValid
    ? password.length === 0
      ? 'Informe sua senha.'
      : isLogin
        ? `A senha deve ter no mínimo ${PASSWORD_MIN} caracteres.`
        : 'A senha não atende aos requisitos.'
    : null;

  const handleLogin = async () => {
    const { error } = await supabase.auth.signInWithPassword({ email: normalizedEmail, password });
    if (!error) {
      onLoginSuccess();
      return;
    }
    const msg = error.message.toLowerCase();
    if (msg.includes('not confirmed') || (error as { code?: string }).code === 'email_not_confirmed') {
      // Conta criada mas e-mail nunca confirmado: manda um novo código e abre a tela de código.
      toast.info('Confirme seu e-mail para continuar.');
      onNeedsVerification(normalizedEmail, true);
      return;
    }
    toast.error(msg.includes('invalid') ? 'E-mail ou senha incorretos.' : `Erro ao entrar: ${error.message}`);
  };

  const handleSignup = async () => {
    if (pendingSignupEmail && pendingSignupEmail === normalizedEmail) {
      onNeedsVerification(normalizedEmail, false);
      return;
    }
    const { data, error } = await supabase.auth.signUp({
      email: normalizedEmail,
      password,
      options: { emailRedirectTo: getRedirectUrl() },
    });
    if (error) {
      const msg = error.message.toLowerCase();
      if (msg.includes('already')) {
        toast.success('Este e-mail já está cadastrado. Tente entrar.');
        onTabChange('login');
      } else if (msg.includes('weak') || msg.includes('pwned') || msg.includes('compromised')) {
        toast.error('Essa senha não é segura. Escolha outra para continuar.');
      } else if (/after (\d+) seconds/i.test(error.message) || (error as { status?: number }).status === 429) {
        const secs = error.message.match(/after (\d+) seconds/i)?.[1];
        toast.error(secs ? `Aguarde ${secs} segundos para tentar novamente.` : 'Muitas tentativas. Aguarde um instante e tente novamente.');
      } else {
        toast.error(`Erro ao criar conta: ${error.message}`);
      }
      return;
    }
    // Com confirmação ligada, e-mail já cadastrado volta como usuário "falso" sem identities.
    if (data.user && data.user.identities?.length === 0) {
      toast.success('Este e-mail já está cadastrado. Tente entrar.');
      onTabChange('login');
      return;
    }
    if (data.session) {
      // Confirmação de e-mail desligada no projeto: já está autenticado.
      onSignupSuccess();
      return;
    }
    onNeedsVerification(normalizedEmail, false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setTouched({ email: true, password: true, confirm: true });
    if (!emailValid || !passwordValid || !confirmValid || submitting) return;
    setSubmitting(true);
    try {
      await (isLogin ? handleLogin() : handleSignup());
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthShell
      title={isLogin ? 'Entre sua conta WAI' : 'Crie sua conta WAI'}
      subtitle="Sua próxima viagem começa com o roteiro certo."
    >
      {/* Tabs */}
      <div className="relative flex h-[46px] rounded-full bg-[#F5F5F5] p-1" role="tablist">
        {(['login', 'signup'] as const).map((t) => (
          <button
            key={t}
            type="button"
            role="tab"
            aria-selected={tab === t}
            onClick={() => onTabChange(t)}
            className="relative flex-1 rounded-full text-[14px] font-semibold"
          >
            {tab === t && (
              <motion.span
                layoutId="auth-tab-pill"
                className="absolute inset-0 rounded-full bg-[#131535]"
                transition={{ type: 'spring', stiffness: 500, damping: 38 }}
              />
            )}
            <span className={cn('relative z-10 transition-colors', tab === t ? 'text-white' : 'text-[#131535]')}>
              {t === 'login' ? 'Entrar' : 'Criar conta'}
            </span>
          </button>
        ))}
      </div>

      <form onSubmit={handleSubmit} noValidate className="mt-6">
        <AuthField
          label="E-mail"
          required
          type="email"
          inputMode="email"
          autoComplete="email"
          autoCapitalize="none"
          value={email}
          onValueChange={onEmailChange}
          onBlur={() => setTouched((t) => ({ ...t, email: true }))}
          icon={<Mail size={18} />}
          error={emailError}
        />
        <div className="mt-4" />
        <AuthField
          label="Senha"
          required
          type={showPassword ? 'text' : 'password'}
          autoComplete={isLogin ? 'current-password' : 'new-password'}
          value={password}
          onValueChange={onPasswordChange}
          onBlur={() => setTouched((t) => ({ ...t, password: true }))}
          icon={<Lock size={18} />}
          valid={passwordValid}
          error={passwordError}
          rightSlot={
            <button
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
              className="w-9 h-9 rounded-full flex items-center justify-center text-[#131535]"
            >
              {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
            </button>
          }
        />

        {!isLogin && (
          <>
            <ul className="mt-3 space-y-1 px-1" aria-label="Requisitos da senha">
              {requirements.map((r) => (
                <li
                  key={r.label}
                  className={cn(
                    'flex items-center gap-2 text-[13px] transition-colors',
                    r.met ? 'text-[#3F7D0B]' : 'text-[#131535]/60',
                  )}
                >
                  {r.met ? <Check size={14} strokeWidth={3} /> : <span className="w-[14px] text-center">•</span>}
                  {r.label}
                </li>
              ))}
            </ul>
            <div className="mt-4" />
            <AuthField
              label="Confirmar senha"
              required
              type={showPassword ? 'text' : 'password'}
              autoComplete="new-password"
              value={confirmPassword}
              onValueChange={setConfirmPassword}
              onBlur={() => setTouched((t) => ({ ...t, confirm: true }))}
              icon={<Lock size={18} />}
              valid={confirmValid}
              error={confirmError}
            />
          </>
        )}

        {isLogin && (
          <div className="flex justify-end pt-1 mt-3">
            <button
              type="button"
              onClick={onForgot}
              className="text-[13px] font-bold text-[#131535] underline underline-offset-4"
            >
              Esqueceu a senha?
            </button>
          </div>
        )}

        <button
          type="submit"
          disabled={submitting || (!isLogin && !(passwordValid && confirmValid))}
          className={cn(
            'w-full h-14 rounded-full bg-[#9DCC36] text-[#0A0A0A] font-bold text-[16px] tracking-[-0.01em] transition-all active:scale-[0.99] flex items-center justify-center gap-2 disabled:bg-[#E5E5E5] disabled:text-[#131535]/40 disabled:active:scale-100',
            'mt-6',
          )}
        >
          {submitting && <Loader2 size={16} className="animate-spin" />}
          {isLogin ? 'Entre' : 'Criar conta'}
        </button>
      </form>

      <div className="mt-6 flex items-center gap-3">
        <div className="flex-1 h-px bg-[#131535]/12" />
        <span className="text-[12px] text-[#131535]/60">{isLogin ? 'Ou entre com' : 'Ou crie com'}</span>
        <div className="flex-1 h-px bg-[#131535]/12" />
      </div>

      <div className="mt-5 flex items-center justify-center gap-4">
        <SocialCircle label="Continuar com Apple" onClick={onApple}>
          <svg width="24" height="24" viewBox="0 0 24 24" fill="#000">
            <path d="M12.152 6.896c-.948 0-2.415-1.078-3.96-1.04-2.04.027-3.91 1.183-4.961 3.014-2.117 3.675-.546 9.103 1.519 12.09 1.013 1.454 2.208 3.09 3.792 3.039 1.52-.065 2.09-.987 3.935-.987 1.831 0 2.35.987 3.96.948 1.637-.026 2.676-1.48 3.676-2.948 1.156-1.688 1.636-3.325 1.662-3.415-.039-.013-3.182-1.221-3.22-4.857-.026-3.04 2.48-4.494 2.597-4.559-1.429-2.09-3.623-2.324-4.39-2.376-2-.156-3.675 1.09-4.61 1.09zM15.53 3.83c.843-1.012 1.4-2.427 1.245-3.83-1.207.052-2.662.805-3.532 1.818-.68.727-1.338 2.208-1.143 3.61 1.35.105 2.623-.624 3.43-1.598z" />
          </svg>
        </SocialCircle>
        <SocialCircle label="Continuar com Google" onClick={onGoogle}>
          <svg width="24" height="24" viewBox="0 0 18 18" fill="none">
            <path d="M17.64 9.205c0-.639-.057-1.252-.164-1.841H9v3.481h4.844a4.14 4.14 0 0 1-1.796 2.716v2.259h2.908c1.702-1.567 2.684-3.875 2.684-6.615z" fill="#4285F4" />
            <path d="M9 18c2.43 0 4.467-.806 5.956-2.18l-2.908-2.259c-.806.54-1.837.86-3.048.86-2.344 0-4.328-1.584-5.036-3.711H.957v2.332A8.997 8.997 0 0 0 9 18z" fill="#34A853" />
            <path d="M3.964 10.71A5.41 5.41 0 0 1 3.682 9c0-.593.102-1.17.282-1.71V4.958H.957A8.996 8.996 0 0 0 0 9c0 1.452.348 2.827.957 4.042l3.007-2.332z" fill="#FBBC05" />
            <path d="M9 3.58c1.321 0 2.508.454 3.44 1.345l2.582-2.58C13.463.891 11.426 0 9 0A8.997 8.997 0 0 0 .957 4.958L3.964 7.29C4.672 5.163 6.656 3.58 9 3.58z" fill="#EA4335" />
          </svg>
        </SocialCircle>
      </div>

      <p className="mt-6 text-center text-[12px] leading-relaxed text-[#131535]/65">
        Ao continuar, você concorda com a
        <br />
        <span className="text-[#1D6FEA]">Política de Privacidade</span> e os{' '}
        <span className="text-[#1D6FEA]">Termos de Uso</span>.
      </p>
    </AuthShell>
  );
}

function SocialCircle({ label, onClick, children }: { label: string; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      className="w-14 h-14 rounded-full bg-[#F5F5F5] flex items-center justify-center active:scale-95 transition-transform"
    >
      {children}
    </button>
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

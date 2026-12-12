import { useEffect, useRef, useState } from 'react';
import { CaretLeft } from '@phosphor-icons/react/dist/csr/CaretLeft';
import { Eye, EyeOff, Loader2, Lock, Mail } from 'lucide-react';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { getRedirectUrl } from '@/lib/utils';
import { clearHomeEntrance, markHomeEntrance } from '@/lib/homeEntrance';
import { EMAIL_RE, LOGIN_PASSWORD_MIN, SIGNUP_PASSWORD_MIN } from '@/lib/authValidation';
import { AuthField } from './AuthField';

export type AuthTab = 'login' | 'signup';

/** Tempo de bloqueio do botão de login depois de "muitas tentativas". */
const LOCKOUT_MS = 5 * 60 * 1000;

const MSG = {
  emailRequired: 'Informe seu e-mail.',
  emailInvalid: 'E-mail inválido.',
  passwordRequired: 'Informe sua senha.',
  passwordMin: `Mínimo de ${SIGNUP_PASSWORD_MIN} caracteres`,
  confirmRequired: 'Confirme sua senha.',
  confirmMismatch: 'As senhas não são iguais.',
  badCredentials: 'E-mail ou senha incorretos. Tente novamente.',
  tooManyAttempts: 'Muitas tentativas. Tente de novo em 5 minutos.',
  emailTaken: 'Este e-mail já tem uma conta.',
  weakPassword: 'Essa senha não é segura. Escolha outra.',
  offline: 'Sem conexão.',
} as const;

/** Erro vindo do servidor, preso ao campo onde deve aparecer (some quando o usuário edita). */
type ServerError = { field: 'email' | 'password'; message: string } | null;

const isNetworkError = (error: { message?: string; name?: string }) =>
  !navigator.onLine ||
  error.name === 'AuthRetryableFetchError' ||
  /failed to fetch|network|load failed/i.test(error.message ?? '');

const isRateLimited = (error: { message?: string; status?: number }) =>
  error.status === 429 || /rate limit|too many/i.test(error.message ?? '');

interface AuthScreenProps {
  tab: AuthTab;
  onTabChange: (tab: AuthTab) => void;
  email: string;
  onEmailChange: (v: string) => void;
  password: string;
  onPasswordChange: (v: string) => void;
  onForgot: () => void;
  onLoginSuccess: () => void;
  onSignupSuccess: () => void;
  onNeedsVerification: (email: string, sendCode: boolean) => void;
  pendingSignupEmail: string;
  onBack: () => void;
}

export function AuthScreen({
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
  onBack,
}: AuthScreenProps) {
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [confirmPassword, setConfirmPassword] = useState('');
  const [touched, setTouched] = useState({ email: false, password: false, confirm: false });
  const [serverError, setServerError] = useState<ServerError>(null);
  const [locked, setLocked] = useState(false);
  const lockTimer = useRef<number | undefined>(undefined);

  const isLogin = tab === 'login';

  // Trocar entre entrar e criar conta recomeça o formulário (senha e e-mail ficam).
  useEffect(() => {
    setTouched({ email: false, password: false, confirm: false });
    setConfirmPassword('');
    setServerError(null);
  }, [tab]);

  useEffect(() => () => window.clearTimeout(lockTimer.current), []);

  const normalizedEmail = email.trim().toLowerCase();
  const emailValid = EMAIL_RE.test(normalizedEmail);
  const passwordValid = isLogin ? password.length >= LOGIN_PASSWORD_MIN : password.length >= SIGNUP_PASSWORD_MIN;
  const confirmValid = confirmPassword.length > 0 && confirmPassword === password;

  const emailError =
    serverError?.field === 'email'
      ? serverError.message
      : touched.email
        ? normalizedEmail.length === 0
          ? MSG.emailRequired
          : !emailValid
            ? MSG.emailInvalid
            : null
        : null;

  const passwordError =
    serverError?.field === 'password'
      ? serverError.message
      : touched.password && !passwordValid
        ? isLogin
          ? password.length === 0
            ? MSG.passwordRequired
            : `A senha deve ter no mínimo ${LOGIN_PASSWORD_MIN} caracteres.`
          : MSG.passwordMin
        : null;

  const confirmError =
    !isLogin && touched.confirm && !confirmValid
      ? confirmPassword.length === 0
        ? MSG.confirmRequired
        : MSG.confirmMismatch
      : null;

  const lockLogin = () => {
    setLocked(true);
    window.clearTimeout(lockTimer.current);
    lockTimer.current = window.setTimeout(() => setLocked(false), LOCKOUT_MS);
  };

  const handleLogin = async () => {
    // Marca antes: a sessão pode redirecionar para a Home antes de signInWithPassword resolver.
    markHomeEntrance();
    const { error } = await supabase.auth.signInWithPassword({ email: normalizedEmail, password });
    if (!error) {
      onLoginSuccess();
      return;
    }
    clearHomeEntrance();
    const msg = error.message.toLowerCase();
    if (isNetworkError(error)) {
      toast.error(MSG.offline);
    } else if (isRateLimited(error)) {
      setServerError({ field: 'password', message: MSG.tooManyAttempts });
      lockLogin();
    } else if (msg.includes('not confirmed') || (error as { code?: string }).code === 'email_not_confirmed') {
      // Conta criada mas e-mail nunca confirmado: manda um novo código e abre a tela de código.
      toast.info('Confirme seu e-mail para continuar.');
      onNeedsVerification(normalizedEmail, true);
    } else if (msg.includes('invalid')) {
      setServerError({ field: 'password', message: MSG.badCredentials });
    } else {
      toast.error(`Erro ao entrar: ${error.message}`);
    }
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
      if (isNetworkError(error)) {
        toast.error(MSG.offline);
      } else if (msg.includes('already')) {
        setServerError({ field: 'email', message: MSG.emailTaken });
      } else if (msg.includes('weak') || msg.includes('pwned') || msg.includes('compromised')) {
        setServerError({ field: 'password', message: MSG.weakPassword });
      } else if (/after (\d+) seconds/i.test(error.message) || isRateLimited(error)) {
        const secs = error.message.match(/after (\d+) seconds/i)?.[1];
        toast.error(secs ? `Aguarde ${secs} segundos para tentar novamente.` : 'Muitas tentativas. Aguarde um instante e tente novamente.');
      } else {
        toast.error(`Erro ao criar conta: ${error.message}`);
      }
      return;
    }
    // Com confirmação ligada, e-mail já cadastrado volta como usuário "falso" sem identities.
    if (data.user && data.user.identities?.length === 0) {
      setServerError({ field: 'email', message: MSG.emailTaken });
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
    if (submitting || locked) return;
    setTouched({ email: true, password: true, confirm: true });
    setServerError(null);
    if (!emailValid || !passwordValid || (!isLogin && !confirmValid)) return;
    setSubmitting(true);
    try {
      await (isLogin ? handleLogin() : handleSignup());
    } catch {
      clearHomeEntrance();
      toast.error(MSG.offline);
    } finally {
      setSubmitting(false);
    }
  };

  const edit = <T,>(setter: (v: T) => void) => (v: T) => {
    setter(v);
    if (serverError) setServerError(null);
  };

  const passwordToggle = (
    <button
      type="button"
      onClick={() => setShowPassword((v) => !v)}
      aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
      className="w-9 h-9 rounded-full flex items-center justify-center text-[#141530]"
    >
      {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
    </button>
  );

  const canSubmit = emailValid && (isLogin ? password.length > 0 : passwordValid && confirmValid);

  return (
    <form onSubmit={handleSubmit} noValidate className="flex flex-col w-full h-full bg-white">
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
        <h1 className="text-[24px] leading-[1.2] font-semibold text-[#141530]">
          {isLogin ? 'Entre na sua conta' : 'Crie sua conta'}
        </h1>
        <p className="mt-2 text-[14px] text-[#646464]">
          {isLogin ? 'Use o e-mail e a senha da sua conta WAI.' : 'Use seu e-mail e escolha uma senha.'}
        </p>

        <div className="mt-6 flex flex-col gap-4">
          <AuthField
            variant="sheet"
            label="E-mail"
            required
            type="email"
            inputMode="email"
            autoComplete="email"
            autoCapitalize="none"
            value={email}
            onValueChange={edit(onEmailChange)}
            onBlur={() => setTouched((t) => ({ ...t, email: true }))}
            icon={<Mail size={16} />}
            error={emailError}
          />
          <AuthField
            variant="sheet"
            label="Senha"
            required
            type={showPassword ? 'text' : 'password'}
            autoComplete={isLogin ? 'current-password' : 'new-password'}
            value={password}
            onValueChange={edit(onPasswordChange)}
            onBlur={() => setTouched((t) => ({ ...t, password: true }))}
            icon={<Lock size={16} />}
            valid={!isLogin && passwordValid}
            error={passwordError}
            success={!isLogin && passwordValid ? MSG.passwordMin : null}
            helper={isLogin ? undefined : MSG.passwordMin}
            rightSlot={passwordToggle}
          />
          {!isLogin && (
            <AuthField
              variant="sheet"
              label="Confirmar senha"
              required
              type={showPassword ? 'text' : 'password'}
              autoComplete="new-password"
              value={confirmPassword}
              onValueChange={setConfirmPassword}
              onBlur={() => setTouched((t) => ({ ...t, confirm: true }))}
              icon={<Lock size={16} />}
              valid={confirmValid}
              error={confirmError}
              rightSlot={passwordToggle}
            />
          )}
          {isLogin && (
            <button
              type="button"
              onClick={onForgot}
              className="self-start text-[14px] font-bold text-[#141530]"
            >
              Esqueceu a senha?
            </button>
          )}
        </div>
      </div>

      <div className="shrink-0">
        {!isLogin && (
          <p className="px-4 pb-3 text-center text-[12px] font-medium leading-[17.875px] text-[#646464]">
            Ao continuar, você concorda com a
            <br />
            <span className="text-[#3587F2] underline">Política de Privacidade</span> e os{' '}
            <span className="text-[#3587F2] underline">Termos de Uso.</span>
          </p>
        )}
        <p className="flex items-center justify-center gap-1 pb-4 text-[14px] text-[#636363]">
          {isLogin ? 'Não tem conta?' : 'Já tem uma conta?'}
          <button
            type="button"
            onClick={() => onTabChange(isLogin ? 'signup' : 'login')}
            className="font-bold text-[#141530]"
          >
            {isLogin ? 'Cadastre-se' : 'Entrar'}
          </button>
        </p>
        <div className="border-t border-[#E7E7EE] px-4 pt-4 pb-[max(env(safe-area-inset-bottom),16px)]">
          <button
            type="submit"
            disabled={submitting || locked || !canSubmit}
            className={cn(
              'w-full min-h-[48px] px-6 py-3 rounded-[16px] bg-[#9DCC36] text-[#141530] font-bold text-[16px] transition-all active:scale-[0.97] flex items-center justify-center gap-2',
              'disabled:bg-[#F5F5F5] disabled:text-[#141530]/50 disabled:active:scale-100',
            )}
          >
            {submitting && <Loader2 size={16} className="animate-spin" />}
            {isLogin ? 'Entrar' : 'Criar conta'}
          </button>
        </div>
      </div>
    </form>
  );
}

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Eye, EyeOff, Loader2, Lock, Mail } from 'lucide-react';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { getRedirectUrl } from '@/lib/utils';
import { clearHomeEntrance, markHomeEntrance } from '@/lib/homeEntrance';
import { EMAIL_RE, LOGIN_PASSWORD_MIN, SIGNUP_PASSWORD_MIN } from '@/lib/authValidation';
import { AuthField } from './AuthField';
import { PhotoCarousel } from './PhotoCarousel';

export type AuthTab = 'login' | 'signup';

/** Tempo de bloqueio do botão de login depois de "muitas tentativas". */
const LOCKOUT_MS = 5 * 60 * 1000;

const MSG = {
  emailRequired: 'Informe seu e-mail.',
  emailInvalid: 'Insira um e-mail válido.',
  passwordRequired: 'Informe sua senha.',
  passwordMin: `Mínimo de ${SIGNUP_PASSWORD_MIN} caracteres`,
  confirmRequired: 'Confirme sua senha.',
  confirmMismatch: 'As senhas não são iguais.',
  badCredentials: 'E-mail ou senha incorretos. Tente de novo.',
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
  onGoogle: () => void;
  onApple: () => void;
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
  onGoogle,
  onApple,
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

  return (
    <div className="flex flex-col w-full h-full bg-white">
      <PhotoCarousel className="h-[262px] shrink-0" />

      <div className="relative -mt-8 flex-1 min-h-0 overflow-y-auto rounded-t-[32px] bg-white px-4 pt-6 pb-[max(env(safe-area-inset-bottom),32px)] shadow-[0_-4px_16px_rgba(20,20,48,0.1)]">
        <div className="flex flex-col items-center gap-3">
          <img src="/Wai.svg" alt="WAI" className="w-14 h-14" draggable={false} />
          <h1 className="text-[22px] font-semibold text-[#141530] text-center">
            {isLogin ? 'Entre na sua conta WAI' : 'Crie sua conta WAI'}
          </h1>
        </div>

        <form onSubmit={handleSubmit} noValidate className="mt-6 flex flex-col gap-6">
          <div className="flex flex-col gap-4">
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
                className="self-end text-[14px] font-bold text-[#141530] underline underline-offset-4"
              >
                Esqueceu a senha?
              </button>
            )}
          </div>

          <button
            type="submit"
            disabled={submitting || locked}
            className={cn(
              'w-full min-h-[48px] px-6 py-3 rounded-[16px] bg-[#9DCC36] text-[#141530] font-bold text-[16px] transition-all active:scale-[0.97] flex items-center justify-center gap-2',
              'disabled:bg-[#EDEDED] disabled:text-[#141530]/40 disabled:active:scale-100',
            )}
          >
            {submitting && <Loader2 size={16} className="animate-spin" />}
            {isLogin ? 'Entre' : 'Criar conta'}
          </button>
        </form>

        <div className="mt-8 flex flex-col gap-6">
          <div className="flex items-center gap-3 px-6">
            <div className="flex-1 h-px bg-[#E7E7EE]" />
            <span className="text-[13px] font-semibold text-[#646464] whitespace-nowrap">
              {isLogin ? 'Ou entre com' : 'Ou crie com'}
            </span>
            <div className="flex-1 h-px bg-[#E7E7EE]" />
          </div>

          <div className="flex items-center justify-center gap-5">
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

          <p className="flex items-center justify-center gap-1 text-[14px] text-[#636363]">
            {isLogin ? 'Ainda não tem uma conta?' : 'Já tem uma conta?'}
            <button
              type="button"
              onClick={() => onTabChange(isLogin ? 'signup' : 'login')}
              className="font-bold text-[#141530]"
            >
              {isLogin ? 'Criar conta' : 'Entrar'}
            </button>
          </p>

          {!isLogin && (
            <p className="text-center text-[12px] font-medium leading-[17.875px] text-[#646464]">
              Ao continuar, você concorda com a
              <br />
              <span className="text-[#3587F2] underline">Política de Privacidade</span> e os{' '}
              <span className="text-[#3587F2] underline">Termos de Uso.</span>
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

function SocialCircle({ label, onClick, children }: { label: string; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      className="w-[59px] h-[59px] rounded-full bg-[#F6F6F6] flex items-center justify-center active:scale-95 transition-transform"
    >
      {children}
    </button>
  );
}

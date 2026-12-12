import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { toast } from 'sonner';
import { lovable } from '@/integrations/lovable';
import { markHomeEntrance } from '@/lib/homeEntrance';
import { AuthScreen, type AuthTab } from './AuthScreen';
import { ForgotPasswordFlow } from './ForgotPasswordFlow';
import { EmailOtpScreen } from './EmailOtpScreen';
import { WelcomeScreen } from './WelcomeScreen';

type Mode = 'welcome' | 'auth' | 'forgot' | 'verify';

interface AuthFlowProps {
  onLoginSuccess: () => void;
  onSignupSuccess: () => void;
  /** Há uma recuperação de senha em andamento (a sessão temporária não deve ir para a Home). */
  onRecoveryChange?: (active: boolean) => void;
}

export function AuthFlow({ onLoginSuccess, onSignupSuccess, onRecoveryChange }: AuthFlowProps) {
  const [mode, setMode] = useState<Mode>('welcome');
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
        {mode === 'welcome' && (
          <motion.div
            key="welcome"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.3 }}
            className="absolute inset-0"
          >
            <WelcomeScreen
              onApple={() => handleOAuth('apple')}
              onGoogle={() => handleOAuth('google')}
              onEmail={() => {
                setTab('login');
                setMode('auth');
              }}
            />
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
              onBack={() => setMode('welcome')}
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
            <ForgotPasswordFlow
              initialEmail={email}
              onBack={() => setMode('auth')}
              onRecoveryChange={(active) => onRecoveryChange?.(active)}
              onSuccess={onLoginSuccess}
            />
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

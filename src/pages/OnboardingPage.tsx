import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AnimatePresence } from 'framer-motion';
import { OnboardingFlow, type OnboardingData } from '@/components/auth/OnboardingFlow';
import { OnboardingLoading } from '@/components/auth/OnboardingLoading';
import { CreatorDone, CreatorIntro } from '@/components/auth/CreatorOnboarding';
import { TransitionsPreview } from '@/components/auth/TransitionsPreview';
import { useCircleTransition } from '@/components/auth/CircleTransition';
import { CreatorProfileFlow } from '@/components/auth/CreatorProfileFlow';
import { saveCreatorApplication, type CreatorApplicationInput } from '@/lib/creatorApplicationApi';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import { SELL_GOAL_ID } from '@/lib/goalOptions';
import { toast } from 'sonner';

type Phase =
  | 'flow'
  | 'saving'
  | 'creator-transition'
  | 'creator-intro'
  | 'creator-form'
  | 'creator-done'
  | 'finishing';

/** Cores dos círculos de transição (verde da marca e azul-marinho da tela final). */
const GREEN = '#9DCC36';
const NAVY = '#131535';

/** Passo (índice) da tela de @, para onde voltamos se o @ escolhido já estiver em uso. */
const USERNAME_STEP = 1;

const OnboardingPageContent = () => {
  const navigate = useNavigate();
  const { session, loading: authLoading, onboardingCompleted, refreshOnboardingStatus } = useAuth();
  const [phase, setPhase] = useState<Phase>('flow');
  const [pendingData, setPendingData] = useState<OnboardingData | null>(null);
  const [usernameError, setUsernameError] = useState<string | null>(null);
  const [resumeStep, setResumeStep] = useState(0);
  const targetRef = useRef('/');
  const { overlay, run: runCircle } = useCircleTransition();

  // Precisa estar autenticado (e-mail confirmado) para estar aqui.
  useEffect(() => {
    if (authLoading) return;
    if (!session) navigate('/login', { replace: true });
  }, [session, authLoading, navigate]);

  /** Salva o perfil. Devolve false (e volta ao formulário) se algo falhar. */
  const saveProfile = useCallback(
    async (data: OnboardingData): Promise<boolean> => {
      if (!session) {
        navigate('/', { replace: true });
        return false;
      }

      const fields = {
        name: data.name,
        username: data.username,
        birthdate: data.birthdate,
        gender: data.gender,
        interests: data.interests,
        goals: data.goals,
        onboarding_completed: true,
      };

      // O e-mail NÃO é enviado no update: ele já foi verificado e o banco bloqueia qualquer alteração.
      let { data: rows, error } = await supabase
        .from('profiles')
        .update(fields)
        .eq('user_id', session.user.id)
        .select('user_id');

      // Sem linha para atualizar (perfil ainda não criado para esta conta): cria com o e-mail verificado.
      if (!error && (!rows || rows.length === 0)) {
        console.warn('[Onboarding] perfil inexistente, criando para', session.user.id);
        ({ data: rows, error } = await supabase
          .from('profiles')
          .insert({ user_id: session.user.id, email: session.user.email ?? '', ...fields })
          .select('user_id'));
      }

      if (!error && (!rows || rows.length === 0)) {
        console.error('[Onboarding] nenhuma linha salva para', session.user.id);
        toast.error('Não foi possível salvar seu perfil. Tente novamente.');
        setPhase('flow');
        return false;
      }

      if (error) {
        console.error('[Onboarding] update error:', error);
        const isUsernameTaken =
          (error as { code?: string }).code === '23505' || /profiles_username_key/i.test(error.message || '');
        if (isUsernameTaken) {
          setUsernameError(`O @${data.username} já está em uso. Escolha outro.`);
          setResumeStep(USERNAME_STEP);
          toast.error('Este @ já está em uso. Escolha outro.');
        } else if (/maiores de 18/i.test(error.message || '')) {
          setResumeStep(0);
          toast.error('O WAI é para maiores de 18 anos.');
        } else {
          toast.error('Não foi possível salvar seu perfil. Tente novamente.');
        }
        setPhase('flow');
        return false;
      }

      // Atualiza o status no contexto para que o guard global não rebata o usuário.
      await refreshOnboardingStatus();

      // Retoma deep link salvo antes do signup (ex.: roteiro compartilhado).
      try {
        const saved = localStorage.getItem('post-onboarding-redirect');
        if (saved && saved.startsWith('/') && !saved.startsWith('//')) {
          targetRef.current = saved;
          localStorage.removeItem('post-onboarding-redirect');
        }
      } catch { /* noop */ }

      return true;
    },
    [session, navigate, refreshOnboardingStatus],
  );

  // Quem já concluiu o onboarding nunca deve ver o formulário de novo (ex.: página recarregada
  // ou remontada depois de salvar): segue para a home.
  useEffect(() => {
    if (authLoading || !session) return;
    if (onboardingCompleted === true && phase === 'flow') {
      navigate(targetRef.current, { replace: true });
    }
  }, [authLoading, session, onboardingCompleted, phase, navigate]);

  const handleComplete = (data: OnboardingData) => {
    setPendingData(data);
    setUsernameError(null);
    if (data.goals.includes(SELL_GOAL_ID)) {
      // Criador: círculo verde cobre o formulário e revela a intro de criador; o perfil é salvo por trás.
      // A fase 'creator-transition' mantém o formulário na tela (e o guard de onboarding quieto).
      setPhase('creator-transition');
      void runCircle({
        color: GREEN,
        ready: saveProfile(data),
        swap: () => setPhase('creator-intro'),
      });
    } else {
      // Demais: tela do avião e depois home.
      setPhase('saving');
    }
  };

  const handleLoadingComplete = useCallback(async () => {
    if (!pendingData) {
      navigate('/', { replace: true });
      return;
    }
    if (await saveProfile(pendingData)) navigate(targetRef.current, { replace: true });
  }, [pendingData, saveProfile, navigate]);

  const goHome = useCallback(async () => {
    // Garante que o contexto já sabe que o onboarding terminou antes de sair da página.
    await refreshOnboardingStatus();
    navigate(targetRef.current, { replace: true });
  }, [navigate, refreshOnboardingStatus]);

  /** Salva as respostas do criador. O botão do formulário mostra o loading enquanto isso roda. */
  const handleCreatorSubmit = useCallback(
    async (data: CreatorApplicationInput): Promise<boolean> => {
      if (!session) return false;
      if (await saveCreatorApplication(session.user.id, data)) {
        // Círculo azul-marinho cobre o formulário e revela a tela de "Tudo pronto".
        void runCircle({ color: NAVY, swap: () => setPhase('creator-done') });
        return true;
      }
      toast.error('Não foi possível enviar suas respostas. Tente novamente.');
      return false;
    },
    [session, runCircle],
  );

  return (
    <div className="w-full min-h-[100dvh] bg-background flex justify-center">
      <div className="w-full h-[100dvh] relative overflow-hidden">
        {phase === 'saving' && <OnboardingLoading onComplete={handleLoadingComplete} />}
        {phase === 'finishing' && (
          <OnboardingLoading onComplete={goHome} />
        )}

        {(phase === 'flow' || phase === 'creator-transition') && (
          <OnboardingFlow
            email={session?.user?.email ?? ''}
            onComplete={handleComplete}
            initialStep={resumeStep}
            initialData={pendingData ?? undefined}
            usernameError={usernameError}
          />
        )}

        <AnimatePresence mode="wait">
          {phase === 'creator-intro' && (
            <CreatorIntro
              key="creator-intro"
              onSkip={() => setPhase('finishing')}
              onStart={() => setPhase('creator-form')}
            />
          )}
          {phase === 'creator-form' && (
            <CreatorProfileFlow
              key="creator-form"
              onExit={() => setPhase('creator-intro')}
              onSubmit={handleCreatorSubmit}
            />
          )}
          {phase === 'creator-done' && (
            <CreatorDone key="creator-done" name={pendingData?.name ?? ''} onContinue={goHome} />
          )}
        </AnimatePresence>

        {overlay}
      </div>
    </div>
  );
};

/**
 * Só em desenvolvimento, sem login e sem salvar nada, repetindo em loop:
 * /onboarding?preview=loading (avião), creator-intro, creator-form, creator-done e transitions (as duas transições em loop).
 */
const OnboardingPage = () => {
  const [loop, setLoop] = useState(0);
  const preview = import.meta.env.DEV ? new URLSearchParams(window.location.search).get('preview') : null;
  if (preview === 'transitions') return <TransitionsPreview />;
  if (preview === 'creator-intro') {
    return (
      <div className="fixed inset-0 bg-background">
        <CreatorIntro onSkip={() => {}} onStart={() => {}} />
      </div>
    );
  }
  if (preview === 'creator-form') {
    return (
      <div className="fixed inset-0 bg-background">
        <CreatorProfileFlow
          onExit={() => {}}
          onSubmit={() => new Promise<boolean>((resolve) => setTimeout(() => resolve(true), 3000))}
        />
      </div>
    );
  }
  if (preview === 'creator-done') {
    return (
      <div className="fixed inset-0 bg-background">
        <CreatorDone name="André" onContinue={() => {}} />
      </div>
    );
  }
  if (preview === 'loading') {
    return (
      <div className="fixed inset-0 bg-background">
        <OnboardingLoading key={loop} onComplete={() => setLoop((n) => n + 1)} />
      </div>
    );
  }
  return <OnboardingPageContent />;
};

export default OnboardingPage;

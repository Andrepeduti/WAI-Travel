import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AnimatePresence } from 'framer-motion';
import { OnboardingFlow, type OnboardingData } from '@/components/auth/OnboardingFlow';
import { OnboardingLoading } from '@/components/auth/OnboardingLoading';
import { CreatorDone, CreatorIntro, CreatorTransition } from '@/components/auth/CreatorOnboarding';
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
  | 'creator-saving'
  | 'creator-done'
  | 'finishing';

/** Passo (índice) da tela de @, para onde voltamos se o @ escolhido já estiver em uso. */
const USERNAME_STEP = 1;

const OnboardingPage = () => {
  const navigate = useNavigate();
  const { session, loading: authLoading, onboardingCompleted, refreshOnboardingStatus } = useAuth();
  const [phase, setPhase] = useState<Phase>('flow');
  const [pendingData, setPendingData] = useState<OnboardingData | null>(null);
  const [usernameError, setUsernameError] = useState<string | null>(null);
  const [resumeStep, setResumeStep] = useState(0);
  const [creatorData, setCreatorData] = useState<CreatorApplicationInput | null>(null);
  const targetRef = useRef('/');
  const savePromiseRef = useRef<Promise<boolean> | null>(null);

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
      // Criador: só a tela de transição do perfil de criador; o perfil é salvo por trás.
      savePromiseRef.current = saveProfile(data);
      setPhase('creator-transition');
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

  const handleTransitionDone = useCallback(async () => {
    const ok = await savePromiseRef.current;
    if (ok) setPhase('creator-intro');
  }, []);

  const handleCreatorSubmit = (data: CreatorApplicationInput) => {
    setCreatorData(data);
    setPhase('creator-saving');
  };

  // Termina a animação do avião; só avança se as respostas do criador foram salvas.
  const handleCreatorSaved = useCallback(async () => {
    if (!session || !creatorData) {
      setPhase('creator-form');
      return;
    }
    if (await saveCreatorApplication(session.user.id, creatorData)) {
      setPhase('creator-done');
    } else {
      toast.error('Não foi possível enviar suas respostas. Tente novamente.');
      setPhase('creator-form');
    }
  }, [session, creatorData]);

  return (
    <div className="w-full min-h-[100dvh] bg-background flex justify-center">
      <div className="w-full h-[100dvh] relative overflow-hidden">
        {phase === 'saving' && <OnboardingLoading onComplete={handleLoadingComplete} />}
        {phase === 'creator-saving' && <OnboardingLoading onComplete={handleCreatorSaved} />}
        {phase === 'finishing' && (
          <OnboardingLoading onComplete={goHome} />
        )}

        {phase === 'flow' && (
          <OnboardingFlow
            email={session?.user?.email ?? ''}
            onComplete={handleComplete}
            initialStep={resumeStep}
            initialData={pendingData ?? undefined}
            usernameError={usernameError}
          />
        )}

        <AnimatePresence mode="wait">
          {phase === 'creator-transition' && (
            <CreatorTransition key="creator-transition" onDone={handleTransitionDone} />
          )}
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
              initialData={creatorData}
              onExit={() => setPhase('creator-intro')}
              onSubmit={handleCreatorSubmit}
            />
          )}
          {phase === 'creator-done' && (
            <CreatorDone key="creator-done" name={pendingData?.name ?? ''} onContinue={goHome} />
          )}
        </AnimatePresence>
      </div>
    </div>
  );
};

export default OnboardingPage;

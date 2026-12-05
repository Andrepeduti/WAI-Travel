import { useEffect, useState } from 'react';
import { OnboardingFlow } from './OnboardingFlow';
import { CreatorDone, CreatorIntro } from './CreatorOnboarding';
import { CreatorProfileFlow } from './CreatorProfileFlow';
import { useCircleTransition } from './CircleTransition';

type Stage = 'flow' | 'intro' | 'form' | 'done';

/** Só em desenvolvimento: repete em loop as duas transições (verde -> intro de criador, azul -> tudo pronto). */
export function TransitionsPreview() {
  const [stage, setStage] = useState<Stage>('flow');
  const [round, setRound] = useState(0);
  const { overlay, run } = useCircleTransition();

  useEffect(() => {
    const t = window.setTimeout(() => {
      if (stage === 'flow') void run({ color: '#9DCC36', swap: () => setStage('intro') });
      else if (stage === 'intro') setStage('form');
      else if (stage === 'form') void run({ color: '#131535', swap: () => setStage('done') });
      else {
        setStage('flow');
        setRound((n) => n + 1);
      }
    }, stage === 'flow' ? 1500 : stage === 'intro' ? 3500 : stage === 'form' ? 1500 : 5500);
    return () => window.clearTimeout(t);
  }, [stage, run]);

  return (
    <div className="fixed inset-0 bg-background overflow-hidden">
      {stage === 'flow' && (
        <OnboardingFlow key={round} email="" onComplete={() => {}} initialStep={3} initialData={{ name: 'André' }} />
      )}
      {stage === 'intro' && <CreatorIntro onSkip={() => {}} onStart={() => {}} />}
      {stage === 'form' && <CreatorProfileFlow onExit={() => {}} onSubmit={() => true} />}
      {stage === 'done' && <CreatorDone name="André" onContinue={() => {}} />}
      {overlay}
    </div>
  );
}

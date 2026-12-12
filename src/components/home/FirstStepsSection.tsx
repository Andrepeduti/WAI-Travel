import { Check } from 'lucide-react';
import { useFirstSteps, type FirstStep } from '@/hooks/useFirstSteps';
import type { FirstStepId } from '@/lib/firstSteps';
import buyMascot from '@/assets/first-steps/buy.svg';
import followMascot from '@/assets/first-steps/follow.svg';
import planMascot from '@/assets/first-steps/plan.svg';
import inviteMascot from '@/assets/first-steps/invite.svg';
import profileMascot from '@/assets/first-steps/profile.svg';
import publishMascot from '@/assets/first-steps/publish.svg';
import earningsMascot from '@/assets/first-steps/earnings.svg';
import chevron from '@/assets/first-steps/chevron.svg';

interface StepContent {
  title: string;
  subtitle: string;
  mascot: string;
  /** Largura do mascote no Figma (altura fixa de 52px). */
  mascotWidth: number;
}

const STEP_CONTENT: Record<FirstStepId, StepContent> = {
  buy: { title: 'Compre um roteiro', subtitle: 'Dicas reais de quem já foi', mascot: buyMascot, mascotWidth: 43.3 },
  follow: { title: 'Siga viajantes', subtitle: 'Pessoas com os seus interesses', mascot: followMascot, mascotWidth: 38.9 },
  plan: { title: 'Monte sua viagem', subtitle: 'Roteiro sob medida, do seu jeito', mascot: planMascot, mascotWidth: 44.2 },
  invite: { title: 'Convide amigos', subtitle: 'Recompensas a cada indicação', mascot: inviteMascot, mascotWidth: 43.3 },
  profile: { title: 'Complete seu perfil', subtitle: 'Perfis completos vendem mais', mascot: profileMascot, mascotWidth: 38.9 },
  publish: { title: 'Publique um roteiro', subtitle: 'Você define quanto cobrar', mascot: publishMascot, mascotWidth: 43.3 },
  earnings: { title: 'Receba os ganhos', subtitle: 'Dinheiro direto na sua conta', mascot: earningsMascot, mascotWidth: 45.1 },
  inviteCreator: { title: 'Indique um amigo criador', subtitle: 'Cresça a comunidade viajante', mascot: inviteMascot, mascotWidth: 43.3 },
};

interface FirstStepsSectionProps {
  /** Abre o fluxo do passo (Explorar, Criar roteiro, Convidar amigos...). */
  onOpenStep?: (id: FirstStepId) => void;
}

function StepCard({ step, onOpen }: { step: FirstStep; onOpen: () => void }) {
  const content = STEP_CONTENT[step.id];
  const done = step.state === 'done';

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={onOpen}
      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onOpen(); } }}
      className={`relative flex w-[300px] flex-shrink-0 snap-start items-center gap-3 rounded-2xl bg-white py-3 pl-4 pr-3 text-left transition-transform active:scale-[0.98] ${done ? 'opacity-60' : ''}`}
    >
      <div className="flex h-[52px] w-[44px] flex-shrink-0 items-center justify-center">
        <img src={content.mascot} alt="" style={{ height: 52, width: content.mascotWidth }} className={done ? 'grayscale' : ''} />
      </div>

      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <p className="truncate text-[14px] font-semibold leading-[normal] text-[#141530]">{content.title}</p>
        <p className="text-[12px] font-medium leading-[normal] text-[#646464]">{content.subtitle}</p>
      </div>

      <div className={`flex flex-shrink-0 items-center justify-center rounded-[20px] p-2 ${done ? 'bg-[#E7E7EE]' : 'bg-[#9DCC36]'}`}>
        {done
          ? <Check size={16} strokeWidth={3} className="text-[#646464]" aria-label="Concluído" />
          : <img src={chevron} alt="" width={16} height={16} />}
      </div>
    </div>
  );
}

const SHIMMER = 'animate-shimmer bg-[length:200%_100%] bg-[linear-gradient(90deg,#E7E7EE_25%,#F7F7FA_50%,#E7E7EE_75%)]';

/** Shimmer com o mesmo layout do módulo (título, barra e cards), enquanto carrega. */
function FirstStepsSkeleton() {
  return (
    <section className="flex flex-col gap-3 px-4 pt-5 pb-4" aria-busy aria-label="Carregando primeiros passos">
      <div className="flex items-center justify-between">
        <div className={`h-4 w-[123px] rounded-full ${SHIMMER}`} />
        <div className={`h-[14px] w-[39px] rounded-full ${SHIMMER}`} />
      </div>
      <div className={`h-[6px] w-full rounded-full ${SHIMMER}`} />
      <div className="-mr-4 flex gap-2 overflow-hidden pr-4">
        {[0, 1].map((i) => (
          <div key={i} className={`h-[76px] w-[300px] flex-shrink-0 rounded-2xl ${SHIMMER}`} />
        ))}
      </div>
    </section>
  );
}

/** "Comece por aqui": próximos passos do viajante/criador, logo abaixo da busca da Home. */
export function FirstStepsSection({ onOpenStep }: FirstStepsSectionProps) {
  const { track, steps, completedCount, total, loading } = useFirstSteps();
  if (loading) return <FirstStepsSkeleton />;
  if (!track || steps.length === 0) return null;

  // O contador começa em "0 de 4", mas a barra já nasce com o 1º trecho (1/4) preenchido.
  const progress = Math.min(completedCount + 1, total) / total;

  return (
    <section className="flex flex-col gap-3 px-4 pt-5 pb-4">
      <div className="flex items-center justify-between">
        <h2 className="text-[16px] font-semibold leading-[normal] text-[#141530]">Comece por aqui</h2>
        <span className="text-[14px] font-normal leading-[normal] text-[#646464]">{completedCount} de {total}</span>
      </div>

      <div
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={total}
        aria-valuenow={completedCount}
        className="h-[6px] w-full overflow-hidden rounded-full bg-[#E7E7EE]"
      >
        <div className="h-full rounded-full bg-[#9DCC36] transition-[width] duration-500" style={{ width: `${progress * 100}%` }} />
      </div>

      {/* Carrossel que sangra à direita, como os demais da Home */}
      <div className="-mr-4 flex snap-x gap-2 overflow-x-auto pr-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {steps.map((step) => (
          <StepCard
            key={step.id}
            step={step}
            onOpen={() => onOpenStep?.(step.id)}
          />
        ))}
      </div>
    </section>
  );
}

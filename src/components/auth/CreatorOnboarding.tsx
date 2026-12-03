import { useEffect } from 'react';
import { motion } from 'framer-motion';
import { BarChart3, HandCoins, Users, type LucideIcon } from 'lucide-react';

/* ------------------------------ Transição --------------------------------- */

const TRANSITION_MS = 2200;

/** Tela de transição (fundo verde -> escuro) entre o onboarding e o perfil de criador. */
export function CreatorTransition({ onDone }: { onDone: () => void }) {
  useEffect(() => {
    const t = window.setTimeout(onDone, TRANSITION_MS);
    return () => window.clearTimeout(t);
  }, [onDone]);

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.4 }}
      className="absolute inset-0 flex flex-col items-center justify-center px-8 text-center"
      style={{
        background: 'linear-gradient(180deg, #9DCC36 0%, #A0CF3C 36%, #5F7F3B 68%, #2F3B33 100%)',
      }}
    >
      <motion.img
        src="/Wai.svg"
        alt=""
        draggable={false}
        className="w-16 h-16 rounded-full shadow-[0_12px_32px_-10px_rgba(19,21,53,0.5)]"
        initial={{ scale: 0.6, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
      />
      <motion.h1
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, delay: 0.25 }}
        className="mt-6 text-[26px] leading-[1.15] font-extrabold tracking-[-0.02em] text-[#131535]"
      >
        Vamos montar seu
        <br />
        perfil de criador
      </motion.h1>
      <motion.p
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.5, delay: 0.5 }}
        className="mt-3 text-[15px] text-[#131535]/70"
      >
        É rapidinho, prometemos.
      </motion.p>
    </motion.div>
  );
}

/* -------------------------------- Intro ----------------------------------- */

const BENEFITS: { icon: LucideIcon; title: string; description: string }[] = [
  {
    icon: HandCoins,
    title: 'Ganhar dinheiro com seus roteiros',
    description: 'Defina o preço e receba por cada venda.',
  },
  {
    icon: Users,
    title: 'Alcançar milhares de viajantes',
    description: 'Seus roteiros ficam disponíveis para milhares de viajantes no app.',
  },
  {
    icon: BarChart3,
    title: 'Acompanhar suas vendas',
    description: 'Consulte suas vendas e acompanhe seus resultados pelo painel do criador.',
  },
];

interface CreatorIntroProps {
  /** "Criar depois": segue para a home. */
  onSkip: () => void;
  /** "Começar agora": abre o formulário do perfil de criador. */
  onStart: () => void;
}

export function CreatorIntro({ onSkip, onStart }: CreatorIntroProps) {
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.4 }}
      className="absolute inset-0 flex flex-col bg-white"
    >
      <div className="flex-1 min-h-0 overflow-y-auto px-5 pt-[max(env(safe-area-inset-top),24px)] pb-4">
        <h1 className="mt-6 text-[26px] leading-[1.15] font-bold tracking-[-0.02em] text-[#131535]">
          Vamos começar seu perfil de criador?
        </h1>
        <p className="mt-2 text-[14px] leading-snug text-[#131535]/60">
          A seguir, responda algumas perguntas sobre você e suas viagens para dar o próximo passo na WAI.
        </p>

        <div className="mt-6 flex justify-center">
          <img
            src="/cardsnew.png"
            alt="Exemplos de cards de roteiros publicados"
            className="w-full h-auto object-contain drop-shadow-[0px_4px_16px_rgba(0,0,0,0.15)]"
            draggable={false}
          />
        </div>

        <h2 className="mt-6 text-[15px] font-semibold text-[#131535]">Como criador no WAI, você pode:</h2>
        <ul className="mt-3">
          {BENEFITS.map(({ icon: Icon, title, description }, i) => (
            <li
              key={title}
              className={`flex items-start gap-3 py-4 ${i > 0 ? 'border-t border-[#131535]/10' : ''}`}
            >
              <Icon size={24} strokeWidth={1.6} className="mt-0.5 shrink-0 text-[#131535]" />
              <div>
                <p className="text-[15px] font-semibold text-[#131535]">{title}</p>
                <p className="mt-0.5 text-[13px] leading-snug text-[#131535]/60">{description}</p>
              </div>
            </li>
          ))}
        </ul>
      </div>

      <div className="px-5 pt-4 pb-[max(env(safe-area-inset-bottom),24px)] border-t border-[#131535]/10 flex gap-3">
        <button
          type="button"
          onClick={onSkip}
          className="flex-1 h-14 rounded-2xl border-[1.5px] border-[#131535] text-[#131535] font-bold text-[15px] active:bg-[#131535]/5"
        >
          Criar depois
        </button>
        <button
          type="button"
          onClick={onStart}
          className="flex-1 h-14 rounded-2xl bg-[#9DCC36] text-[#0A0A0A] font-bold text-[15px] active:scale-[0.99] transition-transform"
        >
          Começar agora
        </button>
      </div>
    </motion.div>
  );
}

/* -------------------------------- Final ----------------------------------- */

/** Tela final do onboarding de criador (depois do avião, com os dados já salvos). */
export function CreatorDone({ name, onContinue }: { name: string; onContinue: () => void }) {
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.4 }}
      className="absolute inset-0 flex flex-col bg-[#131535]"
    >
      <div className="flex-1 min-h-0 flex flex-col items-center justify-center px-8 text-center">
        <div className="relative flex items-center justify-center">
          {/* Aura verde circular atrás do mascote */}
          <div
            aria-hidden
            className="absolute w-[340px] h-[340px] rounded-full pointer-events-none"
            style={{
              background:
                'radial-gradient(circle at center, rgba(157,204,54,0.38) 0%, rgba(157,204,54,0.16) 38%, rgba(157,204,54,0) 70%)',
            }}
          />
          <motion.img
            src="/WAI-notebook.svg"
            alt=""
            draggable={false}
            className="relative w-[200px] h-auto object-contain"
            initial={{ scale: 0.8, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
          />
        </div>
        <motion.h1
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.2 }}
          className="mt-8 text-[30px] leading-[1.15] font-bold tracking-[-0.02em] text-white break-words max-w-full"
        >
          Tudo pronto,
          <br />
          {name || 'viajante'}!
        </motion.h1>
        <motion.p
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.5, delay: 0.4 }}
          className="mt-4 text-[14px] leading-snug text-white/85 max-w-[300px]"
        >
          Seu perfil está pronto para criar experiências, descobrir novos destinos e construir uma comunidade.
        </motion.p>
      </div>

      <div className="px-5 pb-[max(env(safe-area-inset-bottom),24px)]">
        <button
          type="button"
          onClick={onContinue}
          className="w-full h-14 rounded-2xl bg-[#9DCC36] text-[#0A0A0A] font-bold text-[16px] active:scale-[0.99] transition-transform"
        >
          Começar a explorar
        </button>
      </div>
    </motion.div>
  );
}

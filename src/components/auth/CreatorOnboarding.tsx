import { useState, type ReactNode } from 'react';
import { motion } from 'framer-motion';
import { BarChart3, HandCoins, Loader2, Users, type LucideIcon } from 'lucide-react';

const EASE = [0.22, 1, 0.36, 1] as const;

/** Entrada de um bloco (fade + subida) dentro da sequência escalonada das telas pós-transição. */
function Enter({
  delay,
  y = 16,
  scale = 1,
  className,
  children,
}: {
  delay: number;
  y?: number;
  scale?: number;
  className?: string;
  children: ReactNode;
}) {
  return (
    <motion.div
      className={className}
      initial={{ opacity: 0, y, scale }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.45, delay, ease: EASE }}
    >
      {children}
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
  /** "Fazer depois": segue para a home. */
  onSkip: () => void;
  /** "Começar agora": abre o formulário do perfil de criador. */
  onStart: () => void;
}

export function CreatorIntro({ onSkip, onStart }: CreatorIntroProps) {
  return (
    <div className="absolute inset-0 flex flex-col bg-[#F3F3F3]">
      <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden px-6 pt-[max(env(safe-area-inset-top),24px)] pb-4">
        <Enter delay={0.15}>
          <h1 className="mt-6 text-[24px] leading-[1.15] font-semibold tracking-[-0.02em] text-[#131535]">
            Vamos começar seu perfil de criador?
          </h1>
          <p className="mt-2 text-[14px] leading-snug text-[#131535]/60">
            A seguir, responda algumas perguntas sobre você e suas viagens para dar o próximo passo na WAI.
          </p>
        </Enter>

        <Enter delay={0.05} y={48} scale={0.88} className="mt-6 flex justify-center">
          <img
            src="/cardsnew.png"
            alt="Exemplos de cards de roteiros publicados"
            className="w-full h-auto object-contain drop-shadow-[0px_4px_16px_rgba(0,0,0,0.15)]"
            draggable={false}
          />
        </Enter>

        <Enter delay={0.3}>
          <h2 className="mt-6 text-[16px] font-semibold text-[#131535]">Como criador no WAI, você pode:</h2>
          <ul className="mt-3">
            {BENEFITS.map(({ icon: Icon, title, description }, i) => (
              <li
                key={title}
                className={`flex items-start gap-3 py-4 ${i > 0 ? 'border-t border-[#DDDDDD]' : ''}`}
              >
                <Icon size={24} strokeWidth={1.6} className="mt-0.5 shrink-0 text-[#131535]" />
                <div>
                  <p className="text-[16px] font-semibold text-[#131535]">{title}</p>
                  <p className="mt-0.5 text-[14px] leading-snug text-[#131535]/60">{description}</p>
                </div>
              </li>
            ))}
          </ul>
        </Enter>
      </div>

      <Enter delay={0.4} y={0} className="px-6 pt-4 pb-[max(env(safe-area-inset-bottom),24px)] border-t border-[#DDDDDD] flex gap-3">
        <button
          type="button"
          onClick={onSkip}
          className="flex-1 h-14 rounded-2xl border-[1.5px] border-[#131535] text-[#131535] font-bold text-[16px] active:bg-[#131535]/5"
        >
          Fazer depois
        </button>
        <button
          type="button"
          onClick={onStart}
          className="flex-1 h-14 rounded-2xl bg-[#9DCC36] text-[#0A0A0A] font-bold text-[16px] active:scale-[0.99] transition-transform"
        >
          Começar agora
        </button>
      </Enter>
    </div>
  );
}

/* -------------------------------- Final ----------------------------------- */

/** Tela final do onboarding de criador (depois do envio, com os dados já salvos). */
export function CreatorDone({ name, onContinue }: { name: string; onContinue: () => void | Promise<void> }) {
  const [busy, setBusy] = useState(false);

  // Mostra o loading enquanto a saída da tela (atualizar o status e navegar) não termina.
  const handleContinue = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await onContinue();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="absolute inset-0 flex flex-col bg-[#131535]">
      <div className="flex-1 min-h-0 flex flex-col items-center justify-center px-8 text-center">
        <div className="relative flex items-center justify-center">
          {/* Aura verde circular atrás do mascote: entra e pulsa duas vezes */}
          <motion.div
            aria-hidden
            className="absolute w-[340px] h-[340px] rounded-full pointer-events-none"
            style={{
              background:
                'radial-gradient(circle at center, rgba(157,204,54,0.38) 0%, rgba(157,204,54,0.16) 38%, rgba(157,204,54,0) 70%)',
            }}
            initial={{ opacity: 0, scale: 0.6 }}
            animate={{ opacity: 1, scale: [0.6, 1, 1.06, 1, 1.06, 1] }}
            transition={{
              opacity: { duration: 0.5, delay: 0.05, ease: EASE },
              scale: { duration: 3.35, delay: 0.05, times: [0, 0.164, 0.373, 0.582, 0.791, 1], ease: [EASE, 'easeInOut', 'easeInOut', 'easeInOut', 'easeInOut'] },
            }}
          />
          {/* Mascote: sobe com um leve "pop" e depois flutua */}
          <motion.img
            src="/WAI-notebook.svg"
            alt=""
            draggable={false}
            className="relative w-[200px] h-auto object-contain"
            initial={{ opacity: 0, scale: 0.6, y: 24 }}
            animate={{ opacity: 1, scale: 1, y: [24, 0, -6, 0, -6, 0] }}
            transition={{
              opacity: { duration: 0.35, delay: 0.15, ease: EASE },
              scale: { duration: 0.5, delay: 0.15, ease: [0.34, 1.56, 0.64, 1] },
              y: { duration: 3.3, delay: 0.15, times: [0, 0.152, 0.364, 0.576, 0.788, 1], ease: [EASE, 'easeInOut', 'easeInOut', 'easeInOut', 'easeInOut'] },
            }}
          />
        </div>
        <Enter delay={0.35} className="mt-8">
          <h1 className="text-[30px] leading-[1.15] font-bold tracking-[-0.02em] text-white break-words max-w-full">
            Tudo pronto,
            <br />
            {name || 'viajante'}!
          </h1>
        </Enter>
        <Enter delay={0.45} className="mt-4 -mx-6">
          <p className="text-[14px] leading-snug text-white/85">
            Seu perfil está pronto para criar experiências,
            <br />
            descobrir novos destinos e construir uma comunidade.
          </p>
        </Enter>
      </div>

      <Enter delay={0.6} className="px-5 pb-[max(env(safe-area-inset-bottom),24px)]">
        <button
          type="button"
          onClick={handleContinue}
          disabled={busy}
          className="w-full h-14 rounded-2xl bg-[#9DCC36] text-[#0A0A0A] font-bold text-[16px] active:scale-[0.97] transition-transform flex items-center justify-center gap-2"
        >
          {busy && <Loader2 size={18} className="animate-spin" />}
          Começar a explorar
        </button>
      </Enter>
    </div>
  );
}

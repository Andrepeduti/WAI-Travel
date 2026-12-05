import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { motion } from 'framer-motion';

/** Tempos da transição do Figma: o círculo cresce (com um respiro inicial) e depois some em fade. */
const COVER_DELAY_S = 0.1;
const COVER_S = 0.45;
const REVEAL_S = 0.3;
const COVER_TOTAL_MS = (COVER_DELAY_S + COVER_S) * 1000;
const ORIGIN = '50% 88%'; // perto do botão principal, de onde o círculo "nasce"

type OverlayState = { color: string; mode: 'cover' | 'reveal' } | null;

function CircleOverlay({ color, mode }: NonNullable<OverlayState>) {
  return mode === 'cover' ? (
    <motion.div
      key="cover"
      aria-hidden
      className="absolute inset-0 z-50"
      style={{ backgroundColor: color }}
      initial={{ clipPath: `circle(0% at ${ORIGIN})` }}
      animate={{ clipPath: `circle(150% at ${ORIGIN})` }}
      transition={{ duration: COVER_S, delay: COVER_DELAY_S, ease: [0.65, 0, 0.35, 1] }}
    />
  ) : (
    <motion.div
      key="reveal"
      aria-hidden
      className="absolute inset-0 z-50 pointer-events-none"
      style={{ backgroundColor: color }}
      initial={{ opacity: 1 }}
      animate={{ opacity: 0 }}
      transition={{ duration: REVEAL_S, ease: [0.22, 1, 0.36, 1] }}
    />
  );
}

interface RunOptions {
  color: string;
  /** Troca a tela por baixo do círculo (chamado quando ele já cobriu tudo). */
  swap: () => void;
  /** Espera algo terminar (ex.: salvar o perfil) antes de trocar; false cancela a troca. */
  ready?: Promise<boolean>;
}

/**
 * Transição "círculo que cobre a tela": o círculo cresce sobre a tela atual, a troca acontece
 * por baixo dele e ele some revelando a próxima tela. Renderize `overlay` dentro do container
 * (relative) e chame `run` quando o usuário confirmar a ação.
 */
export function useCircleTransition(): { overlay: ReactNode; run: (options: RunOptions) => Promise<void> } {
  const [state, setState] = useState<OverlayState>(null);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const run = useCallback(async ({ color, swap, ready }: RunOptions) => {
    const wait = (ms: number) => new Promise((r) => window.setTimeout(r, ms));
    setState({ color, mode: 'cover' });
    const [ok] = await Promise.all([ready ?? Promise.resolve(true), wait(COVER_TOTAL_MS)]);
    if (!mounted.current) return;
    if (ok) swap();
    setState({ color, mode: 'reveal' });
    await wait(REVEAL_S * 1000);
    if (mounted.current) setState(null);
  }, []);

  return { overlay: state && <CircleOverlay {...state} />, run };
}

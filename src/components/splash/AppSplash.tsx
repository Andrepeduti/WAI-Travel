import { useEffect, useMemo, useState } from 'react';
import { animate, motion, useMotionValue, useReducedMotion, useTransform } from 'framer-motion';

const SPLASH_BG = '#131535';
const WAI_GREEN = '#9DCC36';
const LOGO_SIZE = 104; // diâmetro do círculo do logo (px)

const HOLD_MS = 1100; // tempo com o logo parado antes de expandir
const EXPAND_S = 0.95; // duração da expansão

/**
 * Splash do app: o logo do WAI aparece centralizado, depois o círculo verde
 * se expande e "abre" a primeira tela (que já está montada por baixo).
 */
export function AppSplash() {
  const [done, setDone] = useState(false);
  const reduceMotion = useReducedMotion();
  const progress = useMotionValue(0); // 0 = logo parado, 1 = tela totalmente aberta

  const maxRadius = useMemo(() => {
    if (typeof window === 'undefined') return 1000;
    return Math.hypot(window.innerWidth, window.innerHeight) / 2 + 24;
  }, []);
  const startRadius = LOGO_SIZE / 2;

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const controls = animate(progress, 1, {
        duration: reduceMotion ? 0.35 : EXPAND_S,
        ease: [0.65, 0, 0.35, 1],
        onComplete: () => setDone(true),
      });
      return () => controls.stop();
    }, HOLD_MS);
    return () => window.clearTimeout(timer);
  }, [progress, reduceMotion]);

  const radius = useTransform(progress, [0, 1], [startRadius, maxRadius]);
  // Camada navy com um "buraco" circular que acompanha o círculo do logo.
  // Enquanto o logo está parado (progress 0) não há furo; ele só abre quando a expansão começa.
  const holeRadius = useTransform(progress, [0, 0.001, 1], [0, startRadius - 2, maxRadius]);
  const mask = useTransform(
    holeRadius,
    (r) => `radial-gradient(circle at 50% 50%, transparent ${r}px, #000 ${r + 1}px)`,
  );
  const discScale = useTransform(radius, (r) => r / startRadius);
  // O disco só aparece quando a expansão começa; parado, só o SVG do logo é visível.
  const discOpacity = useTransform(progress, [0, 0.001, 0.55, 1], [0, 1, 0.9, 0]);
  const balloonOpacity = useTransform(progress, [0, 0.3], [1, 0]);
  const fadeOpacity = useTransform(progress, [0, 1], [1, 0]); // reduced motion

  if (done) return null;

  const centered = {
    width: LOGO_SIZE,
    height: LOGO_SIZE,
    marginLeft: -LOGO_SIZE / 2,
    marginTop: -LOGO_SIZE / 2,
  };

  return (
    <div className="fixed inset-0 z-[9999] pointer-events-none" aria-hidden>
      <motion.div
        className="absolute inset-0"
        style={
          reduceMotion
            ? { backgroundColor: SPLASH_BG, opacity: fadeOpacity }
            : { backgroundColor: SPLASH_BG, maskImage: mask, WebkitMaskImage: mask }
        }
      />
      <motion.div
        className="absolute left-1/2 top-1/2"
        style={centered}
        initial={{ scale: 0.7, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
      >
        <motion.div
          className="relative w-full h-full"
          style={{ scale: reduceMotion ? 1 : discScale }}
        >
          {/* Disco verde: só aparece quando a expansão começa (1px menor que o logo p/ não vazar borda) */}
          <motion.div
            className="absolute inset-px rounded-full"
            style={{
              backgroundColor: WAI_GREEN,
              opacity: reduceMotion ? 0 : discOpacity,
            }}
          />
          <motion.div
            style={{ opacity: reduceMotion ? fadeOpacity : balloonOpacity }}
            className="absolute inset-0"
          >
            <img src="/Wai.svg" alt="" draggable={false} className="w-full h-full block" />
          </motion.div>
        </motion.div>
      </motion.div>
    </div>
  );
}

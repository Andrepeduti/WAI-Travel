import type { ReactNode } from 'react';
import { motion } from 'framer-motion';

const EASE = [0.22, 1, 0.36, 1] as const;

interface HomeEntranceProps {
  /** false = renderiza sem animação (uso normal da Home). */
  enabled: boolean;
  /** true = segura a entrada (bloco invisível) até tudo que aparece junto estar carregado. */
  hold?: boolean;
  /** Atraso em segundos dentro da sequência de entrada. */
  delay?: number;
  /** Deslocamento inicial (px) de onde o bloco "sobe"/"entra". */
  y?: number;
  x?: number;
  tag?: 'div' | 'main';
  className?: string;
  children: ReactNode;
}

/** Entrada escalonada dos blocos da Home após o login (fade + deslize). */
export function HomeEntrance({ enabled, hold = false, delay = 0, y = 0, x = 0, tag = 'div', className, children }: HomeEntranceProps) {
  const Tag = tag === 'main' ? motion.main : motion.div;
  if (!enabled) return <Tag className={className}>{children}</Tag>;
  return (
    <Tag
      className={className}
      initial={{ opacity: 0, x, y }}
      animate={hold ? { opacity: 0, x, y } : { opacity: 1, x: 0, y: 0 }}
      transition={{ duration: 0.55, delay, ease: EASE }}
    >
      {children}
    </Tag>
  );
}

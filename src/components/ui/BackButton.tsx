import { useRef } from 'react';
import { Icon } from '@/components/ui/Icon';
import { cn } from '@/lib/utils';
import { useBackHandler } from '@/lib/backStack';

interface BackButtonProps {
  onClick: () => void;
  className?: string;
  ariaLabel?: string;
  /** Ícone customizado (padrão: chevron_left). */
  icon?: React.ReactNode;
}

/**
 * Standard back button used across the entire app.
 * - Bare 40px tap target (no background, border or shadow)
 * - Bold-feeling chevron_left icon
 * - Active scale + opacity feedback
 *
 * Use this in every screen header to keep navigation consistent.
 */
export function BackButton({ onClick, className, ariaLabel = 'Voltar', icon }: BackButtonProps) {
  const ref = useRef<HTMLButtonElement>(null);
  // O gesto de arrastar da borda esquerda executa o mesmo `onClick` da seta.
  useBackHandler(onClick, true, () => ref.current);

  return (
    <button
      ref={ref}
      type="button"
      onClick={onClick}
      aria-label={ariaLabel}
      className={cn(
        'w-10 h-10 rounded-full flex items-center justify-center active:scale-95 active:opacity-80 transition-all flex-shrink-0',
        className,
      )}
    >
      {icon ?? <Icon name="chevron_left" size={22} className="text-foreground [&>svg]:stroke-[2.5]" />}
    </button>
  );
}

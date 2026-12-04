import { useId, useState, type InputHTMLAttributes, type ReactNode } from 'react';
import { cn } from '@/lib/utils';

interface AuthFieldProps
  extends Omit<InputHTMLAttributes<HTMLInputElement>, 'onChange' | 'className' | 'value'> {
  label: string;
  value: string;
  onValueChange?: (value: string) => void;
  required?: boolean;
  /** Ícone à esquerda (24px). */
  icon?: ReactNode;
  /** Conteúdo à direita (ex.: botão de mostrar senha, check). */
  rightSlot?: ReactNode;
  /** Mensagem de erro (deixa a borda vermelha). */
  error?: string | null;
  /** Mensagem de sucesso (deixa a borda verde). */
  success?: string | null;
  /** Borda verde sem mensagem (ex.: senha válida). */
  valid?: boolean;
  /** Label funciona como placeholder: fica no campo vazio e some quando há texto (não flutua). */
  inlineLabel?: boolean;
}

/**
 * Campo com label flutuante usado nas telas de login/cadastro e onboarding.
 * O label fica dentro do campo e sobe quando há foco ou valor.
 */
export function AuthField({
  label,
  value,
  onValueChange,
  required,
  icon,
  rightSlot,
  error,
  success,
  valid,
  inlineLabel,
  readOnly,
  disabled,
  onFocus,
  onBlur,
  ...inputProps
}: AuthFieldProps) {
  const id = useId();
  const [focused, setFocused] = useState(false);
  const floating = !inlineLabel && (focused || value.length > 0);
  const locked = readOnly || disabled;

  return (
    <div>
      <div
        className={cn(
          'relative h-[56px] rounded-2xl border transition-colors',
          locked ? 'bg-[#F5F5F5] border-transparent' : 'bg-[#F5F5F5]',
          error
            ? 'border-[#D92D20] bg-white'
            : success || valid
              ? 'border-[#9DCC36] bg-white'
              : focused
                ? 'border-[#131535]/40 bg-white'
                : 'border-transparent',
        )}
      >
        {icon && (
          <span className={cn('absolute z-10 left-4 top-1/2 -translate-y-1/2 pointer-events-none flex items-center transition-colors', error ? 'text-[#D92D20]' : 'text-[#131535]')}>
            {icon}
          </span>
        )}
        <label
          htmlFor={id}
          className={cn(
            'absolute z-10 pointer-events-none transition-all duration-150 text-[#131535]/55 whitespace-nowrap',
            icon ? (inlineLabel ? 'left-[38px]' : 'left-12') : 'left-4',
            floating ? 'top-[9px] text-[11px] leading-none' : 'top-1/2 -translate-y-1/2 text-[14px]',
            error && 'text-[#D92D20]',
            inlineLabel && value.length > 0 && 'opacity-0',
          )}
        >
          {label}
          {required && <span className="text-[#D92D20]">*</span>}
        </label>
        <input
          id={id}
          value={value}
          readOnly={readOnly}
          disabled={disabled}
          tabIndex={locked ? -1 : undefined}
          onChange={(e) => onValueChange?.(e.target.value)}
          onFocus={(e) => {
            setFocused(true);
            onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            onBlur?.(e);
          }}
          className={cn(
            'absolute inset-0 z-0 w-full h-full !bg-transparent border-0 shadow-none ring-0 outline-none rounded-2xl text-[#131535] font-medium',
            inlineLabel ? 'py-0' : 'pt-[18px] pb-1',
            icon ? (inlineLabel ? 'pl-[38px]' : 'pl-12') : 'pl-4',
            rightSlot ? 'pr-12' : 'pr-4',
            locked && 'text-[#131535]/60 pointer-events-none caret-transparent select-none',
          )}
          // 16px evita o zoom automático do iOS ao focar.
          style={{ fontSize: '16px' }}
          {...inputProps}
        />
        {rightSlot && (
          <span className="absolute z-10 right-3 top-1/2 -translate-y-1/2 flex items-center">{rightSlot}</span>
        )}
      </div>
      {error && <p className="mt-1.5 text-[13px] font-medium text-[#D92D20]">{error}</p>}
      {!error && success && <p className="mt-1.5 text-[13px] font-medium text-[#3F7D0B]">{success}</p>}
    </div>
  );
}

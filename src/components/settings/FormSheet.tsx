import { useState, type HTMLAttributes, type ReactNode } from 'react';
import { Sheet, SheetContent } from '@/components/ui/sheet';
import { Icon } from '@/components/ui/Icon';

interface FormSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  /** Tamanho do título em px (padrão: --text-lg). */
  titleSize?: number;
  /** Tamanho do subtítulo em px (padrão: --text-sm). */
  descriptionSize?: number;
  children: ReactNode;
}

/** Bottom sheet padrão para formulários curtos das configurações. */
export function FormSheet({ open, onOpenChange, title, description, titleSize, descriptionSize, children }: FormSheetProps) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="bottom" className="rounded-t-[20px] px-5 pb-[34px] pt-3 w-full mx-auto">
        <div className="flex justify-center mb-2">
          <div className="w-10 h-1 rounded-full" style={{ background: 'hsl(var(--divider))' }} />
        </div>
        <div className="flex justify-end mb-1">
          <button type="button" onClick={() => onOpenChange(false)} aria-label="Fechar" className="p-1">
            <Icon name="close" size={22} className="text-foreground" />
          </button>
        </div>
        <h2 className="text-foreground mb-1" style={{ fontSize: `${titleSize ?? 22}px`, fontWeight: 'var(--font-weight-bold)' }}>
          {title}
        </h2>
        {description && (
          <p className="text-muted-foreground mb-5" style={{ fontSize: descriptionSize ? `${descriptionSize}px` : 'var(--text-sm)' }}>
            {description}
          </p>
        )}
        {children}
      </SheetContent>
    </Sheet>
  );
}

interface FormTextAreaProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  maxLength: number;
  rows?: number;
  /** Mostra um asterisco vermelho ao lado do rótulo. */
  required?: boolean;
}

/** Campo de texto longo no mesmo estilo do FormField, com contador de caracteres abaixo. */
export function FormTextArea({ label, value, onChange, placeholder, maxLength, rows = 6, required }: FormTextAreaProps) {
  return (
    <div>
      <label className="flex flex-col rounded-[12px] bg-[#F5F5F5] px-4 py-3.5">
        <span className="block text-muted-foreground" style={{ fontSize: 'var(--text-xs)' }}>
          {label}
          {required && <span className="ml-1" style={{ color: 'hsl(var(--destructive))' }}>*</span>}
        </span>
        <textarea
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          maxLength={maxLength}
          rows={rows}
          className="w-full bg-transparent border-0 p-0 outline-none resize-none text-foreground"
          style={{ fontSize: 'var(--text-base)' }}
        />
      </label>
      <span className="block mt-1.5 text-muted-foreground" style={{ fontSize: 'var(--text-xs)' }}>
        {value.length}/{maxLength}
      </span>
    </div>
  );
}

interface FormFieldProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  type?: string;
  placeholder?: string;
  autoComplete?: string;
  inputMode?: HTMLAttributes<HTMLInputElement>['inputMode'];
  /** Campo só de leitura: texto em cinza, sem edição. */
  readOnly?: boolean;
  /** Mostra um asterisco vermelho ao lado do rótulo. */
  required?: boolean;
}

/** Campo preenchido (fundo cinza) com o rótulo pequeno dentro, como no Figma. */
export function FormField({ label, value, onChange, type = 'text', placeholder, autoComplete, inputMode, readOnly, required }: FormFieldProps) {
  const isPassword = type === 'password';
  const [revealed, setRevealed] = useState(false);

  return (
    <label className="flex items-center gap-3 min-h-[64px] rounded-[12px] bg-[#F5F5F5] px-4 py-3">
      <div className="flex-1 min-w-0 flex flex-col justify-center">
        <span className="block text-muted-foreground" style={{ fontSize: 'var(--text-xs)' }}>
          {label}
          {required && <span className="ml-1" style={{ color: 'hsl(var(--destructive))' }}>*</span>}
        </span>
        <input
          type={isPassword && revealed ? 'text' : type}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          autoComplete={autoComplete ?? 'off'}
          inputMode={inputMode}
          readOnly={readOnly}
          className={`w-full bg-transparent border-0 p-0 outline-none ${readOnly ? 'text-muted-foreground' : 'text-foreground'}`}
          style={{ fontSize: 'var(--text-base)', background: 'transparent', boxShadow: 'none' }}
        />
      </div>
      {isPassword && (
        <button
          type="button"
          onClick={() => setRevealed((prev) => !prev)}
          aria-label={revealed ? 'Ocultar senha' : 'Mostrar senha'}
          className="flex-shrink-0 p-1"
        >
          <Icon name={revealed ? 'visibility_off' : 'visibility'} size={20} className="text-foreground" />
        </button>
      )}
    </label>
  );
}

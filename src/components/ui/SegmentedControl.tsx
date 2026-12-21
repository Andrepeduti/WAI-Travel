import { cn } from '@/lib/utils';

interface SegmentedControlProps<T extends string> {
  options: { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  className?: string;
  ariaLabel?: string;
}

/** Segmented Control do Figma: trilho #F2F2F2 (raio 40, padding 4), opção ativa #141530. */
export function SegmentedControl<T extends string>({ options, value, onChange, className, ariaLabel }: SegmentedControlProps<T>) {
  return (
    <div role="tablist" aria-label={ariaLabel} className={cn('flex items-center p-1 rounded-[40px] bg-[#F2F2F2]', className)}>
      {options.map((option) => {
        const active = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(option.value)}
            className={cn(
              'flex-1 min-w-0 flex items-center justify-center px-4 py-[11.5px] rounded-[24px] text-[14px] font-semibold leading-normal transition-colors',
              active ? 'bg-[#141530] text-[#FEFEFE]' : 'bg-transparent text-[#141530]',
            )}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

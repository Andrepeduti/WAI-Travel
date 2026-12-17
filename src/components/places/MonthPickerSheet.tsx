import { useEffect, useState } from 'react';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { Icon } from '@/components/ui/Icon';
import { cn } from '@/lib/utils';

interface MonthPickerSheetProps {
  open: boolean;
  /** `YYYY-MM` ou null. */
  value: string | null;
  onClose: () => void;
  onSelect: (month: string | null) => void;
}

const MONTHS = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
const MIN_YEAR = 1950;

/** Seletor de mês e ano (a data da visita não precisa de dia). */
export function MonthPickerSheet({ open, value, onClose, onSelect }: MonthPickerSheetProps) {
  const now = new Date();
  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth();
  const [year, setYear] = useState(currentYear);

  useEffect(() => {
    if (open) setYear(value ? Number(value.slice(0, 4)) : currentYear);
  }, [open, value, currentYear]);

  const selectedYear = value ? Number(value.slice(0, 4)) : null;
  const selectedMonth = value ? Number(value.slice(5, 7)) - 1 : null;

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      zIndex={100}
      bodyClassName="px-4"
      title={<h3 className="-mx-1 text-[22px] font-semibold text-[#171F2C]">Data da visita</h3>}
    >
      <div className="flex items-center justify-between pb-4">
        <button
          type="button"
          aria-label="Ano anterior"
          disabled={year <= MIN_YEAR}
          onClick={() => setYear(year - 1)}
          className="flex h-10 w-10 items-center justify-center rounded-full bg-[#F6F6F6] text-[#141530] disabled:opacity-40"
        >
          <Icon name="chevron_left" size={20} />
        </button>
        <span className="text-[18px] font-semibold text-[#171F2C]">{year}</span>
        <button
          type="button"
          aria-label="Próximo ano"
          disabled={year >= currentYear}
          onClick={() => setYear(year + 1)}
          className="flex h-10 w-10 items-center justify-center rounded-full bg-[#F6F6F6] text-[#141530] disabled:opacity-40"
        >
          <Icon name="chevron_right" size={20} />
        </button>
      </div>

      <div className="grid grid-cols-3 gap-2">
        {MONTHS.map((label, index) => {
          const future = year === currentYear && index > currentMonth;
          const selected = selectedYear === year && selectedMonth === index;
          return (
            <button
              key={label}
              type="button"
              disabled={future}
              onClick={() => onSelect(`${year}-${String(index + 1).padStart(2, '0')}`)}
              className={cn(
                'h-12 rounded-[12px] text-[14px] font-semibold transition-colors disabled:opacity-35',
                selected ? 'bg-[#141530] text-white' : 'bg-[#F6F6F6] text-[#171F2C]',
              )}
            >
              {label}
            </button>
          );
        })}
      </div>

      {value && (
        <button type="button" onClick={() => onSelect(null)} className="mt-4 w-full py-3 text-center text-[14px] font-semibold text-[#141530]">
          Limpar data
        </button>
      )}
    </BottomSheet>
  );
}

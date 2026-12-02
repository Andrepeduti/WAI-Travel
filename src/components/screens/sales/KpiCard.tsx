import { Icon } from '@/components/ui/Icon';
import { cn } from '@/lib/utils';

/** Variação percentual entre a janela atual e a anterior ("+20%", "-100%"). */
export function trendLabel(current: number, previous: number) {
  if (previous === 0) return current > 0 ? '+100%' : '+0%';
  const pct = Math.round(((current - previous) / previous) * 100);
  return `${pct >= 0 ? '+' : ''}${pct}%`;
}

export function KpiCard({
  icon,
  label,
  value,
  trend,
  trendDays
}: {
  icon: string;
  label: string;
  value: string;
  trend?: string;
  trendDays?: number;
}) {
  return (
    <div className="bg-transparent border border-[#B6B6B6] rounded-[16px] p-4 flex flex-col justify-between h-[129px]">
      <div className="flex flex-col gap-2">
        <div className="w-[17px] h-[17px] flex items-center justify-center text-[#141530]">
          <Icon name={icon} size={17} />
        </div>
        <p className="font-['Urbanist'] font-medium text-[14px] leading-[17px] text-[#141530]">
          {label}
        </p>
      </div>
      
      <div className="flex flex-col gap-2">
        <span className="font-['Urbanist'] font-semibold text-[16px] leading-[19px] text-[#141530]">
          {value}
        </span>
        <div className="flex items-center gap-1">
          <span
            className={cn(
              "font-['Urbanist'] font-semibold text-[12px] leading-[14px]",
              trend?.startsWith('-') ? 'text-[#D00004]' : 'text-[#389222]',
            )}
          >
            {trend}
          </span>
          <span className="font-['Urbanist'] font-medium text-[12px] leading-[14px] text-[#7F7F7F]">
            vs {trendDays === 1 ? 'ontem' : `${trendDays} dias anteriores`}
          </span>
        </div>
      </div>
    </div>
  );
}

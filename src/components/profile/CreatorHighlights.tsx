import { Icon } from '@/components/ui/Icon';
import { formatCount } from '@/lib/formatCount';
import type { CreatorStoreStats } from '@/hooks/useCreatorStore';

interface CreatorHighlightsProps {
  stats: CreatorStoreStats;
}

/** Card "Destaques do criador": roteiros à venda, avaliação média e compradores. */
export function CreatorHighlights({ stats }: CreatorHighlightsProps) {
  const items = [
    { icon: 'map', value: String(stats.itineraries), label: 'Roteiros' },
    { icon: 'star', value: stats.rating > 0 ? stats.rating.toFixed(1).replace('.', ',') : '–', label: 'Avaliação' },
    { icon: 'group', value: formatCount(stats.buyers), label: 'Compradores' },
  ];

  return (
    <section className="rounded-2xl bg-white p-4 shadow-[0_4px_24px_rgba(20,21,48,0.06)]">
      <h2 className="text-[16px] font-semibold text-[#141530]">Destaques do criador</h2>
      <div className="mt-3 grid grid-cols-3">
        {items.map((item) => (
          <div key={item.label} className="flex flex-col items-center gap-1">
            <Icon name={item.icon} size={20} className="text-[#141530]" />
            <span className="text-[16px] font-bold text-[#141530]">{item.value}</span>
            <span className="text-[12px] text-muted-foreground">{item.label}</span>
          </div>
        ))}
      </div>
    </section>
  );
}

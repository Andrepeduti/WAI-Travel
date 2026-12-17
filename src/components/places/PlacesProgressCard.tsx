import { Icon } from '@/components/ui/Icon';
import { WORLD_COUNTRIES_TOTAL } from '@/types/visitedPlace';
import type { VisitedPlacesStats } from '@/hooks/useVisitedPlaces';

interface PlacesProgressCardProps {
  stats: VisitedPlacesStats;
  onShare?: () => void;
}

/** "17% do mundo explorado" com barra, totais e atalho de compartilhar. */
export function PlacesProgressCard({ stats, onShare }: PlacesProgressCardProps) {
  const complete = stats.percent >= 100;
  return (
    <section className="rounded-2xl bg-white p-4 shadow-[0_4px_24px_rgba(20,21,48,0.06)]">
      <p className="text-[#141530]">
        <span className="text-[32px] font-bold">{stats.percent}%</span>{' '}
        <span className="text-[16px] font-medium">{complete ? 'do mundo explorado. Parabéns!' : 'do mundo explorado'}</span>
      </p>
      <div className="mt-2 h-2 overflow-hidden rounded-full bg-[#F0F6DC]" role="progressbar" aria-valuenow={stats.percent} aria-valuemin={0} aria-valuemax={100}>
        <div className="h-full rounded-full bg-primary transition-all" style={{ width: `${Math.max(stats.percent, stats.places ? 4 : 0)}%` }} />
      </div>
      <p className="mt-3 flex items-center gap-3 text-[13px] text-[#4A4B63]">
        <span className="flex items-center gap-1.5"><Icon name="location_on" size={16} />{stats.places} {stats.places === 1 ? 'lugar' : 'lugares'}</span>
        <span aria-hidden>·</span>
        <span className="flex items-center gap-1.5"><Icon name="public" size={16} />{stats.countries} de {WORLD_COUNTRIES_TOTAL} países</span>
      </p>
      {onShare && (
        <button type="button" onClick={onShare} className="mt-3 flex w-full items-center gap-3 border-t border-[#EDEDF2] pt-3 text-left">
          <Icon name="share" size={18} className="text-[#141530]" />
          <span className="flex-1 text-[14px] font-medium text-[#141530]">Compartilhar nas redes</span>
          <Icon name="chevron_right" size={18} className="text-[#141530]" />
        </button>
      )}
    </section>
  );
}

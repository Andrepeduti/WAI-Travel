import { CaretRight, Export, GlobeHemisphereWest, MapPin } from '@phosphor-icons/react';
import { WORLD_COUNTRIES_TOTAL } from '@/types/visitedPlace';
import type { VisitedPlacesStats } from '@/hooks/useVisitedPlaces';

interface PlacesProgressCardProps {
  stats: VisitedPlacesStats;
  onShare?: () => void;
  /** Miniaturas dos templates de compartilhamento (data URLs), até 3. */
  miniatures?: string[];
}

// Leque de miniaturas: esquerda inclinada, centro reta, direita inclinada.
const MINI_STYLE = [
  { left: 0, top: -1.67, rotate: -6 },
  { left: 14, top: 0, rotate: 0 },
  { left: 28, top: -1.67, rotate: 6 },
];

/** "17% do mundo explorado" com barra, totais e atalho de compartilhar. */
export function PlacesProgressCard({ stats, onShare, miniatures = [] }: PlacesProgressCardProps) {
  const complete = stats.percent >= 100;
  // Barra proporcional ao real (ex.: 34/195 = 17,4%), com mínimo visível quando há lugares.
  const progress = Math.min(100, (stats.countries / WORLD_COUNTRIES_TOTAL) * 100);
  return (
    <section className="flex flex-col gap-[14px] rounded-2xl bg-white px-4 pb-4 pt-5 shadow-[0_4px_24px_rgba(20,21,48,0.06)]">
      <div className="flex flex-col gap-4">
        <div className="flex flex-col gap-[10px]">
          <p className="flex items-baseline gap-2 text-[#141530]">
            <span className="text-[32px] font-bold leading-none">{stats.percent}%</span>
            <span className="text-[16px] font-semibold">{complete ? 'do mundo explorado. Parabéns!' : 'do mundo explorado'}</span>
          </p>
          <div className="h-2 overflow-hidden rounded-full bg-[#F4FDDF]" role="progressbar" aria-valuenow={stats.percent} aria-valuemin={0} aria-valuemax={100}>
            <div className="h-full rounded-full bg-[#9DCC36] transition-all" style={{ width: `${Math.max(progress, stats.places ? 4 : 0)}%` }} />
          </div>
        </div>
        <p className="flex items-center gap-1.5 text-[14px] font-medium text-[#141530]">
          <MapPin size={14} />
          <span>{stats.places} {stats.places === 1 ? 'lugar' : 'lugares'}</span>
          <span aria-hidden className="text-[#646464]">·</span>
          <GlobeHemisphereWest size={14} />
          <span>{stats.countries} de {WORLD_COUNTRIES_TOTAL} países</span>
        </p>
      </div>
      {onShare && (
        <>
          <div className="h-px bg-[#EDEDF2]" />
          <button type="button" onClick={onShare} className="flex w-full items-center gap-[10px] rounded-full text-left active:opacity-70">
            <Export size={18} className="text-[#141530]" />
            <span className="flex-1 text-[14px] font-medium text-[#141530]">Compartilhar nas redes</span>
            {miniatures.length > 0 && (
              <span className="relative h-7 w-[52px] flex-shrink-0" aria-hidden>
                {miniatures.slice(0, 3).map((src, i) => (
                  <img
                    key={i}
                    src={src}
                    alt=""
                    draggable={false}
                    className="absolute h-7 w-4 rounded-[4px] border-[1.5px] border-white object-cover"
                    style={{ left: MINI_STYLE[i].left, top: MINI_STYLE[i].top, transform: `rotate(${MINI_STYLE[i].rotate}deg)` }}
                  />
                ))}
              </span>
            )}
            <CaretRight size={14} className="text-[#141530]" />
          </button>
        </>
      )}
    </section>
  );
}

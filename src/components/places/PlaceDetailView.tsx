import { useState } from 'react';
import { BackButton } from '@/components/ui/BackButton';
import { Icon } from '@/components/ui/Icon';
import { cn } from '@/lib/utils';
import type { VisitedPlace } from '@/types/visitedPlace';
import { formatVisitLong, getPlaceCover } from './placeCover';

interface PlaceDetailViewProps {
  place: VisitedPlace;
  onBack: () => void;
  /** Só o dono vê o menu ⋯. */
  onMenu?: () => void;
}

/** Detalhe de um lugar: foto principal, país/data, memória e galeria (toque numa foto para ampliá-la). */
export function PlaceDetailView({ place, onBack, onMenu }: PlaceDetailViewProps) {
  const visited = formatVisitLong(place.visitedAt);
  const [selected, setSelected] = useState(0);
  const main = place.photos[selected] ?? getPlaceCover(place);

  return (
    <div className="min-h-[100dvh] bg-[#F3F3F3] pb-10">
      <div
        className="flex items-center justify-between px-6 pb-6"
        style={{ paddingTop: 'calc(max(16px, env(safe-area-inset-top)) + 12px)' }}
      >
        <div className="flex min-w-0 flex-1 items-center gap-2">
          <BackButton onClick={onBack} className="-ml-2" />
          <h1 className="min-w-0 flex-1 truncate text-[20px] font-bold text-[#141530]">{place.name}</h1>
        </div>
        {onMenu && (
          <button
            type="button"
            onClick={onMenu}
            aria-label="Mais opções"
            className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-full bg-white text-[#141530] active:scale-95 transition-transform"
          >
            <Icon name="more_horiz" size={24} />
          </button>
        )}
      </div>

      <div className="flex flex-col gap-4 px-6">
        <img src={main} alt={place.name} className="h-[220px] w-full rounded-2xl bg-white object-cover" />

        <section className="flex flex-col gap-3 rounded-2xl bg-white p-4">
          <h2 className="text-[22px] font-semibold text-[#171F2C]">{place.name}</h2>
          <p className="flex items-center gap-2 text-[14px] font-medium text-[#7F7F7F]">
            <Icon name="location_on" size={16} />
            {place.countryName}
          </p>
          {visited && (
            <p className="flex items-center gap-2 text-[14px] font-medium text-[#7F7F7F]">
              <Icon name="calendar_today" size={16} />
              Visitado em {visited}
            </p>
          )}
        </section>

        {place.memory && (
          <section className="flex flex-col gap-2 rounded-2xl bg-white p-4 text-[#171F2C]">
            <h2 className="text-[16px] font-semibold">Memória da viagem</h2>
            <p className="whitespace-pre-line text-[14px] font-medium leading-5">{place.memory}</p>
          </section>
        )}

        {place.photos.length > 0 && (
          <section className="flex flex-col gap-3 rounded-2xl bg-white p-4">
            <div className="flex items-center justify-between">
              <h2 className="text-[16px] font-semibold text-[#171F2C]">Fotos</h2>
              <span className="text-[14px] font-medium text-[#7F7F7F]">{place.photos.length}</span>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {place.photos.map((url, index) => (
                <button
                  key={url}
                  type="button"
                  onClick={() => setSelected(index)}
                  aria-label={`Ver foto ${index + 1}`}
                  aria-pressed={index === selected}
                  className={cn(
                    'h-[99px] overflow-hidden rounded-xl bg-[#F6F6F6] transition-opacity',
                    index !== selected && 'opacity-60 active:opacity-50',
                  )}
                >
                  <img src={url} alt="" className="h-full w-full object-cover" />
                </button>
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}

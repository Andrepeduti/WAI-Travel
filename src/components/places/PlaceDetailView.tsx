import { BackButton } from '@/components/ui/BackButton';
import { Icon } from '@/components/ui/Icon';
import type { VisitedPlace } from '@/types/visitedPlace';
import { formatVisitLong, getPlaceCover } from './placeCover';

interface PlaceDetailViewProps {
  place: VisitedPlace;
  onBack: () => void;
  /** Só o dono vê o menu ⋯. */
  onMenu?: () => void;
}

/** Detalhe de um lugar: capa, país/data, memória e fotos. */
export function PlaceDetailView({ place, onBack, onMenu }: PlaceDetailViewProps) {
  const visited = formatVisitLong(place.visitedAt);
  return (
    <div className="min-h-[100dvh] bg-[#F3F3F3] pb-10">
      <div className="flex items-center gap-3 px-4 pb-3" style={{ paddingTop: 'calc(max(16px, env(safe-area-inset-top)) + 12px)' }}>
        <BackButton onClick={onBack} />
        <h1 className="min-w-0 flex-1 truncate text-[20px] font-bold text-[#141530]">{place.name}</h1>
        {onMenu && (
          <button type="button" onClick={onMenu} aria-label="Mais opções" className="flex h-10 w-10 items-center justify-center rounded-full bg-white text-[#141530]">
            <Icon name="more_horiz" size={22} />
          </button>
        )}
      </div>

      <div className="flex flex-col gap-3 px-4">
        <img src={getPlaceCover(place)} alt={place.name} className="h-[220px] w-full rounded-3xl object-cover" />

        <section className="rounded-2xl bg-white p-4">
          <h2 className="text-[24px] font-semibold text-[#141530]">{place.name}</h2>
          <p className="mt-2 flex items-center gap-2 text-[14px] text-muted-foreground"><Icon name="location_on" size={16} />{place.countryName}</p>
          {visited && <p className="mt-1.5 flex items-center gap-2 text-[14px] text-muted-foreground"><Icon name="calendar_today" size={16} />Visitado em {visited}</p>}
        </section>

        {place.memory && (
          <section className="rounded-2xl bg-white p-4">
            <h2 className="text-[16px] font-semibold text-[#141530]">Memória da viagem</h2>
            <p className="mt-2 whitespace-pre-line text-[14px] leading-relaxed text-[#141530]">{place.memory}</p>
          </section>
        )}

        {place.photos.length > 0 && (
          <section className="rounded-2xl bg-white p-4">
            <div className="flex items-center justify-between">
              <h2 className="text-[16px] font-semibold text-[#141530]">Fotos</h2>
              <span className="text-[14px] text-muted-foreground">{place.photos.length}</span>
            </div>
            <div className="mt-3 grid grid-cols-3 gap-2">
              {place.photos.map((url) => <img key={url} src={url} alt="" className="aspect-square w-full rounded-xl object-cover" />)}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}

import { Icon } from '@/components/ui/Icon';
import type { VisitedPlace } from '@/types/visitedPlace';
import { formatVisitShort, getPlaceCover } from './placeCover';

interface PlaceListItemProps {
  place: VisitedPlace;
  onOpen: () => void;
  /** Só o dono vê o menu ⋯. */
  onMenu?: () => void;
}

export function PlaceListItem({ place, onOpen, onMenu }: PlaceListItemProps) {
  const visited = formatVisitShort(place.visitedAt);
  return (
    <li className="flex items-center gap-3 rounded-2xl bg-white p-2.5 shadow-[0_2px_12px_rgba(20,21,48,0.05)]">
      <button type="button" onClick={onOpen} className="flex min-w-0 flex-1 items-center gap-3 text-left">
        <img src={getPlaceCover(place)} alt="" className="h-[72px] w-[72px] flex-shrink-0 rounded-xl object-cover" />
        <span className="min-w-0">
          <span className="block truncate text-[17px] font-semibold text-[#141530]">{place.name}</span>
          <span className="mt-0.5 flex items-center gap-1.5 text-[13px] text-muted-foreground">
            <Icon name="location_on" size={14} />{place.countryName}
          </span>
          {visited && (
            <span className="mt-0.5 flex items-center gap-1.5 text-[13px] text-muted-foreground">
              <Icon name="calendar_today" size={14} />Visitado em {visited}
            </span>
          )}
        </span>
      </button>
      {onMenu && (
        <button type="button" onClick={onMenu} aria-label={`Mais opções de ${place.name}`} className="flex h-9 w-9 flex-shrink-0 items-center justify-center text-[#141530]">
          <Icon name="more_horiz" size={22} />
        </button>
      )}
    </li>
  );
}

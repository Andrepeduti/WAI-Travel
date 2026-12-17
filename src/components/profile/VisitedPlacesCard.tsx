import { Icon } from '@/components/ui/Icon';
import { VisitedMapPreview } from '@/components/places/VisitedMapPreview';
import { Skeleton } from '@/components/ui/skeleton';
import type { ProfileVariant } from '@/types/profile';
import type { VisitedPlace } from '@/types/visitedPlace';

interface VisitedPlacesCardProps {
  variant: ProfileVariant;
  /** Nome curto exibido no estado vazio do visitante. */
  firstName: string;
  countriesCount: number;
  /** Lugares para o mapa miniatura. */
  places?: VisitedPlace[];
  /** Total de lugares (cidades/pontos). Indefinido até existir `visited_places`. */
  placesCount?: number;
  loading: boolean;
  /** Abre a tela "Lugares que já visitou". */
  onOpen?: () => void;
  /** Dono sem lugares: abre o fluxo de adicionar. */
  onAddFirst?: () => void;
}

/** Card "Lugares que já visitou" com os números do passaporte. */
export function VisitedPlacesCard({
  variant,
  firstName,
  countriesCount,
  places = [],
  placesCount,
  loading,
  onOpen,
  onAddFirst,
}: VisitedPlacesCardProps) {
  const isEmpty = countriesCount === 0 && !placesCount;
  const stats = [
    placesCount !== undefined && { icon: 'location_on', value: placesCount, label: 'lugares visitados' },
    { icon: 'public', value: countriesCount, label: 'países explorados' },
  ].filter(Boolean) as { icon: string; value: number; label: string }[];

  const title = (
    <span className="flex items-center gap-2 text-[16px] font-semibold text-[#141530]">
      Lugares que já visitou
      {onOpen && <Icon name="chevron_right" size={20} className="text-[#141530]" />}
    </span>
  );

  return (
    <section className="rounded-2xl bg-white p-4 shadow-[0_4px_24px_rgba(20,21,48,0.06)]">
      {onOpen ? <button type="button" onClick={onOpen} className="self-start">{title}</button> : title}

      {loading ? (
        <div aria-busy aria-label="Carregando lugares">
          <Skeleton className="mt-3 w-full rounded-2xl" style={{ aspectRatio: '640 / 330' }} />
          <div className="mt-4 grid grid-cols-2 gap-3">
            <Skeleton className="h-24 rounded-2xl" />
            <Skeleton className="h-24 rounded-2xl" />
          </div>
        </div>
      ) : isEmpty ? (
        <>
          <p className="mt-2 text-[14px] text-muted-foreground">
            {variant === 'owner'
              ? 'Você ainda não adicionou nenhum lugar. Marque os destinos que já visitou e veja seu mapa ganhar cor.'
              : `${firstName} ainda não adicionou lugares visitados.`}
          </p>
          {variant === 'owner' && onAddFirst && (
            <button
              type="button"
              onClick={onAddFirst}
              className="mt-4 h-12 w-full rounded-full bg-primary text-[15px] font-bold text-[#080B43]"
            >
              Adicionar primeiro lugar
            </button>
          )}
        </>
      ) : (
        <>
          {places.length > 0 && (
            <button type="button" onClick={onOpen} aria-label="Abrir mapa de lugares visitados" className="mt-3 block w-full">
              <VisitedMapPreview places={places} />
            </button>
          )}
          <div className="mt-4 grid grid-cols-2 gap-3">
          {stats.map((stat) => (
            <div key={stat.label} className="rounded-2xl border border-[#E6E6EC] p-4">
              <div className="flex items-center justify-between">
                <span className="text-[24px] font-bold text-[#141530]">{stat.value}</span>
                <Icon name={stat.icon} size={18} className="text-[#141530]" />
              </div>
              <span className="mt-1 block text-[14px] text-[#4A4B63]">{stat.label}</span>
            </div>
          ))}
          </div>
        </>
      )}
    </section>
  );
}

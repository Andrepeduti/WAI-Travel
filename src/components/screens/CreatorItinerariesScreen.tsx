import { useMemo, useState } from 'react';
import { toCreatorCardData } from '@/components/profile/creatorCardData';
import { MarketplaceItineraryCard } from '@/components/travel/MarketplaceItineraryCard';
import { BackButton } from '@/components/ui/BackButton';
import { Skeleton } from '@/components/ui/skeleton';
import { resolveCountriesForDestinations } from '@/lib/countryResolver';
import type { PublicItinerarySearchRow, UserItinerary } from '@/lib/itinerariesApi';
import { cn } from '@/lib/utils';

interface CreatorItinerariesScreenProps {
  creatorName: string;
  itineraries: PublicItinerarySearchRow[];
  ratingsById: Record<string, number>;
  loading: boolean;
  onBack: () => void;
  onItineraryClick: (itinerary: UserItinerary) => void;
}

const ALL = 'all';

/** Lista completa de roteiros à venda de um criador, com filtro por continente. */
export function CreatorItinerariesScreen({
  creatorName,
  itineraries,
  ratingsById,
  loading,
  onBack,
  onItineraryClick,
}: CreatorItinerariesScreenProps) {
  const [region, setRegion] = useState<string>(ALL);

  const continentsById = useMemo(() => {
    const map = new Map<string, Set<string>>();
    itineraries.forEach((it) => {
      const continents = resolveCountriesForDestinations(it.destinations)
        .map((c) => c.continent)
        .filter((c) => c && c !== 'Mundo');
      map.set(it.id, new Set(continents));
    });
    return map;
  }, [itineraries]);

  const regions = useMemo(() => {
    const counts = new Map<string, number>();
    continentsById.forEach((set) => set.forEach((c) => counts.set(c, (counts.get(c) ?? 0) + 1)));
    return Array.from(counts.entries()).sort((a, b) => b[1] - a[1]).map(([name]) => name);
  }, [continentsById]);

  const visible = region === ALL ? itineraries : itineraries.filter((it) => continentsById.get(it.id)?.has(region));
  const count = itineraries.length;

  return (
    <div className="min-h-[100dvh] bg-[#F3F3F3] pb-10">
      <div className="flex items-center gap-3 px-4 pb-2" style={{ paddingTop: 'calc(max(16px, env(safe-area-inset-top)) + 12px)' }}>
        <BackButton onClick={onBack} />
        <h1 className="text-[20px] font-bold text-[#141530]">Roteiros à venda</h1>
      </div>

      {!loading && (
        <p className="px-4 pt-3 text-[14px] text-muted-foreground">
          {count} {count === 1 ? 'roteiro' : 'roteiros'} de {creatorName}
        </p>
      )}

      {regions.length > 0 && (
        <div className="mt-3 flex gap-2 overflow-x-auto px-4 pb-1">
          {[ALL, ...regions].map((name) => {
            const active = region === name;
            return (
              <button
                key={name}
                type="button"
                onClick={() => setRegion(name)}
                className={cn(
                  'h-9 flex-shrink-0 rounded-full border px-3 text-[13px] font-semibold',
                  active ? 'border-primary bg-primary text-[#080B43]' : 'border-[#141530] text-[#141530]',
                )}
              >
                {name === ALL ? `Todos (${count})` : name}
              </button>
            );
          })}
        </div>
      )}

      <div className="mt-4 flex flex-col gap-4 px-4">
        {loading
          ? [0, 1].map((i) => <Skeleton key={i} className="h-[250px] w-full rounded-2xl" />)
          : visible.map((it) => (
              <MarketplaceItineraryCard
                key={it.id}
                className="w-full"
                itinerary={toCreatorCardData(it, ratingsById[String(it.id)] ?? 0)}
                onClick={() => onItineraryClick(it)}
              />
            ))}
        {!loading && visible.length === 0 && (
          <p className="py-10 text-center text-[14px] text-muted-foreground">Nenhum roteiro à venda por aqui ainda.</p>
        )}
      </div>
    </div>
  );
}

import { useMemo, useRef } from 'react';
import { useQuery } from '@tanstack/react-query';
import { BackButton } from '@/components/ui/BackButton';
import { Icon } from '@/components/ui/Icon';
import { Skeleton } from '@/components/ui/skeleton';
import { MarketplaceItineraryCard } from '@/components/travel/MarketplaceItineraryCard';
import { useAuth } from '@/contexts/AuthContext';
import { useFavorites, FAVORITES_LIST_QUERY_KEY } from '@/contexts/FavoritesContext';
import { listFavoriteItineraries } from '@/lib/favoritesApi';
import { getAverageRatings } from '@/lib/marketplaceApi';
import { getItineraryBadge } from '@/lib/itineraryBadge';
import { tripCover, tripLength } from '@/lib/tripDisplay';
import type { PublicItinerarySearchRow } from '@/lib/itinerariesApi';

interface SavedItinerariesScreenProps {
  onBack: () => void;
  onItineraryClick: (itinerary: PublicItinerarySearchRow) => void;
}

/**
 * "Roteiros salvos" — os roteiros que o usuário favoritou (tabela `favorites`).
 * Tirar o coração de um card o remove da lista na hora.
 */
export function SavedItinerariesScreen({ onBack, onItineraryClick }: SavedItinerariesScreenProps) {
  const { user } = useAuth();
  const { isFavorite, ready } = useFavorites();

  const mountedAt = useRef(Date.now());

  // Lista + notas numa única consulta: o skeleton só some quando TUDO está carregado.
  const { data, dataUpdatedAt } = useQuery({
    queryKey: [FAVORITES_LIST_QUERY_KEY, user?.id],
    enabled: !!user?.id,
    queryFn: async () => {
      const items = await listFavoriteItineraries();
      const ratings = items.length ? await getAverageRatings(items.map((i) => i.id)) : {};
      return { items, ratings };
    },
    staleTime: 0,
    refetchOnMount: 'always',
  });

  const saved = data?.items;
  const ratings = data?.ratings;
  // Dados do cache (de antes de abrir a tela) não contam: só vale o que foi buscado
  // depois da abertura, senão o último favoritado não apareceria.
  const showSkeleton = !data || dataUpdatedAt < mountedAt.current;

  // Remove da tela assim que o coração é desmarcado (a lista do servidor é reconsultada em seguida).
  const visible = useMemo(
    () => (ready ? (saved ?? []).filter((i) => isFavorite(i.id)) : saved ?? []),
    [saved, isFavorite, ready],
  );
  const countLabel = `${visible.length} ${visible.length === 1 ? 'roteiro' : 'roteiros'}`;

  return (
    <div className="min-h-[100dvh] bg-[#F3F3F3] pb-6">
      <header className="px-4 pb-6" style={{ paddingTop: 'calc(max(16px, env(safe-area-inset-top)) + 12px)' }}>
        <div className="flex items-center gap-4 h-[38px]">
          <BackButton onClick={onBack} className="bg-transparent shadow-none" />
          <h1 className="text-[20px] leading-[24px] font-bold text-[#171F2C]">Roteiros salvos</h1>
        </div>
      </header>

      <main className="px-4 flex flex-col gap-6">
        {showSkeleton ? (
          <>
            <Skeleton className="h-4 w-24 rounded" />
            {Array.from({ length: 3 }).map((_, i) => (
              <Skeleton key={i} className="w-full h-[247px] rounded-[16px]" />
            ))}
          </>
        ) : visible.length === 0 ? (
          <div className="flex flex-col items-center text-center py-20">
            <div className="w-14 h-14 rounded-full bg-white flex items-center justify-center mb-3">
              <Icon name="favorite" size={24} className="text-[#141530]" />
            </div>
            <h2 className="text-[16px] font-semibold text-[#141530]">Nenhum roteiro salvo</h2>
            <p className="text-[14px] text-[#646464] mt-1 max-w-[260px]">
              Toque no coração de um roteiro para guardá-lo aqui.
            </p>
          </div>
        ) : (
          <>
            <p className="text-[14px] font-medium text-[#646464]">{countLabel}</p>
            <div className="flex flex-col gap-4">
              {visible.map((item) => (
                <MarketplaceItineraryCard
                  key={item.id}
                  className="w-full"
                  itinerary={{
                    itineraryId: item.id,
                    title: item.title,
                    image: tripCover(item) ?? '',
                    rating: ratings?.[item.id] ?? 0,
                    places: item.places,
                    days: tripLength(item),
                    author: item.authorName,
                    authorImage: item.authorAvatar,
                    price: (item.priceCents ?? 0) / 100,
                    badge: getItineraryBadge(item),
                  }}
                  onClick={() => onItineraryClick(item)}
                />
              ))}
            </div>
          </>
        )}
      </main>
    </div>
  );
}

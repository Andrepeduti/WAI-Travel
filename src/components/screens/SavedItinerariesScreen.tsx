import { useMemo, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { BackButton } from '@/components/ui/BackButton';
import { LoadErrorScreen } from '@/components/errors/LoadErrorScreen';
import { useLoadFailure } from '@/hooks/useLoadFailure';
import { ArrowsDownUp } from '@phosphor-icons/react/dist/csr/ArrowsDownUp';
import { Skeleton } from '@/components/ui/skeleton';
import { FavoriteItineraryCard, type FavoriteItineraryCardData } from '@/components/travel/FavoriteItineraryCard';
import { useAuth } from '@/contexts/AuthContext';
import { useFavorites, FAVORITES_LIST_QUERY_KEY } from '@/contexts/FavoritesContext';
import { listFavoriteItineraries } from '@/lib/favoritesApi';
import { getAverageRatings } from '@/lib/marketplaceApi';
import { tripCover, tripLength } from '@/lib/tripDisplay';
import { useRecommendedItineraries, type RecommendedItinerary } from '@/hooks/use-recommended-itineraries';
import type { PublicItinerarySearchRow } from '@/lib/itinerariesApi';

interface SavedItinerariesScreenProps {
  onBack: () => void;
  onItineraryClick: (itinerary: PublicItinerarySearchRow) => void;
  /** "Explorar roteiros" do estado vazio: leva o usuário para a loja de roteiros. */
  onExplore: () => void;
  /** Abre um roteiro sugerido ("Em alta para você") do estado vazio. */
  onRecommendedClick: (itinerary: RecommendedItinerary) => void;
}

interface SavedCard {
  data: FavoriteItineraryCardData;
  onOpen: () => void;
}

/** Último trecho do primeiro destino ("Cairo, Egito" → "Egito"). */
const mainDestination = (destinations: string[] | undefined) =>
  destinations?.[0]?.split(',').pop()?.trim() ?? '';

/**
 * "Favoritos" — os roteiros que o usuário favoritou (tabela `favorites`).
 * Tirar o coração de um card o remove da lista na hora.
 */
export function SavedItinerariesScreen({ onBack, onItineraryClick, onExplore, onRecommendedClick }: SavedItinerariesScreenProps) {
  const { user } = useAuth();
  const { isFavorite, ready } = useFavorites();
  const [oldestFirst, setOldestFirst] = useState(false);
  // Indicações favoritadas nesta tela: aparecem na lista antes do banco confirmar.
  const [justSaved, setJustSaved] = useState<RecommendedItinerary[]>([]);

  const mountedAt = useRef(Date.now());

  // Lista + notas numa única consulta: o skeleton só some quando TUDO está carregado.
  const favoritesQuery = useQuery({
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
  const { data, dataUpdatedAt, fetchStatus } = favoritesQuery;
  const loadFailure = useLoadFailure(favoritesQuery);

  const saved = data?.items;
  const ratings = data?.ratings;
  // Dados do cache (de antes de abrir a tela) não contam: só vale o que foi buscado
  // depois da abertura, senão o último favoritado não apareceria.
  // Se essa busca falhar (ou estiver sem internet), vale o cache.
  const showSkeleton = !data || (dataUpdatedAt < mountedAt.current && fetchStatus === 'fetching');

  // Remove da tela assim que o coração é desmarcado (a lista do servidor é reconsultada em seguida).
  const visible = useMemo(() => {
    const serverList = ready ? (saved ?? []).filter((i) => isFavorite(i.id)) : saved ?? [];
    const serverCards: SavedCard[] = serverList.map((item) => ({
      data: {
        itineraryId: item.id,
        title: item.title,
        image: tripCover(item) ?? '',
        days: tripLength(item),
        destination: mainDestination(item.destinations),
        price: (item.priceCents ?? 0) / 100,
        rating: ratings?.[item.id] ?? 0,
      },
      onOpen: () => onItineraryClick(item),
    }));
    // Favoritados agora pelas indicações: entram na hora, sem esperar o banco/refetch.
    const serverIds = new Set(serverList.map((i) => i.id));
    const localCards: SavedCard[] = justSaved
      .filter((r) => isFavorite(r.itineraryId) && !serverIds.has(r.itineraryId))
      .reverse() // o último favoritado vai primeiro
      .map((r) => ({
        data: {
          itineraryId: r.itineraryId,
          title: r.title,
          image: r.image,
          days: r.days,
          destination: mainDestination(r.destinations),
          price: r.price,
          rating: r.rating,
        },
        onOpen: () => onRecommendedClick(r),
      }));
    // A lista do servidor vem do mais recente para o mais antigo.
    const list = [...localCards, ...serverCards];
    return oldestFirst ? list.reverse() : list;
  }, [saved, ratings, isFavorite, ready, oldestFirst, justSaved, onItineraryClick, onRecommendedClick]);
  const countLabel = `${visible.length} ${visible.length === 1 ? 'roteiro salvo' : 'roteiros salvos'}`;

  if (loadFailure) return <LoadErrorScreen failure={loadFailure} onClose={onBack} />;

  return (
    <div className="min-h-[100dvh] bg-[#F3F3F3] flex flex-col">
      <header className="px-4 pb-6" style={{ paddingTop: 'calc(max(16px, env(safe-area-inset-top)) + 12px)' }}>
        <div className="flex items-center gap-4 h-[38px]">
          <BackButton onClick={onBack} className="bg-transparent shadow-none" />
          <h1 className="text-[20px] leading-[24px] font-bold text-[#171F2C]">Favoritos</h1>
        </div>
      </header>

      <main className="px-4 flex-1 flex flex-col">
        {showSkeleton ? (
          <div className="flex flex-col gap-4 pb-8">
            <Skeleton className="h-4 w-28 rounded" />
            <div className="grid grid-cols-2 gap-4">
              {Array.from({ length: 4 }).map((_, i) => (
                <Skeleton key={i} className="w-full h-[221px] rounded-[16px]" />
              ))}
            </div>
          </div>
        ) : visible.length === 0 ? (
          <FavoritesEmptyState
            onExplore={onExplore}
            onRecommendedClick={onRecommendedClick}
            onRecommendedSaved={(item) =>
              setJustSaved((prev) => [...prev.filter((r) => r.itineraryId !== item.itineraryId), item])
            }
          />
        ) : (
          <div className="flex flex-col gap-4 pb-8">
            <div className="flex items-center justify-between">
              <p className="text-[14px] text-[#646464]">{countLabel}</p>
              <button
                type="button"
                onClick={() => setOldestFirst((v) => !v)}
                className="flex items-center gap-1 text-[14px] font-semibold text-[#141530]"
              >
                {oldestFirst ? 'Mais antigos' : 'Mais recentes'}
                <ArrowsDownUp size={18} weight="bold" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-4">
              {visible.map((card) => (
                <FavoriteItineraryCard key={card.data.itineraryId} itinerary={card.data} onClick={card.onOpen} />
              ))}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}

/** Estado vazio: mascote, CTA e sugestões. Em componente próprio para só buscar as sugestões quando aparece. */
function FavoritesEmptyState({
  onExplore,
  onRecommendedClick,
  onRecommendedSaved,
}: Pick<SavedItinerariesScreenProps, 'onExplore' | 'onRecommendedClick'> & {
  onRecommendedSaved: (itinerary: RecommendedItinerary) => void;
}) {
  const { itineraries, loading } = useRecommendedItineraries(8);

  return (
    <div className="flex-1 flex flex-col pt-[80px]">
      <div className="flex flex-col items-center gap-4">
        <img src="/MascoteFavorito.svg" alt="" width={85} height={114} style={{ width: 85, height: 114 }} />
        <div className="flex flex-col items-center gap-2 text-center">
          <h2 className="text-[18px] font-semibold text-[#141530]">Você ainda não salvou roteiros</h2>
          <p className="text-[14px] font-medium leading-[1.45] text-[#818181]">Seus roteiros salvos aparecem aqui.</p>
        </div>
        <button
          type="button"
          onClick={onExplore}
          className="min-h-[44px] px-6 py-[10px] rounded-[16px] border border-[#141530] text-[16px] font-bold text-[#141530] active:scale-95 transition-transform"
        >
          Explorar roteiros
        </button>
      </div>

      {(loading || itineraries.length > 0) && (
        <section className="flex flex-col gap-3 mt-auto pt-10 pb-10">
          <h3 className="text-[16px] font-semibold text-[#141530]">Em alta para você</h3>
          {/* Carrossel: cards menores e sangrando até a borda, para o próximo aparecer. */}
          <div className="flex gap-3 overflow-x-auto scrollbar-hide -mx-4 px-4 snap-x snap-mandatory scroll-px-4">
            {loading && itineraries.length === 0 && (
              Array.from({ length: 3 }).map((_, i) => (
                <Skeleton key={i} className="w-[160px] h-[222px] rounded-[16px] shrink-0" />
              ))
            )}
            {itineraries.map((item) => (
              <FavoriteItineraryCard
                key={item.itineraryId}
                compact
                className="w-[160px] h-[222px] shrink-0 snap-start"
                itinerary={{
                  itineraryId: item.itineraryId,
                  title: item.title,
                  image: item.image,
                  days: item.days,
                  destination: mainDestination(item.destinations),
                  price: item.price,
                  rating: item.rating,
                }}
                onClick={() => onRecommendedClick(item)}
                onToggle={(favorited) => favorited && onRecommendedSaved(item)}
              />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

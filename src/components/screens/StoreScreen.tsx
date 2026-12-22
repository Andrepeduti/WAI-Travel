import { useState, useEffect, useMemo } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Icon } from '../ui/Icon';
import { ShoppingBag } from 'lucide-react';
import { Star } from '@phosphor-icons/react/dist/csr/Star';
import { Heart } from '@phosphor-icons/react/dist/csr/Heart';
import { HandbagSimple } from '@phosphor-icons/react/dist/csr/HandbagSimple';
import { Plus } from '@phosphor-icons/react/dist/csr/Plus';
import { SlidersHorizontal } from '@phosphor-icons/react/dist/csr/SlidersHorizontal';
import { useCreatorStatus } from '@/hooks/useUserGoals';
import { CreatorStoreGate } from '@/components/screens/CreatorStoreGate';
import {
  StoreFiltersScreen,
  DEFAULT_STORE_FILTERS,
  countStoreFilters,
  type StoreFilters,
} from '@/components/screens/StoreFiltersScreen';
import { resolveTripThumbnailImages } from '@/lib/coverImageResolver';
import { useMyItineraries } from '@/hooks/use-my-itineraries';
import { useGoHome } from '@/hooks/useGoHome';
import { LoadErrorScreen } from '@/components/errors/LoadErrorScreen';
import { type UserItinerary, ITINERARIES_CHANGED_EVENT } from '@/lib/itinerariesApi';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import { PURCHASES_CHANGED_EVENT } from '@/lib/purchasesApi';
import { getAverageRatings } from '@/lib/marketplaceApi';
import { ItineraryListSkeleton } from '@/components/ui/LoadingShimmers';
import { TripThumbnail } from '@/components/travel/TripThumbnail';

// Referências estáveis para quando as consultas ainda não retornaram.
const EMPTY_SALES_COUNTS: Record<string, number> = {};
const EMPTY_LISTINGS: Record<string, { status: string; priceCents: number | null; title: string | null }> = {};

interface StoreScreenProps {
  /** Rascunhos de venda abrem no planner. */
  onUserItineraryClick: (itinerary: UserItinerary) => void;
  /** Roteiros publicados abrem no dashboard do criador. */
  onUserPublicItineraryClick: (itinerary: UserItinerary) => void;
  onCreateItinerary: (type: 'seller') => void;
  /** "Acessar painel": abre o painel do criador. */
  onOpenPanel?: () => void;
}

/**
 * Fases de expansão: só criadores com acesso liberado veem a loja de verdade;
 * quem está na fila (ou ainda não respondeu o formulário) vê a tela de espera.
 */
export function StoreScreen(props: StoreScreenProps) {
  const { status, loading } = useCreatorStatus();
  if (loading) {
    return (
      <div className="min-h-[100dvh] pb-28 bg-white">
        <div className="px-4" style={{ paddingTop: 'calc(max(24px, env(safe-area-inset-top) + 16px))' }}>
          <h1 className="text-[24px] font-bold text-[#141530] mb-6">Minha loja</h1>
          <ItineraryListSkeleton count={3} />
        </div>
      </div>
    );
  }
  if (status === 'needs-form' || status === 'waitlist') return <CreatorStoreGate status={status} />;
  if (status === 'none') return null;
  return <ApprovedStore {...props} />;
}

function ApprovedStore({
  onUserItineraryClick,
  onUserPublicItineraryClick,
  onCreateItinerary,
  onOpenPanel,
}: StoreScreenProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [filters, setFilters] = useState<StoreFilters>(DEFAULT_STORE_FILTERS);
  const [filtersOpen, setFiltersOpen] = useState(false);

  const { user: authUser } = useAuth();
  const { itineraries: userItineraries, loading: itinerariesLoading, failure: loadFailure } = useMyItineraries();
  const goHome = useGoHome();

  const queryClient = useQueryClient();
  const userId = authUser?.id ?? null;

  // Vendas por roteiro (como vendedor).
  const { data: salesByItineraryData } = useQuery({
    queryKey: ['store-sales', userId],
    enabled: !!userId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('itinerary_sales')
        .select('itinerary_id')
        .eq('seller_id', userId!);
      if (error) throw error;
      const counts: Record<string, number> = {};
      for (const row of (data ?? []) as { itinerary_id: string }[]) {
        counts[row.itinerary_id] = (counts[row.itinerary_id] ?? 0) + 1;
      }
      return counts;
    },
  });
  const salesByItinerary = salesByItineraryData ?? EMPTY_SALES_COUNTS;

  useEffect(() => {
    const handler = () => queryClient.invalidateQueries({ queryKey: ['store-sales'] });
    window.addEventListener(PURCHASES_CHANGED_EVENT, handler);
    return () => window.removeEventListener(PURCHASES_CHANGED_EVENT, handler);
  }, [queryClient]);

  // Listings da loja do próprio vendedor. Roteiros pessoais publicados na loja
  // continuam com is_personal = true; o que os identifica é o listing.
  const { data: listingsData } = useQuery({
    queryKey: ['store-listings', userId],
    enabled: !!userId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('itinerary_store_listing')
        .select('itinerary_id, status, price_cents, listed_title')
        .eq('seller_id', userId!);
      if (error) throw error;
      const map: Record<string, { status: string; priceCents: number | null; title: string | null }> = {};
      for (const row of (data ?? []) as any[]) {
        map[row.itinerary_id] = {
          status: row.status,
          priceCents: row.price_cents ?? null,
          title: row.listed_title ?? null,
        };
      }
      return map;
    },
  });
  const listingsByItinerary = listingsData ?? EMPTY_LISTINGS;

  // Quantas vezes cada roteiro foi favoritado (o coração do card).
  const { data: favoritesData } = useQuery({
    queryKey: ['store-favorites', userId],
    enabled: !!userId,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('get_favorites_counts');
      if (error) throw error;
      const counts: Record<string, number> = {};
      for (const row of (data ?? []) as { itinerary_id: string; favorites_count: number }[]) {
        counts[row.itinerary_id] = Number(row.favorites_count);
      }
      return counts;
    },
  });
  const favoritesByItinerary = favoritesData ?? EMPTY_SALES_COUNTS;

  // Nota média (estrelas) de cada roteiro, a partir das avaliações.
  const ownIds = useMemo(
    () => userItineraries.filter((ui) => ui.userId === authUser?.id && !ui.deletedAt).map((ui) => ui.id as string),
    [userItineraries, authUser?.id],
  );
  const { data: ratingsData } = useQuery({
    queryKey: ['store-ratings', userId, ownIds.join(',')],
    enabled: !!userId && ownIds.length > 0,
    queryFn: () => getAverageRatings(ownIds),
  });
  const ratingsByItinerary = ratingsData ?? EMPTY_SALES_COUNTS;

  // Agrupa rajadas de eventos (cada save do planner emite um) num único refetch.
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    const handler = () => {
      if (timer) return;
      timer = setTimeout(() => {
        timer = null;
        queryClient.invalidateQueries({ queryKey: ['store-listings'] });
      }, 300);
    };
    window.addEventListener(ITINERARIES_CHANGED_EVENT, handler);
    return () => {
      window.removeEventListener(ITINERARIES_CHANGED_EVENT, handler);
      if (timer) clearTimeout(timer);
    };
  }, [queryClient]);

  // Roteiros publicados ou rascunhos de venda (apenas roteiros do próprio autor logado)
  const storeItems = useMemo(() => {
    return userItineraries
      .filter(
        (ui) =>
          ui.userId === authUser?.id &&
          !ui.deletedAt &&
          // Listing inativo = removido da loja: roteiros pessoais somem da lista;
          // os criados na aba loja continuam como rascunho.
          (ui.isPersonal === false ||
            (!!listingsByItinerary[ui.id] && listingsByItinerary[ui.id].status !== 'inactive')),
      )
      .map((ui) => {
        const validImages = ui.images.filter((image) => image && !image.startsWith('blob:'));
        const images = validImages.length > 0 ? validImages : resolveTripThumbnailImages(ui.destinations);
        const listing = listingsByItinerary[ui.id];

        let status: 'Ativo' | 'Rascunho' | 'Pausado' = 'Ativo';
        const unpublished = listing?.status === 'inactive';
        if (ui.status === 'suspended' || ui.isPaused || (listing && !unpublished && listing.status !== 'active')) {
          status = 'Pausado';
        } else if (ui.status === 'draft' && (!listing || unpublished)) {
          status = 'Rascunho';
        }

        return {
          id: ui.id as string | number,
          title: listing?.title || ui.title,
          images,
          priceCents: listing?.priceCents ?? ui.priceCents,
          salesCount: salesByItinerary[ui.id] ?? 0,
          rating: ratingsByItinerary[ui.id] ? Math.round(ratingsByItinerary[ui.id] * 10) / 10 : 0,
          likesCount: favoritesByItinerary[ui.id] ?? 0,
          createdAt: ui.createdAt,
          status,
          _userItinerary: ui,
        };
      });
  }, [userItineraries, salesByItinerary, listingsByItinerary, ratingsByItinerary, favoritesByItinerary, authUser?.id]);

  const maxPrice = useMemo(
    () => storeItems.reduce((m, it) => Math.max(m, (it.priceCents ?? 0) / 100), 0),
    [storeItems],
  );

  const filteredList = useMemo(() => {
    let list = storeItems;
    const q = searchQuery.toLowerCase().trim();
    if (q) {
      list = list.filter(
        (item) =>
          item.title?.toLowerCase().includes(q) ||
          item._userItinerary?.destinations?.some((d: string) => d.toLowerCase().includes(q)),
      );
    }
    if (filters.statuses.length > 0) list = list.filter((it) => filters.statuses.includes(it.status));
    if (filters.priceMin !== null || filters.priceMax !== null) {
      const lo = filters.priceMin ?? 0;
      const hi = filters.priceMax ?? Infinity;
      list = list.filter((it) => {
        const price = (it.priceCents ?? 0) / 100;
        return price >= lo && price <= hi;
      });
    }
    if (filters.sort !== 'all') {
      const time = (it: (typeof list)[number]) => (it.createdAt ? new Date(it.createdAt).getTime() : 0);
      const by = {
        rating: (a: (typeof list)[number], b: (typeof list)[number]) => b.rating - a.rating,
        sales: (a: (typeof list)[number], b: (typeof list)[number]) => b.salesCount - a.salesCount,
        recent: (a: (typeof list)[number], b: (typeof list)[number]) => time(b) - time(a),
      }[filters.sort];
      list = [...list].sort(by);
    }
    return list;
  }, [storeItems, searchQuery, filters]);

  const activeFilters = countStoreFilters(filters);
  const hasItems = storeItems.length > 0;

  const handleItemClick = (itinerary: UserItinerary) => {
    if (itinerary.status === 'draft') {
      onUserItineraryClick(itinerary);
    } else {
      onUserPublicItineraryClick(itinerary);
    }
  };

  if (loadFailure) return <LoadErrorScreen failure={loadFailure} onClose={goHome} />;

  return (
    <div className="min-h-[100dvh] pb-28 bg-white font-['Urbanist',sans-serif]">
      <header
        className="px-4 pb-4 flex items-center justify-between"
        style={{ paddingTop: 'calc(max(24px, env(safe-area-inset-top) + 16px))' }}
      >
        <h1 className="text-[24px] font-bold text-[#141530]">Minha loja</h1>
        {hasItems && onOpenPanel && (
          <button
            type="button"
            onClick={onOpenPanel}
            className="min-h-[44px] px-4 py-2.5 rounded-[16px] border border-[#141530] text-[16px] font-bold text-[#141530] active:scale-95 transition-transform"
          >
            Acessar painel
          </button>
        )}
      </header>

      {hasItems && (
        <div className="px-4 pt-4 pb-6 flex items-center gap-4">
          <div className="flex-1 flex items-center gap-2 bg-[#F6F6F6] rounded-[16px] p-4 transition-colors border border-transparent focus-within:border-primary">
            <Icon name="search" size={16} className="text-[#141530] flex-shrink-0" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Busque por um roteiro..."
              className="flex-1 min-w-0 bg-transparent text-[14px] font-medium text-[#141530] placeholder:text-[#9E9E9E] focus:outline-none"
            />
            {searchQuery && (
              <button type="button" onClick={() => setSearchQuery('')} aria-label="Limpar busca" className="text-[#8E8E93]">
                <Icon name="close" size={16} />
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={() => setFiltersOpen(true)}
            aria-label="Filtros"
            className="relative w-8 h-8 flex items-center justify-center text-[#141530] flex-shrink-0 active:scale-95 transition-transform"
          >
            <SlidersHorizontal size={32} />
            {activeFilters > 0 && <span className="absolute top-0 right-0 w-2.5 h-2.5 rounded-full bg-[#9DCC36] border border-white" />}
          </button>
        </div>
      )}

      <main className="px-4">
        {itinerariesLoading ? (
          <ItineraryListSkeleton count={3} />
        ) : !hasItems ? (
          <div className="flex flex-col items-center gap-6 pt-[42px]">
            <img src="/MascoteCriador.svg" alt="" className="w-[154px] h-[185px]" />
            <div className="flex flex-col items-center gap-6">
              <div className="flex flex-col items-center gap-2 text-center">
                <h3 className="text-[18px] font-semibold text-[#141530]">Você faz parte dos criadores WAI!</h3>
                <p className="text-[14px] font-medium text-[#7F7F7F] leading-[1.45] max-w-[249px]">
                  Comece a criar roteiros que inspiram outras pessoas a viajar.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onCreateItinerary('seller')}
                className="min-h-[48px] pl-4 pr-6 py-3 rounded-[16px] border border-[#141530] text-[16px] font-bold text-[#141530] active:scale-95 transition-transform"
              >
                Criar roteiro para venda
              </button>
            </div>
          </div>
        ) : filteredList.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 text-center">
            <div className="w-16 h-16 rounded-full bg-[#F4F4F5] flex items-center justify-center mb-3 text-[#8E8E93]">
              <ShoppingBag className="w-7 h-7" />
            </div>
            <h3 className="text-[16px] font-bold text-[#141530] mb-1">Nenhum roteiro encontrado</h3>
            <p className="text-[13px] text-[#8E8E93] max-w-xs mb-5">Tente buscar por outro termo ou ajustar os filtros.</p>
            {activeFilters > 0 && (
              <button
                type="button"
                onClick={() => setFilters(DEFAULT_STORE_FILTERS)}
                className="text-[14px] font-bold text-[#141530] underline"
              >
                Limpar filtros
              </button>
            )}
          </div>
        ) : (
          <div className="flex flex-col gap-6">
            {filteredList.map((item, i) => (
              <div key={item.id} className="flex flex-col gap-6">
                {i > 0 && <div className="h-px bg-[#F2F2F2]" />}
                <PublishedItineraryCard item={item} onClick={() => handleItemClick(item._userItinerary)} />
              </div>
            ))}
          </div>
        )}
      </main>

      {hasItems && !filtersOpen && (
        <div className="fixed bottom-[109px] left-1/2 -translate-x-1/2 z-30 w-[358px] max-w-[calc(100vw-32px)] flex justify-end pointer-events-none">
          <button
            type="button"
            onClick={() => onCreateItinerary('seller')}
            aria-label="Criar roteiro para venda"
            className="pointer-events-auto w-14 h-14 rounded-full flex items-center justify-center bg-[#9DCC36] text-[#141530] active:scale-95 transition-transform shadow-[0px_8px_12px_rgba(29,41,57,0.12)]"
          >
            <Plus size={32} />
          </button>
        </div>
      )}

      {filtersOpen && (
        <StoreFiltersScreen
          value={filters}
          maxPrice={maxPrice}
          onClose={() => setFiltersOpen(false)}
          onApply={(f) => {
            setFilters(f);
            setFiltersOpen(false);
          }}
        />
      )}
    </div>
  );
}

const STATUS_STYLES = {
  Ativo: 'border-[#3C8622] text-[#3C8622]',
  Rascunho: 'border-[#646464] text-[#646464]',
  Pausado: 'border-[#D8911E] text-[#D8911E]',
} as const;

// Card do roteiro (Figma "My store")
function PublishedItineraryCard({ item, onClick }: { item: any; onClick: () => void }) {
  const salesStr = item.salesCount === 0 || item.salesCount == null ? '-' : `${item.salesCount} vendas`;
  const ratingStr = item.rating === 0 || item.rating == null ? '-' : String(item.rating).replace('.', ',');
  const likesStr = item.likesCount === 0 || item.likesCount == null ? '-' : item.likesCount;

  const formattedPrice = item.priceCents
    ? `R$ ${(item.priceCents / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
    : '-';

  const metric = 'flex items-start gap-1 text-[14px] font-medium text-[#646464]';

  return (
    <div onClick={onClick} className="flex gap-4 items-center active:scale-[0.99] transition-transform cursor-pointer w-full">
      <TripThumbnail images={item.images} className="w-[95px] h-[94px] min-w-[95px] min-h-[94px] rounded-[8px]" />

      <div className="flex-1 min-w-0 flex flex-col justify-center h-[94px] gap-4">
        <div className="flex flex-col gap-3">
          <h3 className="font-semibold text-[16px] text-[#141530] truncate">{item.title}</h3>
          <div className="flex items-start gap-4">
            <span className={metric}><Star size={16} className="text-[#141530]" />{ratingStr}</span>
            <span className={metric}><Heart size={16} className="text-[#141530]" />{likesStr}</span>
            <span className={metric}><HandbagSimple size={16} className="text-[#141530]" />{salesStr}</span>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <span className="text-[14px] font-medium text-[#141530]">{formattedPrice}</span>
          <span className={`inline-flex items-center px-3 py-1 rounded-[8px] border bg-white text-[12px] font-medium ${STATUS_STYLES[item.status as keyof typeof STATUS_STYLES]}`}>
            {item.status}
          </span>
        </div>
      </div>
    </div>
  );
}

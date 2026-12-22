import { Icon } from '@/components/ui/Icon';
import { CaretLeft } from '@phosphor-icons/react/dist/csr/CaretLeft';
import { Heart } from '@phosphor-icons/react/dist/csr/Heart';
import { Export } from '@phosphor-icons/react/dist/csr/Export';
import { Star, CalendarDays, Flag } from 'lucide-react';
import { ReportSheet } from '@/components/social/ReportSheet';
import { reportItinerary } from '@/lib/socialInteractions';
import { MarketplaceSkeleton } from '@/components/ui/MarketplaceSkeleton';
import { ErrorScreen } from '@/components/errors/ErrorScreen';
import { LoadErrorScreen } from '@/components/errors/LoadErrorScreen';
import { useLoadFailure } from '@/hooks/useLoadFailure';
import { useGoHome } from '@/hooks/useGoHome';
import { shareItinerary } from '@/lib/shareItinerary';
import { recordItineraryEvent } from '@/lib/itineraryEvents';
import { useState, useMemo, useCallback, useEffect } from 'react';
import { useFavorites } from '@/contexts/FavoritesContext';
import { CheckoutScreen } from '@/components/screens/CheckoutScreen';
import { SEASONS_OPTIONS } from '@/components/travel/PublishItineraryFlow';
import { TripDatesSheet } from '@/components/travel/TripDatesSheet';
import type { PaymentReceipt } from '@/lib/payment';
import { PurchaseSuccessScreen } from '@/components/screens/PurchaseSuccessScreen';
import { AllReviewsScreen } from '@/components/screens/AllReviewsScreen';
import { differenceInDays, addDays, format, parseISO } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';
import { BackButton } from '@/components/ui/BackButton';
import { ensureBuyerCopy, getOwnedPurchases, emitPurchasesChanged } from '@/lib/purchasesApi';
import { getInterestIcon } from '@/lib/interestIcons';
import { supabase } from '@/integrations/supabase/client';
import { useQuery } from '@tanstack/react-query';
import { getMarketplaceItinerary, getItineraryReviews } from '@/lib/marketplaceApi';
import { loadPlannerData } from '@/lib/plannerApi';
import { Loader2, MapPin, Sun, ChevronDown, ChevronUp } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { recordRecentlyViewed } from '@/lib/recentlyViewed';
import { resolveCoverImage } from '@/lib/coverImageResolver';
import { startCheckoutSession, completeCheckoutSession } from '@/lib/homeModulesApi';

// ─── Season helpers ──────────────────────────────────────────────────────────
const SOUTHERN_HEMISPHERE_KEYWORDS = [
  'brasil', 'brazil', 'argentin', 'chile', 'urugua', 'paragua', 'bolívia', 'bolivia',
  'peru', 'equador', 'ecuador', 'colômbia', 'colombia', 'venezuel',
  'austrália', 'australia', 'nova zelândia', 'new zealand',
  'áfrica do sul', 'south africa',
];

function isSouthernHemisphere(destinations: string[]): boolean {
  return destinations.some((d) => {
    const lower = d.toLowerCase();
    return SOUTHERN_HEMISPHERE_KEYWORDS.some((k) => lower.includes(k));
  });
}

function getSeasonForDate(date: Date, destinations: string[]): string {
  const m = date.getMonth();
  let season: string;
  if (m === 11 || m <= 1) season = 'Inverno';
  else if (m <= 4) season = 'Primavera';
  else if (m <= 7) season = 'Verão';
  else season = 'Outono';
  if (isSouthernHemisphere(destinations)) {
    const swap: Record<string, string> = { Inverno: 'Verão', Verão: 'Inverno', Primavera: 'Outono', Outono: 'Primavera' };
    season = swap[season];
  }
  return season;
}


// ─── Types ───────────────────────────────────────────────────────────────────

interface DayItinerary {
  day: number;
  title: string;
  description: string;
  places: string[];
  estimatedTime: string;
}

interface Place {
  id: number;
  name: string;
  image: string;
  category: string;
  rating: number;
}

interface Review {
  id: string;
  userName: string;
  userUsername?: string;
  userImage: string;
  rating: number;
  date: string;
  comment: string;
}

// ─── Props ───────────────────────────────────────────────────────────────────

export interface MarketplaceItineraryScreenProps {
  itineraryId: number | string;
  onBack: () => void;
  onViewPurchasedItinerary?: (itineraryId: number | string, newStartDate?: Date, newEndDate?: Date) => void | Promise<void>;
  onViewCreator?: (author: string, authorImage: string, authorUserId?: string, authorUsername?: string) => void;
  authorOverride?: string;
  authorImageOverride?: string;
  /** Optional dataset injected from outside (e.g. a user-published itinerary not in the static catalog). */
  datasetOverride?: any | null;
  /** True when the current user owns this published itinerary — swaps "favorite" for the ⋮ menu. */
  isOwner?: boolean;
  /** Owner-only callbacks shown in the ⋮ menu */
  onManageItinerary?: () => void;
  onViewSalesDashboard?: () => void;
  onUnpublish?: () => void;
  onDeleteItinerary?: () => void;
  /** Abre o chat com o autor do roteiro (deep-link para a tela de Mensagens). */
  onOpenChat?: (
    author: string,
    authorImage: string,
    itineraryContext?: {
      itineraryId?: number | string;
      title: string;
      thumbnail: string;
      destination?: string;
      price?: number;
    },
    authorUserId?: string,
  ) => void;
  /** Abre o checkout automaticamente ao montar (usado ao retomar uma compra interrompida). */
  autoOpenCheckout?: boolean;
  /** Voltar do checkout sai da tela (ex.: "Pagar agora" do Histórico volta ao histórico). */
  exitOnCheckoutBack?: boolean;
}

/**
 * Tela pública / marketplace do roteiro.
 * mode: marketplace
 *
 * Apenas visualização — sem edição.
 * Exibe: criador, avaliações, curtidas, descrição, tags, dia-a-dia com lock,
 * locais incluídos, reviews e botão de compra.
 */
export function MarketplaceItineraryScreen({ itineraryId, onBack, onViewPurchasedItinerary, onViewCreator, authorOverride, authorImageOverride, datasetOverride, isOwner = false, onManageItinerary, onViewSalesDashboard, onUnpublish, onDeleteItinerary, onOpenChat, autoOpenCheckout, exitOnCheckoutBack = false }: MarketplaceItineraryScreenProps) {

  const idStr = String(itineraryId);
  const { user } = useAuth();

  // "Vistos recentemente" da Home: abrir o detalhe de um roteiro à venda (de outra pessoa).
  useEffect(() => {
    if (user?.id && !isOwner) {
      recordRecentlyViewed(user.id, idStr);
      // Contabiliza a visualização no dashboard do criador (o servidor ignora o dono e deduplica).
      void recordItineraryEvent(idStr, 'view');
    }
  }, [user?.id, idStr, isOwner]);

  // Já comprou este roteiro? Não pode comprar duas vezes.
  const { data: ownedPurchases } = useQuery({
    queryKey: ['trips-sales', user?.id],
    enabled: !!user?.id,
    queryFn: getOwnedPurchases,
  });
  const alreadyPurchased = !!ownedPurchases?.[idStr];

  const itineraryQuery = useQuery({
    queryKey: ['marketplace-itinerary', 'v2', idStr],
    queryFn: async () => {
      // As imagens (capa/avatar) são pré-carregadas pelo `preloadImages` abaixo,
      // em paralelo — não baixamos de novo aqui antes de mostrar a tela.
      return getMarketplaceItinerary(idStr);
    },
    staleTime: Infinity,
    enabled: !!idStr,
  });
  const { data: marketplaceData, isLoading: isLoadingItinerary } = itineraryQuery;
  const loadFailure = useLoadFailure(itineraryQuery);
  const goHome = useGoHome();

  // Dono do roteiro: vem da prop ou é detectado pelos dados (evita abrir o checkout do próprio roteiro).
  const isSelf = isOwner || (!!user?.id && !!marketplaceData?.userId && marketplaceData.userId === user.id);

  const { data: reviewsData, isLoading: isLoadingReviews } = useQuery({
    queryKey: ['itinerary-reviews', idStr],
    queryFn: async () => {
      const reviews = await getItineraryReviews(idStr);
      if (reviews && reviews.length > 0) {
        const promises = reviews.map(r => {
          if (r.userImage) {
            return fetch(r.userImage)
              .then(res => res.blob())
              .then(blob => {
                r.userImage = URL.createObjectURL(blob);
              })
              .catch(console.error);
          }
          return Promise.resolve();
        });
        await Promise.all(promises);
      }
      return reviews;
    },
    staleTime: Infinity,
    enabled: !!idStr,
  });

  const { data: plannerData, isLoading: isLoadingPlanner } = useQuery({
    queryKey: ['planner-data', idStr],
    queryFn: () => loadPlannerData(idStr),
    staleTime: Infinity,
    enabled: !!idStr,
  });

  const itineraryData = useMemo(() => {
    if (!marketplaceData) return null;

    // We only have startDate and endDate strings in marketplaceData
    let totalDays = 3;
    if (marketplaceData.isFlexible && marketplaceData.durationDays) {
      totalDays = marketplaceData.durationDays;
    } else if (marketplaceData.startDate && marketplaceData.endDate) {
      try {
        totalDays = Math.max(1, differenceInDays(parseISO(marketplaceData.endDate), parseISO(marketplaceData.startDate)) + 1);
      } catch (e) { }
    }

    const uniqueCities = new Set(marketplaceData.destinations.map(d => d.split(',')[0].trim()));
    const rCount = reviewsData?.length || 0;
    const avgRating = rCount > 0 ? (reviewsData!.reduce((acc, curr) => acc + curr.rating, 0) / rCount).toFixed(1) : '0';

    return {
      id: marketplaceData.id,
      title: marketplaceData.title || 'Roteiro',
      subtitle: `${totalDays} dias • ${uniqueCities.size} cidades`,
      // Capa do roteiro; sem capa própria, a do destino (a mesma que as listas usam), nunca uma foto fixa.
      image:
        marketplaceData.images?.[0] && !marketplaceData.images[0].includes('placeholder')
          ? marketplaceData.images[0]
          : resolveCoverImage(marketplaceData.destinations ?? []).url,
      rating: Number(avgRating),
      reviewCount: rCount,
      price: (marketplaceData.priceCents ?? 0) / 100,
      author: authorOverride || marketplaceData.authorName || 'Autor',
      authorImage: authorImageOverride || marketplaceData.authorAvatar || '',
      authorUsername: marketplaceData.authorUsername || (authorOverride || marketplaceData.authorName || 'Autor'),
      authorUserId: marketplaceData.userId,
      authorVerified: true, // Assuming published means verified enough for this UI
      duration: `${totalDays} dias`,
      cities: uniqueCities.size || 1,
      places: marketplaceData.places || 0,
      description: marketplaceData.description ?? '',
      tags: marketplaceData.tags ?? [],
      seasons: marketplaceData.seasons ?? [],
      destinations: marketplaceData.destinations ?? [],
      isFlexible: marketplaceData.isFlexible,
      durationDays: marketplaceData.durationDays,
      startDate: marketplaceData.startDate ? parseISO(marketplaceData.startDate) : undefined,
      endDate: marketplaceData.endDate ? parseISO(marketplaceData.endDate) : undefined,
      salesCount: (marketplaceData as any).salesCount || 0,
      createdAt: marketplaceData.createdAt,
    };
  }, [marketplaceData, reviewsData, authorOverride, authorImageOverride]);

  const derivedDays = useMemo<DayItinerary[]>(() => {
    if (!plannerData || !plannerData.activities) return [];

    const days: DayItinerary[] = [];
    Object.keys(plannerData.activities).forEach(dayKey => {
      const day = Number(dayKey);
      const acts = plannerData.activities[day] || [];
      if (acts.length > 0) {
        days.push({
          day,
          title: `Dia ${day}`,
          description: `Dia ${day} do roteiro com ${acts.length} atividades planejadas.`,
          places: acts.map(a => a.name),
          estimatedTime: `${acts.length * 2} horas`,
        });
      }
    });
    return days.sort((a, b) => a.day - b.day);
  }, [plannerData]);

  const derivedPlaces = useMemo<Place[]>(() => {
    if (!plannerData || !plannerData.activities) return [];
    const allPlaces: Place[] = [];
    Object.values(plannerData.activities).forEach(acts => {
      acts.forEach(a => {
        allPlaces.push({
          id: a.id,
          name: a.name,
          image: a.image || 'https://images.unsplash.com/photo-1541849546-216549ae216d?w=800',
          category: a.category || 'Atividade',
          rating: a.rating || 4.5,
        });
      });
    });
    return allPlaces.slice(0, 10); // Show max 10 places in summary
  }, [plannerData]);

  const seasonLabel = useMemo(() => {
    if (!itineraryData) return '';
    const norm = (v: string) => v.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
    // Temporadas escolhidas pelo criador na publicação têm prioridade.
    const chosen = (itineraryData.seasons ?? [])
      .map((raw: string) => SEASONS_OPTIONS.find((o) => o.id === norm(raw) || norm(o.label) === norm(raw))?.label ?? raw)
      .filter(Boolean) as string[];
    if (chosen.length > 0) return chosen.join(', ');
    if (itineraryData.startDate) return getSeasonForDate(itineraryData.startDate, itineraryData.destinations);
    return 'O ano todo';
  }, [itineraryData]);

  const suggestedDateLabel = useMemo(() => {
    if (!itineraryData?.startDate || !itineraryData?.endDate) return '';
    return `${format(itineraryData.startDate, "dd MMM", { locale: ptBR })} — ${format(itineraryData.endDate, "dd MMM yyyy", { locale: ptBR })}`;
  }, [itineraryData]);



  const { toggleFavorite, isFavorite } = useFavorites();
  const isFavorited = itineraryData ? isFavorite(itineraryData.id) : false;
  const [expandedDays, setExpandedDays] = useState<Set<number>>(new Set([1]));
  const [showAllReviews, setShowAllReviews] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [openingPurchased, setOpeningPurchased] = useState(false);
  const handleOpenPurchased = async () => {
    if (openingPurchased) return;
    setOpeningPurchased(true);
    try {
      await onViewPurchasedItinerary?.(itineraryId);
    } finally {
      setOpeningPurchased(false);
    }
  };
  const [showAllDays, setShowAllDays] = useState(false);
  const [showCheckout, setShowCheckout] = useState(false);
  const [showPurchaseSuccess, setShowPurchaseSuccess] = useState(false);
  const [showDateChoice, setShowDateChoice] = useState(false);
  const [receipt, setReceipt] = useState<PaymentReceipt | null>(null);
  const [isFollowing, setIsFollowing] = useState(false);
  const [expandedReviews, setExpandedReviews] = useState<Set<string>>(new Set());

  useEffect(() => {
    if (autoOpenCheckout && !alreadyPurchased && !isSelf) {
      setShowCheckout(true);
    }
  }, [autoOpenCheckout, alreadyPurchased, isSelf]);

  // "Continue comprando" da Home: abrir o checkout inicia/retoma a compra (reinicia os 7 dias).
  useEffect(() => {
    if (showCheckout) void startCheckoutSession(idStr);
  }, [showCheckout, idStr]);

  const handleToggleFollow = useCallback(() => {
    setIsFollowing(prev => {
      const next = !prev;
      toast.success(next ? `Seguindo ${itineraryData?.author}` : `Você deixou de seguir ${itineraryData?.author}`);
      return next;
    });
  }, [itineraryData?.author]);

  const handleOpenChat = useCallback(async () => {
    if (!itineraryData) return;
    if (!onOpenChat) {
      toast.success(`Abrindo conversa com ${itineraryData.author}…`);
      return;
    }
    const destination = itineraryData?.destinations?.[0];
    // Resolve o userId real do autor pelo username (quando existir).
    let authorUserId: string | undefined;
    const usernameRaw = (itineraryData.authorUsername || '').replace(/^@/, '').trim();
    if (usernameRaw) {
      try {
        const { data } = await supabase
          .from('profiles_public')
          .select('user_id')
          .ilike('username', usernameRaw)
          .maybeSingle();
        if (data?.user_id) authorUserId = data.user_id as string;
      } catch {
        // ignora — segue em modo local
      }
    }
    onOpenChat(itineraryData.author, itineraryData.authorImage, {
      itineraryId: itineraryData.id,
      title: itineraryData.title,
      thumbnail: itineraryData.image,
      destination,
      price: itineraryData.price,
    }, authorUserId);
  }, [onOpenChat, itineraryData?.author, itineraryData?.authorImage, itineraryData?.authorUsername, itineraryData?.title, itineraryData?.image, itineraryData?.id, itineraryData?.price]);



  const totalDaysCount = useMemo(() => {
    if (itineraryData?.isFlexible && itineraryData?.durationDays) return itineraryData.durationDays;
    if (!itineraryData?.startDate || !itineraryData?.endDate) return 3;
    return differenceInDays(itineraryData.endDate, itineraryData.startDate);
  }, [itineraryData]);

  const handleKeepOriginalDates = () => {
    setShowDateChoice(false);
    const s0 = itineraryData?.startDate;
    const e0 = itineraryData?.endDate;
    onViewPurchasedItinerary?.(itineraryId, s0 ? new Date(s0) : undefined, e0 ? new Date(e0) : undefined);
  };

  const handleNewStartDate = (start: Date) => {
    setShowDateChoice(false);
    onViewPurchasedItinerary?.(itineraryId, start, addDays(start, totalDaysCount));
  };

  const toggleDay = (day: number) => {
    const newExpanded = new Set(expandedDays);
    if (newExpanded.has(day)) {
      newExpanded.delete(day);
    } else {
      newExpanded.add(day);
    }
    setExpandedDays(newExpanded);
  };

  const [visualsReady, setVisualsReady] = useState(false);

  useEffect(() => {
    let cancelled = false;
    if (itineraryData && !isLoadingItinerary) {
      (async () => {
        const { preloadImages } = await import('@/lib/preloadImages');
        const toLoad = [itineraryData.image, itineraryData.authorImage].filter(Boolean);
        // Espera no máximo 1,2s pelas imagens: o resto da tela não deve ficar refém de uma capa lenta.
        await Promise.race([preloadImages(toLoad), new Promise((r) => setTimeout(r, 1200))]);
        if (!cancelled) setVisualsReady(true);
      })();
    }
    return () => { cancelled = true; };
  }, [itineraryData, isLoadingItinerary]);

  if (loadFailure) return <LoadErrorScreen failure={loadFailure} onClose={onBack} />;

  if (!isLoadingItinerary && !itineraryData) {
    return <ErrorScreen variant="itinerary-unavailable" onAction={goHome} onClose={onBack} />;
  }

  if (isLoadingItinerary || !visualsReady) {
    // Indo direto ao checkout: o mesmo loading em tela cheia dele, sem piscar o detalhe.
    if (autoOpenCheckout) {
      return (
        <div className="min-h-[100dvh] bg-[#F2F2F2] flex items-center justify-center" role="status" aria-label="Carregando">
          <div className="w-8 h-8 border-[3px] border-[#9DCC36] border-t-transparent rounded-full animate-spin" />
        </div>
      );
    }
    return <MarketplaceSkeleton />;
  }

  if (showCheckout) {
    return (
      <CheckoutScreen
        itinerary={itineraryData}
        onBack={() => (exitOnCheckoutBack ? onBack() : setShowCheckout(false))}
        onPaid={async (r) => {
          setReceipt(r);
          setShowCheckout(false);
          setShowPurchaseSuccess(true);
          void completeCheckoutSession(idStr);
          emitPurchasesChanged();
          // A venda já foi registrada pelo servidor (webhook). Aqui só liberamos o roteiro:
          // cópia editável na conta do comprador.
          const copyId = await ensureBuyerCopy({
            sourceId: itineraryData.id,
            title: itineraryData.title,
            destinations: itineraryData.destinations,
            image: itineraryData.image,
            places: itineraryData.places,
            isFlexible: itineraryData.isFlexible,
            durationDays: itineraryData.durationDays,
          });
          if (!copyId) toast.error('Compra confirmada, mas não foi possível copiar o roteiro. Tente abrir novamente.');
        }}
      />
    );
  }

  if (showAllReviews && reviewsData && reviewsData.length > 0) {
    const rData = reviewsData ?? [];
    const avg = rData.length > 0
      ? rData.reduce((s, r) => s + r.rating, 0) / rData.length
      : 0;
    return (
      <AllReviewsScreen
        creatorName={itineraryData.author}
        averageRating={avg}
        reviews={rData.map((r) => ({
          user: r.userName,
          text: r.comment,
          avatar: r.userImage,
          itineraryTitle: itineraryData.title,
          itineraryId: itineraryData.id,
          rating: r.rating,
        }))}
        onBack={() => setShowAllReviews(false)}
      />
    );
  }

  if (showPurchaseSuccess && receipt) {
    return (
      <>
        <PurchaseSuccessScreen
          itinerary={itineraryData}
          receipt={receipt}
          onViewItinerary={() => setShowDateChoice(true)}
          onClose={() => { setShowPurchaseSuccess(false); onBack(); }}
        />
        <TripDatesSheet
          open={showDateChoice}
          canKeepOriginal={!itineraryData.isFlexible && !!itineraryData.startDate}
          originalLabel={suggestedDateLabel || itineraryData.duration}
          onClose={() => setShowDateChoice(false)}
          onKeepOriginal={handleKeepOriginalDates}
          onConfirmNewStart={handleNewStartDate}
        />
      </>
    );
  }

  const daysToShow = showAllDays ? derivedDays : derivedDays.slice(0, 3);
  const handleShare = () =>
    shareItinerary({
      title: itineraryData.title,
      author: itineraryData.author,
      description: `${derivedDays.length} dias, ${itineraryData.places} locais. A partir de R$ ${itineraryData.price.toFixed(2).replace('.', ',')}`,
      datasetId: itineraryId,
      itineraryId: idStr,
    });
  const authorHandle = itineraryData.authorUsername
    ? (itineraryData.authorUsername.startsWith('@') ? itineraryData.authorUsername : `@${itineraryData.authorUsername}`)
    : '';
  const tagsToShow = itineraryData.tags.filter((t) => t !== '_FLEXIBLE_DATES_');
  const isFlexibleDates = itineraryData.isFlexible || itineraryData.tags?.includes('_FLEXIBLE_DATES_');
  const priceLabel = `R$ ${itineraryData.price.toFixed(2).replace('.', ',')}`;

  return (
    <div className={cn('min-h-[100dvh] bg-white', alreadyPurchased && !isSelf ? 'pb-44' : 'pb-28')}>
      {/* Hero */}
      <div className="relative h-[280px] rounded-b-[28px] overflow-hidden">
        <img src={itineraryData.image} alt={itineraryData.title} className="absolute inset-0 w-full h-full object-cover" />
        <div className="absolute inset-0" style={{ background: 'linear-gradient(180deg, rgba(0,0,0,0.25) 0%, rgba(0,0,0,0) 35%, rgba(0,0,0,0.7) 100%)' }} />

        <div className="absolute top-0 left-0 right-0 px-4 flex items-center justify-between z-10" style={{ paddingTop: 'calc(max(16px, env(safe-area-inset-top)) + 12px)' }}>
          <BackButton onClick={onBack} className="bg-[#FEFEFE]" icon={<CaretLeft size={16} weight="light" color="#141530" />} />
          <div className="flex gap-4">
            <button
              onClick={() => toggleFavorite(itineraryData.id)}
              aria-label="Favoritar"
              className="w-10 h-10 rounded-full bg-[#FEFEFE] flex items-center justify-center active:scale-95"
            >
              <Heart size={16} weight={isFavorited ? 'fill' : 'light'} color={isFavorited ? '#E5484D' : '#141530'} />
            </button>
            <button onClick={handleShare} aria-label="Compartilhar" className="w-10 h-10 rounded-full bg-[#FEFEFE] flex items-center justify-center active:scale-95">
              <Export size={16} weight="light" color="#141530" />
            </button>
          </div>
        </div>

        <div className="absolute bottom-0 left-0 right-0 px-5 pb-5 text-white">
          <h1 className="text-[26px] font-bold leading-tight mb-1">{itineraryData.title}</h1>
          <div className="flex items-center flex-wrap gap-x-2 text-[13px] mb-3">
            <span>{derivedDays.length || totalDaysCount} dias</span>
            <span className="opacity-60">|</span>
            <span>{itineraryData.cities} {itineraryData.cities === 1 ? 'cidade' : 'cidades'}</span>
            {itineraryData.reviewCount > 0 && (
              <>
                <span className="opacity-60">|</span>
                <Star size={12} fill="#F2B90C" color="#F2B90C" />
                <span>{itineraryData.rating.toFixed(1).replace('.', ',')} ({itineraryData.reviewCount} avaliações)</span>
              </>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              className="flex items-center gap-2 min-w-0"
              onClick={() => onViewCreator?.(itineraryData.author, itineraryData.authorImage, itineraryData.authorUserId, itineraryData.authorUsername)}
            >
              <img src={itineraryData.authorImage} alt={itineraryData.author} className="w-7 h-7 rounded-full object-cover border border-white/60" />
              <span className="text-[13px] font-medium truncate">{authorHandle || itineraryData.author}</span>
            </button>
            {itineraryData.createdAt && (
              <span className="text-[11px] rounded-full px-2.5 py-1 border border-white/70 whitespace-nowrap">
                Criado em: {format(parseISO(itineraryData.createdAt), 'dd/MM/yy')}
              </span>
            )}
          </div>
        </div>
      </div>

      <div className="px-5">
        {/* Sobre */}
        <div className="pt-5">
          <p className="text-[14px] text-foreground/80 leading-relaxed whitespace-pre-line mb-5">
            {itineraryData.description?.trim()
              ? itineraryData.description
              : `Roteiro completo com ${derivedDays.length} dias, ${derivedPlaces.length} locais imperdíveis e dicas práticas para aproveitar ao máximo sua viagem por ${itineraryData.title.toLowerCase()}.`}
          </p>

          <div className="divide-y divide-border/70">
            {itineraryData.destinations.length > 0 && (
              <div className="py-3.5 flex gap-3">
                <MapPin size={18} className="mt-0.5 flex-shrink-0" color="#1A1C40" />
                <div>
                  <p className="text-[15px] font-semibold text-[#1A1C40]">Destinos</p>
                  <p className="text-[13px] text-muted-foreground mt-0.5">{itineraryData.destinations.join('  |  ')}</p>
                </div>
              </div>
            )}
            {seasonLabel && (
              <div className="py-3.5 flex gap-3">
                <Sun size={18} className="mt-0.5 flex-shrink-0" color="#1A1C40" />
                <div>
                  <p className="text-[15px] font-semibold text-[#1A1C40]">Temporada recomendada</p>
                  <p className="text-[13px] text-muted-foreground mt-0.5">{seasonLabel}</p>
                </div>
              </div>
            )}
            <div className="py-3.5 flex gap-3">
              <CalendarDays size={18} className="mt-0.5 flex-shrink-0" color="#1A1C40" />
              <div>
                <p className="text-[15px] font-semibold text-[#1A1C40]">Período recomendado</p>
                <p className="text-[13px] text-muted-foreground mt-0.5">
                  {isFlexibleDates ? itineraryData.duration : (suggestedDateLabel || itineraryData.duration)}
                </p>
              </div>
            </div>
          </div>

          {tagsToShow.length > 0 && (
            <section className="mt-5">
              <h2 className="text-[17px] font-semibold text-[#1A1C40] mb-3">Perfeito para</h2>
              <div className="flex flex-wrap gap-2">
                {tagsToShow.map((tag) => (
                  <span key={tag} className="inline-flex items-center gap-1.5 h-8 rounded-full px-3 border border-[#1A1C40]/60 text-[12px] font-medium text-[#1A1C40]">
                    <Icon name={getInterestIcon(tag)} size={14} style={{ color: '#1A1C40' }} />
                    {tag.charAt(0).toUpperCase() + tag.slice(1)}
                  </span>
                ))}
              </div>
            </section>
          )}

          {/* Criador */}
          <section className="mt-6">
            <h2 className="text-[17px] font-semibold text-[#1A1C40] mb-3">Criador</h2>
            <div className="flex items-center justify-between">
              <button
                className="flex items-center gap-3 min-w-0 text-left"
                onClick={() => onViewCreator?.(itineraryData.author, itineraryData.authorImage, itineraryData.authorUserId, itineraryData.authorUsername)}
              >
                <img src={itineraryData.authorImage} alt={itineraryData.author} className="w-12 h-12 rounded-full object-cover" />
                <div className="min-w-0">
                  <p className="text-[15px] font-semibold text-[#1A1C40] truncate">{itineraryData.author}</p>
                  <p className="text-xs text-muted-foreground truncate">{authorHandle}</p>
                </div>
              </button>
              {!isSelf && (
                <div className="flex gap-2 flex-shrink-0">
                  <button
                    onClick={handleOpenChat}
                    aria-label={`Conversar com ${itineraryData.author}`}
                    className="w-10 h-10 rounded-full border border-border flex items-center justify-center active:scale-95"
                  >
                    <Icon name="chat_bubble" size={18} />
                  </button>
                  <button
                    onClick={handleToggleFollow}
                    aria-pressed={isFollowing}
                    className={cn(
                      'px-6 h-10 rounded-full text-sm font-semibold active:scale-95 transition-all',
                      isFollowing ? 'bg-white text-foreground border border-border' : 'text-white',
                    )}
                    style={isFollowing ? undefined : { background: '#1A1C40' }}
                  >
                    {isFollowing ? 'Seguindo' : 'Seguir'}
                  </button>
                </div>
              )}
            </div>
          </section>
        </div>

        {/* Itinerário */}
        <div className="pt-7">
          <h2 className="text-[17px] font-semibold text-[#1A1C40] mb-3">Roteiro</h2>
          <div className="space-y-3">
            {daysToShow.map((day) => {
              const isLocked = day.day > 1;
              const isExpanded = expandedDays.has(day.day);
              const visible = day.places.slice(0, 3);
              const extra = day.places.length - visible.length;
              return (
                <div key={day.day} className="rounded-[16px] border border-border overflow-hidden bg-white">
                  <button onClick={() => toggleDay(day.day)} className="w-full px-4 py-3.5 flex items-center justify-between text-left">
                    <p className="text-[14px]">
                      <span className="font-semibold text-[#1A1C40]">Dia {day.day}</span>
                      <span className="text-muted-foreground ml-2">{day.places.length} {day.places.length === 1 ? 'lugar' : 'lugares'}</span>
                    </p>
                    {isExpanded ? <ChevronUp size={20} color="#1A1C40" /> : <ChevronDown size={20} color="#1A1C40" />}
                  </button>
                  {isExpanded && (
                    <div className="px-4 pb-4">
                      {isLocked ? (
                        <div className="relative min-h-[104px] flex items-center justify-center">
                          {/* Placeholder: nomes reais dos locais não vão para a tela antes da compra. */}
                          <div className="absolute inset-0 space-y-3 py-1 blur-[1.5px]">
                            {Array.from({ length: Math.min(Math.max(day.places.length, 1), 3) }).map((_, i) => (
                              <div key={i} className="flex items-center gap-2.5">
                                <div className="w-1.5 h-1.5 rounded-full flex-shrink-0" style={{ background: '#9DCC36' }} />
                                <div className="h-3 rounded-full bg-muted" style={{ width: `${70 - i * 12}%` }} />
                              </div>
                            ))}
                          </div>
                          <div className="relative flex items-center gap-2 bg-white rounded-full px-4 py-2.5 shadow-lg border border-border/60">
                            <p className="text-[13px] font-semibold text-[#1A1C40]">
                              {day.places.length} {day.places.length === 1 ? 'local' : 'locais'} · compre para desbloquear
                            </p>
                            <Icon name="lock" size={16} className="text-muted-foreground flex-shrink-0" />
                          </div>
                        </div>
                      ) : (
                        <div className="space-y-2.5">
                          {visible.map((place, i) => (
                            <div key={i} className="flex items-center gap-2.5">
                              <div className="w-1.5 h-1.5 rounded-full flex-shrink-0" style={{ background: '#9DCC36' }} />
                              <span className="text-[13px] text-foreground/80">{place}</span>
                            </div>
                          ))}
                          {extra > 0 && (
                            <div className="flex items-center gap-2.5">
                              <div className="w-1.5 h-1.5 rounded-full flex-shrink-0" style={{ background: '#9DCC36' }} />
                              <span className="text-[13px] text-foreground/80">+{extra}</span>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
          {derivedDays.length > 3 && (
            <button
              onClick={() => setShowAllDays(!showAllDays)}
              className="w-full mt-3 h-12 rounded-[16px] border-2 text-[14px] font-semibold active:scale-[0.99]"
              style={{ borderColor: '#1A1C40', color: '#1A1C40' }}
            >
              {showAllDays ? 'Exibir menos' : 'Exibir todos os dias'}
            </button>
          )}

          {derivedPlaces.length > 0 && (
            <section className="mt-7">
              <h2 className="text-[17px] font-semibold text-[#1A1C40] mb-3">Alguns lugares deste roteiro</h2>
              <div className="-mx-5 pl-5 overflow-x-auto scrollbar-hide">
                <div className="flex gap-3 pr-5">
                  {derivedPlaces.map((place) => (
                    <div key={place.id} className="flex-shrink-0 w-[160px]">
                      <img src={place.image} alt={place.name} className="w-full h-[130px] rounded-2xl object-cover mb-2" />
                      <p className="text-[13px] font-semibold text-[#1A1C40] truncate">{place.name}</p>
                      <p className="text-[11px] text-muted-foreground truncate">{place.category}</p>
                    </div>
                  ))}
                </div>
              </div>
            </section>
          )}
        </div>

        {/* Avaliações */}
        <div className="pt-7">
          <h2 className="text-[17px] font-semibold text-[#1A1C40] mb-3">Avaliações</h2>
          {reviewsData && reviewsData.length > 0 ? (
            <>
              <div className="space-y-3">
                {reviewsData.slice(0, 2).map((review) => {
                  const open = expandedReviews.has(review.id);
                  return (
                    <div key={review.id} className="rounded-2xl border border-border p-4">
                      <div className="flex items-center gap-3 mb-2">
                        <img src={review.userImage} alt={review.userName} className="w-10 h-10 rounded-full object-cover" />
                        <div className="flex-1 min-w-0">
                          <p className="text-[14px] font-semibold text-[#1A1C40] truncate">{review.userName}</p>
                          {review.userUsername && (
                            <p className="text-xs text-muted-foreground truncate">@{review.userUsername.replace(/^@/, '')}</p>
                          )}
                        </div>
                        <div className="flex items-center gap-1">
                          <Star size={13} fill="#F2B90C" color="#F2B90C" />
                          <span className="text-[13px] font-medium">{Number(review.rating).toFixed(1).replace('.', ',')}</span>
                        </div>
                      </div>
                      <p className={cn('text-[13px] text-foreground/80 leading-relaxed', !open && 'line-clamp-2')}>“{review.comment}”</p>
                      {review.comment && review.comment.length > 90 && (
                        <button
                          onClick={() => setExpandedReviews((prev) => {
                            const next = new Set(prev);
                            if (next.has(review.id)) next.delete(review.id); else next.add(review.id);
                            return next;
                          })}
                          className="mt-1.5 flex items-center gap-1 text-[13px] font-semibold text-[#1A1C40]"
                        >
                          {open ? 'Exibir menos' : 'Exibir mais'}
                          {open ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                        </button>
                      )}
                      <p className="text-[11px] text-muted-foreground mt-2">{review.date}</p>
                    </div>
                  );
                })}
              </div>
              <button
                onClick={() => setShowAllReviews(true)}
                className="w-full mt-3 h-12 rounded-[16px] border text-[14px] font-semibold active:scale-[0.99]"
                style={{ borderColor: '#1A1C40', color: '#1A1C40' }}
              >
                Ir para todas as avaliações
              </button>
            </>
          ) : (
            <div className="rounded-2xl bg-[#F2F2F2] p-6 flex flex-col items-center text-center">
              <Star size={22} className="text-muted-foreground mb-2" />
              <h4 className="text-sm font-semibold text-foreground mb-1">Este roteiro ainda não recebeu avaliações</h4>
              <p className="text-xs text-muted-foreground max-w-[280px]">Quando os viajantes avaliarem este roteiro, elas aparecerão aqui</p>
            </div>
          )}
        </div>

        {!isSelf && (
          <div className="pt-7">
            <button
              onClick={() => setReportOpen(true)}
              className="flex items-center gap-2 text-[14px] font-semibold text-[#1A1C40] underline underline-offset-4"
            >
              <Flag size={16} />
              Denunciar este roteiro
            </button>
          </div>
        )}
      </div>

      <ReportSheet
        open={reportOpen}
        onClose={() => setReportOpen(false)}
        targetType="itinerary"
        targetName={itineraryData?.title}
        onSubmit={async ({ reasonLabel, details }) => {
          await reportItinerary(idStr, reasonLabel, details);
        }}
      />

      {/* Rodapé fixo */}
      <div
        className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full bg-white border-t border-border z-30 px-5 pt-4 flex items-center gap-5"
        style={{ paddingBottom: 'max(16px, env(safe-area-inset-bottom))' }}
      >
        {alreadyPurchased && !isSelf ? (
          <div className="flex flex-col items-center gap-3 w-full">
            <span className="text-[15px] text-muted-foreground">Você já adquiriu este roteiro</span>
            <button
              onClick={handleOpenPurchased}
              disabled={openingPurchased}
              className="w-full h-[56px] rounded-[20px] font-bold text-[18px] active:scale-[0.98] transition-transform flex items-center justify-center gap-2 disabled:opacity-90"
              style={{ background: '#9DCC36', color: '#141530' }}
            >
              {openingPurchased ? <Loader2 size={22} className="animate-spin" /> : 'Acessar roteiro'}
            </button>
          </div>
        ) : (
        <>
        <div className="flex flex-col shrink-0">
          <span className="text-[22px] font-bold leading-tight text-[#141530]">{priceLabel}</span>
          <span className="text-[13px] text-muted-foreground">Valor sem taxas</span>
        </div>
        <button
          onClick={() => {
            if (isSelf) return;
            if (alreadyPurchased) {
              toast.info('Você já comprou este roteiro. Ele está em Minhas viagens.');
              return;
            }
            setShowCheckout(true);
          }}
          disabled={isSelf || alreadyPurchased}
          className="flex-1 h-12 rounded-[16px] font-bold text-[16px] active:scale-[0.98] transition-transform"
          style={
            isSelf || alreadyPurchased
              ? { background: '#E5E7EB', color: '#9CA3AF', cursor: 'not-allowed' }
              : { background: '#9DCC36', color: '#141530' }
          }
        >
          {isSelf ? 'Seu roteiro' : alreadyPurchased ? 'Já comprado' : 'Comprar'}
        </button>
        </>
        )}
      </div>
    </div>
  );
}

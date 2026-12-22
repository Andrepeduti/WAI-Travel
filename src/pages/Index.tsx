import { useState, useEffect, useCallback, useMemo, useRef, lazy, Suspense } from 'react';
import { useNavStack } from '@/hooks/useNavStack';
import type { FirstStepId } from '@/lib/firstSteps';
import type { PurchasedItineraryView } from '@/lib/purchasesApi';
import { useCurrentUser } from '@/hooks/use-current-user';
import { useNavigate, useLocation, useNavigationType } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { BottomNavigation, TabType } from '@/components/travel/BottomNavigation';
import { HomeScreen } from '@/components/screens/HomeScreen';
import type { RecommendedItinerary } from '@/hooks/use-recommended-itineraries';
import type { ExploreFilters } from '@/components/screens/FiltersScreen';
import { getItineraryBadge } from '@/lib/itineraryBadge';
import { tripCover, tripLength } from '@/lib/tripDisplay';
import type { PublicItinerarySearchRow } from '@/lib/itinerariesApi';
import { CreateBottomSheet } from '@/components/travel/CreateBottomSheet';
import { SuccessToast } from '@/components/travel/SuccessToast';

// Type-only imports for lazy-loaded screens (zero runtime cost).
import type { ProfileSeed } from '@/hooks/useProfileData';
import type { ItineraryFormData } from '@/components/travel/CreateItinerarySheet';
import type { DisplayItinerary } from '@/components/screens/DestinationItinerariesScreen';
import type { CreatorProfileData } from '@/components/screens/CreatorProfileScreen';
import type { ItineraryListItem } from '@/components/screens/ItineraryListScreen';

// Heavy/secondary screens — loaded on demand to keep the initial bundle small.
const StoreScreen = lazy(() => import('@/components/screens/StoreScreen').then(m => ({ default: m.StoreScreen })));
const TripsScreen = lazy(() => import('@/components/screens/TripsScreen').then(m => ({ default: m.TripsScreen })));
const AIAssistantScreen = lazy(() => import('@/components/screens/AIAssistantScreen').then(m => ({ default: m.AIAssistantScreen })));
const AIHistoryScreen = lazy(() => import('@/components/screens/AIHistoryScreen').then(m => ({ default: m.AIHistoryScreen })));
const MarketplaceItineraryScreen = lazy(() => import('@/components/screens/MarketplaceItineraryScreen').then(m => ({ default: m.MarketplaceItineraryScreen })));
const CreatorItineraryDashboardScreen = lazy(() => import('@/components/screens/CreatorItineraryDashboardScreen').then(m => ({ default: m.CreatorItineraryDashboardScreen })));
const OwnProfileView = lazy(() => import('@/components/profile/OwnProfileView').then(m => ({ default: m.OwnProfileView })));
const VisitorProfileView = lazy(() => import('@/components/profile/VisitorProfileView').then(m => ({ default: m.VisitorProfileView })));
const CreatorDashboardScreen = lazy(() => import('@/components/screens/CreatorDashboardScreen').then(m => ({ default: m.CreatorDashboardScreen })));
const CreatorProgramScreen = lazy(() => import('@/components/screens/CreatorProgramScreen').then(m => ({ default: m.CreatorProgramScreen })));
const AchievementsScreen = lazy(() => import('@/components/screens/AchievementsScreen').then(m => ({ default: m.AchievementsScreen })));
const ItinerarySalesDetailScreen = lazy(() => import('@/components/screens/ItinerarySalesDetailScreen').then(m => ({ default: m.ItinerarySalesDetailScreen })));
const SearchScreen = lazy(() => import('@/components/screens/SearchScreen').then(m => ({ default: m.SearchScreen })));
const DestinationItinerariesScreen = lazy(() => import('@/components/screens/DestinationItinerariesScreen').then(m => ({ default: m.DestinationItinerariesScreen })));
const ChatScreen = lazy(() => import('@/components/screens/ChatScreen').then(m => ({ default: m.ChatScreen })));
const SavedItinerariesScreen = lazy(() => import('@/components/screens/SavedItinerariesScreen').then(m => ({ default: m.SavedItinerariesScreen })));
const NotificationsScreen = lazy(() => import('@/components/screens/NotificationsScreen').then(m => ({ default: m.NotificationsScreen })));
const CreateItinerarySheet = lazy(() => import('@/components/travel/CreateItinerarySheet').then(m => ({ default: m.CreateItinerarySheet })));
const PlanLimitReachedSheet = lazy(() => import('@/components/travel/PlanLimitReachedSheet').then(m => ({ default: m.PlanLimitReachedSheet })));
const CreateGuideSheet = lazy(() => import('@/components/travel/CreateGuideSheet').then(m => ({ default: m.CreateGuideSheet })));
const PlannerItineraryScreen = lazy(() => import('@/components/screens/PlannerItineraryScreen').then(m => ({ default: m.PlannerItineraryScreen })));
const ExperienceDetailScreen = lazy(() => import('@/components/screens/ExperienceDetailScreen').then(m => ({ default: m.ExperienceDetailScreen })));
const TripRemindersScreen = lazy(() => import('@/components/screens/TripRemindersScreen').then(m => ({ default: m.TripRemindersScreen })));
const PromoDetailScreen = lazy(() => import('@/components/screens/PromoDetailScreen').then(m => ({ default: m.PromoDetailScreen })));
const CreatorProfileScreen = lazy(() => import('@/components/screens/CreatorProfileScreen').then(m => ({ default: m.CreatorProfileScreen })));
const FindPeopleScreen = lazy(() => import('@/components/screens/FindPeopleScreen').then(m => ({ default: m.FindPeopleScreen })));
const SimilarTravelersScreen = lazy(() => import('@/components/screens/SimilarTravelersScreen').then(m => ({ default: m.SimilarTravelersScreen })));
const TopCreatorsScreen = lazy(() => import('@/components/screens/TopCreatorsScreen').then(m => ({ default: m.TopCreatorsScreen })));
const ItineraryListScreen = lazy(() => import('@/components/screens/ItineraryListScreen').then(m => ({ default: m.ItineraryListScreen })));
const SettingsScreen = lazy(() => import('@/components/screens/SettingsScreen').then(m => ({ default: m.SettingsScreen })));
const AccountSettingsScreen = lazy(() => import('@/components/screens/AccountSettingsScreen').then(m => ({ default: m.AccountSettingsScreen })));
const BlockedUsersScreen = lazy(() => import('@/components/screens/BlockedUsersScreen').then(m => ({ default: m.BlockedUsersScreen })));
const EditProfileScreen = lazy(() => import('@/components/screens/EditProfileScreen').then(m => ({ default: m.EditProfileScreen })));
const LoginSecurityScreen = lazy(() => import('@/components/screens/LoginSecurityScreen').then(m => ({ default: m.LoginSecurityScreen })));
const PaymentSettingsScreen = lazy(() => import('@/components/screens/PaymentSettingsScreen').then(m => ({ default: m.PaymentSettingsScreen })));
const PaymentsHubScreen = lazy(() => import('@/components/screens/PaymentsHubScreen').then(m => ({ default: m.PaymentsHubScreen })));
const SavedCardsScreen = lazy(() => import('@/components/screens/SavedCardsScreen').then(m => ({ default: m.SavedCardsScreen })));
const NotificationSettingsScreen = lazy(() => import('@/components/screens/NotificationSettingsScreen').then(m => ({ default: m.NotificationSettingsScreen })));
const HelpScreen = lazy(() => import('@/components/screens/HelpScreen').then(m => ({ default: m.HelpScreen })));
const PrivacyPolicyScreen = lazy(() => import('@/components/screens/PrivacyPolicyScreen').then(m => ({ default: m.PrivacyPolicyScreen })));
const TermsOfUseScreen = lazy(() => import('@/components/screens/TermsOfUseScreen').then(m => ({ default: m.TermsOfUseScreen })));
const ReferFriendScreen = lazy(() => import('@/components/screens/ReferFriendScreen').then(m => ({ default: m.ReferFriendScreen })));
const LanguageScreen = lazy(() => import('@/components/screens/LanguageScreen').then(m => ({ default: m.LanguageScreen })));
const HelpCenterScreen = lazy(() => import('@/components/screens/HelpCenterScreen').then(m => ({ default: m.HelpCenterScreen })));
const PurchasesScreen = lazy(() => import('@/components/screens/PurchasesScreen').then(m => ({ default: m.PurchasesScreen })));
const SubscriptionScreen = lazy(() => import('@/components/screens/SubscriptionScreen').then(m => ({ default: m.SubscriptionScreen })));
const GoalsSettingsScreen = lazy(() => import('@/components/screens/GoalsSettingsScreen').then(m => ({ default: m.GoalsSettingsScreen })));

import { useCreatorStatus } from '@/hooks/useUserGoals';
import { addOptimisticItinerary, buildOptimisticItinerary, removeOptimisticItinerary, replaceOptimisticItinerary, useMyItineraries } from '@/hooks/use-my-itineraries';
import { type UserItinerary } from '@/components/screens/TripsScreen';
import { createItinerary, updateItinerary, deleteItinerary, getUserItineraryById, getBuyerCopy } from '@/lib/itinerariesApi';
import { describeNotification, type NotificationTarget } from '@/lib/notificationCatalog';
import { onPushOpen } from '@/lib/pushNotifications';
import { supabase } from '@/integrations/supabase/client';
import { loadPlannerActivities, loadPlannerTransports } from '@/lib/plannerActivitiesStore';
import { getItineraryById, getItinerariesByAuthor, setItineraryAuthorOverride, ItineraryDataset } from '@/data/itineraries';
import waiLogo from '@/assets/wai-logo.png.asset.json';
import { buildSyntheticMarketplaceDataset } from '@/lib/syntheticMarketplaceDataset';
import { resolveTripThumbnailImages } from '@/lib/coverImageResolver';
import { differenceInDays, addDays, format } from 'date-fns';
import { formatLocalDate, parseLocalDate } from '@/lib/localDate';
import { toast } from 'sonner';
import { ptBR } from 'date-fns/locale';
import { visitedCountries } from '@/data/visitedCountries';

import { Loader2 } from 'lucide-react';

// Suspense fallback for lazy-loaded screens — matches the App-level fallback
// so transitions look like an instant render with empty background.
const ScreenFallback = () => (
  <div className="flex h-[100dvh] w-full items-center justify-center bg-background">
    <Loader2 className="w-8 h-8 animate-spin text-muted-foreground opacity-50" />
  </div>
);

type ProfileSubScreen = 'main' | 'profile' | 'user' | 'creator' | 'friend' | 'creator-program' | 'achievements' | 'sales' | 'find-people' | 'top-creators' | 'settings' | 'account' | 'blocked-users' | 'personal-info' | 'login-security' | 'payment-settings' | 'payments' | 'saved-cards' | 'notification-settings' | 'language' | 'help' | 'help-faq' | 'help-center' | 'purchases' | 'subscription' | 'goals' | 'terms-of-use' | 'privacy-policy' | 'refer-friend';

const Index = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const navigationType = useNavigationType();
  const { session, loading: authLoading } = useAuth();
  const { user: currentUser } = useCurrentUser();

  // Faz com que todos os roteiros estáticos (templates do app) apareçam como
  // criados pelo próprio app (WAI).
  useEffect(() => {
    setItineraryAuthorOverride({ name: 'WAI', avatar: waiLogo.url, username: '@wai', verified: true });
  }, []);


  // Auth gate: redireciona para /login se não houver sessão.
  // Damos um pequeno grace period (300ms) após `loading` virar false sem sessão
  // para evitar redirecionar prematuramente quando estamos chegando aqui logo
  // após o callback do OAuth, antes de o setSession + onAuthStateChange propagar.
  const redirectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    if (authLoading) return;
    if (session) {
      if (redirectTimerRef.current) {
        clearTimeout(redirectTimerRef.current);
        redirectTimerRef.current = null;
      }
      return;
    }
    // Sem sessão: agenda um redirect com grace period.
    if (redirectTimerRef.current) return;
    redirectTimerRef.current = setTimeout(() => {
      redirectTimerRef.current = null;
      navigate('/login', { replace: true });
    }, 300);
    return () => {
      if (redirectTimerRef.current) {
        clearTimeout(redirectTimerRef.current);
        redirectTimerRef.current = null;
      }
    };
  }, [session, authLoading, navigate]);

  const [activeTab, setActiveTab] = useState<TabType>('home');
  const [showCreateSheet, setShowCreateSheet] = useState(false);
  const [showItinerarySheet, setShowItinerarySheet] = useState(false);
  const [createItineraryInitialType, setCreateItineraryInitialType] = useState<'personal' | 'seller' | undefined>();
  const [showPlanLimitSheet, setShowPlanLimitSheet] = useState(false);
  const { itineraries: myItinerariesForLimit } = useMyItineraries();
  // "Minha loja" aparece só para quem pediu acesso de criador (aprovado, na lista de espera ou
  // com o formulário pendente). Planejador/explorador não veem a aba.
  const { status: creatorStatus, loading: creatorStatusLoading } = useCreatorStatus();
  const showStoreTab = creatorStatus !== 'none';
  // Navbar e animação de entrada da Home esperam o status de criador (senão "Minha loja" surge
  // sozinha segundos depois). Se a rede travar, libera após 3 s.
  const [statusGateExpired, setStatusGateExpired] = useState(false);
  useEffect(() => {
    const t = window.setTimeout(() => setStatusGateExpired(true), 3000);
    return () => window.clearTimeout(t);
  }, []);
  const navReady = !creatorStatusLoading || statusGateExpired;
  useEffect(() => {
    if (!creatorStatusLoading && creatorStatus === 'none' && activeTab === 'store') setActiveTab('home');
  }, [creatorStatusLoading, creatorStatus, activeTab]);
  const FREE_PLAN_ITINERARY_LIMIT = Infinity;
  // Conta apenas roteiros originais criados pelo próprio usuário.
  // Exclui: comprados (sourceDatasetId != null) e compartilhados (userId != auth user).
  // Excluímos os publicados (roteiros à venda não entram no limite)
  const ownCreatedCount = myItinerariesForLimit.filter(
    (it) => it.userId === session?.user?.id && it.sourceDatasetId == null && !it.isPublic
  ).length;

  // Listen for the custom event to show the plan limit sheet (e.g. from duplicating an itinerary)
  useEffect(() => {
    const handler = () => setShowPlanLimitSheet(true);
    window.addEventListener('wai:plan-limit-reached', handler);
    return () => window.removeEventListener('wai:plan-limit-reached', handler);
  }, []);

  /**
   * Opens the create itinerary sheet, but if the user is on the free plan
   * and already has the maximum number of itineraries, shows the upgrade
   * sheet instead.
   */
  const tryOpenItinerarySheet = (type?: 'personal' | 'seller') => {
    if (ownCreatedCount >= FREE_PLAN_ITINERARY_LIMIT) {
      setShowPlanLimitSheet(true);
      return;
    }
    setCreateItineraryInitialType(type);
    setShowItinerarySheet(true);
  };

  /** Voltar de uma tela aberta pelos "Primeiros passos" leva à Home; senão, ao fluxo normal. */
  const backFromFirstStepScreen = (fallback: ProfileSubScreen) => {
    if (openedFromFirstSteps) {
      setOpenedFromFirstSteps(false);
      setProfileSubScreen('main');
      setActiveTab('home');
    } else {
      setProfileSubScreen(fallback);
    }
  };

  /** Card de "Primeiros passos" da Home → fluxo correspondente. */
  const handleFirstStepClick = (id: FirstStepId) => {
    switch (id) {
      case 'buy': handleSearchOpen(); break;
      case 'follow': setShowSimilarTravelers(true); break;
      case 'plan': tryOpenItinerarySheet('personal'); break;
      case 'publish': tryOpenItinerarySheet('seller'); break;
      case 'invite':
      case 'inviteCreator': setOpenedFromFirstSteps(true); setProfileSubScreen('refer-friend'); break;
      case 'profile': setOpenedFromFirstSteps(true); setProfileSubScreen('personal-info'); break;
      case 'earnings': setOpenedFromFirstSteps(true); setProfileSubScreen('payment-settings'); break;
    }
  };

  // Abre o sheet de criar roteiro quando navegado com state { openCreateItinerary: true }
  useEffect(() => {
    const state = location.state as { 
      openCreateItinerary?: boolean; 
      openMarketplaceItineraryId?: number | string;
      goHome?: boolean;
      openCreatorDashboardItinerary?: UserItinerary; 
      openItineraryForPublish?: UserItinerary; 
      openCollaboratorItineraryId?: string;
      openUserPublicItinerary?: UserItinerary;
      openOwnProfile?: boolean;
      fromStandaloneProfile?: boolean;
    } | null;
    // "Ir para tela inicial" das telas de erro: fecha tudo e volta ao estado de abertura do app.
    if (state?.goHome) {
      resetStack();
      applyNavSnapshot(initialNavSnapshot.current);
      navigate(location.pathname, { replace: true, state: {} });
      return;
    }
    // Abre "meu perfil" (ex.: ao acessar o próprio /u/:username).
    if (state?.openOwnProfile) {
      setActiveTab('home');
      setProfileSubScreen('user');
      navigate(location.pathname, { replace: true, state: {} });
      return;
    }
    if (state?.openCreateItinerary) {
      tryOpenItinerarySheet();
      // Limpa o state para não reabrir em re-renderizações
      navigate(location.pathname, { replace: true, state: {} });
      return;
    }
    // Deep link: abre roteiro colaborativo a partir do convite aceito.
    if (state?.openCollaboratorItineraryId) {
      const collaboratorItineraryId = state.openCollaboratorItineraryId;
      getUserItineraryById(collaboratorItineraryId).then(dataset => {
        if (dataset) handleUserItineraryClick(dataset);
        else openMarketplaceById(collaboratorItineraryId);
      }).catch(() => toast.error('Não foi possível abrir este roteiro.'));
      navigate(location.pathname, { replace: true, state: {} });
      return;
    }
    // Deep link: abre tela do roteiro do marketplace compartilhado via /r/:datasetId.
    if (state?.openMarketplaceItineraryId) {
      const marketplaceId = state.openMarketplaceItineraryId;
      const dataset = typeof marketplaceId === 'number' ? getItineraryById(marketplaceId) : null;
      if (dataset) setSelectedItinerary(dataset);
      else openMarketplaceById(String(marketplaceId));
      if (state?.fromStandaloneProfile) {
        setNavigatedFromStandaloneProfile(true);
      }
      navigate(location.pathname, { replace: true, state: {} });
    }
    // Abre um roteiro público/marketplace do usuário vindo do banco.
    if (state?.openUserPublicItinerary) {
      handleUserPublicItineraryClick(state.openUserPublicItinerary);
      if (state?.fromStandaloneProfile) {
        setNavigatedFromStandaloneProfile(true);
      }
      navigate(location.pathname, { replace: true, state: {} });
    }
    // Abre o dashboard de criador de um roteiro à venda (vindo do perfil em /profile).
    if (state?.openCreatorDashboardItinerary) {
      setCreatorDashboardItinerary(state.openCreatorDashboardItinerary);
      if (state?.fromStandaloneProfile) {
        setNavigatedFromStandaloneProfile(true);
      }
      navigate(location.pathname, { replace: true, state: {} });
    }
    // Abre um roteiro existente do usuário no planner com o fluxo de publicação já aberto.
    if (state?.openItineraryForPublish) {
      handleUserItineraryClick(state.openItineraryForPublish);
      setAutoOpenPublishFlow(true);
      navigate(location.pathname, { replace: true, state: {} });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.state]);
  const [showGuideSheet, setShowGuideSheet] = useState(false);
  const [newItineraryData, setNewItineraryData] = useState<ItineraryFormData | null>(null);
  const [activeUserItineraryId, setActiveUserItineraryId] = useState<string | null>(null);
  const [activeUserItineraryDataset, setActiveUserItineraryDataset] = useState<ItineraryDataset | null>(null);
  const [activeUserItineraryRole, setActiveUserItineraryRole] = useState<'owner' | 'editor' | 'viewer' | null>(null);
  const [activeUserItineraryReadOnlyMode, setActiveUserItineraryReadOnlyMode] = useState(false);
  /** Dia em que o planner abre (ex.: "Ver mais" da viagem em andamento → dia de hoje). */
  const [plannerInitialDay, setPlannerInitialDay] = useState<number | undefined>();
  const [activeUserItineraryIsPurchased, setActiveUserItineraryIsPurchased] = useState(false);
  const [autoOpenPublishFlow, setAutoOpenPublishFlow] = useState(false);
  const [selectedItinerary, setSelectedItinerary] = useState<ItineraryDataset | null>(null);
  const [resumeCheckoutId, setResumeCheckoutId] = useState<number | string | null>(null);
  /** Marker that selectedItinerary came from a user-published itinerary (uuid) — render via datasetOverride. */
  const [injectedMarketplaceDataset, setInjectedMarketplaceDataset] = useState<ItineraryDataset | null>(null);
  /** When set, the marketplace view is showing the current user's own published itinerary. */
  const [ownedPublicUserItinerary, setOwnedPublicUserItinerary] = useState<UserItinerary | null>(null);
  /** When set, the seller-side dashboard for this user-published itinerary is shown. */
  const [creatorDashboardItinerary, setCreatorDashboardItinerary] = useState<UserItinerary | null>(null);
  /** When set, the planner is shown in "creator edit" mode for this published itinerary. */
  const [creatorEditingItinerary, setCreatorEditingItinerary] = useState<UserItinerary | null>(null);
  const [showSearch, setShowSearch] = useState(false);
  const [searchInitialFilters, setSearchInitialFilters] = useState<Partial<ExploreFilters> | undefined>();
  const [searchInitialQuery, setSearchInitialQuery] = useState('');
  const [destinationList, setDestinationList] = useState<{ country: string; continent: string; image: string } | null>(null);
  const [selectedExperienceId, setSelectedExperienceId] = useState<number | null>(null);
  const [profileSubScreen, setProfileSubScreen] = useState<ProfileSubScreen>('main');
  // Origem da tela "Programa de Criadores" — controla para onde o botão Voltar retorna.
  const [creatorProgramOrigin, setCreatorProgramOrigin] = useState<'profile' | 'trips'>('profile');
  // Origem da tela "Assinatura" — controla para onde o botão Voltar retorna.
  const [subscriptionOrigin, setSubscriptionOrigin] = useState<'profile' | 'trips'>('profile');
  const [showChat, setShowChat] = useState(false);
  const [chatInitialContact, setChatInitialContact] = useState<{
    name: string;
    avatar: string;
    userId?: string;
    itineraryContext?: {
      itineraryId?: number;
      title: string;
      thumbnail: string;
      destination?: string;
      price?: number;
    };
  } | null>(null);
  const openChatWithContact = useCallback((
    name: string,
    avatar: string,
    itineraryContext?: {
      itineraryId?: number;
      title: string;
      thumbnail: string;
      destination?: string;
      price?: number;
    },
    userId?: string,
  ) => {
    setChatInitialContact({ name, avatar, userId, itineraryContext });
    setShowChat(true);
  }, []);
  const [showNotifications, setShowNotifications] = useState(false);
  const [showSavedItineraries, setShowSavedItineraries] = useState(false);
  const [showAIAssistant, setShowAIAssistant] = useState(false);
  const [showAIHistory, setShowAIHistory] = useState(false);
  const [showTripReminders, setShowTripReminders] = useState(false);
  const [showPromoDetail, setShowPromoDetail] = useState(false);
  const [navigatedFromNotifications, setNavigatedFromNotifications] = useState(false);
  const [salesFromStore, setSalesFromStore] = useState(false);
  const [navigatedFromFriendProfile, setNavigatedFromFriendProfile] = useState(false);
  const [navigatedFromStandaloneProfile, setNavigatedFromStandaloneProfile] = useState(false);
  const [navigatedFromPurchases, setNavigatedFromPurchases] = useState(false);
  // Tela de configuração aberta por um card de "Primeiros passos": o voltar retorna à Home.
  const [openedFromFirstSteps, setOpenedFromFirstSteps] = useState(false);
  const [showSuccessToast, setShowSuccessToast] = useState(false);
  const [showDeleteSuccessToast, setShowDeleteSuccessToast] = useState(false);
  const [showLeaveSuccessToast, setShowLeaveSuccessToast] = useState(false);
  const [showDuplicateSuccessToast, setShowDuplicateSuccessToast] = useState(false);
  const [purchasedItineraryId, setPurchasedItineraryId] = useState<number | null>(null);
  const [selectedCreator, setSelectedCreator] = useState<CreatorProfileData | null>(null);
  const [selectedFriend, setSelectedFriend] = useState<ProfileSeed | null>(null);
  const [showSimilarTravelers, setShowSimilarTravelers] = useState(false);
  const [itineraryList, setItineraryList] = useState<{ title: string; items: ItineraryListItem[] } | null>(null);

  // ───────────────────────────────────────────────────────────────────────
  // Pilha de histórico de navegação: garante que o botão "voltar" sempre
  // retorne para a tela onde o usuário estava antes (mesmo quando uma
  // mesma tela pode ser aberta a partir de origens diferentes).
  // ───────────────────────────────────────────────────────────────────────
  const navSignature = useMemo(() => {
    return [
      activeTab,
      profileSubScreen,
      selectedCreator ? `creator:${(selectedCreator as any).id ?? selectedCreator.name}` : '',
      selectedFriend ? `friend:${(selectedFriend as any).id ?? (selectedFriend as any).name}` : '',
      selectedItinerary ? `it:${selectedItinerary.id}` : '',
      activeUserItineraryId ? `userIt:${activeUserItineraryId}` : '',
      activeUserItineraryRole ? `role:${activeUserItineraryRole}` : '',
      creatorDashboardItinerary ? `dash:${creatorDashboardItinerary.id}` : '',
      selectedExperienceId != null ? `exp:${selectedExperienceId}` : '',
      destinationList ? `dest:${destinationList.country}` : '',
      showSearch ? 'search' : '',
      showChat ? 'chat' : '',
      showNotifications ? 'notif' : '',
      showSavedItineraries ? 'saved' : '',
      showAIAssistant ? 'ai' : '',
      showAIHistory ? 'aih' : '',
      showTripReminders ? 'trip-reminders' : '',
      showPromoDetail ? 'promo' : '',
      showSimilarTravelers ? 'similar' : '',
      newItineraryData ? 'new-it' : '',
      itineraryList ? `list:${itineraryList.title}` : '',
      creatorEditingItinerary ? `edit:${creatorEditingItinerary.id}` : '',
      activeUserItineraryReadOnlyMode ? 'ro' : '',
    ].filter(Boolean).join('|');
  }, [
    activeTab, profileSubScreen, selectedCreator, selectedFriend, selectedItinerary,
    activeUserItineraryId, activeUserItineraryRole, creatorDashboardItinerary,
    selectedExperienceId, destinationList, showSearch, showChat, showNotifications, showSavedItineraries,
    showAIAssistant, showAIHistory, showTripReminders, showPromoDetail,
    showSimilarTravelers, newItineraryData, itineraryList, creatorEditingItinerary,
    activeUserItineraryReadOnlyMode,
  ]);

  // Snapshot (dados) de tudo que define "em qual tela o usuário está". Quando o
  // usuário volta, o snapshot da tela anterior é reaplicado por `applyNavSnapshot`.
  // Se algum estado novo influenciar qual tela aparece, ele precisa entrar aqui.
  const navSnapshot = {
    activeTab,
    profileSubScreen,
    selectedCreator,
    selectedFriend,
    selectedItinerary,
    activeUserItineraryId,
    activeUserItineraryDataset,
    activeUserItineraryRole,
    activeUserItineraryReadOnlyMode,
    activeUserItineraryIsPurchased,
    plannerInitialDay,
    creatorDashboardItinerary,
    creatorEditingItinerary,
    selectedExperienceId,
    destinationList,
    itineraryList,
    showSearch,
    searchInitialFilters,
    searchInitialQuery,
    showChat,
    showNotifications,
    showSavedItineraries,
    showAIAssistant,
    showAIHistory,
    showTripReminders,
    showPromoDetail,
    showSimilarTravelers,
    newItineraryData,
    injectedMarketplaceDataset,
    ownedPublicUserItinerary,
    purchasedItineraryId,
    resumeCheckoutId,
    creatorProgramOrigin,
    subscriptionOrigin,
    navigatedFromNotifications,
    navigatedFromFriendProfile,
    navigatedFromStandaloneProfile,
    navigatedFromPurchases,
    chatInitialContact,
  };
  type NavSnapshot = typeof navSnapshot;
  /** Estado do primeiro render: a Home, sem nenhuma tela aberta. */
  const initialNavSnapshot = useRef(navSnapshot);

  // Os setters do useState são estáveis, então esta função nunca muda.
  const applyNavSnapshot = useCallback((snap: NavSnapshot) => {
    setActiveTab(snap.activeTab);
    setProfileSubScreen(snap.profileSubScreen);
    setSelectedCreator(snap.selectedCreator);
    setSelectedFriend(snap.selectedFriend);
    setSelectedItinerary(snap.selectedItinerary);
    setActiveUserItineraryId(snap.activeUserItineraryId);
    setActiveUserItineraryDataset(snap.activeUserItineraryDataset);
    setActiveUserItineraryRole(snap.activeUserItineraryRole);
    setActiveUserItineraryReadOnlyMode(snap.activeUserItineraryReadOnlyMode);
    setActiveUserItineraryIsPurchased(snap.activeUserItineraryIsPurchased);
    setPlannerInitialDay(snap.plannerInitialDay);
    setCreatorDashboardItinerary(snap.creatorDashboardItinerary);
    setCreatorEditingItinerary(snap.creatorEditingItinerary);
    setSelectedExperienceId(snap.selectedExperienceId);
    setDestinationList(snap.destinationList);
    setItineraryList(snap.itineraryList);
    setShowSearch(snap.showSearch);
    setSearchInitialFilters(snap.searchInitialFilters);
    setSearchInitialQuery(snap.searchInitialQuery);
    setShowChat(snap.showChat);
    setShowNotifications(snap.showNotifications);
    setShowSavedItineraries(snap.showSavedItineraries);
    setShowAIAssistant(snap.showAIAssistant);
    setShowAIHistory(snap.showAIHistory);
    setShowTripReminders(snap.showTripReminders);
    setShowPromoDetail(snap.showPromoDetail);
    setShowSimilarTravelers(snap.showSimilarTravelers);
    setNewItineraryData(snap.newItineraryData);
    setInjectedMarketplaceDataset(snap.injectedMarketplaceDataset);
    setOwnedPublicUserItinerary(snap.ownedPublicUserItinerary);
    setPurchasedItineraryId(snap.purchasedItineraryId);
    setResumeCheckoutId(snap.resumeCheckoutId);
    setCreatorProgramOrigin(snap.creatorProgramOrigin);
    setSubscriptionOrigin(snap.subscriptionOrigin);
    setNavigatedFromNotifications(snap.navigatedFromNotifications);
    setNavigatedFromFriendProfile(snap.navigatedFromFriendProfile);
    setNavigatedFromStandaloneProfile(snap.navigatedFromStandaloneProfile);
    setNavigatedFromPurchases(snap.navigatedFromPurchases);
    setChatInitialContact(snap.chatInitialContact);
    // Nunca reabre o fluxo de publicação automaticamente ao voltar para o planner.
    setAutoOpenPublishFlow(false);
  }, []);

  const { wrapBack, resetStack } = useNavStack(
    navSignature,
    navSnapshot,
    applyNavSnapshot,
    location.key,
    navigationType === 'POP',
  );

  const handleTabChange = (tab: TabType) => {
    if (tab === 'create') {
      tryOpenItinerarySheet();
    } else if (tab === 'ai') {
      setShowAIAssistant(true);
    } else if (tab === 'profile') {
      // Aba raiz: começa um histórico novo (só zera se a tela realmente mudar).
      if (activeTab !== 'home' || profileSubScreen !== 'user') resetStack();
      setActiveTab('home');
      setProfileSubScreen('user');
    } else {
      if (activeTab !== tab || (tab === 'home' && profileSubScreen !== 'main')) resetStack();
      setActiveTab(tab);
      if (tab === 'home') {
        setProfileSubScreen('main');
      }
    }
  };

  const handleCreateOptionSelect = (optionId: string) => {
    setShowCreateSheet(false);
    if (optionId === 'personal') {
      tryOpenItinerarySheet('personal');
    } else if (optionId === 'seller') {
      tryOpenItinerarySheet('seller');
    } else if (optionId === 'guide') {
      setShowGuideSheet(true);
    }
  };

  const getDestinationImages = (destinations: string[]): string[] => {
    const city = destinations[0]?.split(',')[0]?.trim().toLowerCase() ?? '';
    const imageMap: Record<string, string[]> = {
      'roma': [
        'https://images.unsplash.com/photo-1552832230-c0197dd311b5?w=400',
        'https://images.unsplash.com/photo-1529260830199-42c24126f198?w=400',
        'https://images.unsplash.com/photo-1515542622106-78bda8ba0e5b?w=400',
        'https://images.unsplash.com/photo-1555992828-ca4dbe41d294?w=400',
      ],
      'paris': [
        'https://images.unsplash.com/photo-1502602898657-3e91760cbb34?w=400',
        'https://images.unsplash.com/photo-1499856871958-5b9627545d1a?w=400',
        'https://images.unsplash.com/photo-1520939817895-060bdaf4fe1b?w=400',
        'https://images.unsplash.com/photo-1549144511-f099e773c147?w=400',
      ],
      'londres': [
        'https://images.unsplash.com/photo-1513635269975-59663e0ac1ad?w=400',
        'https://images.unsplash.com/photo-1486299267070-83823f5448dd?w=400',
        'https://images.unsplash.com/photo-1529655683826-aba9b3e77383?w=400',
        'https://images.unsplash.com/photo-1526129318478-62ed807ebdf9?w=400',
      ],
      'barcelona': [
        'https://images.unsplash.com/photo-1583422409516-2895a77efded?w=400',
        'https://images.unsplash.com/photo-1523531294919-4bcd7c65e216?w=400',
        'https://images.unsplash.com/photo-1539037116277-4db20889f2d4?w=400',
        'https://images.unsplash.com/photo-1562883676-8c7feb83f09b?w=400',
      ],
      'amsterdam': [
        'https://images.unsplash.com/photo-1534351590666-13e3e96b5017?w=400',
        'https://images.unsplash.com/photo-1583037189850-1921ae7c6c22?w=400',
        'https://images.unsplash.com/photo-1512470876337-d72d5c37f8f3?w=400',
        'https://images.unsplash.com/photo-1558618666-fcd25c85cd64?w=400',
      ],
      'tóquio': [
        'https://images.unsplash.com/photo-1493976040374-85c8e12f0c0e?w=400',
        'https://images.unsplash.com/photo-1545569341-9eb8b30979d9?w=400',
        'https://images.unsplash.com/photo-1528360983277-13d401cdc186?w=400',
        'https://images.unsplash.com/photo-1536098561742-ca998e48cbcc?w=400',
      ],
      'nova york': [
        'https://images.unsplash.com/photo-1496442226666-8d4d0e62e6e9?w=400',
        'https://images.unsplash.com/photo-1534430480872-3498386e7856?w=400',
        'https://images.unsplash.com/photo-1522083165195-3424ed14020d?w=400',
        'https://images.unsplash.com/photo-1518391846015-55a9cc003b25?w=400',
      ],
      'lisboa': [
        'https://images.unsplash.com/photo-1555881400-74d7acaacd8b?w=400',
        'https://images.unsplash.com/photo-1548707309-dcebeab426c8?w=400',
        'https://images.unsplash.com/photo-1558369981-f9ca78462e61?w=400',
        'https://images.unsplash.com/photo-1573053986147-34b1f8e801b2?w=400',
      ],
    };
    return imageMap[city] ?? resolveTripThumbnailImages(destinations).map((url) => url.replace('w=800', 'w=400'));
  };

  const handleItinerarySubmit = async (data: ItineraryFormData) => {
    const title = data.tripName?.trim() || (data.destinations.length > 0 ? `${data.destinations[0].split(',')[0]} trip` : 'Novo roteiro');
    const input = {
      title,
      destinations: data.destinations,
      startDate: data.isFlexible ? null : (formatLocalDate(data.startDate) || formatLocalDate(new Date())),
      endDate: data.isFlexible ? null : (formatLocalDate(data.endDate) || formatLocalDate(new Date())),
      images: getDestinationImages(data.destinations),
      participants: [],
      places: 0,
      isPersonal: data.isPersonal !== undefined ? data.isPersonal : !data.isPublic,
      isPublic: !!data.isPublic,
      priceCents: data.priceCents ?? null,
      status: data.isPublic ? 'draft' : 'published',
      isFlexible: data.isFlexible ?? false,
      durationDays: data.durationDays,
      travelMonth: data.travelMonth,
    };
    const tempId = `pending-itinerary-${Date.now()}`;
    
    const created = await createItinerary(input);
    if (!created) {
      console.error('Failed to create itinerary');
      removeOptimisticItinerary(tempId);
      return;
    }

    setShowItinerarySheet(false);
    setShowSuccessToast(true);

    replaceOptimisticItinerary(tempId, created);

    // Roteiro de venda nasce (e volta) na aba Minha loja.
    if (data.isPublic) setActiveTab('store');

    setNewItineraryData({
      ...data,
      status: data.isPublic ? 'draft' : 'published'
    });
    resetStack();
    setActiveUserItineraryId(created.id);
  };

  const handleUserItineraryClick = (userItinerary: UserItinerary, readOnlyMode: boolean = false, initialDay?: number) => {
    setPlannerInitialDay(initialDay);
    const formData: ItineraryFormData = {
      destinations: userItinerary.destinations,
      startDate: parseLocalDate(userItinerary.startDate),
      endDate: parseLocalDate(userItinerary.endDate),
      invitedFriends: [],
      tripName: userItinerary.title,
      coverImage: resolveTripThumbnailImages(
        userItinerary.destinations,
        userItinerary.images?.find((image) => image && !image.startsWith('blob:')),
      )[0],
      isPublic: userItinerary.isPublic,
      isPersonal: userItinerary.isPersonal,
      priceCents: userItinerary.priceCents,
      isFlexible: userItinerary.isFlexible,
      durationDays: userItinerary.durationDays,
      travelMonth: userItinerary.travelMonth,
      status: userItinerary.status,
    };
    setActiveUserItineraryId(userItinerary.id);
    setActiveUserItineraryRole(userItinerary.myRole ?? null);
    setActiveUserItineraryReadOnlyMode(readOnlyMode);
    // Try to load the original dataset for purchased itineraries (linked via sourceDatasetId)
    const datasetId = userItinerary.sourceDatasetId ?? null;
    const dataset = datasetId ? getItineraryById(datasetId) : null;
    setActiveUserItineraryIsPurchased(datasetId != null);
    if (dataset) {
      const startDate = parseLocalDate(userItinerary.startDate) ?? new Date();
      const endDate = parseLocalDate(userItinerary.endDate) ?? new Date();
      const dayOffset = differenceInDays(startDate, dataset.startDate);
      const plannerDataset: ItineraryDataset = {
        ...dataset,
        type: 'planner',
        startDate,
        endDate,
        days: dataset.days.map(d => ({
          ...d,
          date: addDays(d.date, dayOffset),
        })),
        participants: [],
      };
      setActiveUserItineraryDataset(plannerDataset);
    } else {
      setActiveUserItineraryDataset(null);
    }
    setNewItineraryData(formData);
  };

  const handleItineraryUpdate = (updatedData: ItineraryFormData) => {
    if (activeUserItineraryId !== null && !activeUserItineraryId.startsWith('pending-itinerary-')) {
      const autoTitle = updatedData.destinations.length > 0
        ? `${updatedData.destinations[0].split(',')[0]} trip`
        : 'Novo roteiro';
      const title = updatedData.tripName?.trim() || autoTitle;
      void updateItinerary(activeUserItineraryId, {
        title,
        destinations: updatedData.destinations,
        startDate: updatedData.isFlexible ? null : (formatLocalDate(updatedData.startDate) || null),
        endDate: updatedData.isFlexible ? null : (formatLocalDate(updatedData.endDate) || null),
        isFlexible: updatedData.isFlexible,
        durationDays: updatedData.durationDays,
        ...(updatedData.coverImage ? { images: [updatedData.coverImage] } : {}),
      });
    }
  };




  const handleGuideSubmit = (data: { title: string; destination: string }) => {
    console.log('Guide created:', data);
  };

  const handleItineraryClick = (id: number) => {
    const dataset = getItineraryById(id);
    if (dataset) {
      setSelectedItinerary(dataset);
    }
    setShowSearch(false);
    window.scrollTo(0, 0);
  };

  const handleMarketplaceItineraryClick = (id: number, fallbackItem?: DisplayItinerary) => {
    const dataset = getItineraryById(id);
    if (dataset) {
      setInjectedMarketplaceDataset(null);
      setOwnedPublicUserItinerary(null);
      setSelectedItinerary(dataset);
      window.scrollTo(0, 0);
    } else if (fallbackItem) {
      // Build a marketplace dataset from the card data + sintetiza dias e
      // lugares (preservando totalDays/totalPlaces) para que a tela de
      // detalhe não fique com seções "Roteiro dia a dia" e "Lugares" vazias.
      const synthetic = buildSyntheticMarketplaceDataset(fallbackItem);
      setInjectedMarketplaceDataset(synthetic);
      setOwnedPublicUserItinerary(null);
      setSelectedItinerary(synthetic);
      window.scrollTo(0, 0);
    }
    setShowSearch(false);
  };

  /**
   * Open a user-published itinerary in the Marketplace ("for sale") view.
   * If the itinerary was originally purchased from the catalog, reuse that dataset
   * (preserves places/days). Otherwise build a minimal marketplace dataset from
   * the user's persisted data.
   */
  const handleUserPublicItineraryClick = (userItinerary: UserItinerary) => {
    const baseDataset = userItinerary.sourceDatasetId
      ? getItineraryById(userItinerary.sourceDatasetId)
      : null;

    const startDate = parseLocalDate(userItinerary.startDate) ?? new Date();
    const endDate = parseLocalDate(userItinerary.endDate) ?? new Date();
    const totalDays = userItinerary.isFlexible && userItinerary.durationDays
      ? userItinerary.durationDays
      : Math.max(1, differenceInDays(endDate, startDate) + 1);
    const validUserCover = userItinerary.images?.find((image) => image && !image.startsWith('blob:'));
    const coverImage = validUserCover
      ?? baseDataset?.coverImage
      ?? resolveTripThumbnailImages(userItinerary.destinations)[0];
    const priceFromCents = userItinerary.priceCents != null
      ? userItinerary.priceCents / 100
      : (baseDataset?.price ?? 0);

    // Carrega as atividades / transportes que o usuário planejou no privado
    const persistedActivities = loadPlannerActivities(userItinerary.id);
    const persistedTransports = loadPlannerTransports(userItinerary.id);
    const hasAnyPersistedActivities = Object.values(persistedActivities).some(arr => arr && arr.length > 0);

    // Helper: monta os `days` mesclando o que está no localStorage do planner
    // sobre os days base (catálogo) ou um esqueleto vazio (criado do zero).
    const buildHydratedDays = (skeletonDays: { day: number; date: Date; title?: string }[]) =>
      skeletonDays.map(d => {
        const persisted = persistedActivities[d.day];
        return {
          day: d.day,
          title: d.title ?? '',
          date: d.date,
          activities: (persisted && persisted.length > 0
            ? persisted
            : []
          ).map(a => ({
            id: a.id,
            type: a.type,
            startTime: a.startTime,
            endTime: a.endTime,
            category: a.category,
            categoryColor: a.categoryColor,
            name: a.name,
            image: a.image,
            openHours: a.openHours,
            rating: a.rating,
            price: a.price,
            noteText: a.noteText,
          })),
          transports: persistedTransports[d.day] ?? [],
        };
      });

    // Deriva a lista de "Locais incluídos" a partir das atividades reais
    const derivePlacesFromDays = (days: { day: number; activities: { id: number; name: string; image: string; category: string; rating: number; type?: 'activity' | 'note' }[] }[]) => {
      const seen = new Set<string>();
      const result: { id: number; name: string; image: string; category: string; rating: number; lat: number; lng: number; day?: number }[] = [];
      for (const d of days) {
        for (const a of d.activities) {
          if (a.type === 'note') continue;
          const key = a.name.trim().toLowerCase();
          if (!key || seen.has(key)) continue;
          seen.add(key);
          result.push({
            id: a.id,
            name: a.name,
            image: a.image,
            category: a.category,
            rating: a.rating ?? 0,
            lat: 0,
            lng: 0,
            day: d.day,
          });
        }
      }
      return result;
    };

    let marketplaceDataset: ItineraryDataset;

    if (baseDataset) {
      const reanchoredBaseDays = baseDataset.days.map((d, idx) => ({
        ...d,
        date: addDays(startDate, idx),
      }));
      const finalDays = hasAnyPersistedActivities
        ? buildHydratedDays(reanchoredBaseDays.map(d => ({ day: d.day, date: d.date, title: d.title })))
        : reanchoredBaseDays;
      const finalPlaces = hasAnyPersistedActivities
        ? derivePlacesFromDays(finalDays)
        : baseDataset.places;
      const currentUserId = session?.user?.id;
      const isOwner = !!currentUserId && userItinerary.userId === currentUserId;

      marketplaceDataset = {
        ...baseDataset,
        id: userItinerary.id,
        startDate,
        endDate,
        days: finalDays,
        places: finalPlaces,
        type: 'marketplace',
        title: userItinerary.title || baseDataset.title,
        coverImage,
        destinations: userItinerary.destinations.length > 0 ? userItinerary.destinations : baseDataset.destinations,
        author: isOwner ? (currentUser.name || 'Você') : ((userItinerary as any).authorName || baseDataset.author || 'Criador'),
        authorImage: isOwner ? (currentUser.avatar || '') : ((userItinerary as any).authorAvatar || baseDataset.authorImage || ''),
        price: priceFromCents,
        description: userItinerary.description ?? baseDataset.description ?? '',
        tags: baseDataset.tags ?? []
      };
    } else {
      const skeleton = Array.from({ length: totalDays }, (_, i) => ({
        day: i + 1,
        date: addDays(startDate, i),
        title: '',
      }));
      const hydratedDays = buildHydratedDays(skeleton);
      const currentUserId = session?.user?.id;
      const isOwner = !!currentUserId && userItinerary.userId === currentUserId;

      marketplaceDataset = {
        id: userItinerary.id,
        title: userItinerary.title || 'Roteiro',
        type: 'marketplace',
        state: 'filled',
        destinations: userItinerary.destinations,
        startDate,
        endDate,
        coverImage,
        participants: [],
        days: hydratedDays,
        places: derivePlacesFromDays(hydratedDays),
        suggestions: [],
        author: isOwner ? (currentUser.name || 'Você') : ((userItinerary as any).authorName || 'Criador'),
        authorImage: isOwner ? (currentUser.avatar || '') : ((userItinerary as any).authorAvatar || ''),
        rating: 0,
        reviewCount: 0,
        price: priceFromCents,
        description: userItinerary.description ?? '',
        tags: []
      };
    }

    const currentUserId = session?.user?.id;
    const isOwner = !!currentUserId && userItinerary.userId === currentUserId;

    setInjectedMarketplaceDataset(marketplaceDataset);
    setOwnedPublicUserItinerary(isOwner ? userItinerary : null);
    setSelectedItinerary(marketplaceDataset);
    window.scrollTo(0, 0);
  };

  const handleBackFromDetail = () => {
    setSelectedItinerary(null);
    setInjectedMarketplaceDataset(null);
    setOwnedPublicUserItinerary(null);
  };

  const handleSearchOpen = (initialFilters?: Partial<ExploreFilters>, initialQuery = '') => {
    setSearchInitialFilters(initialFilters);
    setSearchInitialQuery(initialQuery);
    setShowSearch(true);
  };

  const handleSearchClose = () => {
    setShowSearch(false);
    setSearchInitialFilters(undefined);
    setSearchInitialQuery('');
  };

  const openFriendProfile = (person: { userId: string; name: string; username?: string; location?: string; avatar?: string }) => {
    setSelectedFriend({
      userId: person.userId,
      name: person.name,
      username: person.username || person.name.toLowerCase().replace(/\s+/g, ''),
      location: person.location || '',
      avatar: person.avatar || '',
    });
    setProfileSubScreen('friend');
  };

  /** Abre a tela de marketplace de um roteiro do banco (UUID) a partir dos dados do card. */
  const openSyntheticMarketplace = (itineraryId: string, card: {
    title: string; image: string; rating: number; places: number; days: number;
    author: string; authorImage: string; price: number; category?: string; destinations: string[];
  }) => {
    const synthetic = buildSyntheticMarketplaceDataset({
      id: 0, // não usado no fluxo injected
      ...card,
      reviewCount: 0,
    } as any);
    const dataset = { ...synthetic, id: itineraryId, type: 'marketplace' as const };
    setInjectedMarketplaceDataset(dataset);
    setOwnedPublicUserItinerary(null);
    setSelectedItinerary(dataset);
    window.scrollTo(0, 0);
  };

  /** Só com o id: a tela busca o resto e, se o roteiro não existir mais, mostra "não está disponível". */
  const openMarketplaceById = (itineraryId: string) =>
    openSyntheticMarketplace(itineraryId, {
      title: '', image: '', rating: 0, places: 0, days: 1, author: '', authorImage: '', price: 0, destinations: [],
    });

  const openRecommendedItinerary = (item: RecommendedItinerary) => {
    // Roteiro baseado em dataset estático: fluxo normal do marketplace
    if (item.sourceDatasetId != null) {
      handleMarketplaceItineraryClick(item.sourceDatasetId);
      return;
    }
    openSyntheticMarketplace(item.itineraryId, item);
  };

  /** Roteiro à venda vindo dos módulos da Home (Continue comprando / Vistos recentemente). */
  const openListedItinerary = (row: PublicItinerarySearchRow, options?: { resumeCheckout?: boolean }) => {
    setResumeCheckoutId(options?.resumeCheckout ? row.id : null);
    openSyntheticMarketplace(row.id, {
      title: row.title,
      image: tripCover(row) ?? '',
      rating: 0,
      places: row.places,
      days: tripLength(row),
      author: row.authorName,
      authorImage: row.authorAvatar,
      price: (row.priceCents ?? 0) / 100,
      category: row.tags?.find((t) => t !== '_FLEXIBLE_DATES_'),
      destinations: row.destinations,
    });
  };

  /**
   * "Pagar agora" no Histórico de compras: abre o checkout do roteiro (UUID do banco).
   * Pix ou cartão, a pessoa paga de novo pelo checkout: o servidor expira a cobrança
   * pendente anterior ao criar a nova. Voltar do checkout retorna ao histórico.
   */
  const resumePendingPurchase = (item: PurchasedItineraryView) => {
    setProfileSubScreen('main');
    setNavigatedFromPurchases(true);
    openSyntheticMarketplace(item.itineraryId, {
      title: item.title,
      image: item.image,
      rating: 0,
      places: 0,
      days: 1,
      author: item.author,
      authorImage: item.authorImage,
      price: item.price,
      destinations: [],
    });
    setResumeCheckoutId(item.itineraryId);
  };

  /** Roteiro pessoal (meu, comprado ou colaborativo) pelo UUID: usa a lista já carregada ou busca no banco. */
  const openUserItineraryById = (id: string) => {
    const found = myItinerariesForLimit.find((it) => it.id === id);
    if (found) {
      handleUserItineraryClick(found);
      return;
    }
    getUserItineraryById(id).then((itinerary) => {
      if (itinerary) handleUserItineraryClick(itinerary);
      else openMarketplaceById(id);
    }).catch(() => toast.error('Não foi possível abrir este roteiro.'));
  };

  /**
   * Destino de uma notificação (central e push). Contrato em `notificationCatalog.ts`.
   * O voltar é resolvido pela pilha de navegação (`wrapBack`); `navigatedFromNotifications`
   * continua valendo para as telas que já consultam essa flag.
   */
  const openNotificationTarget = (target: NotificationTarget) => {
    setShowNotifications(false);
    switch (target.kind) {
      case 'itinerary':
        setNavigatedFromNotifications(true);
        openUserItineraryById(target.itineraryId);
        break;
      case 'purchased':
        setNavigatedFromNotifications(true);
        getBuyerCopy(target.itineraryId).then((copy) => {
          if (copy) handleUserItineraryClick(copy);
          else setProfileSubScreen('purchases');
        });
        break;
      case 'listing':
        setNavigatedFromNotifications(true);
        openSyntheticMarketplace(target.itineraryId, {
          title: target.title ?? '',
          image: target.cover ?? '',
          rating: 0,
          places: 0,
          days: 1,
          author: target.authorName ?? '',
          authorImage: target.authorAvatar ?? '',
          price: (target.priceCents ?? 0) / 100,
          destinations: [],
        });
        break;
      case 'creator-dashboard':
        getUserItineraryById(target.itineraryId).then((itinerary) => {
          if (itinerary) setCreatorDashboardItinerary(itinerary);
          else openMarketplaceById(target.itineraryId);
        }).catch(() => toast.error('Não foi possível abrir este roteiro.'));
        break;
      case 'profile':
        openFriendProfile({ userId: target.userId, name: target.name ?? '', avatar: target.avatar });
        break;
      case 'own-profile':
        setActiveTab('home');
        setProfileSubScreen('user');
        break;
      case 'followers':
        navigate('/me/seguidores');
        break;
      case 'sales':
        setNavigatedFromNotifications(true);
        setProfileSubScreen('sales');
        break;
      case 'plan':
        setProfileSubScreen('subscription');
        break;
      case 'saved-cards':
        setProfileSubScreen('saved-cards');
        break;
      case 'purchases':
        setProfileSubScreen('purchases');
        break;
      case 'refer-friend':
        setProfileSubScreen('refer-friend');
        break;
      case 'my-store':
        setProfileSubScreen('main');
        setActiveTab('store');
        break;
      case 'review':
        // A central abre o sheet de avaliação; fora dela (push) leva ao histórico de compras.
        setProfileSubScreen('purchases');
        break;
      case 'none':
        break;
    }
  };

  // Toque num push: busca a notificação, marca como lida e abre o mesmo destino da central.
  // Sem destino próprio (ex.: dúvidas respondidas por e-mail) abre a central.
  const openNotificationTargetRef = useRef(openNotificationTarget);
  openNotificationTargetRef.current = openNotificationTarget;
  useEffect(() => {
    if (!session?.user?.id) return;
    return onPushOpen(async (notificationId) => {
      const db = supabase as unknown as { from: (table: string) => any };
      const { data, error } = await db
        .from('notifications')
        .select('id, type, title, body, actor_id, metadata, read_at')
        .eq('id', notificationId)
        .maybeSingle();
      if (error) console.error('[push] failed to load notification', error);
      if (!data) {
        setShowNotifications(true);
        return;
      }
      if (!data.read_at) {
        void db.from('notifications').update({ read_at: new Date().toISOString() }).eq('id', data.id);
      }
      const { target } = describeNotification(data);
      if (target.kind === 'none') setShowNotifications(true);
      else openNotificationTargetRef.current(target);
    });
  }, [session?.user?.id]);

  const toItineraryListItem = (item: RecommendedItinerary): ItineraryListItem => {
    const badge = getItineraryBadge(item);
    return {
      id: item.sourceDatasetId ?? 0,
      itineraryUuid: item.itineraryId,
      sourceDatasetId: item.sourceDatasetId,
      title: item.title,
      image: item.image,
      rating: item.rating,
      places: item.places,
      days: item.days,
      author: item.author,
      authorImage: item.authorImage,
      price: item.price,
      category: badge === 'destaque' ? 'Destaque' : badge === 'novo' ? 'Novo roteiro' : undefined,
    };
  };

  // Show Creator Profile
  if (selectedCreator) {
    return (
      <div className="min-h-screen bg-background w-full">
        <div className="w-full bg-background min-h-screen overflow-x-clip">
          <CreatorProfileScreen
            creator={selectedCreator}
            onBack={wrapBack(() => setSelectedCreator(null))}
            onItineraryClick={(id) => {
              setSelectedCreator(null);
              const dataset = getItineraryById(id);
              if (dataset) setSelectedItinerary(dataset);
            }}
          />
        </div>
      </div>
    );
  }

  // Show Similar Travelers (clicked from "Viajantes com mesmo interesse")
  if (showSimilarTravelers) {
    return (
      <div className="min-h-screen bg-background w-full">
        <div className="w-full bg-background min-h-screen overflow-x-clip">
          <SimilarTravelersScreen
            onBack={wrapBack(() => setShowSimilarTravelers(false))}
            onViewProfile={(traveler) => {
              setSelectedFriend({
                userId: traveler.userId,
                name: traveler.name,
                username: traveler.username || traveler.name.toLowerCase().replace(/\s+/g, ''),
                location: traveler.city || '',
                avatar: traveler.avatar || '',
              });
              setShowSimilarTravelers(false);
              setActiveTab('home');
              setProfileSubScreen('friend');
            }}
          />
        </div>
      </div>
    );
  }

  // Show AI History
  if (showAIHistory) {
    return (
      <div className="min-h-screen bg-background w-full">
        <div className="w-full bg-background min-h-screen overflow-x-clip">
          <AIHistoryScreen
            onBack={wrapBack(() => setShowAIHistory(false))}
            onSelectChat={(id) => {
              setShowAIHistory(false);
              setShowAIAssistant(true);
            }}
          />
        </div>
      </div>
    );
  }

  // Show AI Assistant
  if (showAIAssistant) {
    return (
      <div className="min-h-screen bg-background w-full">
        <div className="w-full bg-background min-h-screen overflow-x-clip">
          <AIAssistantScreen
            onBack={wrapBack(() => {
              if (navigatedFromNotifications) {
                setNavigatedFromNotifications(false);
                setShowAIAssistant(false);
                setShowNotifications(true);
              } else {
                setShowAIAssistant(false);
              }
            })}
            onOpenHistory={() => {
              setShowAIAssistant(false);
              setShowAIHistory(true);
            }}
          />
        </div>
      </div>
    );
  }

  // Show experience detail
  if (selectedExperienceId !== null) {
    return (
      <div className="min-h-screen bg-background w-full">
        <div className="w-full bg-background min-h-screen overflow-x-clip">
          <ExperienceDetailScreen
            experienceId={selectedExperienceId}
            onBack={wrapBack(() => setSelectedExperienceId(null))}
          />
        </div>
      </div>
    );
  }

  if (creatorDashboardItinerary) {
    return (
      <div className="min-h-screen bg-background w-full">
        <div className="w-full bg-background min-h-screen overflow-x-clip">
          <CreatorItineraryDashboardScreen
            itinerary={creatorDashboardItinerary}
            onBack={wrapBack(() => {
              setCreatorDashboardItinerary(null);
              if (navigatedFromStandaloneProfile) {
                setNavigatedFromStandaloneProfile(false);
                navigate(-1);
              }
            }, { skipStack: navigatedFromStandaloneProfile })}
            onPreview={() => {
              const it = creatorDashboardItinerary;
              setCreatorDashboardItinerary(null);
              setOwnedPublicUserItinerary(it);
              handleUserItineraryClick(it, true);
            }}
            onViewAd={() => {
              const it = creatorDashboardItinerary;
              setCreatorDashboardItinerary(null);
              handleUserPublicItineraryClick(it);
            }}
            onEdit={(it) => {
              setCreatorEditingItinerary(it);
              setCreatorDashboardItinerary(null);
              handleUserItineraryClick(it);
            }}
            onUnpublished={() => setCreatorDashboardItinerary(null)}
          />
        </div>
      </div>
    );
  }

  if (profileSubScreen === 'sales') {
    return (
      <div className="min-h-screen bg-background w-full">
        <div className="w-full bg-background min-h-screen overflow-x-clip">
          <ItinerarySalesDetailScreen onBack={wrapBack(() => {
            if (salesFromStore) {
              setSalesFromStore(false);
              setProfileSubScreen('main');
              setActiveTab('store');
            } else if (navigatedFromNotifications) {
              setNavigatedFromNotifications(false);
              setProfileSubScreen('main');
              setShowNotifications(true);
            } else {
              setProfileSubScreen('creator');
            }
          })} />
        </div>
      </div>
    );
  }

  // Show itinerary detail — route based on type
  if (selectedItinerary !== null) {
    const handleItineraryBack = (fallbackToTrips = false) => {
      setResumeCheckoutId(null);
      setPurchasedItineraryId(null);

      if (navigatedFromStandaloneProfile) {
        setNavigatedFromStandaloneProfile(false);
        setSelectedItinerary(null);
        navigate(-1);
      } else if (navigatedFromPurchases) {
        setNavigatedFromPurchases(false);
        setSelectedItinerary(null);
        setProfileSubScreen('purchases');
      } else if (navigatedFromFriendProfile) {
        setNavigatedFromFriendProfile(false);
        setSelectedItinerary(null);
      } else if (navigatedFromNotifications) {
        setNavigatedFromNotifications(false);
        setSelectedItinerary(null);
        setShowNotifications(true);
      } else if (fallbackToTrips) {
        setSelectedItinerary(null);
        setActiveTab('trips');
      } else {
        handleBackFromDetail();
      }
    };

    if (selectedItinerary.type === 'marketplace') {
      return (
        <div className="min-h-screen bg-background w-full">
          <div className="w-full bg-background min-h-screen overflow-x-clip">
            <MarketplaceItineraryScreen
              itineraryId={selectedItinerary.id}
              autoOpenCheckout={resumeCheckoutId === selectedItinerary.id}
              exitOnCheckoutBack={navigatedFromPurchases && resumeCheckoutId === selectedItinerary.id}
              datasetOverride={injectedMarketplaceDataset && injectedMarketplaceDataset === selectedItinerary ? injectedMarketplaceDataset : null}
              isOwner={!!ownedPublicUserItinerary}
              onOpenChat={(name, avatar, preview, authorUserId) => { setSelectedItinerary(null); openChatWithContact(name, avatar, preview, authorUserId); }}
              onManageItinerary={() => {
                if (ownedPublicUserItinerary) {
                  const owned = ownedPublicUserItinerary;
                  setInjectedMarketplaceDataset(null);
                  setOwnedPublicUserItinerary(null);
                  setSelectedItinerary(null);
                  handleUserItineraryClick(owned);
                }
              }}
              onViewSalesDashboard={() => {
                setInjectedMarketplaceDataset(null);
                setOwnedPublicUserItinerary(null);
                setSelectedItinerary(null);
                setProfileSubScreen('sales');
                navigate('/home');
              }}
              onUnpublish={() => {
                if (ownedPublicUserItinerary) {
                  void updateItinerary(ownedPublicUserItinerary.id, { isPublic: false });
                  handleItineraryBack();
                }
              }}
              onDeleteItinerary={() => {
                if (ownedPublicUserItinerary) {
                  void deleteItinerary(ownedPublicUserItinerary.id);
                  handleItineraryBack();
                }
              }}
              onBack={wrapBack(() => handleItineraryBack(), { skipStack: navigatedFromStandaloneProfile })}
              authorOverride={navigatedFromFriendProfile && selectedFriend ? selectedFriend.name : undefined}
              authorImageOverride={navigatedFromFriendProfile && selectedFriend ? selectedFriend.avatar : undefined}
              onViewPurchasedItinerary={(id, newStartDate, newEndDate) => {
                const dataset = getItineraryById(id);
                if (dataset) {
                  const updatedDataset = { ...dataset };
                  if (newStartDate && newEndDate) {
                    const dayOffset = differenceInDays(newStartDate, dataset.startDate);
                    updatedDataset.startDate = newStartDate;
                    updatedDataset.endDate = newEndDate;
                    updatedDataset.days = dataset.days.map(d => ({
                      ...d,
                      date: addDays(d.date, dayOffset),
                    }));
                  }
                  const plannerDataset: ItineraryDataset = {
                    ...updatedDataset,
                    type: 'planner',
                    participants: [],
                  };
                  // Compra concluída: o checkout/marketplace não é mais um destino
                  // de "voltar". Do roteiro comprado, voltar leva para "Viagens".
                  resetStack();
                  setPurchasedItineraryId(id);
                  setSelectedItinerary(plannerDataset);
                  return;
                }
                // Roteiro vindo do banco (sem dataset estático): abre a cópia do comprador
                // criada no checkout, aplicando as datas escolhidas.
                return (async () => {
                  try {
                    const { getBuyerCopy } = await import('@/lib/itinerariesApi');
                    const copy = await getBuyerCopy(String(id));
                    if (!copy) {
                      toast.error('Não foi possível abrir o roteiro. Ele está em Minhas viagens.');
                      return;
                    }
                    let opened = copy;
                    if (newStartDate && newEndDate) {
                      const startDate = formatLocalDate(newStartDate);
                      const endDate = formatLocalDate(newEndDate);
                      await updateItinerary(copy.id, { startDate, endDate });
                      opened = { ...copy, startDate, endDate };
                    }
                    resetStack();
                    setInjectedMarketplaceDataset(null);
                    setSelectedItinerary(null);
                    handleUserItineraryClick(opened);
                  } catch (e) {
                    console.error('[Index] abrir roteiro comprado falhou', e);
                    toast.error('Não foi possível abrir o roteiro. Ele está em Minhas viagens.');
                  }
                })();
              }}
              onViewCreator={(author, authorImage, authorUserId, authorUsername) => {
                if (navigatedFromFriendProfile && selectedFriend) {
                  // Go back to the friend profile instead of opening a new creator profile
                  setSelectedItinerary(null);
                } else if (navigatedFromStandaloneProfile) {
                  setSelectedItinerary(null);
                  navigate(-1);
                } else {
                  const author = selectedItinerary.author || 'Autor';
                  const authorImage = selectedItinerary.authorImage || '';
                  // Não limpa `selectedItinerary`: ao voltar do perfil (/profile), o
                  // Index é restaurado exatamente nesta tela do roteiro.
                  navigate('/profile', {
                    state: {
                      friend: {
                        userId: authorUserId,
                        name: author,
                        username: authorUsername || '@' + author.toLowerCase().replace(/[^a-z0-9]/g, ''),
                        location: 'Brasil',
                        avatar: authorImage,
                        following: 128,
                        followers: '4.2k',
                      },
                    },
                  });
                }
              }}
            />
          </div>
        </div>
      );
    }

    // type === 'planner' (filled or empty)
    const plannerData: ItineraryFormData = {
      destinations: selectedItinerary.destinations,
      startDate: selectedItinerary.startDate,
      endDate: selectedItinerary.endDate,
      invitedFriends: [],
    };
    return (
      <div className="min-h-screen bg-background w-full">
        <div className="w-full bg-background min-h-screen overflow-x-clip">
          <PlannerItineraryScreen
            data={plannerData}
            itineraryDataset={selectedItinerary}
            itineraryId={selectedItinerary.id}
            isPurchased={purchasedItineraryId === selectedItinerary.id}
            onBack={wrapBack(() => {
              // A cópia editável do comprador já é criada por `ensureBuyerCopy`
              // no momento do checkout — não recriamos aqui para evitar duplicatas.
              handleItineraryBack(true);
            }, { skipStack: navigatedFromStandaloneProfile })}
            onDelete={async () => {
              if (selectedItinerary?.id && typeof selectedItinerary.id === 'string') {
                await deleteItinerary(selectedItinerary.id);
              }
              resetStack();
              setSelectedItinerary(null);
              setPurchasedItineraryId(null);
              setActiveTab('trips');
              setShowDeleteSuccessToast(true);
            }}
            onUpdate={(updatedData) => {
              if (selectedItinerary?.id && typeof selectedItinerary.id === 'string' && !purchasedItineraryId) {
                const autoTitle = updatedData.destinations.length > 0
                  ? `${updatedData.destinations[0].split(',')[0]} trip`
                  : 'Novo roteiro';
                const title = updatedData.tripName?.trim() || autoTitle;
                void updateItinerary(selectedItinerary.id, {
                  title,
                  destinations: updatedData.destinations,
                  startDate: updatedData.isFlexible ? null : (formatLocalDate(updatedData.startDate) || null),
                  endDate: updatedData.isFlexible ? null : (formatLocalDate(updatedData.endDate) || null),
                  isFlexible: updatedData.isFlexible,
                  durationDays: updatedData.durationDays,
                  ...(updatedData.coverImage ? { images: [updatedData.coverImage] } : {}),
                });
              }
            }}

            onNavigateToAI={() => { setSelectedItinerary(null); setPurchasedItineraryId(null); setShowAIAssistant(true); }}
            onNavigateToSales={() => { resetStack(); setSelectedItinerary(null); setPurchasedItineraryId(null); setActiveTab('store'); }}
            onOpenItinerary={(dataset) => {
              setSelectedItinerary(dataset);
            }}
            onDuplicateSuccess={() => {
              resetStack();
              setSelectedItinerary(null);
              setPurchasedItineraryId(null);
              setActiveTab('trips');
              setShowDuplicateSuccessToast(true);
            }}
            onNavigateToFAQ={() => setProfileSubScreen('help-center')}
          />
        </div>
      </div>
    );
  }

  // Show new itinerary screen (from creation flow)
  if (newItineraryData) {
    return (
      <div className="min-h-screen bg-background w-full">
        <div className="w-full bg-background min-h-screen overflow-x-clip">
          <PlannerItineraryScreen
            data={newItineraryData}
            itineraryDataset={activeUserItineraryDataset ?? undefined}
            itineraryId={activeUserItineraryId ?? undefined}
            initialRole={activeUserItineraryRole ?? undefined}
            initialDay={plannerInitialDay}
            isPurchased={activeUserItineraryIsPurchased}
            readOnlyMode={activeUserItineraryReadOnlyMode}
            creatorEditMode={!!creatorEditingItinerary}
            autoOpenPublishFlow={autoOpenPublishFlow}
            onBack={wrapBack(() => {
              setAutoOpenPublishFlow(false);
              if (creatorEditingItinerary) {
                const it = creatorEditingItinerary;
                setNewItineraryData(null); setActiveUserItineraryId(null); setActiveUserItineraryDataset(null); setActiveUserItineraryRole(null); setActiveUserItineraryIsPurchased(false); setActiveUserItineraryReadOnlyMode(false);
                setCreatorEditingItinerary(null);
                setCreatorDashboardItinerary(it);
                return;
              }
              if (activeUserItineraryReadOnlyMode && ownedPublicUserItinerary) {
                const it = ownedPublicUserItinerary;
                setNewItineraryData(null); setActiveUserItineraryId(null); setActiveUserItineraryDataset(null); setActiveUserItineraryRole(null); setActiveUserItineraryIsPurchased(false); setActiveUserItineraryReadOnlyMode(false);
                setCreatorDashboardItinerary(it);
                return;
              }
              setNewItineraryData(null); setActiveUserItineraryId(null); setActiveUserItineraryDataset(null); setActiveUserItineraryRole(null); setActiveUserItineraryIsPurchased(false); setActiveUserItineraryReadOnlyMode(false); setActiveTab(activeTab === 'store' ? 'store' : 'trips');
            })}
            onSaveCreatorEdit={() => {
              const it = creatorEditingItinerary;
              setNewItineraryData(null); setActiveUserItineraryId(null); setActiveUserItineraryDataset(null); setActiveUserItineraryRole(null); setActiveUserItineraryIsPurchased(false); setActiveUserItineraryReadOnlyMode(false);
              setCreatorEditingItinerary(null);
              if (it) setCreatorDashboardItinerary(it);
            }}
            onDelete={async () => {
              if (activeUserItineraryId && !activeUserItineraryId.startsWith('pending-itinerary-')) {
                await deleteItinerary(activeUserItineraryId);
              }
              resetStack();
              setNewItineraryData(null);
              setActiveUserItineraryId(null);
              setActiveUserItineraryDataset(null);
              setActiveUserItineraryRole(null);
              setActiveUserItineraryIsPurchased(false);
              setActiveUserItineraryReadOnlyMode(false);
              setCreatorEditingItinerary(null);
              setActiveTab(activeTab === 'store' ? 'store' : 'trips');
              setShowDeleteSuccessToast(true);
            }}
            onUpdate={handleItineraryUpdate}
            onDuplicateSuccess={() => {
              resetStack();
              setNewItineraryData(null); setActiveUserItineraryId(null); setActiveUserItineraryDataset(null); setActiveUserItineraryRole(null); setActiveUserItineraryIsPurchased(false); setActiveUserItineraryReadOnlyMode(false); setActiveTab('trips');
              setShowDuplicateSuccessToast(true);
            }}
            onNavigateToAI={() => { setNewItineraryData(null); setActiveUserItineraryId(null); setActiveUserItineraryDataset(null); setActiveUserItineraryRole(null); setActiveUserItineraryIsPurchased(false); setActiveUserItineraryReadOnlyMode(false); setShowAIAssistant(true); }}
            onNavigateToSales={() => { resetStack(); setNewItineraryData(null); setActiveUserItineraryId(null); setActiveUserItineraryDataset(null); setActiveUserItineraryRole(null); setActiveUserItineraryIsPurchased(false); setActiveUserItineraryReadOnlyMode(false); setCreatorEditingItinerary(null); setActiveTab('store'); }}
            onUpgrade={() => {
              setNewItineraryData(null);
              setActiveUserItineraryId(null);
              setActiveUserItineraryDataset(null);
              setActiveUserItineraryRole(null);
              setActiveUserItineraryIsPurchased(false);
              setActiveUserItineraryReadOnlyMode(false);
              setCreatorEditingItinerary(null);
              setSubscriptionOrigin('trips');
              setActiveTab('home');
              setProfileSubScreen('subscription');
            }}
            onNavigateToFAQ={() => setProfileSubScreen('help-center')}
          />
        </div>
        <SuccessToast
          isVisible={showSuccessToast}
          onClose={() => setShowSuccessToast(false)}
          position="bottom"
        />

      </div>
    );
  }

  if (showChat) {
    return (
      <div className="min-h-screen bg-background w-full">
        <div className="w-full bg-background min-h-screen overflow-x-clip">
          <ChatScreen
            onBack={wrapBack(() => { setShowChat(false); setChatInitialContact(null); })}
            initialContact={chatInitialContact}
            onViewItinerary={(id) => {
              setShowChat(false);
              setChatInitialContact(null);
              handleMarketplaceItineraryClick(id);
            }}
          />
        </div>
      </div>
    );
  }

  // Show trip reminders screen
  if (showTripReminders) {
    return (
      <div className="min-h-screen bg-background w-full">
        <div className="w-full bg-background min-h-screen overflow-x-clip">
          <TripRemindersScreen onBack={wrapBack(() => {
            if (navigatedFromNotifications) {
              setNavigatedFromNotifications(false);
              setShowTripReminders(false);
              setShowNotifications(true);
            } else {
              setShowTripReminders(false);
            }
          })} />
        </div>
      </div>
    );
  }

  // Show promo detail screen
  if (showPromoDetail) {
    return (
      <div className="min-h-screen bg-background w-full">
        <div className="w-full bg-background min-h-screen overflow-x-clip">
          <PromoDetailScreen onBack={wrapBack(() => {
            if (navigatedFromNotifications) {
              setNavigatedFromNotifications(false);
              setShowPromoDetail(false);
              setShowNotifications(true);
            } else {
              setShowPromoDetail(false);
            }
          })} />
        </div>
      </div>
    );
  }

  // Show saved (favorited) itineraries screen
  if (showSavedItineraries) {
    return (
      <div className="min-h-screen bg-background w-full">
        <div className="w-full bg-background min-h-screen overflow-x-clip">
          <SavedItinerariesScreen
            onBack={wrapBack(() => setShowSavedItineraries(false))}
            onItineraryClick={(row) => {
              setShowSavedItineraries(false);
              openListedItinerary(row);
            }}
            onExplore={() => {
              setShowSavedItineraries(false);
              setActiveTab('store');
            }}
            onRecommendedClick={(item) => {
              setShowSavedItineraries(false);
              openRecommendedItinerary(item);
            }}
          />
        </div>
      </div>
    );
  }

  // Show notifications screen
  if (showNotifications) {
    return (
      <div className="min-h-screen bg-background w-full">
        <div className="w-full bg-background min-h-screen overflow-x-clip">
          <NotificationsScreen
            onBack={wrapBack(() => setShowNotifications(false))}
            onOpenTarget={openNotificationTarget}
          />
        </div>
      </div>
    );
  }

  // Show destination itineraries list
  // Show generic itinerary list (from Home "see all" sections)
  if (itineraryList) {
    return (
      <div className="min-h-screen bg-background w-full">
        <div className="w-full bg-background min-h-screen overflow-x-clip">
          <ItineraryListScreen
            title={itineraryList.title}
            items={itineraryList.items}
            onBack={wrapBack(() => setItineraryList(null))}
            onItineraryClick={(id) => { setItineraryList(null); handleMarketplaceItineraryClick(id); }}
            onPublicItineraryClick={(uuid, item) => {
              setItineraryList(null);
              if (item.sourceDatasetId != null) {
                handleMarketplaceItineraryClick(item.sourceDatasetId);
                return;
              }
              const synthetic = buildSyntheticMarketplaceDataset({
                id: 0,
                title: item.title,
                image: item.image,
                rating: item.rating,
                places: item.places,
                days: item.days,
                author: item.author,
                authorImage: item.authorImage,
                price: item.price,
                reviewCount: 0,
                category: item.category,
                destinations: [],
              } as any);
              const dataset = { ...synthetic, id: uuid, type: 'marketplace' as const };
              setInjectedMarketplaceDataset(dataset);
              setOwnedPublicUserItinerary(null);
              setSelectedItinerary(dataset);
              window.scrollTo(0, 0);
            }}
            onGoToExplore={() => { setItineraryList(null); setActiveTab('home'); handleSearchOpen(); }}
          />
        </div>
      </div>
    );
  }

  if (destinationList) {
    return (
      <div className="min-h-screen bg-background w-full">
        <div className="w-full bg-background min-h-screen overflow-x-clip">
          <DestinationItinerariesScreen
            country={destinationList.country}
            continent={destinationList.continent}
            coverImage={destinationList.image}
            onBack={wrapBack(() => setDestinationList(null))}
            onItineraryClick={(id, item) => {
              setDestinationList(null);
              if (item?.userItinerary) {
                handleUserPublicItineraryClick(item.userItinerary);
              } else {
                handleMarketplaceItineraryClick(id, item as any);
              }
            }}
          />
        </div>
      </div>
    );
  }

  // Show search screen
  if (showSearch) {
    return (
      <div className="min-h-screen bg-background w-full">
        <div className="w-full bg-background min-h-screen overflow-x-clip">
          <SearchScreen
            initialFilters={searchInitialFilters}
            initialQuery={searchInitialQuery}
            onClose={wrapBack(handleSearchClose)}
            onItineraryClick={handleItineraryClick}
            onPublicUserItineraryClick={(it) => { setShowSearch(false); handleUserPublicItineraryClick(it); }}
          />
        </div>
      </div>
    );
  }

  // Meu perfil é a raiz da aba "Perfil": renderizado no retorno principal, com a navbar visível.
  const showOwnProfile = activeTab === 'home' && (profileSubScreen === 'user' || profileSubScreen === 'profile');

  // Profile sub-screens
  if (activeTab === 'home' && profileSubScreen !== 'main' && !showOwnProfile) {
    if (profileSubScreen === 'creator') {
      return (
        <div className="min-h-screen bg-background w-full">
          <div className="w-full bg-background min-h-screen overflow-x-clip">
            <CreatorDashboardScreen
              onBack={wrapBack(() => setProfileSubScreen('main'))}
              onEditProfile={() => setProfileSubScreen('personal-info')}
              onViewSales={() => setProfileSubScreen('sales')}
            />
          </div>
        </div>
      );
    }
    if (profileSubScreen === 'friend' && selectedFriend) {
      return (
        <div className="min-h-screen bg-background w-full">
          <div className="w-full bg-background min-h-screen overflow-x-clip">
            <VisitorProfileView
              userId={selectedFriend.userId}
              username={selectedFriend.username}
              seed={selectedFriend}
              onBack={wrapBack(() => { setProfileSubScreen('main'); setSelectedFriend(null); })}
              onItineraryClick={(itinerary) => {
                setNavigatedFromFriendProfile(true);
                handleUserPublicItineraryClick(itinerary);
              }}
            />
          </div>
        </div>
      );
    }
    if (profileSubScreen === 'creator-program') {
      return (
        <div className="min-h-screen bg-background w-full">
          <div className="w-full bg-background min-h-screen overflow-x-clip">
            <CreatorProgramScreen
              onBack={wrapBack(() => {
                if (creatorProgramOrigin === 'trips') {
                  setProfileSubScreen('main');
                  setActiveTab('trips');
                } else {
                  setProfileSubScreen('user');
                }
              })}
              onStartCreating={() => {
                if (creatorProgramOrigin === 'trips') {
                  setProfileSubScreen('main');
                  setActiveTab('trips');
                } else {
                  setProfileSubScreen('user');
                }
                tryOpenItinerarySheet();
              }}
              onPublishExisting={(it) => {
                if (creatorProgramOrigin === 'trips') {
                  setProfileSubScreen('main');
                  setActiveTab('trips');
                } else {
                  setProfileSubScreen('user');
                }
                handleUserItineraryClick(it);
                setAutoOpenPublishFlow(true);
              }}
            />
          </div>
        </div>
      );
    }
    if (profileSubScreen === 'achievements') {
      return (
        <div className="min-h-screen bg-background w-full">
          <div className="w-full bg-background min-h-screen overflow-x-clip">
            <AchievementsScreen onBack={wrapBack(() => setProfileSubScreen('user'))} />
          </div>
        </div>
      );
    }
    if (profileSubScreen === 'find-people') {
      return (
        <div className="min-h-screen bg-background w-full">
          <div className="w-full bg-background min-h-screen overflow-x-clip">
            <FindPeopleScreen
              onBack={wrapBack(() => setProfileSubScreen('user'))}
              onViewProfile={() => navigate('/profile')}
            />
          </div>
        </div>
      );
    }
    if (profileSubScreen === 'top-creators') {
      return (
        <div className="min-h-screen bg-background w-full">
          <div className="w-full bg-background min-h-screen overflow-x-clip">
            <TopCreatorsScreen
              onBack={wrapBack(() => setProfileSubScreen('main'))}
              onViewProfile={(creator) => openFriendProfile(creator)}
            />
          </div>
        </div>
      );
    }
    // Settings sub-screens
    const settingsScreenMap: Record<string, { component: React.ReactNode }> = {
      'settings': {
        component: <SettingsScreen
          onBack={wrapBack(() => setProfileSubScreen('user'))}
          onNavigate={(key) => { if (key === 'subscription') setSubscriptionOrigin('profile'); setProfileSubScreen(key as ProfileSubScreen); }}
        />
      },
      'account': {
        component: <AccountSettingsScreen
          onBack={wrapBack(() => setProfileSubScreen('settings'))}
          onPersonalInfo={() => setProfileSubScreen('personal-info')}
          onBlockedUsers={() => setProfileSubScreen('blocked-users')}
        />
      },
      'blocked-users': { component: <BlockedUsersScreen onBack={wrapBack(() => setProfileSubScreen('account'))} /> },
      'personal-info': { component: <EditProfileScreen onBack={wrapBack(() => backFromFirstStepScreen('account'))} /> },
      'goals': { component: <GoalsSettingsScreen onBack={wrapBack(() => setProfileSubScreen('user'))} /> },
      'login-security': { component: <LoginSecurityScreen onBack={wrapBack(() => setProfileSubScreen('user'))} /> },
      'payments': { component: <PaymentsHubScreen onBack={wrapBack(() => setProfileSubScreen('settings'))} onOpenSavedCards={() => setProfileSubScreen('saved-cards')} onOpenPayoutAccount={() => setProfileSubScreen('payment-settings')} /> },
      'saved-cards': { component: <SavedCardsScreen onBack={wrapBack(() => setProfileSubScreen('payments'))} /> },
      'payment-settings': { component: <PaymentSettingsScreen onBack={wrapBack(() => backFromFirstStepScreen('payments'))} /> },
      'notification-settings': { component: <NotificationSettingsScreen onBack={wrapBack(() => setProfileSubScreen('settings'))} /> },
      'language': { component: <LanguageScreen onBack={wrapBack(() => setProfileSubScreen('user'))} /> },
      'help': { component: <HelpScreen onBack={wrapBack(() => setProfileSubScreen('settings'))} onOpenFAQ={() => setProfileSubScreen('help-faq')} /> },
      'help-faq': { component: <HelpCenterScreen onBack={wrapBack(() => setProfileSubScreen('help'))} /> },
      'help-center': { component: <HelpCenterScreen onBack={wrapBack(() => setProfileSubScreen('user'))} /> },
      'terms-of-use': { component: <TermsOfUseScreen onBack={wrapBack(() => setProfileSubScreen('settings'))} /> },
      'privacy-policy': { component: <PrivacyPolicyScreen onBack={wrapBack(() => setProfileSubScreen('settings'))} /> },
      'refer-friend': { component: <ReferFriendScreen onBack={wrapBack(() => backFromFirstStepScreen('settings'))} /> },
      'purchases': { component: <PurchasesScreen onBack={wrapBack(() => setProfileSubScreen('settings'))} onNavigateToItinerary={(id) => { setProfileSubScreen('main'); handleItineraryClick(id); setNavigatedFromPurchases(true); }} onResumeCheckout={resumePendingPurchase} onExplore={() => { resetStack(); setProfileSubScreen('main'); setActiveTab('store'); }} /> },
      'subscription': {
        component: <SubscriptionScreen onBack={wrapBack(() => {
          if (subscriptionOrigin === 'trips') {
            setProfileSubScreen('main');
            setActiveTab('trips');
          } else {
            setProfileSubScreen('settings');
          }
        })} />
      },
    };
    const settingsEntry = settingsScreenMap[profileSubScreen];
    if (settingsEntry) {
      return (
        <div className="min-h-screen bg-background w-full">
          <div className="w-full bg-background min-h-screen overflow-x-clip">
            {settingsEntry.component}
          </div>
        </div>
      );
    }
  }

  return (
    <div className="min-h-screen bg-background w-full relative overflow-x-clip">
      {showOwnProfile && (
        <Suspense fallback={<ScreenFallback />}>
          <OwnProfileView
            onEditProfile={() => setProfileSubScreen('personal-info')}
            onOpenSettings={() => setProfileSubScreen('settings')}
            onItineraryClick={(it) => { setProfileSubScreen('main'); setCreatorDashboardItinerary(it); }}
            onPublishItinerary={() => { setCreatorProgramOrigin('profile'); setProfileSubScreen('creator-program'); }}
          />
        </Suspense>
      )}
      {activeTab === 'home' && !showOwnProfile && (
        <HomeScreen
          entranceHold={!navReady}
          onFirstStepClick={handleFirstStepClick}
          onRecommendedItineraryClick={openRecommendedItinerary}
          onSeeAllItineraries={(title, items) => setItineraryList({ title, items: items.map(toItineraryListItem) })}
          onSearchSubmit={(query) => handleSearchOpen(undefined, query)}
          onCategoryClick={(tagId) => handleSearchOpen({ tripTypes: [tagId] })}
          onNotificationsClick={() => setShowNotifications(true)}
          onFavoritesClick={() => setShowSavedItineraries(true)}
          onDestinationClick={(d) => setDestinationList({ country: d.country, continent: d.continent, image: d.image })}
          onTravelerClick={(traveler) => openFriendProfile({ ...traveler, location: traveler.city })}
          onSeeAllTravelers={() => setShowSimilarTravelers(true)}
          onCreatorClick={(creator) => openFriendProfile(creator)}
          onSeeAllCreators={() => setProfileSubScreen('top-creators')}
          onOpenTrip={(it, day) => handleUserItineraryClick(it, false, day)}
          onOpenListedItinerary={openListedItinerary}
          onSeeAllPurchases={() => setProfileSubScreen('purchases')}
          onMySalesListingClick={(id) => {
            const owned = myItinerariesForLimit.find((it) => it.id === id);
            if (owned) setCreatorDashboardItinerary(owned);
          }}
          onSeeAllMySales={() => { setActiveTab('store'); }}
          // TODO: fluxo de impulsionamento ainda não existe — conectar aqui (recebe o roteiro centralizado).
          onBoostListing={undefined}
        />
      )}
      {activeTab === 'store' && (
        <Suspense fallback={<ScreenFallback />}>
          <StoreScreen
            onUserItineraryClick={handleUserItineraryClick}
            onUserPublicItineraryClick={(it) => setCreatorDashboardItinerary(it)}
            onCreateItinerary={(type) => tryOpenItinerarySheet(type)}
            onOpenPanel={() => { setSalesFromStore(true); setProfileSubScreen('sales'); }}
          />
        </Suspense>
      )}
      {activeTab === 'trips' && (
        <Suspense fallback={<ScreenFallback />}>
          <TripsScreen
            onItineraryClick={handleItineraryClick}
            onPrivateItineraryClick={handleItineraryClick}
            onUserItineraryClick={handleUserItineraryClick}
            onCreateItinerary={(type) => tryOpenItinerarySheet(type)}
            onBecomeCreator={() => { setCreatorProgramOrigin('trips'); setActiveTab('home'); setProfileSubScreen('creator-program'); }}
            onUpgrade={() => { setSubscriptionOrigin('trips'); setActiveTab('home'); setProfileSubScreen('subscription'); }}
            itineraryUsedCount={ownCreatedCount}
            itineraryLimit={FREE_PLAN_ITINERARY_LIMIT}
            onDeleteSuccess={() => setShowDeleteSuccessToast(true)}
            onLeaveSuccess={() => setShowLeaveSuccessToast(true)}
          />
        </Suspense>
      )}
      {activeTab === 'ai' && null}

      <BottomNavigation
        activeTab={activeTab === 'home' && profileSubScreen !== 'main' ? 'profile' : activeTab}
        onTabChange={handleTabChange}
        showStore={showStoreTab}
        ready={navReady}
      />

      <CreateBottomSheet
        isOpen={showCreateSheet}
        onClose={() => setShowCreateSheet(false)}
        onOptionSelect={handleCreateOptionSelect}
      />

      {/* Sheets lazy: só montam (e baixam o chunk) quando abertos pela primeira vez. */}
      <Suspense fallback={null}>
        {showItinerarySheet && (
          <CreateItinerarySheet
            isOpen={showItinerarySheet}
            onClose={() => { setShowItinerarySheet(false); setCreateItineraryInitialType(undefined); }}
            onSubmit={handleItinerarySubmit}
            initialCreationType={createItineraryInitialType}
          />
        )}

        {showPlanLimitSheet && (
          <PlanLimitReachedSheet
            isOpen={showPlanLimitSheet}
            onClose={() => setShowPlanLimitSheet(false)}
            onUpgrade={() => {
              setShowPlanLimitSheet(false);
              setSubscriptionOrigin('trips');
              setActiveTab('home');
              setProfileSubScreen('subscription');
            }}
            currentCount={ownCreatedCount}
            limit={FREE_PLAN_ITINERARY_LIMIT}
          />
        )}

        {showGuideSheet && (
          <CreateGuideSheet
            isOpen={showGuideSheet}
            onClose={() => setShowGuideSheet(false)}
            onSubmit={handleGuideSubmit}
          />
        )}
      </Suspense>

      <SuccessToast
        isVisible={showSuccessToast}
        onClose={() => setShowSuccessToast(false)}
        position="bottom"
      />
      <SuccessToast
        isVisible={showDeleteSuccessToast}
        onClose={() => setShowDeleteSuccessToast(false)}
        title="Roteiro excluído!"
        description=""
        position="above-nav"
      />
      <SuccessToast
        isVisible={showLeaveSuccessToast}
        onClose={() => setShowLeaveSuccessToast(false)}
        title="Você saiu do roteiro!"
        description=""
      />

      <SuccessToast
        isVisible={showDuplicateSuccessToast}
        onClose={() => setShowDuplicateSuccessToast(false)}
        title="Roteiro duplicado!"
        position="above-nav"
      />
    </div>
  );
};

export default Index;

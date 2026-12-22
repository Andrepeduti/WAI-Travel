import { useNavigate, useParams } from 'react-router-dom';
import { ErrorScreen } from '@/components/errors/ErrorScreen';
import { LoadErrorScreen } from '@/components/errors/LoadErrorScreen';
import { CreatorItinerariesScreen } from '@/components/screens/CreatorItinerariesScreen';
import { useAuth } from '@/contexts/AuthContext';
import { useCreatorStore } from '@/hooks/useCreatorStore';
import { useOwnProfile, useVisitorProfile } from '@/hooks/useProfileData';
import { useGoHome } from '@/hooks/useGoHome';
import { useSafeBack } from '@/hooks/useSafeBack';
import type { UserItinerary } from '@/lib/itinerariesApi';

/** Roteiros à venda de um criador: `/u/:username/roteiros` ou `/me/roteiros`. */
const CreatorItinerariesPage = () => {
  const navigate = useNavigate();
  const goBack = useSafeBack();
  const goHome = useGoHome();
  const { username } = useParams<{ username?: string }>();
  const { user } = useAuth();

  const own = useOwnProfile();
  const visitor = useVisitorProfile({ username });
  const creator = username ? visitor.profile : own.profile;

  const { store, loading, failure } = useCreatorStore(creator?.userId ?? '', !!creator?.userId);
  const isOwner = !!creator?.userId && creator.userId === user?.id;

  const openItinerary = (itinerary: UserItinerary) =>
    navigate('/home', {
      state: isOwner
        ? { openCreatorDashboardItinerary: itinerary, fromStandaloneProfile: true }
        : { openUserPublicItinerary: itinerary, fromStandaloneProfile: true },
    });

  if (username && visitor.failure) return <LoadErrorScreen failure={visitor.failure} onClose={goBack} />;
  if (username && visitor.notFound) return <ErrorScreen variant="not-found" onAction={goHome} onClose={goBack} />;
  if (failure) return <LoadErrorScreen failure={failure} onClose={goBack} />;

  return (
    <CreatorItinerariesScreen
      creatorName={creator?.name ?? ''}
      itineraries={store.itineraries}
      ratingsById={store.ratingsById}
      loading={loading || !creator}
      onBack={goBack}
      onItineraryClick={openItinerary}
    />
  );
};

export default CreatorItinerariesPage;

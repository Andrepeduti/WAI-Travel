import { useNavigate, useParams } from 'react-router-dom';
import { CreatorItinerariesScreen } from '@/components/screens/CreatorItinerariesScreen';
import { useAuth } from '@/contexts/AuthContext';
import { useCreatorStore } from '@/hooks/useCreatorStore';
import { useOwnProfile, useVisitorProfile } from '@/hooks/useProfileData';
import { useSafeBack } from '@/hooks/useSafeBack';
import type { UserItinerary } from '@/lib/itinerariesApi';

/** Roteiros à venda de um criador: `/u/:username/roteiros` ou `/me/roteiros`. */
const CreatorItinerariesPage = () => {
  const navigate = useNavigate();
  const goBack = useSafeBack();
  const { username } = useParams<{ username?: string }>();
  const { user } = useAuth();

  const own = useOwnProfile();
  const visitor = useVisitorProfile({ username });
  const creator = username ? visitor.profile : own.profile;

  const { store, loading } = useCreatorStore(creator?.userId ?? '', !!creator?.userId);
  const isOwner = !!creator?.userId && creator.userId === user?.id;

  const openItinerary = (itinerary: UserItinerary) =>
    navigate('/home', {
      state: isOwner
        ? { openCreatorDashboardItinerary: itinerary, fromStandaloneProfile: true }
        : { openUserPublicItinerary: itinerary, fromStandaloneProfile: true },
    });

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

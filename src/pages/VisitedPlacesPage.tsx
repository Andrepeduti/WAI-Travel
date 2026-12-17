import { useLocation, useParams } from 'react-router-dom';
import { VisitedPlacesScreen } from '@/components/screens/VisitedPlacesScreen';
import { useAuth } from '@/contexts/AuthContext';
import { useOwnProfile, useVisitorProfile } from '@/hooks/useProfileData';
import { useSafeBack } from '@/hooks/useSafeBack';
import { useVisitedPlaces } from '@/hooks/useVisitedPlaces';

/** Lugares visitados: `/me/lugares` (dono) ou `/u/:username/lugares` (visitante). */
const VisitedPlacesPage = () => {
  const goBack = useSafeBack();
  const location = useLocation();
  const { username } = useParams<{ username?: string }>();
  const { user } = useAuth();

  const own = useOwnProfile();
  const visitor = useVisitorProfile({ username });
  const profile = username ? visitor.profile : own.profile;

  const userId = profile?.userId ?? '';
  const { places, stats, loading } = useVisitedPlaces(userId);

  return (
    <VisitedPlacesScreen
      places={places}
      stats={stats}
      loading={loading || !profile}
      isOwner={!!userId && userId === user?.id}
      firstName={profile?.name.split(' ')[0] ?? ''}
      startWithAdd={!!(location.state as { openAdd?: boolean } | null)?.openAdd}
      onBack={goBack}
    />
  );
};

export default VisitedPlacesPage;

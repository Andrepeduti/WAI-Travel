import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { VisitorProfileView } from '@/components/profile/VisitorProfileView';
import type { ProfileSeed } from '@/hooks/useProfileData';
import { useSafeBack } from '@/hooks/useSafeBack';

/** Perfil de outra pessoa em rota própria (`/u/:username` e `/profile`). */
const FriendProfilePage = () => {
  const navigate = useNavigate();
  const goBack = useSafeBack();
  const location = useLocation();
  const params = useParams<{ username?: string }>();

  // Dados mínimos vindos do router state: aparecem enquanto o perfil real carrega.
  const seed = (location.state as { friend?: ProfileSeed } | null)?.friend;
  const username = params.username?.trim() || seed?.username?.replace(/^@/, '');

  return (
    <div className="min-h-screen bg-background w-full">
      <div className="w-full bg-background min-h-screen overflow-x-clip">
        <VisitorProfileView
          userId={params.username ? undefined : seed?.userId}
          username={username}
          seed={seed}
          onBack={goBack}
          onItineraryClick={(itinerary) =>
            navigate('/home', { state: { openUserPublicItinerary: itinerary, fromStandaloneProfile: true } })
          }
        />
      </div>
    </div>
  );
};

export default FriendProfilePage;

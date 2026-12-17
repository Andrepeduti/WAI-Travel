import { useNavigate } from 'react-router-dom';
import { ProfileScreen } from '@/components/screens/ProfileScreen';
import { useOwnProfile } from '@/hooks/useProfileData';
import type { UserItinerary } from '@/lib/itinerariesApi';

interface OwnProfileViewProps {
  onEditProfile: () => void;
  onOpenSettings: () => void;
  onItineraryClick: (itinerary: UserItinerary) => void;
  onPublishItinerary: () => void;
}

/** Meu perfil (variante dono): raiz da aba "Perfil", sem botão de voltar. */
export function OwnProfileView({
  onEditProfile,
  onOpenSettings,
  onItineraryClick,
  onPublishItinerary,
}: OwnProfileViewProps) {
  const navigate = useNavigate();
  const { profile, loading } = useOwnProfile();

  return (
    <ProfileScreen
      profile={profile}
      variant="owner"
      loading={loading}
      onEditProfile={onEditProfile}
      onOpenSettings={onOpenSettings}
      onOpenFollowList={(tab) =>
        navigate(tab === 'followers' ? '/me/seguidores' : '/me/seguindo', {
          state: { friend: { userId: profile.userId, username: profile.username, name: profile.name, followers: profile.followers, following: profile.following } },
        })
      }
      onItineraryClick={onItineraryClick}
      onSeeAllItineraries={() => navigate('/me/roteiros')}
      onPublishItinerary={onPublishItinerary}
    />
  );
}

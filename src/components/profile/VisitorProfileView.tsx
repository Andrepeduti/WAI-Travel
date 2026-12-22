import { Navigate, useNavigate } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { ErrorScreen } from '@/components/errors/ErrorScreen';
import { LoadErrorScreen } from '@/components/errors/LoadErrorScreen';
import { ProfileScreen } from '@/components/screens/ProfileScreen';
import { useAuth } from '@/contexts/AuthContext';
import { useGoHome } from '@/hooks/useGoHome';
import { useVisitorProfile, type ProfileSeed } from '@/hooks/useProfileData';
import type { UserItinerary } from '@/lib/itinerariesApi';

interface VisitorProfileViewProps {
  userId?: string;
  username?: string;
  /** Dados já conhecidos (nome, foto…) exibidos enquanto o perfil completo carrega. */
  seed?: ProfileSeed;
  onBack: () => void;
  onItineraryClick: (itinerary: UserItinerary) => void;
}

/** Perfil de outra pessoa (variante visitante): carrega os dados e liga a tela às rotas do app. */
export function VisitorProfileView({ userId, username, seed, onBack, onItineraryClick }: VisitorProfileViewProps) {
  const navigate = useNavigate();
  const { user: authUser } = useAuth();
  const goHome = useGoHome();
  const { profile, loading, notFound, failure } = useVisitorProfile({ userId, username }, seed);

  // Abrir o próprio perfil por link/busca leva à tela de "meu perfil".
  if (profile?.userId && profile.userId === authUser?.id) {
    return <Navigate to="/home" state={{ openOwnProfile: true }} replace />;
  }

  if (failure) return <LoadErrorScreen failure={failure} onClose={onBack} />;
  if (notFound) return <ErrorScreen variant="not-found" onAction={goHome} onClose={onBack} />;
  if (!profile) {
    return (
      <div className="flex min-h-[100dvh] items-center justify-center bg-background" role="status" aria-label="Carregando perfil">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground opacity-50" />
      </div>
    );
  }

  const openFollowList = (tab: 'followers' | 'following') => {
    if (!profile.username) return;
    navigate(`/u/${profile.username}/${tab === 'followers' ? 'seguidores' : 'seguindo'}`, {
      state: { friend: { userId: profile.userId, username: profile.username, name: profile.name, followers: profile.followers, following: profile.following } },
    });
  };

  return (
    <ProfileScreen
      profile={profile}
      variant="visitor"
      loading={loading && !seed}
      onBack={onBack}
      onOpenFollowList={openFollowList}
      onItineraryClick={onItineraryClick}
      onSeeAllItineraries={profile.username ? () => navigate(`/u/${profile.username}/roteiros`) : undefined}
    />
  );
}

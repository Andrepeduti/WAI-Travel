import { Navigate, useNavigate } from 'react-router-dom';
import { ProfileScreen } from '@/components/screens/ProfileScreen';
import { useAuth } from '@/contexts/AuthContext';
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
  const { profile, loading, notFound } = useVisitorProfile({ userId, username }, seed);

  // Abrir o próprio perfil por link/busca leva à tela de "meu perfil".
  if (profile?.userId && profile.userId === authUser?.id) {
    return <Navigate to="/home" state={{ openOwnProfile: true }} replace />;
  }

  if (notFound || !profile) {
    return (
      <div className="flex min-h-[100dvh] flex-col items-center justify-center gap-3 bg-background px-6 text-center">
        <span className="text-base font-semibold text-foreground">Perfil não encontrado</span>
        <span className="text-sm text-muted-foreground">Esse usuário pode ter saído do app.</span>
        <button onClick={onBack} className="mt-2 text-sm font-medium text-primary">Voltar</button>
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

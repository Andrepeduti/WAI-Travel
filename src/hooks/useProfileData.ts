import { useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/contexts/AuthContext';
import { useCurrentUser } from '@/hooks/use-current-user';
import { useIsSeller } from '@/hooks/useUserGoals';
import { useLoadFailure } from '@/hooks/useLoadFailure';
import { getProfileByUserId, getProfileByUsername } from '@/lib/profilesApi';
import { supabase } from '@/integrations/supabase/client';
import { PROFILE_BADGE_QUERY_KEY, PROFILE_QUERY_KEY } from '@/lib/queryKeys';
import type { ProfileData } from '@/types/profile';

/** Dados mínimos para exibir o perfil enquanto o completo carrega. */
export type ProfileSeed = Partial<Pick<ProfileData, 'userId' | 'name' | 'username' | 'location' | 'avatar' | 'bio'>>;

const seedToProfile = (seed: ProfileSeed): ProfileData => ({
  userId: seed.userId ?? '',
  name: seed.name || 'Viajante',
  username: (seed.username ?? '').replace(/^@/, ''),
  location: seed.location ?? '',
  avatar: seed.avatar ?? '',
  bio: seed.bio ?? '',
  instagram: '',
  tiktok: '',
  youtube: '',
  website: '',
  followers: 0,
  following: 0,
  interests: [],
  isCreator: false,
  hasBadge: false,
});

/** Meu perfil: sincronizado em tempo real com `profiles`. */
export function useOwnProfile(): { profile: ProfileData; loading: boolean } {
  const { user: authUser } = useAuth();
  const { user, refresh, loading } = useCurrentUser();
  const isCreator = useIsSeller();
  const userId = authUser?.id ?? null;
  const { data: hasBadge } = useQuery({
    queryKey: [PROFILE_BADGE_QUERY_KEY, userId],
    enabled: !!userId,
    staleTime: 5 * 60 * 1000,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('has_profile_badge', { p_user_id: userId! });
      if (error) throw error;
      return data === true;
    },
  });

  // Ao voltar de outra tela (ex.: editar perfil) o card mostra os dados mais recentes.
  useEffect(() => { refresh(); }, [refresh]);

  return {
    loading,
    profile: {
      userId: authUser?.id ?? '',
      name: user.name || 'Adicione seu nome',
      username: user.username,
      location: user.location,
      avatar: user.avatar,
      bio: user.bio,
      instagram: user.instagram,
      tiktok: user.tiktok,
      youtube: user.youtube,
      website: user.website,
      followers: user.followers,
      following: user.following,
      interests: user.interests,
      isCreator,
      hasBadge: hasBadge === true,
    },
  };
}

interface VisitorProfileRef {
  userId?: string;
  username?: string;
}

/** Perfil de outra pessoa, por `userId` ou `username`. O `seed` aparece enquanto carrega. */
export function useVisitorProfile(ref: VisitorProfileRef, seed?: ProfileSeed) {
  const key = ref.userId || ref.username || '';

  const query = useQuery({
    queryKey: [PROFILE_QUERY_KEY, key],
    enabled: !!key,
    staleTime: 30 * 1000,
    queryFn: () => (ref.userId ? getProfileByUserId(ref.userId) : getProfileByUsername(ref.username!)),
  });
  const { data, isLoading } = query;
  const loadFailure = useLoadFailure(query);

  const profile = data ?? (seed ? seedToProfile(seed) : null);
  // Com o `seed` já dá para mostrar algo: a falha só vale quando não há perfil nenhum.
  const failure = profile ? null : loadFailure;
  return { profile, loading: !!key && isLoading, failure, notFound: !isLoading && !profile && !failure };
}

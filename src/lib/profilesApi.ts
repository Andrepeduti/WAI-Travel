import { supabase } from '@/integrations/supabase/client';
import { toRequestError } from '@/lib/loadError';
import type { ProfileData } from '@/types/profile';

const PROFILE_COLUMNS =
  'user_id, name, username, location, avatar_url, bio, website, instagram, tiktok, youtube, followers_count, following_count, interests';

type ProfileRow = {
  user_id: string;
  name: string | null;
  username: string | null;
  location: string | null;
  avatar_url: string | null;
  bio: string | null;
  website: string | null;
  instagram: string | null;
  tiktok: string | null;
  youtube: string | null;
  followers_count: number | null;
  following_count: number | null;
  interests: string[] | null;
};

async function rowToProfileData(row: ProfileRow): Promise<ProfileData> {
  // `goals` e o selo são privados: as flags vêm de funções que expõem só o booleano.
  const [{ data: isCreator }, { data: hasBadge }] = await Promise.all([
    supabase.rpc('is_profile_creator', { p_user_id: row.user_id }),
    supabase.rpc('has_profile_badge', { p_user_id: row.user_id }),
  ]);
  const username = (row.username || '').replace(/^@/, '');
  return {
    userId: row.user_id,
    name: row.name || username || 'Viajante',
    username,
    location: row.location || '',
    avatar: row.avatar_url || '',
    bio: row.bio || '',
    instagram: row.instagram || '',
    tiktok: row.tiktok || '',
    youtube: row.youtube || '',
    website: row.website || '',
    followers: row.followers_count ?? 0,
    following: row.following_count ?? 0,
    interests: row.interests ?? [],
    isCreator: isCreator === true,
    hasBadge: hasBadge === true,
  };
}

export async function getProfileByUsername(username: string): Promise<ProfileData | null> {
  const clean = username.replace(/^@/, '').toLowerCase();
  if (!clean) return null;
  const { data, error, status } = await supabase
    .from('profiles_public')
    .select(PROFILE_COLUMNS)
    .ilike('username', clean)
    .maybeSingle();
  if (error) {
    console.error('[profilesApi] getProfileByUsername error', error);
    throw toRequestError(error, status);
  }
  return data ? rowToProfileData(data as ProfileRow) : null;
}

export async function getProfileByUserId(userId: string): Promise<ProfileData | null> {
  if (!userId) return null;
  const { data, error, status } = await supabase
    .from('profiles_public')
    .select(PROFILE_COLUMNS)
    .eq('user_id', userId)
    .maybeSingle();
  if (error) {
    console.error('[profilesApi] getProfileByUserId error', error);
    throw toRequestError(error, status);
  }
  return data ? rowToProfileData(data as ProfileRow) : null;
}

/** Resolve o perfil do dono do roteiro — útil para "abrir perfil do criador". */
export async function getProfileOfItineraryOwner(itineraryId: string): Promise<ProfileData | null> {
  const { data: itin } = await supabase
    .from('itineraries')
    .select('user_id')
    .eq('id', itineraryId)
    .maybeSingle();
  if (!itin?.user_id) return null;
  return getProfileByUserId(itin.user_id);
}

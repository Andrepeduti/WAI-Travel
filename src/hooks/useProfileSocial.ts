import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import {
  blockProfile,
  followProfile,
  getProfileSocialState,
  reportProfile,
  unblockProfile,
  unfollowProfile,
} from '@/lib/socialInteractions';

/**
 * Relação do usuário logado com o perfil visitado: seguir/deixar de seguir,
 * bloquear/desbloquear e denunciar. Só carrega quando `enabled` (perfil de outra pessoa).
 */
export function useProfileSocial(profileUserId: string, enabled: boolean) {
  const [isFollowing, setIsFollowing] = useState(false);
  const [isBlocked, setIsBlocked] = useState(false);
  const [busy, setBusy] = useState(false);
  /** Perfil cujo estado (seguindo/bloqueado) já foi carregado. */
  const [loadedFor, setLoadedFor] = useState('');
  /** Ajuste local do contador de seguidores após seguir/deixar de seguir. */
  const [followersDelta, setFollowersDelta] = useState(0);

  useEffect(() => {
    if (!enabled || !profileUserId) return;
    let cancelled = false;
    getProfileSocialState(profileUserId)
      .then((state) => {
        if (cancelled) return;
        setIsFollowing(state.isFollowing);
        setIsBlocked(state.isBlocked);
      })
      .catch((error) => console.error('[useProfileSocial] state failed', error))
      .finally(() => { if (!cancelled) setLoadedFor(profileUserId); });
    return () => { cancelled = true; };
  }, [enabled, profileUserId]);

  const run = useCallback(async (action: () => Promise<void>, errorMessage: string) => {
    setBusy(true);
    try {
      await action();
      return true;
    } catch (error) {
      console.error('[useProfileSocial]', error);
      toast.error(errorMessage);
      return false;
    } finally {
      setBusy(false);
    }
  }, []);

  const follow = useCallback(async () => {
    const ok = await run(() => followProfile(profileUserId), 'Não foi possível seguir agora.');
    if (ok) {
      setIsFollowing(true);
      setFollowersDelta((d) => d + 1);
    }
  }, [profileUserId, run]);

  const unfollow = useCallback(async () => {
    const ok = await run(() => unfollowProfile(profileUserId), 'Não foi possível deixar de seguir agora.');
    if (ok) {
      setIsFollowing(false);
      setFollowersDelta((d) => d - 1);
    }
  }, [profileUserId, run]);

  const block = useCallback(async () => {
    const ok = await run(() => blockProfile(profileUserId), 'Não foi possível bloquear agora.');
    if (ok) {
      // Bloquear desfaz o vínculo de seguir nos dois sentidos.
      if (isFollowing) setFollowersDelta((d) => d - 1);
      setIsFollowing(false);
      setIsBlocked(true);
    }
    return ok;
  }, [isFollowing, profileUserId, run]);

  const unblock = useCallback(async () => {
    const ok = await run(() => unblockProfile(profileUserId), 'Não foi possível desbloquear agora.');
    if (ok) setIsBlocked(false);
    return ok;
  }, [profileUserId, run]);

  const report = useCallback(
    (reason: string, details: string) => reportProfile(profileUserId, reason, details),
    [profileUserId],
  );

  /** `true` até saber se já sigo / bloqueei: evita o botão mudar de "Seguir" para "Seguindo" depois. */
  const loading = enabled && !!profileUserId && loadedFor !== profileUserId;

  return { isFollowing, isBlocked, loading, busy, followersDelta, follow, unfollow, block, unblock, report };
}

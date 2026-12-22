import { useCallback, useEffect, useRef, useState } from 'react';
import { useParams, useLocation } from 'react-router-dom';
import { FollowListRowsSkeleton, FollowListScreen } from '@/components/screens/FollowListScreen';
import { Skeleton } from '@/components/ui/skeleton';
import { BackButton } from '@/components/ui/BackButton';
import { ErrorScreen } from '@/components/errors/ErrorScreen';
import { LoadErrorScreen } from '@/components/errors/LoadErrorScreen';
import { getProfileByUsername, getProfileByUserId } from '@/lib/profilesApi';
import { useAuth } from '@/contexts/AuthContext';
import { useGoHome } from '@/hooks/useGoHome';
import { useLoadFailure } from '@/hooks/useLoadFailure';
import { useSafeBack } from '@/hooks/useSafeBack';
import { formatHandle } from '@/types/profile';

interface FollowListPageProps {
  initialTab: 'followers' | 'following';
}

const FollowListPage = ({ initialTab }: FollowListPageProps) => {
  const goBack = useSafeBack();
  const goHome = useGoHome();
  const location = useLocation();
  const { user, loading: authLoading } = useAuth();
  const params = useParams<{ username?: string }>();
  const passed = (location.state as { friend?: { userId?: string; username?: string; name?: string; followers?: string | number; following?: number } } | null)?.friend;

  const [resolved, setResolved] = useState<{ userId: string; label: string } | null>(() => {
    if (!passed?.userId) return null;
    return { userId: passed.userId, label: passed.name || formatHandle(passed.username ?? '') || 'Perfil' };
  });
  const [loading, setLoading] = useState(!resolved);
  const [notFound, setNotFound] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const requestRef = useRef(0); // só a última busca pedida vale

  const load = useCallback(async () => {
    const request = ++requestRef.current;
    const handle = params.username?.replace(/^@/, '');
    try {
      // Sem username na rota (/me/...): meu próprio perfil.
      const p = handle ? await getProfileByUsername(handle) : user?.id ? await getProfileByUserId(user.id) : null;
      if (request !== requestRef.current) return;
      setError(null);
      setNotFound(!p?.userId);
      if (p?.userId) setResolved({ userId: p.userId, label: p.name });
    } catch (e) {
      if (request !== requestRef.current) return;
      setError(e);
    }
    setLoading(false);
  }, [params.username, user?.id]);

  useEffect(() => {
    if (authLoading) return;
    void load();
    return () => { requestRef.current += 1; };
  }, [load, authLoading]);

  const failure = useLoadFailure({
    data: resolved || notFound || undefined,
    isError: !!error,
    error,
    refetch: load,
  });

  if (failure) return <LoadErrorScreen failure={failure} onClose={goBack} />;

  if (loading && !resolved) {
    return (
      <div className="flex min-h-[100dvh] w-full flex-col bg-[#F3F3F3]">
        <div className="flex items-center gap-3 px-4 pb-3" style={{ paddingTop: 'calc(max(16px, env(safe-area-inset-top)) + 12px)' }}>
          <BackButton onClick={goBack} />
          <Skeleton className="h-6 w-40" />
        </div>
        <div className="px-4">
          <Skeleton className="h-12 w-full rounded-full" />
          <Skeleton className="mt-3 h-12 w-full rounded-2xl" />
        </div>
        <FollowListRowsSkeleton />
      </div>
    );
  }

  // Com os dados vindos da tela anterior dá para seguir mesmo sem achar o perfil de novo.
  if (!resolved) {
    return (
      <ErrorScreen variant="not-found" onAction={goHome} onClose={goBack} />
    );
  }

  return (
    <FollowListScreen
      profileUserId={resolved.userId}
      profileLabel={resolved.label}
      initialTab={initialTab}
      initialFollowersCount={passed?.followers}
      initialFollowingCount={passed?.following}
      onBack={goBack}
    />
  );
};

export default FollowListPage;

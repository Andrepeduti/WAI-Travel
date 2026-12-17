import { useEffect, useState } from 'react';
import { useNavigate, useParams, useLocation } from 'react-router-dom';
import { FollowListRowsSkeleton, FollowListScreen } from '@/components/screens/FollowListScreen';
import { Skeleton } from '@/components/ui/skeleton';
import { BackButton } from '@/components/ui/BackButton';
import { getProfileByUsername, getProfileByUserId } from '@/lib/profilesApi';
import { useAuth } from '@/contexts/AuthContext';
import { useSafeBack } from '@/hooks/useSafeBack';
import { formatHandle } from '@/types/profile';

interface FollowListPageProps {
  initialTab: 'followers' | 'following';
}

const FollowListPage = ({ initialTab }: FollowListPageProps) => {
  const navigate = useNavigate();
  const goBack = useSafeBack();
  const location = useLocation();
  const { user } = useAuth();
  const params = useParams<{ username?: string }>();
  const passed = (location.state as { friend?: { userId?: string; username?: string; name?: string; followers?: string | number; following?: number } } | null)?.friend;

  const [resolved, setResolved] = useState<{ userId: string; label: string } | null>(() => {
    if (!passed?.userId) return null;
    return { userId: passed.userId, label: passed.name || formatHandle(passed.username ?? '') || 'Perfil' };
  });
  const [loading, setLoading] = useState(!resolved);
  const [notFound, setNotFound] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      // Caso "meu próprio perfil" via rota /me/...
      if (!params.username && user?.id) {
        const p = await getProfileByUserId(user.id);
        if (cancelled) return;
        if (p) setResolved({ userId: p.userId, label: p.name });
        else setNotFound(true);
        setLoading(false);
        return;
      }
      const handle = params.username?.replace(/^@/, '');
      if (!handle) { setNotFound(true); setLoading(false); return; }
      const p = await getProfileByUsername(handle);
      if (cancelled) return;
      if (p?.userId) setResolved({ userId: p.userId, label: p.name });
      else if (!resolved) setNotFound(true);
      setLoading(false);
    })();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.username, user?.id]);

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

  if (notFound || !resolved) {
    return (
      <div className="min-h-screen bg-muted flex items-center justify-center">
        <div className="w-full bg-background min-h-screen flex flex-col items-center justify-center gap-3 px-6 text-center">
          <span className="text-base font-semibold text-foreground">Perfil não encontrado</span>
          <button onClick={() => navigate('/home')} className="mt-2 text-sm font-medium text-primary">Voltar para o início</button>
        </div>
      </div>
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

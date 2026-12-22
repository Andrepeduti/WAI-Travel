import { useCallback, useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { ErrorScreen } from '@/components/errors/ErrorScreen';
import { LoadErrorScreen } from '@/components/errors/LoadErrorScreen';
import { useGoHome } from '@/hooks/useGoHome';
import { useLoadFailure } from '@/hooks/useLoadFailure';
import { acceptInviteByToken, InviteUnavailableError } from '@/lib/itineraryMembersApi';
import { toast } from 'sonner';

export default function InvitePage() {
  const { token } = useParams<{ token: string }>();
  const navigate = useNavigate();
  const { session, loading } = useAuth();
  const goHome = useGoHome();
  const userId = session?.user?.id;
  const [error, setError] = useState<unknown>(null);

  const accept = useCallback(async () => {
    if (!token || !userId) return;
    try {
      const itineraryId = await acceptInviteByToken(token, userId);
      toast.success('Convite aceito!');
      navigate(`/home`, { state: { openCollaboratorItineraryId: itineraryId } });
    } catch (e) {
      console.error('[InvitePage] aceitar convite falhou', e);
      setError(e);
    }
  }, [token, userId, navigate]);

  // Convite inexistente ou já usado: tentar de novo não adianta.
  const unavailable = error instanceof InviteUnavailableError;
  const failure = useLoadFailure({ data: undefined, isError: !!error && !unavailable, error, refetch: accept });

  useEffect(() => {
    if (loading) return;
    if (!userId) {
      // Redireciona para login mantendo o token
      navigate(`/login?redirect=/convite/${token}`);
      return;
    }
    void accept();
  }, [token, userId, loading, navigate, accept]);

  if (unavailable) return <ErrorScreen variant="not-found" onAction={goHome} onClose={goHome} />;
  if (failure) return <LoadErrorScreen failure={failure} onClose={goHome} />;

  return (
    <div className="min-h-[100dvh] flex items-center justify-center px-6 bg-background">
      <div className="text-center">
        <div className="w-12 h-12 rounded-full border-2 border-[#9DCC36] border-t-transparent animate-spin mx-auto mb-4" />
        <p className="text-[15px] font-medium text-foreground">Processando convite…</p>
      </div>
    </div>
  );
}

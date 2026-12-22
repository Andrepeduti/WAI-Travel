import { useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ErrorScreen } from '@/components/errors/ErrorScreen';
import { useAuth } from '@/contexts/AuthContext';
import { useGoHome } from '@/hooks/useGoHome';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** O link traz o uuid do roteiro no banco; links antigos traziam o número do catálogo estático. */
function parseItineraryId(raw: string | undefined): string | number | null {
  if (raw && UUID_RE.test(raw)) return raw;
  const id = Number(raw);
  return Number.isFinite(id) && id > 0 ? id : null;
}

/**
 * Deep link `/r/:datasetId` para compartilhamento de roteiros do marketplace.
 *
 * - Usuário logado: redireciona para `/home` com `state.openMarketplaceItineraryId`,
 *   que `Index` consome para abrir a tela de marketplace do roteiro.
 * - Usuário não logado: redireciona para `/login?redirect=/r/:datasetId`,
 *   preservando o destino original para retomar o fluxo após autenticação.
 */
const SharedItineraryPage = () => {
  const { datasetId } = useParams<{ datasetId: string }>();
  const { session, loading } = useAuth();
  const navigate = useNavigate();
  const goHome = useGoHome();
  const id = parseItineraryId(datasetId);

  useEffect(() => {
    if (loading || id === null) return;
    if (!session) {
      const target = `/r/${id}`;
      navigate(`/login?redirect=${encodeURIComponent(target)}`, { replace: true });
      return;
    }
    navigate('/home', { replace: true, state: { openMarketplaceItineraryId: id } });
  }, [id, session, loading, navigate]);

  if (id === null) return <ErrorScreen variant="itinerary-unavailable" onAction={goHome} onClose={goHome} />;

  return (
    <div className="w-full min-h-[100dvh] bg-bg flex items-center justify-center">
      <div className="text-secondary/60 text-sm">Abrindo roteiro…</div>
    </div>
  );
};

export default SharedItineraryPage;

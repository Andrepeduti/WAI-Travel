import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Loader2 } from 'lucide-react';
import { CreditCard } from '@phosphor-icons/react/dist/csr/CreditCard';
import { BackButton } from '@/components/ui/BackButton';
import { LoadErrorScreen } from '@/components/errors/LoadErrorScreen';
import { useLoadFailure } from '@/hooks/useLoadFailure';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { Skeleton } from '@/components/ui/skeleton';
import { BrandBadge } from '@/components/payment/BrandBadge';
import { deleteSavedCard, fetchSavedCards, formatBrand, type SavedCard } from '@/lib/payment';

interface SavedCardsScreenProps {
  onBack: () => void;
}

const QUERY_KEY = ['saved-cards'];

/** Cartões salvos para pagar no app. Remover um cartão só é possível aqui (não no checkout). */
export function SavedCardsScreen({ onBack }: SavedCardsScreenProps) {
  const queryClient = useQueryClient();
  const cardsQuery = useQuery({ queryKey: QUERY_KEY, queryFn: fetchSavedCards, staleTime: 0 });
  const { data: cards, isLoading } = cardsQuery;
  const loadFailure = useLoadFailure(cardsQuery);
  const [removingCard, setRemovingCard] = useState<SavedCard | null>(null);

  const removeMutation = useMutation({
    mutationFn: (id: string) => deleteSavedCard(id),
    onSuccess: (_, id) => {
      queryClient.setQueryData<SavedCard[]>(QUERY_KEY, (old) => (old ?? []).filter((c) => c.id !== id));
      setRemovingCard(null);
      toast.success('Cartão removido');
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : 'Não foi possível remover o cartão.'),
  });

  if (loadFailure) return <LoadErrorScreen failure={loadFailure} onClose={onBack} />;

  const renderList = () => {
    if (isLoading) {
      return (
        <div className="flex flex-col gap-4">
          <Skeleton className="h-[66px] w-full rounded-xl" />
          <Skeleton className="h-[66px] w-full rounded-xl" />
        </div>
      );
    }
    if (!cards || cards.length === 0) {
      return (
        <div className="flex flex-col items-center text-center gap-2 pt-24">
          <span className="w-14 h-14 rounded-full flex items-center justify-center mb-2 bg-[#F3F3F3]">
            <CreditCard size={24} color="#141530" aria-hidden="true" />
          </span>
          <p style={{ fontSize: 18, fontWeight: 600, color: '#171F2C' }}>Nenhum cartão salvo</p>
          <p className="max-w-[293px]" style={{ fontSize: 14, fontWeight: 500, color: '#7F7F7F', lineHeight: 1.45 }}>
            Ao pagar com cartão, marque a opção de salvar para usar nas próximas compras.
          </p>
        </div>
      );
    }
    return (
      <>
        <p style={{ fontSize: 14, fontWeight: 500, color: '#7F7F7F', lineHeight: '20px' }}>
          Esses são seus cartões salvos para pagar no app.
        </p>
        {cards.map((c) => (
          <div key={c.id} className="rounded-xl border border-[#E7E7EE] bg-white p-3 flex items-center gap-[10px]">
            <BrandBadge brand={c.brand} />
            <span className="flex-1 min-w-0 flex flex-col gap-0.5">
              <span style={{ fontSize: 14, fontWeight: 600, color: '#1A1C40' }}>•••• {c.lastFour}</span>
              <span className="truncate" style={{ fontSize: 12, fontWeight: 500, color: '#646464' }}>{formatBrand(c.brand)}</span>
            </span>
            <button
              type="button"
              onClick={() => setRemovingCard(c)}
              className="min-h-[41px] flex-shrink-0 active:opacity-70"
              style={{ fontSize: 14, fontWeight: 700, color: '#D00004' }}
            >
              Remover
            </button>
          </div>
        ))}
      </>
    );
  };

  return (
    <div className="min-h-[100dvh] bg-white pb-6">
      <div className="sticky top-0 z-20 bg-white">
        <div className="flex items-center gap-4 px-4 pb-6" style={{ paddingTop: 'calc(max(16px, env(safe-area-inset-top)) + 12px)' }}>
          <BackButton onClick={onBack} />
          <h1 style={{ fontSize: 20, fontWeight: 700, color: '#171F2C' }}>Cartões salvos</h1>
        </div>
      </div>

      <div className="px-4 flex flex-col gap-4">{renderList()}</div>

      <BottomSheet
        open={removingCard !== null}
        onClose={() => { if (!removeMutation.isPending) setRemovingCard(null); }}
        title="Remover cartão?"
        footer={
          <div className="flex flex-col gap-2">
            <button
              type="button"
              onClick={() => removingCard && removeMutation.mutate(removingCard.id)}
              disabled={removeMutation.isPending}
              className="h-12 w-full rounded-2xl flex items-center justify-center disabled:opacity-80"
              style={{ background: '#D00004', color: '#fff', fontSize: 16, fontWeight: 700 }}
            >
              {removeMutation.isPending ? <Loader2 className="h-5 w-5 animate-spin" /> : 'Remover'}
            </button>
            <button
              type="button"
              onClick={() => setRemovingCard(null)}
              disabled={removeMutation.isPending}
              className="h-12 w-full rounded-2xl"
              style={{ color: '#141530', fontSize: 16, fontWeight: 700 }}
            >
              Cancelar
            </button>
          </div>
        }
      >
        {removingCard && (
          <p className="pb-2" style={{ fontSize: 14, fontWeight: 500, color: '#646464' }}>
            O cartão {formatBrand(removingCard.brand)} •••• {removingCard.lastFour} deixará de aparecer no pagamento. Para usá-lo de novo, será preciso cadastrá-lo outra vez.
          </p>
        )}
      </BottomSheet>
    </div>
  );
}

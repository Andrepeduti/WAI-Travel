import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Icon } from '@/components/ui/Icon';
import { submitItineraryReview } from '@/lib/marketplaceApi';
import { emitPurchasesChanged, type PurchasedItineraryView } from '@/lib/purchasesApi';

interface ItineraryReviewSheetProps {
  item: PurchasedItineraryView;
  /** Nota em edição (controlada: a tela de origem pode espelhar as estrelas). */
  rating: number;
  onRatingChange: (rating: number) => void;
  onClose: () => void;
}

/**
 * Sheet "Como foi sua experiência?" de um roteiro comprado. Usado no Histórico de compras e
 * no módulo "Avalie sua compra" da Home. Ao enviar, a nota entra no cache de `user-purchases`
 * (o card já aparece avaliado) e a Home/roteiro são atualizados.
 */
export function ItineraryReviewSheet({ item, rating, onRatingChange, onClose }: ItineraryReviewSheetProps) {
  const queryClient = useQueryClient();
  const [comment, setComment] = useState(item.review || '');

  const reviewMutation = useMutation({
    mutationFn: () => submitItineraryReview(item.itineraryId, rating, comment.trim()),
    onSuccess: async (success) => {
      if (!success) {
        toast.error('Erro ao enviar avaliação.');
        return;
      }
      toast.success('Obrigada por avaliar este roteiro.');
      // Grava a nota no cache ANTES de fechar o sheet: o card já aparece avaliado, sem esperar refetch.
      await queryClient.cancelQueries({ queryKey: ['user-purchases'] });
      queryClient.setQueryData<PurchasedItineraryView[]>(['user-purchases'], (old) =>
        (old ?? []).map((p) =>
          p.itineraryId === item.itineraryId ? { ...p, rating, review: comment.trim(), reviewDate: new Date().toISOString() } : p,
        ),
      );
      queryClient.invalidateQueries({ queryKey: ['user-purchases'] });
      // A avaliação aparece na seção "Avaliações" do roteiro e entra na média.
      queryClient.invalidateQueries({ queryKey: ['itinerary-reviews', item.itineraryId] });
      queryClient.invalidateQueries({ queryKey: ['marketplace-itinerary'] });
      emitPurchasesChanged();
      onClose();
    },
    onError: () => toast.error('Erro ao enviar avaliação.'),
  });

  // Nota 3 ou menor: o comentário é obrigatório (ajuda o criador a melhorar o roteiro).
  const commentRequired = rating > 0 && rating <= 3;
  const canSubmit = rating > 0 && (!commentRequired || comment.trim().length > 0);
  const disabled = !canSubmit || reviewMutation.isPending;

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center">
      <div className="absolute inset-0 bg-black/40" onClick={onClose} />
      <div className="relative w-full bg-white rounded-t-3xl animate-in slide-in-from-bottom">
        <div className="px-5 pt-5 pb-5">
          <div className="flex justify-end">
            <button onClick={onClose} className="p-1 -m-1" aria-label="Fechar">
              <Icon name="close" size={22} style={{ color: '#141530' }} />
            </button>
          </div>

          <h3 className="mt-2" style={{ fontSize: 24, fontWeight: 700, color: '#141530' }}>
            Como foi sua experiência?
          </h3>
          <p className="mt-2" style={{ fontSize: 14, color: '#646464' }}>
            Sua avaliação ajuda a melhorar a qualidade dos roteiros para todos os viajantes.
          </p>

          {/* Stars */}
          <div className="mt-5 flex items-center gap-2">
            {[1, 2, 3, 4, 5].map((star) => (
              <button key={star} onClick={() => onRatingChange(star)} className="p-0.5" aria-label={`${star} estrelas`}>
                <Icon
                  name="star"
                  size={40}
                  filled={star <= rating}
                  style={{ color: star <= rating ? 'hsl(var(--sun-normal))' : '#D9D9D9' }}
                />
              </button>
            ))}
          </div>

          {/* Comment */}
          <div className="mt-5 rounded-2xl p-4" style={{ background: '#F4F4F4' }}>
            <label htmlFor="review-comment" className="block" style={{ fontSize: 12, color: '#646464' }}>
              {commentRequired ? (
                <>O que podemos melhorar? <span style={{ color: '#DA501F' }}>*</span></>
              ) : (
                'Comentário (opcional)'
              )}
            </label>
            <textarea
              id="review-comment"
              value={comment}
              maxLength={500}
              onChange={(e) => setComment(e.target.value)}
              placeholder={commentRequired ? 'Conte pra gente o que não funcionou como esperado.' : 'Conte pra gente como foi sua experiência com o roteiro.'}
              className="mt-1 w-full resize-none bg-transparent outline-none placeholder:text-muted-foreground"
              style={{ fontSize: 16, color: '#141530', minHeight: 120 }}
            />
          </div>
          <p className="mt-2" style={{ fontSize: 12, color: '#646464' }}>{comment.length}/500</p>
        </div>

        <div className="border-t px-5 pt-4" style={{ borderColor: '#E8E8E8', paddingBottom: 'max(20px, env(safe-area-inset-bottom))' }}>
          <button
            onClick={() => { if (!disabled) reviewMutation.mutate(); }}
            disabled={disabled}
            className="w-full rounded-2xl py-4 disabled:cursor-not-allowed active:scale-[0.98] transition-transform"
            style={disabled
              ? { background: '#E5E7EB', color: '#9CA3AF', fontSize: 16, fontWeight: 700 }
              : { background: '#9DCC36', color: '#141530', fontSize: 16, fontWeight: 700 }}
          >
            {reviewMutation.isPending ? 'Enviando...' : 'Enviar avaliação'}
          </button>
        </div>
      </div>
    </div>
  );
}

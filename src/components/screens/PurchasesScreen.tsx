import { useEffect, useState } from 'react';
import { Icon } from '@/components/ui/Icon';
import { toast } from 'sonner';
import { BackButton } from '@/components/ui/BackButton';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { PURCHASES_CHANGED_EVENT, getUserPurchases, type PurchasedItineraryView } from '@/lib/purchasesApi';
import { submitItineraryReview } from '@/lib/marketplaceApi';
import { Loader2 } from 'lucide-react';

interface PurchasesScreenProps {
  onBack: () => void;
  onNavigateToItinerary?: (id: number | string) => void;
  onResumeCheckout?: (id: number | string) => void;
  onExplore?: () => void;
}

export function PurchasesScreen({ onBack, onNavigateToItinerary, onResumeCheckout, onExplore }: PurchasesScreenProps) {
  const queryClient = useQueryClient();
  const { data: purchases = [], isLoading } = useQuery({
    queryKey: ['user-purchases'],
    queryFn: getUserPurchases,
    staleTime: 0,
    refetchOnMount: 'always',
  });

  // Compra concluída em outra tela: atualiza o histórico.
  useEffect(() => {
    const handler = () => queryClient.invalidateQueries({ queryKey: ['user-purchases'] });
    window.addEventListener(PURCHASES_CHANGED_EVENT, handler);
    return () => window.removeEventListener(PURCHASES_CHANGED_EVENT, handler);
  }, [queryClient]);

  const [reviewingId, setReviewingId] = useState<string | null>(null);
  const [tempRating, setTempRating] = useState(0);
  const [tempReview, setTempReview] = useState('');
  const [receiptId, setReceiptId] = useState<string | null>(null);

  const openReview = (item: PurchasedItineraryView, initialRating?: number) => {
    setReviewingId(item.id);
    setTempRating(initialRating ?? item.rating ?? 0);
    setTempReview(item.review || '');
  };

  const reviewMutation = useMutation({
    mutationFn: async ({ itineraryId, rating, comment }: { itineraryId: string, rating: number, comment: string }) => {
      return await submitItineraryReview(itineraryId, rating, comment);
    },
    onSuccess: async (success, vars) => {
      if (success) {
        toast.success('Avaliação enviada com sucesso!');
        // Grava a nota no cache ANTES de fechar o sheet: o card já aparece avaliado, sem esperar refetch.
        await queryClient.cancelQueries({ queryKey: ['user-purchases'] });
        queryClient.setQueryData<PurchasedItineraryView[]>(['user-purchases'], (old) =>
          (old ?? []).map((p) =>
            p.itineraryId === vars.itineraryId ? { ...p, rating: vars.rating, review: vars.comment } : p,
          ),
        );
        queryClient.invalidateQueries({ queryKey: ['user-purchases'] });
        // A avaliação aparece na seção "Avaliações" do roteiro e entra na média.
        queryClient.invalidateQueries({ queryKey: ['itinerary-reviews', vars.itineraryId] });
        queryClient.invalidateQueries({ queryKey: ['marketplace-itinerary'] });
      } else {
        toast.error('Erro ao enviar avaliação.');
      }
      setReviewingId(null);
      setTempRating(0);
      setTempReview('');
    }
  });

  // Nota 3 ou menor: o comentário é obrigatório (ajuda o criador a melhorar o roteiro).
  const commentRequired = tempRating > 0 && tempRating <= 3;
  const canSubmit = tempRating > 0 && (!commentRequired || tempReview.trim().length > 0);

  const submitReview = () => {
    if (!canSubmit) return;
    if (reviewingId === null) return;
    const item = purchases.find(p => p.id === reviewingId);
    if (!item) return;

    reviewMutation.mutate({
      itineraryId: item.itineraryId,
      rating: tempRating,
      comment: tempReview.trim(),
    });
  };

  const formatDate = (dateStr: string) => {
    const d = new Date(dateStr);
    const month = d.toLocaleDateString('pt-BR', { month: 'short' }).replace('.', '');
    return `${String(d.getDate()).padStart(2, '0')} de ${month.charAt(0).toUpperCase()}${month.slice(1)}. ${d.getFullYear()}`;
  };

  const formatDateTime = (dateStr: string) => {
    const d = new Date(dateStr);
    return d.toLocaleDateString('pt-BR', { day: '2-digit', month: 'long', year: 'numeric' }) + ' às ' +
      d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  };

  const receiptItem = purchases.find(p => p.id === receiptId);
  const reviewingItem = purchases.find(p => p.id === reviewingId);
  const visiblePurchases = purchases;

  const [cancelId, setCancelId] = useState<string | null>(null);
  const cancelItem = purchases.find(p => p.id === cancelId);

  const handleCancelPurchase = () => {
    if (cancelId === null) return;
    // In a real app, we would call an API here to cancel/delete the purchase record
    // setPurchases(prev => prev.filter(p => p.id !== cancelId));
    setCancelId(null);
    toast.success('Compra excluída');
  };

  return (
    <div className="min-h-[100dvh] pb-8" style={{ background: '#F3F3F3' }}>
      {/* Header */}
      <div className="flex items-center gap-4 px-4 pb-6" style={{ paddingTop: 'calc(max(16px, env(safe-area-inset-top)) + 12px)' }}>
        <BackButton onClick={onBack} />
        <h1 style={{ fontSize: 20, fontWeight: 700, color: '#171F2C' }}>
          Histórico de compras
        </h1>
      </div>

      {/* Purchases List */}
      {(

        <div className="px-4 space-y-4">
          {isLoading && (
            <div className="flex items-center justify-center pt-40" role="status" aria-label="Carregando compras">
              <Loader2 className="h-7 w-7 animate-spin text-muted-foreground" />
            </div>
          )}

          {!isLoading && visiblePurchases.length === 0 && (
            <div className="flex flex-col items-center justify-center text-center pt-32">
              <div className="w-14 h-14 rounded-full flex items-center justify-center mb-4" style={{ background: 'hsl(var(--muted))' }}>
                <Icon name="shopping_bag" size={24} className="text-foreground" />
              </div>
              <p className="text-foreground" style={{ fontSize: 'var(--text-base)', fontWeight: 'var(--font-weight-bold)' }}>
                Você ainda não fez nenhuma compra
              </p>
              <p className="text-muted-foreground mt-1.5 max-w-[240px]" style={{ fontSize: 'var(--text-xs)' }}>
                Seu histórico de compras aparecerá aqui quando você adquirir um roteiro.
              </p>
              {onExplore && (
                <button
                  onClick={onExplore}
                  className="mt-5 rounded-full border px-5 py-2.5 active:scale-95 transition-transform"
                  style={{ borderColor: '#141530', color: '#141530', fontSize: 'var(--text-xs)', fontWeight: 'var(--font-weight-semibold)' }}
                >
                  Explorar roteiros
                </button>
              )}
            </div>
          )}

          {visiblePurchases.map(item => (
            <div
              key={item.id}
              className="flex flex-col gap-4 rounded-2xl bg-white p-4"
              style={{ boxShadow: '0px 6px 8px rgba(0,0,0,0.03)' }}
            >
              {/* Product header */}
              <div className="flex items-center gap-4" style={{ minHeight: 105 }}>
                <button
                  onClick={() => onNavigateToItinerary?.(item.itineraryId)}
                  className="relative flex-shrink-0 overflow-hidden rounded-xl"
                  style={{ width: 88, height: 105 }}
                >
                  <img src={item.image} alt={item.title} className="h-full w-full object-cover" />
                  <span className="absolute inset-0" style={{ background: 'rgba(0,0,0,0.2)' }} />
                </button>
                <div className="flex min-w-0 flex-1 flex-col gap-3">
                  <div className="flex flex-col gap-2">
                    <div className="flex items-start gap-2">
                      <button
                        onClick={() => onNavigateToItinerary?.(item.itineraryId)}
                        className="min-w-0 flex-1 text-left"
                      >
                        <h3 className="line-clamp-2" style={{ fontSize: 16, fontWeight: 600, color: '#080B43', lineHeight: 'normal' }}>
                          {item.title}
                        </h3>
                      </button>
                      {item.status !== 'pending_payment' && (
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <button
                              className="-m-2 flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full active:scale-95 transition-transform"
                              style={{ color: '#141530' }}
                              aria-label="Mais opções"
                            >
                              <Icon name="more_horiz" size={16} />
                            </button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end" className="min-w-[160px]">
                            <DropdownMenuItem
                              onClick={() => {
                                onNavigateToItinerary?.(item.itineraryId);
                                toast.success('Roteiro resgatado para suas viagens');
                              }}
                            >
                              <Icon name="refresh" size={16} className="mr-2" />
                              Resgatar roteiro
                            </DropdownMenuItem>
                            <DropdownMenuItem onClick={() => setReceiptId(item.id)}>
                              <Icon name="receipt" size={16} className="mr-2" />
                              Ver recibo
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      {item.authorImage ? (
                        <img src={item.authorImage} alt={item.author} className="h-5 w-5 flex-shrink-0 rounded-full object-cover" />
                      ) : (
                        <span className="h-5 w-5 flex-shrink-0 rounded-full bg-muted" />
                      )}
                      <span className="truncate" style={{ fontSize: 12, fontWeight: 500, color: '#141530' }}>
                        {item.authorUsername || item.author}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-3" style={{ fontSize: 14, fontWeight: 500, color: '#646464' }}>
                    <span>R$ {item.price.toFixed(2).replace('.', ',')}</span>
                    <span className="self-stretch" style={{ width: 1, background: '#E8E8E8' }} />
                    <span>{formatDate(item.purchaseDate)}</span>
                  </div>
                </div>
              </div>

              <div className="h-px w-full" style={{ background: '#E8E8E8' }} />

              {/* Action area */}
              {item.status === 'pending_payment' ? (
                <div className="flex items-center justify-between gap-3">
                  <div className="flex flex-col">
                    <span style={{ fontSize: 'var(--text-xs)', fontWeight: 'var(--font-weight-semibold)', color: '#B45309' }}>
                      Aguardando pagamento
                    </span>
                    {item.dueDate && (
                      <span className="text-muted-foreground" style={{ fontSize: '10px' }}>
                        Vence em {formatDate(item.dueDate)}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => setCancelId(item.id)}
                      className="w-10 h-10 flex items-center justify-center rounded-full border bg-transparent active:scale-95 transition-transform"
                      style={{ borderColor: 'hsl(var(--divider))' }}
                      aria-label="Excluir compra"
                    >
                      <Icon name="delete" size={18} style={{ color: '#DA501F' }} />
                    </button>
                    <button
                      onClick={() => onResumeCheckout?.(item.itineraryId)}
                      className="rounded-full px-4 py-2"
                      style={{ background: '#9DCC36', color: '#141530', fontSize: 'var(--text-xs)', fontWeight: 'var(--font-weight-bold)' }}
                    >
                      Pagar agora
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex flex-col gap-3">
                  {item.rating !== null ? (
                    <p className="flex items-center gap-2" style={{ fontSize: 16, fontWeight: 600, color: '#141530' }}>
                      <Icon name="check_circle" size={20} filled style={{ color: '#9DCC36' }} />
                      Obrigado por avaliar!
                    </p>
                  ) : (
                    <p style={{ fontSize: 16, fontWeight: 600, color: '#141530' }}>Como foi sua experiência?</p>
                  )}
                  <div className="flex items-center gap-2">
                    {[1, 2, 3, 4, 5].map(star => {
                      // Com o sheet aberto, o card espelha a nota em edição; ao fechar volta à nota salva.
                      const shown = reviewingId === item.id ? tempRating : (item.rating ?? 0);
                      const starIcon = (
                        <Icon
                          name="star"
                          size={32}
                          filled={star <= shown}
                          style={{ color: star <= shown ? 'hsl(var(--sun-normal))' : '#D9D9D9' }}
                        />
                      );
                      // Já avaliado: estrela estática (sem botão, sem animação de toque).
                      if (item.rating !== null) {
                        return <span key={star} className="p-0.5 -m-0.5 select-none">{starIcon}</span>;
                      }
                      return (
                        <button
                          key={star}
                          onClick={() => openReview(item, star)}
                          className="p-0.5 -m-0.5 active:scale-90 transition-transform"
                          aria-label={`${star} ${star === 1 ? 'estrela' : 'estrelas'}`}
                        >
                          {starIcon}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Receipt Bottom Sheet */}
      {receiptId !== null && receiptItem && (
        <div className="fixed inset-0 z-50 flex items-end justify-center">
          <div className="absolute inset-0 bg-black/40" onClick={() => setReceiptId(null)} />
          <div className="relative w-full w-full bg-background rounded-t-3xl p-5 pb-8 animate-in slide-in-from-bottom">
            <div className="w-10 h-1 rounded-full bg-muted-foreground/30 mx-auto mb-5" />
            <h3 className="text-foreground text-center mb-5" style={{ fontSize: 'var(--text-lg)', fontWeight: 'var(--font-weight-bold)' }}>
              Comprovante de Compra
            </h3>

            <div className="rounded-2xl border p-4 space-y-3.5" style={{ borderColor: 'hsl(var(--divider))' }}>
              <div className="flex gap-3">
                <img src={receiptItem.image} alt={receiptItem.title} className="w-14 h-14 rounded-xl object-cover flex-shrink-0" />
                <div className="min-w-0">
                  <h4 className="text-foreground line-clamp-2" style={{ fontSize: 'var(--text-sm)', fontWeight: 'var(--font-weight-semibold)' }}>
                    {receiptItem.title}
                  </h4>
                  <span className="text-muted-foreground" style={{ fontSize: 'var(--text-xs)' }}>{receiptItem.author}</span>
                </div>
              </div>

              <div className="border-t" style={{ borderColor: 'hsl(var(--divider))' }} />

              <div className="space-y-2.5">
                <div className="flex justify-between">
                  <span className="text-muted-foreground" style={{ fontSize: 'var(--text-xs)' }}>ID da transação</span>
                  <span className="text-foreground" style={{ fontSize: 'var(--text-xs)', fontWeight: 'var(--font-weight-medium)' }}>
                    {receiptItem.transactionId}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground" style={{ fontSize: 'var(--text-xs)' }}>Data da compra</span>
                  <span className="text-foreground" style={{ fontSize: 'var(--text-xs)', fontWeight: 'var(--font-weight-medium)' }}>
                    {formatDateTime(receiptItem.purchaseDate)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground" style={{ fontSize: 'var(--text-xs)' }}>Forma de pagamento</span>
                  <span className="text-foreground" style={{ fontSize: 'var(--text-xs)', fontWeight: 'var(--font-weight-medium)' }}>
                    {receiptItem.paymentMethod === 'pix' ? 'Pix' : 'Cartão'}
                  </span>
                </div>

                <div className="border-t" style={{ borderColor: 'hsl(var(--divider))' }} />

                <div className="flex justify-between">
                  <span className="text-foreground" style={{ fontSize: 'var(--text-sm)', fontWeight: 'var(--font-weight-bold)' }}>Total pago</span>
                  <span className="text-foreground" style={{ fontSize: 'var(--text-sm)', fontWeight: 'var(--font-weight-bold)' }}>
                    R$ {receiptItem.price.toFixed(2).replace('.', ',')}
                  </span>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-center gap-2 mt-4 text-muted-foreground" style={{ fontSize: 'var(--text-xs)' }}>
              <Icon name="check_circle" size={14} style={{ color: '#9DCC36' }} />
              <span>Pagamento confirmado</span>
            </div>

            <button
              onClick={() => {
                const text = `Comprovante de Compra\n\nProduto: ${receiptItem.title}\nAutor: ${receiptItem.author}\nID: ${receiptItem.transactionId}\nData: ${formatDateTime(receiptItem.purchaseDate)}\nPagamento: ${receiptItem.paymentMethod === 'pix' ? 'Pix' : 'Cartão'}\nTotal: R$ ${receiptItem.price.toFixed(2).replace('.', ',')}\n\nPagamento confirmado.`;
                const blob = new Blob([text], { type: 'text/plain' });
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = `comprovante-${receiptItem.transactionId}.txt`;
                a.click();
                URL.revokeObjectURL(url);
              }}
              className="w-full mt-3 flex items-center justify-center gap-2 rounded-xl py-3"
              style={{ background: '#141530', color: '#fff', fontSize: 'var(--text-sm)', fontWeight: 'var(--font-weight-semibold)' }}
            >
              <Icon name="download" size={18} />
              Baixar comprovante
            </button>
          </div>
        </div>
      )}

      {/* Review Bottom Sheet */}
      {reviewingId !== null && reviewingItem && (
        <div className="fixed inset-0 z-50 flex items-end justify-center">
          <div className="absolute inset-0 bg-black/40" onClick={() => setReviewingId(null)} />
          <div className="relative w-full bg-white rounded-t-3xl animate-in slide-in-from-bottom">
            <div className="px-5 pt-5 pb-5">
              <div className="flex justify-end">
                <button onClick={() => setReviewingId(null)} className="p-1 -m-1" aria-label="Fechar">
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
                {[1, 2, 3, 4, 5].map(star => (
                  <button key={star} onClick={() => setTempRating(star)} className="p-0.5" aria-label={`${star} estrelas`}>
                    <Icon
                      name="star"
                      size={40}
                      filled={star <= tempRating}
                      style={{ color: star <= tempRating ? 'hsl(var(--sun-normal))' : '#D9D9D9' }}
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
                  value={tempReview}
                  maxLength={500}
                  onChange={(e) => setTempReview(e.target.value)}
                  placeholder={commentRequired ? 'Conte pra gente o que não funcionou como esperado.' : 'Conte pra gente como foi sua experiência com o roteiro.'}
                  className="mt-1 w-full resize-none bg-transparent outline-none placeholder:text-muted-foreground"
                  style={{ fontSize: 16, color: '#141530', minHeight: 120 }}
                />
              </div>
              <p className="mt-2" style={{ fontSize: 12, color: '#646464' }}>{tempReview.length}/500</p>
            </div>

            <div className="border-t px-5 pt-4" style={{ borderColor: '#E8E8E8', paddingBottom: 'max(20px, env(safe-area-inset-bottom))' }}>
              <button
                onClick={submitReview}
                disabled={!canSubmit || reviewMutation.isPending}
                className="w-full rounded-2xl py-4 disabled:cursor-not-allowed active:scale-[0.98] transition-transform"
                style={!canSubmit || reviewMutation.isPending
                  ? { background: '#E5E7EB', color: '#9CA3AF', fontSize: 16, fontWeight: 700 }
                  : { background: '#9DCC36', color: '#141530', fontSize: 16, fontWeight: 700 }}
              >
                {reviewMutation.isPending ? 'Enviando...' : 'Enviar avaliação'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Cancel Purchase Confirmation Sheet */}
      {cancelId !== null && cancelItem && (
        <div className="fixed inset-0 z-50 flex items-end justify-center">
          <div className="absolute inset-0 bg-black/40" onClick={() => setCancelId(null)} />
          <div className="relative w-full w-full bg-background rounded-t-3xl p-5 pb-8 animate-in slide-in-from-bottom">
            <div className="w-10 h-1 rounded-full bg-muted mx-auto mb-4" />
            <div className="flex flex-col items-center text-center mb-5">
              <div className="w-12 h-12 rounded-full flex items-center justify-center mb-3" style={{ background: 'rgba(239, 68, 68, 0.1)' }}>
                <Icon name="delete" size={22} style={{ color: '#EF4444' }} />
              </div>
              <h3 className="text-foreground mb-1" style={{ fontSize: 'var(--text-base)', fontWeight: 'var(--font-weight-bold)' }}>
                Excluir compra?
              </h3>
              <p className="text-muted-foreground" style={{ fontSize: 'var(--text-sm)' }}>
                "{cancelItem.title}" será removida da sua lista de compras pendentes. Essa ação não pode ser desfeita.
              </p>
            </div>
            <div className="flex flex-col gap-2">
              <button
                onClick={handleCancelPurchase}
                className="rounded-full py-3 w-full"
                style={{ background: '#EF4444', color: '#fff', fontSize: 'var(--text-sm)', fontWeight: 'var(--font-weight-bold)' }}
              >
                Sim, excluir
              </button>
              <button
                onClick={() => setCancelId(null)}
                className="rounded-full py-3 w-full bg-transparent"
                style={{ color: '#1A1C40', fontSize: 'var(--text-sm)', fontWeight: 'var(--font-weight-semibold)' }}
              >
                Cancelar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

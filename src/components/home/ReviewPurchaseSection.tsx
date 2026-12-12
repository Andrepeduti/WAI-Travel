import { useState } from 'react';
import { HorizontalCarousel } from '@/components/travel/HorizontalCarousel';
import { Icon } from '@/components/ui/Icon';
import { ItineraryReviewSheet } from '@/components/purchases/ItineraryReviewSheet';
import type { PurchasedItineraryView } from '@/lib/purchasesApi';
import { dismissReviewPrompt } from '@/lib/homeModulesApi';
import { HomeSectionHeader } from './HomeSectionHeader';

interface ReviewPurchaseSectionProps {
  purchases: PurchasedItineraryView[];
  onSeeAll?: () => void;
}

/**
 * Módulo "Avalie sua compra" (prioridade 5, no lugar de "Finalize sua compra"): roteiro
 * comprado e ainda não avaliado. Tocar numa estrela abre o sheet de avaliação já com a nota;
 * ao enviar, o card sai da Home.
 */
export function ReviewPurchaseSection({ purchases, onSeeAll }: ReviewPurchaseSectionProps) {
  const [reviewing, setReviewing] = useState<PurchasedItineraryView | null>(null);
  const [rating, setRating] = useState(0);

  const openReview = (purchase: PurchasedItineraryView, star: number) => {
    setReviewing(purchase);
    setRating(star);
  };

  return (
    <section className="flex flex-col gap-4">
      <HomeSectionHeader title="Avalie sua compra" onClick={onSeeAll} />
      <HorizontalCarousel showDots={false} itemClassName="w-[358px]">
        {purchases.map((p) => {
          // Com o sheet aberto, o card espelha a nota em edição.
          const shown = reviewing?.id === p.id ? rating : 0;
          return (
            <article key={p.id} className="w-[358px] bg-white rounded-[16px] px-4 py-6 flex flex-col gap-3 shadow-[0_6px_16px_rgba(0,0,0,0.03)]">
              <div className="flex gap-4">
                <div className="w-[71px] h-[80px] rounded-[12px] overflow-hidden flex-shrink-0 bg-[#F2F2F2]">
                  <img src={p.image} alt={p.title} className="w-full h-full object-cover" />
                </div>
                <div className="flex-1 min-w-0 flex flex-col justify-center gap-2">
                  <div className="flex items-start gap-2">
                    <h3 className="flex-1 min-w-0 text-[18px] leading-snug font-semibold text-[#141530] line-clamp-2">{p.title}</h3>
                    {/* X: some da Home; a avaliação continua disponível no Histórico de compras. */}
                    <button
                      type="button"
                      onClick={() => void dismissReviewPrompt(p.itineraryId)}
                      aria-label="Dispensar"
                      className="flex-shrink-0 active:scale-90 transition-transform"
                    >
                      <Icon name="close" size={22} className="text-[#141530]" />
                    </button>
                  </div>
                  <div className="flex items-center gap-2 min-w-0">
                    {p.authorImage ? (
                      <img src={p.authorImage} alt="" className="h-5 w-5 flex-shrink-0 rounded-full object-cover" />
                    ) : (
                      <span className="h-5 w-5 flex-shrink-0 rounded-full bg-[#F2F2F2]" />
                    )}
                    <span className="truncate text-[14px] font-medium text-[#646464]">{p.authorUsername || p.author}</span>
                  </div>
                </div>
              </div>
              <div className="h-px bg-[#E8E8E8]" />
              <div className="flex flex-col gap-2">
                <p className="text-[16px] font-semibold text-[#141530] my-0">Como foi sua experiência?</p>
                <div className="flex items-center gap-2">
                  {[1, 2, 3, 4, 5].map((star) => (
                    <button
                      key={star}
                      type="button"
                      onClick={() => openReview(p, star)}
                      className="p-0.5 -m-0.5 active:scale-90 transition-transform"
                      aria-label={`${star} ${star === 1 ? 'estrela' : 'estrelas'}`}
                    >
                      <Icon
                        name="star"
                        size={32}
                        filled={star <= shown}
                        style={{ color: star <= shown ? 'hsl(var(--sun-normal))' : '#D9D9D9' }}
                      />
                    </button>
                  ))}
                </div>
              </div>
            </article>
          );
        })}
      </HorizontalCarousel>

      {reviewing && (
        <ItineraryReviewSheet
          item={reviewing}
          rating={rating}
          onRatingChange={setRating}
          onClose={() => { setReviewing(null); setRating(0); }}
        />
      )}
    </section>
  );
}

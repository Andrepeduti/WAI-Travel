import { HomeSectionHeader } from '@/components/home/HomeSectionHeader';
import { HorizontalCarousel } from '@/components/travel/HorizontalCarousel';
import { MarketplaceItineraryCard } from '@/components/travel/MarketplaceItineraryCard';
import { Skeleton } from '@/components/ui/skeleton';
import type { PublicItinerarySearchRow, UserItinerary } from '@/lib/itinerariesApi';
import type { ProfileVariant } from '@/types/profile';
import { toCreatorCardData } from './creatorCardData';

interface CreatorStoreSectionProps {
  variant: ProfileVariant;
  itineraries: PublicItinerarySearchRow[];
  ratingsById: Record<string, number>;
  loading: boolean;
  onItineraryClick: (itinerary: UserItinerary) => void;
  onSeeAll?: () => void;
  /** Dono sem roteiros: leva ao fluxo de criar e vender. */
  onPublish?: () => void;
}

/** Carrossel "Roteiros à venda" do criador. */
export function CreatorStoreSection({
  variant,
  itineraries,
  ratingsById,
  loading,
  onItineraryClick,
  onSeeAll,
  onPublish,
}: CreatorStoreSectionProps) {
  if (loading) {
    return (
      <section className="flex flex-col gap-4">
        <Skeleton className="h-5 w-40" />
        <Skeleton className="h-[230px] w-[305px] rounded-2xl" />
      </section>
    );
  }

  if (itineraries.length === 0) {
    if (variant !== 'owner' || !onPublish) return null;
    return (
      <section className="rounded-2xl bg-white p-4 shadow-[0_4px_24px_rgba(20,21,48,0.06)]">
        <h2 className="text-[16px] font-semibold text-[#141530]">Roteiros à venda</h2>
        <p className="mt-1 text-[14px] text-muted-foreground">
          Você ainda não publicou roteiros. Compartilhe suas viagens e ganhe uma renda extra.
        </p>
        <button
          type="button"
          onClick={onPublish}
          className="mt-4 h-12 w-full rounded-full bg-primary text-[15px] font-bold text-[#080B43]"
        >
          Começar a criar e vender
        </button>
      </section>
    );
  }

  return (
    <section className="flex flex-col gap-4">
      <HomeSectionHeader title="Roteiros à venda" onClick={onSeeAll} />
      <HorizontalCarousel showDots={false} gap={16} itemClassName="w-[305px]" className="-mx-4 px-4">
        {itineraries.map((it) => (
          <MarketplaceItineraryCard
            key={it.id}
            itinerary={toCreatorCardData(it, ratingsById[String(it.id)] ?? 0)}
            onClick={() => onItineraryClick(it)}
          />
        ))}
      </HorizontalCarousel>
    </section>
  );
}

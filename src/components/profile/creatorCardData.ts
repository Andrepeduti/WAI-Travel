import type { MarketplaceItineraryCardData } from '@/components/travel/MarketplaceItineraryCard';
import { GENERIC_TRAVEL_PLACEHOLDER, resolveTripThumbnailImages } from '@/lib/coverImageResolver';
import { getItineraryBadge } from '@/lib/itineraryBadge';
import type { PublicItinerarySearchRow } from '@/lib/itinerariesApi';

/** Converte um roteiro à venda no formato do `MarketplaceItineraryCard`. */
export function toCreatorCardData(it: PublicItinerarySearchRow, rating: number): MarketplaceItineraryCardData {
  const customCover = it.images?.find((image) => image && !image.startsWith('blob:'));
  return {
    itineraryId: it.id,
    title: it.title || 'Roteiro sem título',
    image: resolveTripThumbnailImages(it.destinations, customCover)[0] || GENERIC_TRAVEL_PLACEHOLDER,
    rating,
    places: it.places ?? 0,
    days: it.durationDays ?? 0,
    author: it.authorName,
    authorImage: it.authorAvatar,
    price: (it.priceCents ?? 0) / 100,
    badge: getItineraryBadge(it),
  };
}

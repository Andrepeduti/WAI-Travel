import { Icon } from '@/components/ui/Icon';
import { cn } from '@/lib/utils';
import { useFavorites } from '@/contexts/FavoritesContext';
import { isItineraryUuid } from '@/lib/favoritesApi';

export interface FavoriteItineraryCardData {
  itineraryId: string;
  title: string;
  image: string;
  days: number;
  /** País/destino principal, exibido ao lado da duração ("7 dias · Egito"). */
  destination: string;
  /** Preço em R$ (0 = grátis). */
  price: number;
  rating: number;
}

interface FavoriteItineraryCardProps {
  itinerary: FavoriteItineraryCardData;
  onClick?: () => void;
  className?: string;
  /** Chamado logo após o toque no coração, com o novo estado (true = favoritado). */
  onToggle?: (favorited: boolean) => void;
  /** Foto ocupa o espaço que sobra: a altura do card é definida por quem usa (ex.: carrossel). */
  compact?: boolean;
}

/** "R$ 49" para valores inteiros, "R$ 49,90" nos demais, "Grátis" para zero. */
const formatPrice = (price: number) => {
  if (price <= 0) return 'Grátis';
  return `R$ ${Number.isInteger(price) ? price : price.toFixed(2).replace('.', ',')}`;
};

/**
 * Card compacto de roteiro para a grade de 2 colunas de Favoritos.
 * O coração salva/remove o roteiro dos favoritos do usuário.
 */
export function FavoriteItineraryCard({ itinerary, onClick, className, compact, onToggle }: FavoriteItineraryCardProps) {
  const { isFavorite, toggleFavorite } = useFavorites();
  const favoritable = isItineraryUuid(itinerary.itineraryId);
  const favorited = favoritable && isFavorite(itinerary.itineraryId);

  const details = [
    itinerary.days > 0 ? `${itinerary.days} ${itinerary.days === 1 ? 'dia' : 'dias'}` : '',
    itinerary.destination,
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={onClick}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onClick?.();
        }
      }}
      className={cn(
        'flex flex-col min-w-0 bg-white rounded-[16px] overflow-hidden text-left cursor-pointer active:scale-[0.99] transition-transform',
        className,
      )}
    >
      <div className={cn('relative w-full bg-muted', compact ? 'flex-1 min-h-0' : 'h-[140px]')}>
        <img src={itinerary.image} alt={itinerary.title} className="w-full h-full object-cover" />
        {favoritable && (
          <button
            type="button"
            aria-label={favorited ? 'Remover dos favoritos' : 'Salvar nos favoritos'}
            aria-pressed={favorited}
            onClick={(e) => {
              e.stopPropagation();
              toggleFavorite(itinerary.itineraryId);
              onToggle?.(!favorited);
            }}
            className="absolute right-2 top-2 size-8 rounded-full bg-white flex items-center justify-center active:scale-90 transition-transform"
          >
            <Icon name="favorite" size={18} filled={favorited} className={favorited ? 'text-[#D00004]' : 'text-[#141530]'} />
          </button>
        )}
      </div>

      <div className="flex flex-col gap-1 px-3 pt-[10px] pb-3">
        <p className="text-[14px] font-semibold text-[#141530] truncate">{itinerary.title}</p>
        <p className="text-[12px] font-medium text-[#646464] truncate">{details}</p>
        <div className="flex items-center justify-between pt-1">
          <span className="text-[14px] font-bold text-[#141530]">{formatPrice(itinerary.price)}</span>
          <div className="flex items-center gap-1">
            <Icon name="star" filled size={14} className="text-[#FDAC2A]" />
            <span className="text-[12px] font-medium text-[#141530]">
              {itinerary.rating > 0 ? itinerary.rating.toFixed(1).replace('.', ',') : '-'}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

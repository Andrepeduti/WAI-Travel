import { Icon } from '@/components/ui/Icon';
import { Skeleton } from '@/components/ui/skeleton';
import { getInterestIcon } from '@/lib/interestOptions';
import type { ProfileVariant } from '@/types/profile';

interface InterestsCardProps {
  variant: ProfileVariant;
  interests: string[];
  loading?: boolean;
  /** Dono sem interesses: abre a edição do perfil. */
  onAdd?: () => void;
}

export function InterestsCard({ variant, interests, loading = false, onAdd }: InterestsCardProps) {
  return (
    <section className="rounded-2xl bg-white p-4 shadow-[0_4px_24px_rgba(20,21,48,0.06)]">
      <h2 className="text-[16px] font-semibold text-[#141530]">Interesses</h2>

      {loading ? (
        <div className="mt-3 flex flex-wrap gap-2" aria-busy aria-label="Carregando interesses">
          {[88, 104, 76, 96].map((width) => (
            <Skeleton key={width} className="h-8 rounded-full" style={{ width }} />
          ))}
        </div>
      ) : interests.length > 0 ? (
        <div className="mt-3 flex flex-wrap gap-2">
          {interests.map((label) => (
            <span
              key={label}
              className="inline-flex h-8 items-center gap-1.5 rounded-full border border-[#141530] px-3 text-[12px] font-medium text-[#141530]"
            >
              <Icon name={getInterestIcon(label)} size={14} />
              {label}
            </span>
          ))}
        </div>
      ) : variant === 'owner' ? (
        <>
          <p className="mt-2 text-[14px] text-muted-foreground">
            Escolha seus interesses para receber roteiros com a sua cara.
          </p>
          {onAdd && (
            <button
              type="button"
              onClick={onAdd}
              className="mt-3 flex items-center gap-2 text-[14px] font-medium text-[#141530]"
            >
              <Icon name="add" size={16} />
              Adicionar interesses
            </button>
          )}
        </>
      ) : (
        <p className="mt-2 text-[14px] text-muted-foreground">Nenhum interesse adicionado.</p>
      )}
    </section>
  );
}

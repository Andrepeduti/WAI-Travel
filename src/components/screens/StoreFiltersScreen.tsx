import { useEffect, useState } from 'react';
import { CaretLeft } from '@phosphor-icons/react/dist/csr/CaretLeft';
import { useBackHandler } from '@/lib/backStack';
import { cn } from '@/lib/utils';

export type StoreStatus = 'Rascunho' | 'Ativo' | 'Pausado';
export type StoreSort = 'all' | 'rating' | 'sales' | 'recent';

export interface StoreFilters {
  /** Vazio = todos os status. */
  statuses: StoreStatus[];
  sort: StoreSort;
  /** null = faixa de preço intocada (sem filtro). Valores em reais. */
  priceMin: number | null;
  priceMax: number | null;
}

export const DEFAULT_STORE_FILTERS: StoreFilters = { statuses: [], sort: 'all', priceMin: null, priceMax: null };

/** Quantidade de filtros ativos (mostrada no botão "Aplicar filtros"). */
export function countStoreFilters(f: StoreFilters): number {
  return f.statuses.length + (f.sort !== 'all' ? 1 : 0) + (f.priceMin !== null || f.priceMax !== null ? 1 : 0);
}

const STATUS_OPTIONS: StoreStatus[] = ['Rascunho', 'Ativo', 'Pausado'];
const SORT_OPTIONS: { id: StoreSort; label: string }[] = [
  { id: 'all', label: 'Todos' },
  { id: 'rating', label: 'Mais avaliados' },
  { id: 'sales', label: 'Mais vendidos' },
  { id: 'recent', label: 'Mais recentes' },
];

const brl = (v: number) =>
  `R$ ${v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

interface StoreFiltersScreenProps {
  value: StoreFilters;
  /** Maior preço entre os roteiros (reais), para dimensionar o slider. */
  maxPrice: number;
  onApply: (filters: StoreFilters) => void;
  onClose: () => void;
}

export function StoreFiltersScreen({ value, maxPrice, onApply, onClose }: StoreFiltersScreenProps) {
  const ceiling = Math.max(100, Math.ceil(maxPrice / 10) * 10);
  const [draft, setDraft] = useState<StoreFilters>(value);
  useBackHandler(onClose);

  useEffect(() => setDraft(value), [value]);

  const min = draft.priceMin ?? 0;
  const max = draft.priceMax ?? ceiling;
  const count = countStoreFilters(draft);

  const toggleStatus = (s: StoreStatus) =>
    setDraft((d) => ({
      ...d,
      statuses: d.statuses.includes(s) ? d.statuses.filter((x) => x !== s) : [...d.statuses, s],
    }));

  const setMin = (v: number) => setDraft((d) => ({ ...d, priceMin: Math.min(v, max), priceMax: d.priceMax ?? ceiling }));
  const setMax = (v: number) => setDraft((d) => ({ ...d, priceMax: Math.max(v, min), priceMin: d.priceMin ?? 0 }));

  const pct = (v: number) => `${(v / ceiling) * 100}%`;

  // Polegar nativo escondido nos dois inputs; só o polegar recebe toque.
  const thumb =
    'absolute inset-0 w-full h-full appearance-none bg-transparent pointer-events-none ' +
    '[&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:pointer-events-auto ' +
    '[&::-webkit-slider-thumb]:w-5 [&::-webkit-slider-thumb]:h-5 [&::-webkit-slider-thumb]:rounded-full ' +
    '[&::-webkit-slider-thumb]:bg-white [&::-webkit-slider-thumb]:border-2 [&::-webkit-slider-thumb]:border-[#86B61F] ' +
    '[&::-moz-range-thumb]:pointer-events-auto [&::-moz-range-thumb]:w-5 [&::-moz-range-thumb]:h-5 ' +
    '[&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:bg-white [&::-moz-range-thumb]:border-2 ' +
    '[&::-moz-range-thumb]:border-solid [&::-moz-range-thumb]:border-[#86B61F]';

  return (
    <div className="fixed inset-0 z-[70] bg-white flex flex-col font-['Urbanist',sans-serif]">
      <header
        className="px-4 pb-6 flex items-center gap-4"
        style={{ paddingTop: 'calc(max(24px, env(safe-area-inset-top) + 16px))' }}
      >
        <button type="button" onClick={onClose} aria-label="Voltar" className="w-10 h-10 -ml-2 flex items-center justify-center text-[#171F2C]">
          <CaretLeft size={22} />
        </button>
        <h1 className="text-[20px] font-bold text-[#171F2C]">Filtros</h1>
      </header>

      <div className="flex-1 overflow-y-auto px-4 pb-6">
        <div className="flex flex-col gap-6">
          {/* Status */}
          <section className="flex flex-col gap-4">
            <h2 className="text-[16px] font-semibold text-[#171F2C]">Status</h2>
            <div className="flex flex-wrap gap-3">
              {STATUS_OPTIONS.map((s) => {
                const on = draft.statuses.includes(s);
                return (
                  <button
                    key={s}
                    type="button"
                    onClick={() => toggleStatus(s)}
                    aria-pressed={on}
                    className={cn(
                      'px-4 py-2 rounded-[22px] border border-[#141530] text-[14px] font-medium transition-colors',
                      on ? 'bg-[#141530] text-[#FEFEFE]' : 'bg-white text-[#141530]',
                    )}
                  >
                    {s}
                  </button>
                );
              })}
            </div>
          </section>

          <div className="h-0.5 bg-[#F2F2F2]" />

          {/* Mostrar */}
          <section className="flex flex-col gap-4">
            <h2 className="text-[16px] font-semibold text-[#141530]">Mostrar</h2>
            <div role="radiogroup" className="flex flex-col">
              {SORT_OPTIONS.map((o, i) => {
                const on = draft.sort === o.id;
                return (
                  <button
                    key={o.id}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    onClick={() => setDraft((d) => ({ ...d, sort: o.id }))}
                    className={cn('flex items-center justify-between py-4 text-left', i > 0 && 'border-t border-[#F2F2F2]', i === 0 && 'pt-0')}
                  >
                    <span className="text-[14px] font-medium text-[#141530]">{o.label}</span>
                    <span
                      className={cn(
                        'w-[15px] h-[15px] rounded-full border flex items-center justify-center',
                        on ? 'border-[#86B61F]' : 'border-[#141530]',
                      )}
                    >
                      {on && <span className="w-[7px] h-[7px] rounded-full bg-[#86B61F]" />}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          <div className="h-0.5 bg-[#F2F2F2]" />

          {/* Preço */}
          <section className="flex flex-col gap-4">
            <h2 className="text-[16px] font-semibold text-[#080B43]">Preço</h2>
            <div className="flex flex-col gap-2">
              <div className="relative h-6">
                <div className="absolute left-0 right-0 top-1/2 -translate-y-1/2 h-1 rounded-sm bg-[#D1D5DB]" />
                <div
                  className="absolute top-1/2 -translate-y-1/2 h-1 rounded-sm bg-[#86B61F]"
                  style={{ left: pct(min), right: `calc(100% - ${pct(max)})` }}
                />
                <input type="range" aria-label="Preço mínimo" min={0} max={ceiling} step={1} value={min} onChange={(e) => setMin(Number(e.target.value))} className={thumb} />
                <input type="range" aria-label="Preço máximo" min={0} max={ceiling} step={1} value={max} onChange={(e) => setMax(Number(e.target.value))} className={thumb} />
              </div>
              <div className="flex gap-4">
                {[
                  { label: 'Mínimo', v: min },
                  { label: 'Máximo', v: max },
                ].map((f) => (
                  <div key={f.label} className="flex-1 bg-[#F6F6F6] rounded-[12px] p-4 flex flex-col gap-1">
                    <span className="text-[12px] font-medium text-[#7F7F7F] leading-4">{f.label}</span>
                    <span className="text-[14px] font-medium text-[#646464] leading-4">{brl(f.v)}</span>
                  </div>
                ))}
              </div>
            </div>
          </section>
        </div>
      </div>

      <div className="border-t border-[#F2F2F2] px-4 pt-4 pb-6 flex items-center gap-4" style={{ paddingBottom: 'max(24px, env(safe-area-inset-bottom))' }}>
        <button
          type="button"
          onClick={() => setDraft(DEFAULT_STORE_FILTERS)}
          className="flex-1 h-12 text-[14px] font-bold text-[#141530] active:opacity-60"
        >
          Limpar tudo
        </button>
        <button
          type="button"
          onClick={() => onApply(draft)}
          className="flex-1 h-12 rounded-[16px] bg-[#9DCC36] text-[16px] font-bold text-[#141530] active:scale-[0.98] transition-transform"
        >
          {count > 0 ? `Aplicar filtros (${count})` : 'Aplicar filtros'}
        </button>
      </div>
    </div>
  );
}

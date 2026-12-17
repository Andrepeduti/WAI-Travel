import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import { PlaceDetailView } from '@/components/places/PlaceDetailView';
import { PlaceFormSheet } from '@/components/places/PlaceFormSheet';
import { PlaceListItem } from '@/components/places/PlaceListItem';
import { PlacesProgressCard } from '@/components/places/PlacesProgressCard';
import { ShareJourneyScreen } from '@/components/places/ShareJourneyScreen';
import { GlobeShimmer, VisitedMap } from '@/components/places/VisitedMap';
import { VisitedMapPreview } from '@/components/places/VisitedMapPreview';
import { BackButton } from '@/components/ui/BackButton';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { ConfirmSheet } from '@/components/ui/ConfirmSheet';
import { Icon } from '@/components/ui/Icon';
import { Skeleton } from '@/components/ui/skeleton';
import type { VisitedPlacesStats } from '@/hooks/useVisitedPlaces';
import { useShareMiniatures } from '@/hooks/useShareMiniatures';
import { removeVisitedPlace } from '@/lib/visitedPlacesApi';
import { cn } from '@/lib/utils';
import type { VisitedPlace } from '@/types/visitedPlace';

interface VisitedPlacesScreenProps {
  places: VisitedPlace[];
  stats: VisitedPlacesStats;
  loading: boolean;
  isOwner: boolean;
  /** Nome curto usado nos textos do visitante. */
  firstName: string;
  startWithAdd?: boolean;
  onBack: () => void;
}

type MapMode = 'globe' | 'map';

const PAGE_SIZE = 4;
const normalize = (v: string) => v.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** "Lugares que você já visitou": globo/mapa, progresso, busca e lista. */
export function VisitedPlacesScreen({ places, stats, loading, isOwner, firstName, startWithAdd = false, onBack }: VisitedPlacesScreenProps) {
  const [mode, setMode] = useState<MapMode>('globe');
  const [search, setSearch] = useState('');
  const [country, setCountry] = useState<string | null>(null);
  const [expanded, setExpanded] = useState(false);
  const [detail, setDetail] = useState<VisitedPlace | null>(null);
  const [menuPlace, setMenuPlace] = useState<VisitedPlace | null>(null);
  const [formOpen, setFormOpen] = useState(startWithAdd && isOwner);
  const [editing, setEditing] = useState<VisitedPlace | null>(null);
  const [removing, setRemoving] = useState<VisitedPlace | null>(null);
  const [removeBusy, setRemoveBusy] = useState(false);
  const [sharing, setSharing] = useState(false);
  const miniatures = useShareMiniatures(places, stats, places.length > 0);

  const countryChips = useMemo(() => {
    const counts = new Map<string, { name: string; count: number }>();
    places.forEach((p) => counts.set(p.countryCode, { name: p.countryName, count: (counts.get(p.countryCode)?.count ?? 0) + 1 }));
    return Array.from(counts.entries()).sort((a, b) => b[1].count - a[1].count);
  }, [places]);

  const filtered = useMemo(() => {
    const q = normalize(search.trim());
    return places.filter((p) =>
      (!country || p.countryCode === country) && (!q || normalize(p.name).includes(q) || normalize(p.countryName).includes(q)));
  }, [places, search, country]);

  const filtering = !!search.trim() || !!country;
  const visible = expanded || filtering ? filtered : filtered.slice(0, PAGE_SIZE);
  const hidden = filtered.length - visible.length;

  const confirmRemove = async () => {
    if (!removing) return;
    setRemoveBusy(true);
    try {
      await removeVisitedPlace(removing.id);
      toast.success('Lugar removido');
      if (detail?.id === removing.id) setDetail(null);
      setRemoving(null);
    } catch {
      toast.error('Não foi possível remover. Tente novamente.');
    } finally {
      setRemoveBusy(false);
    }
  };

  const openMenu = isOwner ? (place: VisitedPlace) => setMenuPlace(place) : undefined;
  // Mantém o detalhe sincronizado após editar.
  const detailPlace = detail ? places.find((p) => p.id === detail.id) ?? null : null;

  const sheets = (
    <>
      <PlaceFormSheet
        open={formOpen}
        place={editing}
        onClose={() => { setFormOpen(false); setEditing(null); }}
        onSaved={() => { /* a lista recarrega pelo evento de mudança */ }}
      />
      <BottomSheet open={!!menuPlace} onClose={() => setMenuPlace(null)} title="Mais opções">
        <ul className="divide-y divide-border/60">
          <li>
            <button type="button" onClick={() => { setEditing(menuPlace); setFormOpen(true); setMenuPlace(null); }} className="flex w-full items-center gap-3 py-4 text-left text-[16px] font-medium text-[#141530]">
              <Icon name="edit" size={22} />Editar lugar
            </button>
          </li>
          <li>
            <button type="button" onClick={() => { setRemoving(menuPlace); setMenuPlace(null); }} className="flex w-full items-center gap-3 py-4 text-left text-[16px] font-medium text-destructive">
              <Icon name="delete" size={22} />Remover lugar
            </button>
          </li>
        </ul>
      </BottomSheet>
      <ConfirmSheet
        open={!!removing}
        title={`Remover ${removing?.name ?? 'lugar'}?`}
        description="Esse lugar, as fotos e a memória dele saem do seu mapa. Essa ação não pode ser desfeita."
        confirmLabel="Remover"
        loading={removeBusy}
        onConfirm={confirmRemove}
        onClose={() => setRemoving(null)}
      />
    </>
  );

  if (sharing) {
    return <ShareJourneyScreen places={places} stats={stats} onBack={() => setSharing(false)} />;
  }

  if (detailPlace) {
    return (
      <>
        <PlaceDetailView place={detailPlace} onBack={() => setDetail(null)} onMenu={openMenu && (() => setMenuPlace(detailPlace))} />
        {sheets}
      </>
    );
  }

  return (
    <div className="min-h-[100dvh] bg-[#F3F3F3] pb-10">
      <div className="flex items-center gap-3 px-4 pb-3" style={{ paddingTop: 'calc(max(16px, env(safe-area-inset-top)) + 12px)' }}>
        <BackButton onClick={onBack} />
        <h1 className="min-w-0 flex-1 truncate text-[20px] font-bold text-[#141530]">
          {isOwner ? 'Lugares que você já visitou' : `Lugares de ${firstName}`}
        </h1>
        {isOwner && (
          <button type="button" onClick={() => { setEditing(null); setFormOpen(true); }} aria-label="Adicionar lugar" className="flex h-10 w-10 items-center justify-center rounded-full bg-primary text-[#080B43]">
            <Icon name="add" size={22} />
          </button>
        )}
      </div>

      <div className="px-4">
        <div role="tablist" className="flex rounded-full bg-white p-1">
          {([['globe', 'Globo'], ['map', 'Mapa']] as [MapMode, string][]).map(([key, label]) => (
            <button
              key={key}
              role="tab"
              aria-selected={mode === key}
              onClick={() => setMode(key)}
              className={cn('h-10 flex-1 rounded-full text-[14px] font-semibold transition-colors', mode === key ? 'bg-[#141530] text-white' : 'text-[#141530]')}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {mode === 'globe' ? (
        <>
          {loading ? (
            <div className="relative mx-auto mt-3 h-[340px] w-full"><GlobeShimmer /></div>
          ) : (
            <VisitedMap places={places} focusCountry={country} onPlaceClick={setDetail} className="mx-auto mt-3 h-[340px] w-full" />
          )}
          <div className="mb-1 flex justify-center">
            <span className="rounded-full border border-[#E7E7EE] bg-white/90 px-[10px] py-1 text-[12px] font-normal text-[#646464]">
              ↔ Arraste para girar
            </span>
          </div>
        </>
      ) : (
        <div className="mt-3 px-4">
          {loading ? (
            <Skeleton className="w-full rounded-2xl" style={{ aspectRatio: '640 / 330' }} />
          ) : (
            <VisitedMapPreview places={places} onPlaceClick={setDetail} pinSize={24} />
          )}
        </div>
      )}

      <div className="flex flex-col gap-4 px-4 pt-3">
        {loading ? <Skeleton className="h-40 w-full rounded-2xl" /> : <PlacesProgressCard stats={stats} miniatures={miniatures} onShare={places.length ? () => setSharing(true) : undefined} />}

        <h2 className="text-[18px] font-semibold text-[#141530]">Lugares visitados</h2>

        {loading ? (
          <PlacesListSkeleton />
        ) : places.length === 0 ? (
          <section className="flex flex-col items-center gap-3 rounded-2xl bg-white p-6 text-center">
            <span className="flex h-14 w-14 items-center justify-center rounded-full bg-[#F3F3F3]"><Icon name="public" size={26} className="text-[#141530]" /></span>
            <p className="text-[14px] text-muted-foreground">
              {isOwner ? 'Você ainda não adicionou nenhum lugar. Marque os destinos que já visitou e veja seu mapa ganhar cor.' : `${firstName} ainda não adicionou lugares visitados.`}
            </p>
            {isOwner && (
              <button type="button" onClick={() => setFormOpen(true)} className="h-12 w-full rounded-full bg-primary text-[15px] font-bold text-[#080B43]">
                Adicionar primeiro lugar
              </button>
            )}
          </section>
        ) : (
          <>
            <label className="flex h-12 items-center gap-3 rounded-2xl bg-white px-4">
              <Icon name="search" size={18} className="text-[#4A4B63]" />
              <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Buscar cidade ou país" className="flex-1 bg-transparent text-[16px] text-[#141530] outline-none placeholder:text-muted-foreground" />
            </label>

            {countryChips.length > 1 && (
              <div className="-mx-4 flex gap-2 overflow-x-auto px-4">
                {[[null, { name: 'Todos', count: places.length }] as const, ...countryChips].map(([code, info]) => {
                  const active = country === code;
                  return (
                    <button
                      key={code ?? 'all'}
                      type="button"
                      onClick={() => setCountry(active && code ? null : code)}
                      className={cn('flex h-9 flex-shrink-0 items-center gap-1.5 rounded-full border px-3 text-[13px] font-semibold', active ? 'border-primary bg-primary text-[#080B43]' : 'border-[#141530] text-[#141530]')}
                    >
                      {info.name} · {info.count}
                      {active && code && <Icon name="close" size={14} />}
                    </button>
                  );
                })}
              </div>
            )}

            {search.trim() && <p className="text-[13px] text-muted-foreground">{filtered.length} {filtered.length === 1 ? 'lugar encontrado' : 'lugares encontrados'}</p>}

            {filtered.length === 0 && !loading ? (
              <p className="py-8 text-center text-[14px] text-muted-foreground">Nenhum lugar encontrado.</p>
            ) : (
              <ul className="flex flex-col gap-3">
                {visible.map((place) => (
                  <PlaceListItem key={place.id} place={place} onOpen={() => setDetail(place)} onMenu={openMenu && (() => openMenu(place))} />
                ))}
              </ul>
            )}

            {hidden > 0 && (
              <button type="button" onClick={() => setExpanded(true)} className="flex items-center justify-center gap-1 text-[14px] font-medium text-[#141530]">
                Ver mais {hidden} {hidden === 1 ? 'lugar' : 'lugares'}<Icon name="expand_more" size={18} />
              </button>
            )}
          </>
        )}
      </div>

      {sheets}
    </div>
  );
}

/** Linhas de lugar em shimmer (mesma altura e estrutura do item real). */
function PlacesListSkeleton() {
  return (
    <div className="flex flex-col gap-3" aria-busy aria-label="Carregando lugares">
      <Skeleton className="h-12 w-full rounded-2xl" />
      {[0, 1, 2].map((i) => (
        <div key={i} className="flex items-center gap-3 rounded-2xl bg-white p-2.5">
          <Skeleton className="h-[72px] w-[72px] flex-shrink-0 rounded-xl" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-4 w-2/5" />
            <Skeleton className="h-3 w-1/4" />
            <Skeleton className="h-3 w-1/2" />
          </div>
        </div>
      ))}
    </div>
  );
}

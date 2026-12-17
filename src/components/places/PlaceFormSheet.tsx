import { useEffect, useRef, useState } from 'react';
import { X } from '@phosphor-icons/react';
import { toast } from 'sonner';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { Icon } from '@/components/ui/Icon';
import {
  DuplicatePlaceError,
  addVisitedPlace,
  getCountryName,
  getPlaceCoordinates,
  searchPlaceSuggestions,
  updateVisitedPlace,
  uploadPlacePhoto,
  type PlaceSuggestion,
} from '@/lib/visitedPlacesApi';
import { cn } from '@/lib/utils';
import { MAX_PLACE_MEMORY, MAX_PLACE_PHOTOS, type VisitedPlace, type VisitedPlaceInput } from '@/types/visitedPlace';
import { MonthPickerSheet } from './MonthPickerSheet';
import { formatVisitField } from './placeCover';

interface PlaceFormSheetProps {
  open: boolean;
  /** Presente = edição. */
  place?: VisitedPlace | null;
  onClose: () => void;
  onSaved: (place?: VisitedPlace) => void;
}

const emptyDraft = (): VisitedPlaceInput => ({ name: '', countryCode: '', lat: null, lng: null, visitedMonth: null, memory: '', photos: [] });

const draftFrom = (place?: VisitedPlace | null): VisitedPlaceInput =>
  place
    ? {
        name: place.name,
        countryCode: place.countryCode,
        lat: place.lat,
        lng: place.lng,
        visitedMonth: place.visitedAt ? place.visitedAt.slice(0, 7) : null,
        memory: place.memory,
        photos: place.photos,
      }
    : emptyDraft();

/** Campo do formulário (Figma): fundo #F6F6F6, 16px de padding, raio 12. */
const FIELD = 'flex w-full items-center gap-1 rounded-[12px] border border-[#F6F6F6] bg-[#F6F6F6] p-4';

/** Adicionar / editar lugar visitado. */
export function PlaceFormSheet({ open, place, onClose, onSaved }: PlaceFormSheetProps) {
  const isEdit = !!place;
  const [draft, setDraft] = useState<VisitedPlaceInput>(emptyDraft);
  const [query, setQuery] = useState('');
  const [suggestions, setSuggestions] = useState<PlaceSuggestion[]>([]);
  const [searching, setSearching] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [monthOpen, setMonthOpen] = useState(false);
  const searchSeq = useRef(0);

  // Reinicia o formulário sempre que abre.
  useEffect(() => {
    if (!open) return;
    const next = draftFrom(place);
    setDraft(next);
    setQuery(place ? `${place.name}, ${place.countryName}` : '');
    setSuggestions([]);
    setError(null);
  }, [open, place]);

  const patch = (changes: Partial<VisitedPlaceInput>) => setDraft((prev) => ({ ...prev, ...changes }));

  const handleQuery = (value: string) => {
    setQuery(value);
    setError(null);
    // Digitar de novo invalida o lugar escolhido.
    patch({ name: '', countryCode: '', lat: null, lng: null });
    const seq = ++searchSeq.current;
    if (value.trim().length < 2) { setSuggestions([]); setSearching(false); return; }
    setSearching(true);
    window.setTimeout(async () => {
      if (seq !== searchSeq.current) return;
      const found = await searchPlaceSuggestions(value);
      if (seq !== searchSeq.current) return;
      setSuggestions(found);
      setSearching(false);
    }, 300);
  };

  const pick = async (s: PlaceSuggestion) => {
    if (!s.countryCode) { setError('Não conseguimos identificar o país desse lugar. Tente outro.'); return; }
    searchSeq.current++;
    setSuggestions([]);
    setQuery(s.label);
    const coords = await getPlaceCoordinates(s.placeId);
    patch({ name: s.name, countryCode: s.countryCode, lat: coords?.lat ?? null, lng: coords?.lng ?? null });
  };

  const addPhotos = async (files: FileList | null) => {
    if (!files?.length) return;
    const room = MAX_PLACE_PHOTOS - draft.photos.length;
    setUploading(true);
    try {
      const urls = await Promise.all(Array.from(files).slice(0, room).map(uploadPlacePhoto));
      patch({ photos: [...draft.photos, ...urls] });
    } catch {
      toast.error('Não foi possível enviar a foto.');
    } finally {
      setUploading(false);
    }
  };

  const canSave = !!draft.name && !!draft.countryCode && !saving && !uploading;

  const save = async () => {
    if (!draft.name) { setError('Escolha um lugar da lista.'); return; }
    setSaving(true);
    try {
      if (place) {
        await updateVisitedPlace(place.id, draft);
        toast.success('Lugar atualizado');
        onSaved();
      } else {
        const created = await addVisitedPlace(draft);
        toast.success('Lugar adicionado');
        onSaved(created);
      }
      onClose();
    } catch (err) {
      if (err instanceof DuplicatePlaceError) setError(err.message);
      else toast.error('Não foi possível salvar. Tente novamente.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <BottomSheet
        open={open}
        onClose={onClose}
        maxHeight="94dvh"
        bodyClassName="px-4"
        title={
          <div className="-mx-1 flex flex-col gap-2">
            <h3 className="text-[22px] font-semibold leading-normal text-[#171F2C]">{isEdit ? 'Editar lugar' : 'Adicionar lugar'}</h3>
            <p className="text-[14px] font-medium leading-5 text-[#7F7F7F]">
              {isEdit ? 'Atualize as informações dessa viagem.' : 'Registre um destino que você já visitou para ele aparecer no seu mapa.'}
            </p>
          </div>
        }
        footer={
          <div className="px-4 pb-[calc(env(safe-area-inset-bottom)+12px)] pt-3">
            <button
              type="button"
              onClick={save}
              disabled={!canSave}
              className="h-12 w-full rounded-2xl bg-primary text-[16px] font-bold text-[#080B43] disabled:bg-[#F2F2F2] disabled:text-[#818181]"
            >
              {saving ? 'Salvando...' : isEdit ? 'Salvar alterações' : 'Adicionar lugar'}
            </button>
          </div>
        }
      >
        <div className="flex flex-col gap-4 pt-2">
          <div>
            <label className={cn(FIELD, error && 'border-destructive')}>
              <span className="min-w-0 flex-1">
                <span className="block text-[12px] font-medium leading-4 text-[#7F7F7F]">Lugar <span className="text-[#D00004]">*</span></span>
                <input
                  value={query}
                  onChange={(e) => handleQuery(e.target.value)}
                  placeholder="Busque uma cidade ou ponto turístico"
                  className="mt-1 block h-4 w-full bg-transparent text-[14px] font-medium leading-4 text-[#171F2C] outline-none placeholder:text-[#646464]"
                />
              </span>
              <Icon name="search" size={16} className="flex-shrink-0 text-[#141530]" />
            </label>
            {error && <p className="mt-1.5 px-1 text-[12px] text-[#D00004]">{error}</p>}
            {(searching || suggestions.length > 0) && (
              <ul className="mt-2 overflow-hidden rounded-[12px] border border-[#EDEDED] bg-white">
                {searching && suggestions.length === 0 && <li className="px-4 py-3 text-[13px] text-[#646464]">Buscando...</li>}
                {suggestions.map((s) => (
                  <li key={s.placeId}>
                    <button type="button" onClick={() => pick(s)} className="flex w-full items-center gap-3 px-4 py-3 text-left active:bg-[#F6F6F6]">
                      <Icon name="location_on" size={16} className="flex-shrink-0 text-[#141530]" />
                      <span className="min-w-0">
                        <span className="block truncate text-[14px] font-medium text-[#171F2C]">{s.name}</span>
                        <span className="block truncate text-[12px] text-[#7F7F7F]">{s.countryCode ? getCountryName(s.countryCode) : s.label}</span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <button type="button" onClick={() => setMonthOpen(true)} className={cn(FIELD, 'text-left')}>
            <span className="min-w-0 flex-1">
              <span className="block text-[12px] font-medium leading-4 text-[#7F7F7F]">Data da visita</span>
              <span className={cn('mt-1 block h-4 text-[14px] font-medium leading-4', draft.visitedMonth ? 'text-[#171F2C]' : 'text-[#646464]')}>
                {draft.visitedMonth ? formatVisitField(draft.visitedMonth) : 'Mês e ano'}
              </span>
            </span>
            <Icon name="calendar_today" size={16} className="flex-shrink-0 text-[#141530]" />
          </button>

          <div className="flex flex-col gap-2">
            <span className="text-[12px] font-medium leading-5 text-[#646464]">Fotos (opcional)</span>
            <div className="flex flex-wrap gap-2">
              {draft.photos.map((url) => (
                <div key={url} className="relative h-[72px] w-[72px]">
                  <img src={url} alt="" className="h-full w-full rounded-[12px] object-cover" />
                  <button
                    type="button"
                    aria-label="Remover foto"
                    onClick={() => patch({ photos: draft.photos.filter((p) => p !== url) })}
                    className="absolute -right-1.5 -top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-[#141530] text-white"
                  >
                    <X size={12} weight="bold" color="#FFFFFF" />
                  </button>
                </div>
              ))}
              {draft.photos.length < MAX_PLACE_PHOTOS && (
                <label className="flex h-[72px] w-[72px] cursor-pointer items-center justify-center rounded-[12px] border border-dashed border-[#C4C4C4] bg-[#F4F4F4]">
                  {uploading ? <span className="h-5 w-5 animate-spin rounded-full border-b-2 border-primary" /> : <Icon name="photo_camera" size={24} className="text-[#141530]" />}
                  <input type="file" accept="image/*" multiple className="hidden" onChange={(e) => { addPhotos(e.target.files); e.target.value = ''; }} />
                </label>
              )}
            </div>
          </div>

          <div className="flex flex-col gap-2">
            <label className="flex h-[160px] flex-col gap-1 rounded-[12px] bg-[#F6F6F6] p-4">
              <span className="text-[12px] font-medium leading-4 text-[#7F7F7F]">Memória da viagem</span>
              <textarea
                value={draft.memory}
                onChange={(e) => patch({ memory: e.target.value.slice(0, MAX_PLACE_MEMORY) })}
                placeholder="Conte o que mais marcou essa viagem..."
                className="min-h-0 w-full flex-1 resize-none bg-transparent text-[14px] font-medium leading-4 text-[#171F2C] outline-none placeholder:text-[#646464]"
              />
            </label>
            <span className="px-4 text-[12px] font-medium text-[#646464]">{draft.memory.length}/{MAX_PLACE_MEMORY}</span>
          </div>
        </div>
      </BottomSheet>

      <MonthPickerSheet
        open={monthOpen}
        value={draft.visitedMonth}
        onClose={() => setMonthOpen(false)}
        onSelect={(month) => { patch({ visitedMonth: month }); setMonthOpen(false); }}
      />
    </>
  );
}

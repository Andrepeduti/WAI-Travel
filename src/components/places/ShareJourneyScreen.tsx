import { DownloadSimple, InstagramLogo, TiktokLogo, WhatsappLogo, type Icon as PhosphorIcon } from '@phosphor-icons/react';
import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { BackButton } from '@/components/ui/BackButton';
import type { VisitedPlacesStats } from '@/hooks/useVisitedPlaces';
import { cn } from '@/lib/utils';
import type { VisitedPlace } from '@/types/visitedPlace';
import {
  canvasToBlob,
  computeTopCountries,
  createShareTemplates,
  loadPhoto,
  loadShareAssets,
  renderTemplate,
  STORY_W,
  type ShareTemplate,
  type ShareTemplateData,
} from '@/lib/shareTemplates';

interface ShareJourneyScreenProps {
  places: VisitedPlace[];
  stats: VisitedPlacesStats;
  onBack: () => void;
}

interface RenderedTemplate {
  template: ShareTemplate;
  data: ShareTemplateData;
  url: string;
  thumb: string;
}

const PREVIEW_W = 270;
const THUMB_W = 56;
const FILE_NAME = 'minha-jornada-wai.png';

/** "Compartilhar": preview 9:16, seletor de template e ações de envio da imagem gerada. */
export function ShareJourneyScreen({ places: visited, stats, onBack }: ShareJourneyScreenProps) {
  const [rendered, setRendered] = useState<RenderedTemplate[]>([]);
  const [selectedId, setSelectedId] = useState('globe');
  const [busy, setBusy] = useState(false);
  const { percent, places, countries } = stats;

  const topCountries = useMemo(() => computeTopCountries(visited), [visited]);

  // Colagem: lugares com foto primeiro (mais recentes antes), completando com os sem foto.
  const collagePlaces = useMemo(() => {
    const byRecent = [...visited].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return [...byRecent.filter((p) => p.photos.length), ...byRecent.filter((p) => !p.photos.length)].slice(0, 4);
  }, [visited]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const [assets, images] = await Promise.all([
        loadShareAssets(),
        Promise.all(collagePlaces.map((p) => (p.photos[0] ? loadPhoto(p.photos[0]) : Promise.resolve(null)))),
      ]);
      if (cancelled) return;
      const collage = collagePlaces.map((p, i) => ({ name: p.name, image: images[i] }));
      const data: ShareTemplateData = { percent, places, countries, topCountries, collage };
      // Prévia e miniatura geradas no tamanho exato da tela (px CSS × densidade): sem redimensionar, o texto fica nítido.
      const dpr = window.devicePixelRatio || 1;
      setRendered(createShareTemplates(assets).map((template) => ({
        template,
        data,
        url: renderTemplate(template, data, (PREVIEW_W * dpr) / STORY_W).toDataURL('image/png'),
        thumb: renderTemplate(template, data, (THUMB_W * dpr) / STORY_W).toDataURL('image/png'),
      })));
    })().catch(() => { if (!cancelled) toast.error('Não foi possível gerar a imagem.'); });
    return () => { cancelled = true; };
  }, [percent, places, countries, topCountries, collagePlaces]);

  const current = useMemo(() => rendered.find((r) => r.template.id === selectedId) ?? rendered[0], [rendered, selectedId]);

  const getFile = async () => new File([await canvasToBlob(renderTemplate(current.template, current.data))], FILE_NAME, { type: 'image/png' });

  const save = async () => {
    const url = URL.createObjectURL(await canvasToBlob(renderTemplate(current.template, current.data)));
    const a = document.createElement('a');
    a.href = url;
    a.download = FILE_NAME;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast.success('Imagem salva');
  };

  // Instagram, TikTok e WhatsApp recebem a imagem pela folha de compartilhamento do sistema.
  const shareImage = async () => {
    const file = await getFile();
    if (navigator.canShare?.({ files: [file] })) {
      try {
        await navigator.share({ files: [file] });
      } catch { /* compartilhamento cancelado */ }
      return;
    }
    await save();
    toast.message('Imagem salva. Agora é só postar no app.');
  };

  const run = (action: () => Promise<void>) => async () => {
    if (!current || busy) return;
    setBusy(true);
    try { await action(); } catch { toast.error('Não foi possível compartilhar.'); } finally { setBusy(false); }
  };

  const actions: { key: string; label: string; icon: PhosphorIcon; onClick: () => Promise<void> }[] = [
    { key: 'stories', label: 'Stories', icon: InstagramLogo, onClick: shareImage },
    { key: 'tiktok', label: 'TikTok', icon: TiktokLogo, onClick: shareImage },
    { key: 'whatsapp', label: 'WhatsApp', icon: WhatsappLogo, onClick: shareImage },
    { key: 'save', label: 'Salvar', icon: DownloadSimple, onClick: save },
  ];

  return (
    <div className="flex min-h-[100dvh] flex-col bg-[#F3F3F3] px-6" style={{ paddingBottom: 'max(24px, env(safe-area-inset-bottom))' }}>
      <div className="flex items-center gap-3 pb-4" style={{ paddingTop: 'calc(max(16px, env(safe-area-inset-top)) + 12px)' }}>
        <BackButton onClick={onBack} className="-ml-2" />
        <h1 className="text-[20px] font-bold text-[#171F2C]">Compartilhar</h1>
      </div>

      <div className="mx-auto mt-2 h-[480px] w-[270px] flex-shrink-0 overflow-hidden rounded-[20px] shadow-[0_12px_16px_rgba(23,26,54,0.18)]">
        {current && <img src={current.url} alt={`Prévia do template ${current.template.label}`} className="h-full w-full" draggable={false} />}
      </div>

      <p className="mt-5 text-[14px] font-semibold text-[#171936]">Escolha o template</p>
      <div className="mt-3 flex gap-2.5 overflow-x-auto pb-1">
        {rendered.map(({ template, thumb }) => {
          const active = current?.template.id === template.id;
          return (
            <button
              key={template.id}
              type="button"
              onClick={() => setSelectedId(template.id)}
              aria-label={`Template ${template.label}`}
              aria-pressed={active}
              className={cn('h-[100px] w-14 flex-shrink-0 overflow-hidden rounded-[10px] border', active ? 'border-[2.5px] border-[#9DCC36]' : 'border-[#E7E7EE]')}
            >
              <img src={thumb} alt="" className="h-full w-full object-cover" draggable={false} />
            </button>
          );
        })}
      </div>

      <div className="mt-auto flex justify-between pt-6">
        {actions.map(({ key, label, icon: ActionIcon, onClick }) => (
          <button key={key} type="button" onClick={run(onClick)} disabled={!current || busy} className="flex flex-col items-center gap-1.5 active:opacity-70 disabled:opacity-50">
            <span className="flex h-12 w-12 items-center justify-center rounded-full border border-[#E7E7EE] bg-white">
              <ActionIcon size={22} className="text-[#171936]" />
            </span>
            <span className="text-[12px] font-medium text-[#171936]">{label}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

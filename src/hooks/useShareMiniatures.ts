import { useEffect, useMemo, useState } from 'react';
import type { VisitedPlacesStats } from '@/hooks/useVisitedPlaces';
import { computeTopCountries, createShareTemplates, loadShareAssets, renderTemplate, STORY_W } from '@/lib/shareTemplates';
import type { VisitedPlace } from '@/types/visitedPlace';

// Templates que cabem na miniatura do card (a colagem e o passaporte dependem de fotos/carimbos).
const MINI_IDS = ['globe', 'numbers', 'top-destinations'];
const MINI_W = 16;

/** Miniaturas reais dos templates, com os números atuais do usuário, para o card de resumo. */
export function useShareMiniatures(places: VisitedPlace[], stats: VisitedPlacesStats, enabled: boolean) {
  const [urls, setUrls] = useState<string[]>([]);
  const topCountries = useMemo(() => computeTopCountries(places), [places]);
  const { percent, places: placeCount, countries } = stats;

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    loadShareAssets()
      .then((assets) => {
        if (cancelled) return;
        const data = { percent, places: placeCount, countries, topCountries, collage: [] };
        const scale = (MINI_W * 3 * (window.devicePixelRatio || 1)) / STORY_W;
        setUrls(
          createShareTemplates(assets)
            .filter((t) => MINI_IDS.includes(t.id))
            .map((t) => renderTemplate(t, data, scale).toDataURL('image/png')),
        );
      })
      .catch(() => { /* sem miniaturas: o card segue funcionando */ });
    return () => { cancelled = true; };
  }, [enabled, percent, placeCount, countries, topCountries]);

  return urls;
}

import { useCallback, useEffect, useMemo, useState } from 'react';
import { getVisitedPlaces, PLACES_CHANGED_EVENT } from '@/lib/visitedPlacesApi';
import { WORLD_COUNTRIES_TOTAL, type VisitedPlace } from '@/types/visitedPlace';

export interface VisitedPlacesStats {
  places: number;
  countries: number;
  /** 0–100, arredondado. */
  percent: number;
}

export const computeStats = (places: VisitedPlace[]): VisitedPlacesStats => {
  const countries = new Set(places.map((p) => p.countryCode)).size;
  return {
    places: places.length,
    countries,
    percent: Math.min(100, Math.round((countries / WORLD_COUNTRIES_TOTAL) * 100)),
  };
};

/** Lugares visitados de um usuário; recarrega quando o próprio usuário adiciona/edita/remove. */
export function useVisitedPlaces(userId: string) {
  const [places, setPlaces] = useState<VisitedPlace[]>([]);
  const [loading, setLoading] = useState(!!userId);

  const load = useCallback(async () => {
    if (!userId) return;
    setPlaces(await getVisitedPlaces(userId));
    setLoading(false);
  }, [userId]);

  useEffect(() => {
    load();
    window.addEventListener(PLACES_CHANGED_EVENT, load);
    return () => window.removeEventListener(PLACES_CHANGED_EVENT, load);
  }, [load]);

  const stats = useMemo(() => computeStats(places), [places]);

  return { places, stats, loading, reload: load };
}

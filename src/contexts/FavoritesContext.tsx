import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { useAuth } from '@/contexts/AuthContext';
import {
  addFavorite as apiAddFavorite,
  isItineraryUuid,
  listFavoriteIds,
  removeFavorite as apiRemoveFavorite,
} from '@/lib/favoritesApi';

interface FavoritesContextType {
  /** Salva/remove o roteiro (uuid) nos favoritos do usuário, direto no banco. */
  toggleFavorite: (itineraryId: string) => void;
  isFavorite: (itineraryId: string | number | null | undefined) => boolean;
  count: number;
  /** true depois que a lista do servidor foi carregada. */
  ready: boolean;
}

export const FAVORITES_LIST_QUERY_KEY = 'favorite-itineraries';

const FavoritesContext = createContext<FavoritesContextType | undefined>(undefined);

/**
 * A fonte da verdade é a tabela `favorites`. O estado local é só um espelho
 * (ids) carregado do servidor ao logar, atualizado de forma otimista a cada
 * toque no coração e revertido se o banco recusar.
 */
export function FavoritesProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const queryClient = useQueryClient();
  const [ids, setIds] = useState<Set<string>>(() => new Set());
  const [ready, setReady] = useState(false);

  useEffect(() => {
    setIds(new Set());
    setReady(false);
    if (!userId) return;

    let cancelled = false;
    listFavoriteIds()
      .then((remote) => {
        if (cancelled) return;
        setIds(new Set(remote));
        setReady(true);
      })
      .catch((err) => console.error('[FavoritesContext] sync failed', err));
    return () => {
      cancelled = true;
    };
  }, [userId]);

  const toggleFavorite = useCallback(
    (itineraryId: string) => {
      if (!userId || !isItineraryUuid(itineraryId)) return;

      const wasFavorite = ids.has(itineraryId);
      const apply = (on: boolean) =>
        setIds((prev) => {
          const next = new Set(prev);
          if (on) next.add(itineraryId);
          else next.delete(itineraryId);
          return next;
        });

      apply(!wasFavorite);
      (wasFavorite ? apiRemoveFavorite(itineraryId) : apiAddFavorite(itineraryId))
        .then(() => queryClient.invalidateQueries({ queryKey: [FAVORITES_LIST_QUERY_KEY] }))
        .catch(() => {
          apply(wasFavorite);
          toast.error(wasFavorite ? 'Não foi possível remover dos favoritos' : 'Não foi possível salvar nos favoritos');
        });
    },
    [ids, userId, queryClient],
  );

  const isFavorite = useCallback(
    (itineraryId: string | number | null | undefined) => typeof itineraryId === 'string' && ids.has(itineraryId),
    [ids],
  );

  const value = useMemo(
    () => ({ toggleFavorite, isFavorite, count: ids.size, ready }),
    [toggleFavorite, isFavorite, ids, ready],
  );

  return <FavoritesContext.Provider value={value}>{children}</FavoritesContext.Provider>;
}

export function useFavorites() {
  const ctx = useContext(FavoritesContext);
  if (!ctx) throw new Error('useFavorites must be used within FavoritesProvider');
  return ctx;
}

import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { useLoadFailure } from '@/hooks/useLoadFailure';
import { toRequestError } from '@/lib/loadError';

type NotificationsClient = typeof supabase & { from: (table: string) => any };

const db = supabase as NotificationsClient;

export interface AppNotification {
  id: string;
  user_id: string;
  actor_id: string | null;
  type: string;
  title: string;
  body: string;
  metadata: Record<string, unknown> | null;
  read_at: string | null;
  created_at: string;
}

export function useNotifications() {
  const { user } = useAuth();
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [loading, setLoading] = useState(true);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const requestRef = useRef(0); // só a última busca pedida vale

  const load = useCallback(async () => {
    if (!user) return;
    const request = ++requestRef.current;
    const { data, error: fetchError, status } = await db.from('notifications')
      .select('*')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false })
      .limit(50);
    if (request !== requestRef.current) return;
    if (fetchError) {
      console.error('[useNotifications] fetch failed', fetchError);
      setError(toRequestError(fetchError, status));
    } else {
      setNotifications((data ?? []) as AppNotification[]);
      setError(null);
      setLoaded(true);
    }
    setLoading(false);
  }, [user]);

  const failure = useLoadFailure({ data: loaded || undefined, isError: !!error, error, refetch: load });

  useEffect(() => {
    if (!user) {
      setNotifications([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    void load();

    const channel = supabase
      .channel(`notifications:${user.id}:${Math.random().toString(36).slice(2)}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'notifications', filter: `user_id=eq.${user.id}` },
        (payload) => {
          setNotifications((prev) => [payload.new as AppNotification, ...prev]);
        },
      )
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'notifications', filter: `user_id=eq.${user.id}` },
        (payload) => {
          const updated = payload.new as AppNotification;
          setNotifications((prev) => prev.map((item) => item.id === updated.id ? updated : item));
        },
      )
      .subscribe();

    return () => {
      requestRef.current += 1;
      supabase.removeChannel(channel);
    };
  }, [user, load]);

  const markAsRead = async (id: string) => {
    setNotifications((prev) => prev.map((item) => item.id === id ? { ...item, read_at: item.read_at ?? new Date().toISOString() } : item));
    const { error } = await db.from('notifications')
      .update({ read_at: new Date().toISOString() })
      .eq('id', id)
      .eq('user_id', user?.id);
    if (error) console.error('[useNotifications] mark read failed', error);
  };

  return {
    notifications,
    loading,
    failure,
    unreadCount: notifications.filter((item) => !item.read_at).length,
    markAsRead,
  };
}
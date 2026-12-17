import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { BackButton } from '@/components/ui/BackButton';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { ConfirmSheet } from '@/components/ui/ConfirmSheet';
import { Icon } from '@/components/ui/Icon';
import { Skeleton } from '@/components/ui/skeleton';
import { UserAvatar } from '@/components/ui/UserAvatar';
import { useAuth } from '@/contexts/AuthContext';
import { formatCount } from '@/lib/formatCount';
import { cn } from '@/lib/utils';
import {
  FollowListEntry,
  blockProfile,
  followProfile,
  getFollowers,
  getFollowing,
  getMyFollowingSet,
  removeFollower,
  reportProfile,
  unfollowProfile,
} from '@/lib/socialInteractions';

type Tab = 'followers' | 'following';

interface FollowListScreenProps {
  /** userId do dono do perfil que está sendo visualizado. */
  profileUserId: string;
  /** Nome exibido no cabeçalho. */
  profileLabel: string;
  initialTab: Tab;
  /** Contagens reais do perfil, exibidas nas abas enquanto a lista carrega. */
  initialFollowersCount?: string | number;
  initialFollowingCount?: string | number;
  onBack: () => void;
}

/** Ação aberta sobre uma pessoa da lista. */
type EntryAction =
  | { kind: 'unfollow'; entry: FollowListEntry }
  | { kind: 'remove-follower'; entry: FollowListEntry }
  | { kind: 'moderate'; entry: FollowListEntry }
  | { kind: 'block'; entry: FollowListEntry }
  | { kind: 'report'; entry: FollowListEntry };

const TAB_LABEL: Record<Tab, string> = { followers: 'Seguidores', following: 'Seguindo' };
const LONG_PRESS_MS = 500;

const toNumber = (value: string | number | undefined) => {
  const n = Number(value);
  return Number.isFinite(n) ? n : undefined;
};

export function FollowListScreen({
  profileUserId,
  profileLabel,
  initialTab,
  initialFollowersCount,
  initialFollowingCount,
  onBack,
}: FollowListScreenProps) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const myId = user?.id || null;
  const isMyProfile = myId === profileUserId;

  const [tab, setTab] = useState<Tab>(initialTab);
  const [lists, setLists] = useState<Record<Tab, FollowListEntry[]>>({ followers: [], following: [] });
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [iFollow, setIFollow] = useState<Set<string>>(new Set());
  const [busyIds, setBusyIds] = useState<Set<string>>(new Set());
  const [removedIds, setRemovedIds] = useState<Set<string>>(new Set());
  const [action, setAction] = useState<EntryAction | null>(null);

  const longPressTimer = useRef<number | null>(null);
  const longPressFired = useRef(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      const [followers, following] = await Promise.all([getFollowers(profileUserId), getFollowing(profileUserId)]);
      if (cancelled) return;
      setLists({ followers, following });
      const ids = new Set([...followers, ...following].map((e) => e.userId).filter((id) => id && id !== myId));
      const mine = await getMyFollowingSet(Array.from(ids));
      if (cancelled) return;
      setIFollow(mine);
      setLoading(false);
    })();
    return () => { cancelled = true; };
  }, [profileUserId, myId]);

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return lists[tab]
      .filter((e) => !removedIds.has(e.userId))
      .filter((e) => !q || e.name.toLowerCase().includes(q) || e.username.toLowerCase().includes(q));
  }, [lists, tab, search, removedIds]);

  const tabCount = (t: Tab) => {
    if (loading) return toNumber(t === 'followers' ? initialFollowersCount : initialFollowingCount);
    return lists[t].filter((e) => !removedIds.has(e.userId)).length;
  };

  // ===== Ações =====

  /** Executa uma ação sobre `entry` marcando a linha como ocupada e fechando o sheet. */
  const run = async (entry: FollowListEntry, task: () => Promise<void>, fallbackError: string) => {
    setBusyIds((prev) => new Set(prev).add(entry.userId));
    try {
      await task();
    } catch (error) {
      toast.error((error as Error)?.message || fallbackError);
    } finally {
      setBusyIds((prev) => {
        const next = new Set(prev);
        next.delete(entry.userId);
        return next;
      });
      setAction(null);
    }
  };

  const forgetEntry = (id: string) => setRemovedIds((prev) => new Set(prev).add(id));
  const stopFollowing = (id: string) =>
    setIFollow((prev) => {
      const next = new Set(prev);
      next.delete(id);
      return next;
    });

  const follow = (entry: FollowListEntry) =>
    run(entry, async () => {
      await followProfile(entry.userId);
      setIFollow((prev) => new Set(prev).add(entry.userId));
    }, 'Não foi possível seguir');

  const unfollow = (entry: FollowListEntry) =>
    run(entry, async () => {
      await unfollowProfile(entry.userId);
      stopFollowing(entry.userId);
      if (isMyProfile && tab === 'following') forgetEntry(entry.userId);
      toast.success('Você deixou de seguir');
    }, 'Não foi possível deixar de seguir');

  const dropFollower = (entry: FollowListEntry) =>
    run(entry, async () => {
      await removeFollower(entry.userId);
      forgetEntry(entry.userId);
      toast.success('Seguidor removido');
    }, 'Não foi possível remover');

  const block = (entry: FollowListEntry) =>
    run(entry, async () => {
      await blockProfile(entry.userId);
      forgetEntry(entry.userId);
      stopFollowing(entry.userId);
      toast.success('Perfil bloqueado');
    }, 'Não foi possível bloquear');

  const report = (entry: FollowListEntry) =>
    run(entry, async () => {
      await reportProfile(entry.userId);
      toast.success('Denúncia enviada');
    }, 'Não foi possível denunciar');

  const handleFollowButton = (entry: FollowListEntry) => {
    if (!myId) { toast.error('Faça login para continuar'); return; }
    if (iFollow.has(entry.userId)) setAction({ kind: 'unfollow', entry });
    else follow(entry);
  };

  // ===== Pressionar e segurar abre moderação =====

  const startLongPress = (entry: FollowListEntry) => {
    if (entry.userId === myId) return;
    longPressFired.current = false;
    if (longPressTimer.current) window.clearTimeout(longPressTimer.current);
    longPressTimer.current = window.setTimeout(() => {
      longPressFired.current = true;
      try { navigator.vibrate?.(20); } catch { /* sem suporte a vibração */ }
      setAction({ kind: 'moderate', entry });
    }, LONG_PRESS_MS);
  };

  const cancelLongPress = () => {
    if (longPressTimer.current) window.clearTimeout(longPressTimer.current);
    longPressTimer.current = null;
  };

  const goToProfile = (entry: FollowListEntry) => {
    if (longPressFired.current) { longPressFired.current = false; return; }
    const handle = entry.username.replace(/^@/, '');
    if (!handle) return;
    navigate(`/u/${handle}`, {
      state: { friend: { userId: entry.userId, name: entry.name, username: entry.username, avatar: entry.avatar, location: entry.location, bio: entry.bio } },
    });
  };

  const backToModerate = (entry: FollowListEntry) => setAction({ kind: 'moderate', entry });
  const closeAction = () => setAction(null);
  const entryHandle = action?.entry.username ?? '';

  return (
    <div className="flex min-h-[100dvh] w-full flex-col bg-[#F3F3F3]">
      <div className="flex items-center gap-3 px-4 pb-3" style={{ paddingTop: 'calc(max(16px, env(safe-area-inset-top)) + 12px)' }}>
        <BackButton onClick={onBack} />
        <h1 className="truncate text-[20px] font-bold text-[#141530]">{profileLabel}</h1>
      </div>

      <div className="px-4">
        <div role="tablist" className="flex rounded-full bg-white p-1">
          {(['followers', 'following'] as Tab[]).map((t) => {
            const count = tabCount(t);
            const active = tab === t;
            return (
              <button
                key={t}
                role="tab"
                aria-selected={active}
                onClick={() => { setTab(t); setSearch(''); }}
                className={cn(
                  'h-10 flex-1 rounded-full text-[14px] font-semibold transition-colors',
                  active ? 'bg-[#141530] text-white' : 'text-[#141530]',
                )}
              >
                {TAB_LABEL[t]}{count !== undefined && ` · ${formatCount(count)}`}
              </button>
            );
          })}
        </div>

        <label className="mt-3 flex h-12 items-center gap-3 rounded-2xl bg-white px-4">
          <Icon name="search" size={18} className="text-[#4A4B63]" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={`Buscar ${TAB_LABEL[tab].toLowerCase()}`}
            className="flex-1 bg-transparent text-[16px] text-[#141530] outline-none placeholder:text-muted-foreground"
          />
        </label>
      </div>

      {loading ? (
        <FollowListRowsSkeleton />
      ) : visible.length === 0 ? (
        <div className="flex flex-col items-center gap-2 px-4 py-12">
          <span className="flex h-14 w-14 items-center justify-center rounded-full bg-white">
            <Icon name="group" size={22} className="text-muted-foreground" />
          </span>
          <p className="text-center text-[14px] text-muted-foreground">
            {search.trim()
              ? 'Nenhum resultado para essa busca'
              : tab === 'followers' ? 'Sem seguidores ainda' : 'Não está seguindo ninguém ainda'}
          </p>
        </div>
      ) : (
        <ul className="flex flex-col gap-1 px-4 pb-8 pt-3">
          {visible.map((entry) => {
            const isMe = entry.userId === myId;
            const following = iFollow.has(entry.userId);
            return (
              <li key={entry.userId} className="flex items-center gap-3 py-2">
                <button
                  onClick={() => goToProfile(entry)}
                  onPointerDown={() => startLongPress(entry)}
                  onPointerUp={cancelLongPress}
                  onPointerLeave={cancelLongPress}
                  onPointerCancel={cancelLongPress}
                  onContextMenu={(e) => { e.preventDefault(); if (!isMe) setAction({ kind: 'moderate', entry }); }}
                  className="flex min-w-0 flex-1 select-none items-center gap-3 text-left active:opacity-70"
                  style={{ WebkitTouchCallout: 'none', WebkitUserSelect: 'none' }}
                >
                  <UserAvatar src={entry.avatar} alt={entry.name} size={48} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[16px] font-semibold text-[#141530]">{entry.name}</p>
                    <p className="truncate text-[13px] text-muted-foreground">{entry.username}</p>
                  </div>
                </button>

                {!isMe && (
                  <button
                    disabled={busyIds.has(entry.userId)}
                    onClick={() => handleFollowButton(entry)}
                    className={cn(
                      'h-9 w-[104px] flex-shrink-0 rounded-full text-[13px] font-bold active:opacity-70 disabled:opacity-60',
                      following ? 'border border-[#141530] text-[#141530]' : 'bg-primary text-[#080B43]',
                    )}
                  >
                    {following ? 'Seguindo' : 'Seguir'}
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {action?.kind === 'unfollow' && (
        <ConfirmSheet
          open
          title={`Deixar de seguir ${entryHandle}?`}
          description="Você não vai mais ver os novos roteiros e lugares dela no seu feed. Dá pra seguir de novo quando quiser."
          confirmLabel="Deixar de seguir"
          onConfirm={() => unfollow(action.entry)}
          onClose={closeAction}
        />
      )}
      {action?.kind === 'remove-follower' && (
        <ConfirmSheet
          open
          title="Remover seguidor?"
          description={`${action.entry.name} deixará de te seguir e não verá mais suas atualizações no feed.`}
          confirmLabel="Remover"
          onConfirm={() => dropFollower(action.entry)}
          onClose={closeAction}
        />
      )}
      {action?.kind === 'block' && (
        <ConfirmSheet
          open
          title={`Bloquear ${entryHandle}?`}
          description="Ela não vai conseguir ver seu perfil, seus lugares nem te encontrar na busca. Ela não será avisada. Vocês deixam de se seguir."
          confirmLabel="Bloquear"
          onConfirm={() => block(action.entry)}
          onClose={() => backToModerate(action.entry)}
        />
      )}
      {action?.kind === 'report' && (
        <ConfirmSheet
          open
          title="Denunciar perfil?"
          description={`Nossa equipe vai revisar o perfil de ${action.entry.name}.`}
          confirmLabel="Denunciar"
          onConfirm={() => report(action.entry)}
          onClose={() => backToModerate(action.entry)}
        />
      )}
      {action?.kind === 'moderate' && (
        <BottomSheet open onClose={closeAction} title="Mais opções">
          <ul className="divide-y divide-border/60">
            {isMyProfile && tab === 'followers' && (
              <ModerateRow icon="close" label="Remover seguidor" onClick={() => setAction({ kind: 'remove-follower', entry: action.entry })} />
            )}
            <ModerateRow icon="flag" label="Denunciar perfil" danger onClick={() => setAction({ kind: 'report', entry: action.entry })} />
            <ModerateRow icon="block" label={`Bloquear ${entryHandle}`} danger onClick={() => setAction({ kind: 'block', entry: action.entry })} />
          </ul>
        </BottomSheet>
      )}
    </div>
  );
}

function ModerateRow({ icon, label, danger, onClick }: { icon: string; label: string; danger?: boolean; onClick: () => void }) {
  return (
    <li>
      <button
        type="button"
        onClick={onClick}
        className={cn('flex w-full items-center gap-3 py-4 text-left text-[16px] font-medium active:opacity-70', danger ? 'text-destructive' : 'text-[#141530]')}
      >
        <Icon name={icon} size={22} />
        <span className="truncate">{label}</span>
      </button>
    </li>
  );
}

export default FollowListScreen;

/** Linhas de pessoas em shimmer (mesma estrutura das linhas reais). */
export function FollowListRowsSkeleton() {
  return (
    <ul className="flex flex-col gap-1 px-4 pt-3" aria-busy aria-label="Carregando lista">
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <li key={i} className="flex items-center gap-3 py-2">
          <Skeleton className="h-12 w-12 flex-shrink-0 rounded-full" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-4 w-2/5" />
            <Skeleton className="h-3 w-1/4" />
          </div>
          <Skeleton className="h-9 w-[104px] flex-shrink-0 rounded-full" />
        </li>
      ))}
    </ul>
  );
}

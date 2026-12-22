import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { toast } from 'sonner';
import { Icon } from '@/components/ui/Icon';
import { BackButton } from '@/components/ui/BackButton';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { NotificationListSkeleton } from '@/components/ui/LoadingShimmers';
import { NotificationItem } from '@/components/notifications/NotificationItem';
import { ItineraryReviewSheet } from '@/components/purchases/ItineraryReviewSheet';
import { useNotifications, type AppNotification } from '@/hooks/use-notifications';
import { useAuth } from '@/contexts/AuthContext';
import { acceptInvite, declineInvite } from '@/lib/itineraryMembersApi';
import { describeNotification, type NotificationTarget } from '@/lib/notificationCatalog';
import { getUserPurchases, type PurchasedItineraryView } from '@/lib/purchasesApi';
import { LoadErrorScreen } from '@/components/errors/LoadErrorScreen';
import { supabase } from '@/integrations/supabase/client';

type Filter = 'all' | 'unread';
type InviteStatus = 'accepted' | 'declined';

interface NotificationsScreenProps {
  onBack: () => void;
  /** Abre o destino da notificação (mesmo roteamento usado pelo push). */
  onOpenTarget: (target: NotificationTarget) => void;
}

/** "há 2 min", "há 3 h", "ontem", "há 4 dias", "12 dez". */
export function formatNotificationTime(createdAt: string, now = Date.now()): string {
  const date = new Date(createdAt);
  const minutes = Math.floor((now - date.getTime()) / 60000);
  if (minutes < 1) return 'agora';
  if (minutes < 60) return `há ${minutes} min`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `há ${hours} h`;
  const days = Math.floor(hours / 24);
  if (days === 1) return 'ontem';
  if (days < 7) return `há ${days} dias`;
  return format(date, "d 'de' MMM", { locale: ptBR });
}

export function NotificationsScreen({ onBack, onOpenTarget }: NotificationsScreenProps) {
  const { notifications, markAsRead, loading, failure: loadFailure } = useNotifications();
  const { session } = useAuth();
  const [filter, setFilter] = useState<Filter>('all');
  const [inviteResponses, setInviteResponses] = useState<Record<string, InviteStatus>>({});
  const [reviewing, setReviewing] = useState<PurchasedItineraryView | null>(null);
  const [rating, setRating] = useState(0);

  // Compras do usuário: necessárias para abrir o sheet "Como foi sua experiência?".
  const { data: purchases } = useQuery({
    queryKey: ['user-purchases'],
    queryFn: getUserPurchases,
    enabled: notifications.some((n) => n.type === 'review_request'),
  });

  const rows = useMemo(
    () => notifications.map((item) => ({ item, view: describeNotification(item) })),
    [notifications],
  );
  const visibleRows = filter === 'unread' ? rows.filter(({ item }) => !item.read_at) : rows;

  const openReview = (itineraryId: string) => {
    const purchase = purchases?.find((p) => p.itineraryId === itineraryId);
    if (!purchase) {
      onOpenTarget({ kind: 'purchases' });
      return;
    }
    setRating(purchase.rating ?? 0);
    setReviewing(purchase);
  };

  const inviteStatusOf = (item: AppNotification): InviteStatus | null =>
    inviteResponses[item.id] ?? (item.metadata?.status as InviteStatus | undefined) ?? null;

  const handleClick = (item: AppNotification, target: NotificationTarget) => {
    if (!item.read_at) void markAsRead(item.id);
    if (target.kind === 'none') return;
    if (target.kind === 'review') {
      openReview(target.itineraryId);
      return;
    }
    // Convite pendente: só abre o roteiro depois de aceitar.
    if (item.type === 'itinerary_invite') {
      const status = inviteStatusOf(item);
      if (!status) {
        toast('Aceite o convite para acessar o roteiro.');
        return;
      }
      if (status === 'declined') return;
    }
    onOpenTarget(target);
  };

  const respondInvite = async (item: AppNotification, action: InviteStatus) => {
    if (!item.read_at) void markAsRead(item.id);
    setInviteResponses((prev) => ({ ...prev, [item.id]: action }));
    const inviteId = item.metadata?.inviteId as string | undefined;
    if (!inviteId || !session?.user?.id) return;

    const persistStatus = async (status: InviteStatus) => {
      const { error } = await supabase
        .from('notifications')
        .update({ metadata: { ...(item.metadata ?? {}), status } })
        .eq('id', item.id);
      if (error) console.error('[NotificationsScreen] failed to persist invite status', error);
    };

    try {
      if (action === 'accepted') {
        await acceptInvite(inviteId, session.user.id);
        toast.success('Convite aceito!');
      } else {
        await declineInvite(inviteId);
      }
      await persistStatus(action);
    } catch (e: unknown) {
      const message = e instanceof Error ? e.message : '';
      if (message.includes('já processado') || message.includes('já utilizado')) {
        toast.success('O convite já havia sido processado.');
        setInviteResponses((prev) => ({ ...prev, [item.id]: 'accepted' }));
        await persistStatus('accepted');
        return;
      }
      console.error('[NotificationsScreen] invite action failed', e);
      toast.error(message || 'Erro ao processar convite');
      setInviteResponses((prev) => {
        const next = { ...prev };
        delete next[item.id];
        return next;
      });
    }
  };

  if (loadFailure) return <LoadErrorScreen failure={loadFailure} onClose={onBack} />;

  const now = Date.now();

  return (
    <div className="min-h-[100dvh] bg-white flex flex-col">
      <header className="sticky top-0 z-20 bg-white" style={{ paddingTop: 'max(16px, env(safe-area-inset-top))' }}>
        <div className="flex h-14 items-center gap-2 px-2 bg-[#FEFEFE]">
          <BackButton onClick={onBack} />
          <h1 className="my-0 text-[16px] font-semibold text-[#141530]">Notificações</h1>
        </div>
        <div className="px-4 pt-4 pb-6">
          <SegmentedControl
            ariaLabel="Filtrar notificações"
            className="w-[328px] max-w-full"
            value={filter}
            onChange={setFilter}
            options={[
              { value: 'all', label: 'Todas' },
              { value: 'unread', label: 'Não lidas' },
            ]}
          />
        </div>
      </header>

      {loading ? (
        <div className="flex-1">
          <NotificationListSkeleton count={6} />
        </div>
      ) : visibleRows.length > 0 ? (
        <div className="flex-1 pb-8">
          {visibleRows.map(({ item, view }) => (
            <NotificationItem
              key={item.id}
              view={view}
              unread={!item.read_at}
              timeLabel={formatNotificationTime(item.created_at, now)}
              onClick={() => handleClick(item, view.target)}
              inviteStatus={view.action === 'invite' ? inviteStatusOf(item) : undefined}
              onAcceptInvite={() => void respondInvite(item, 'accepted')}
              onDeclineInvite={() => void respondInvite(item, 'declined')}
              onReview={() => {
                if (!item.read_at) void markAsRead(item.id);
                if (view.target.kind === 'review') openReview(view.target.itineraryId);
                else onOpenTarget(view.target);
              }}
            />
          ))}
        </div>
      ) : (
        <div className="flex-1 flex flex-col items-center justify-center px-10 pb-20 text-center">
          <div className="w-16 h-16 rounded-full bg-[#F2F2F2] flex items-center justify-center mb-4">
            <Icon name="notifications" size={28} className="text-[#646464]" />
          </div>
          <h2 className="text-[18px] font-semibold text-[#141530] mb-1">
            {filter === 'unread' ? 'Tudo lido por aqui' : 'Nenhuma notificação'}
          </h2>
          <p className="text-[14px] text-[#646464] leading-relaxed">
            {filter === 'unread' ? 'Você não tem notificações novas.' : 'Toda sua atividade aparecerá aqui.'}
          </p>
        </div>
      )}

      {reviewing && (
        <ItineraryReviewSheet
          item={reviewing}
          rating={rating}
          onRatingChange={setRating}
          onClose={() => { setReviewing(null); setRating(0); }}
        />
      )}
    </div>
  );
}

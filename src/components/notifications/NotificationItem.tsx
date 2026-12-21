import { CreditCard, Gift, Bell, MoneyWavy, Star, Storefront, TrendUp, Wallet, type Icon as PhosphorIcon } from '@phosphor-icons/react';
import walterAvatar from '@/assets/notifications/walter-avatar.png';
import type { NotificationIconKey, NotificationView } from '@/lib/notificationCatalog';
import { cn } from '@/lib/utils';

const ICONS: Record<NotificationIconKey, PhosphorIcon> = {
  star: Star,
  wallet: Wallet,
  storefront: Storefront,
  'trend-up': TrendUp,
  money: MoneyWavy,
  'credit-card': CreditCard,
  gift: Gift,
  bell: Bell,
};

function IconCircle({ icon, size }: { icon: NotificationIconKey; size: 48 | 32 }) {
  const Glyph = ICONS[icon];
  return (
    <span
      className="flex flex-shrink-0 items-center justify-center rounded-full bg-[#F2F2F2]"
      style={{ width: size, height: size }}
    >
      <Glyph size={size === 48 ? 24 : 16} color="#141530" />
    </span>
  );
}

function Round({ src, size }: { src: string; size: number }) {
  return <img src={src} alt="" className="flex-shrink-0 rounded-full object-cover bg-[#F2F2F2]" style={{ width: size, height: size }} />;
}

/** "Support picture" do Figma: avatar 48, ícone 48, ou imagem 38 + selo 32 sobreposto. */
function SupportPicture({ visual }: { visual: NotificationView['visual'] }) {
  switch (visual.kind) {
    case 'avatar':
      return <Round src={visual.src} size={48} />;
    case 'walter':
      return <Round src={walterAvatar} size={48} />;
    case 'icon':
      return <IconCircle icon={visual.icon} size={48} />;
    case 'stack':
      return (
        <span className="flex w-12 flex-shrink-0 items-start">
          <span className="relative flex-shrink-0" style={{ marginRight: -21 }}>
            <Round src={visual.main} size={38} />
          </span>
          <span className="relative flex-shrink-0 pt-3">
            {'icon' in visual.badge ? (
              <IconCircle icon={visual.badge.icon} size={32} />
            ) : (
              <Round src={visual.badge.src} size={30} />
            )}
          </span>
        </span>
      );
  }
}

interface NotificationItemProps {
  view: NotificationView;
  unread: boolean;
  timeLabel: string;
  onClick: () => void;
  /** Convite ainda sem resposta → Aceitar/Recusar. */
  inviteStatus?: 'accepted' | 'declined' | null;
  onAcceptInvite?: () => void;
  onDeclineInvite?: () => void;
  onReview?: () => void;
}

/** Linha da central de notificações (Figma › Notification). */
export function NotificationItem({
  view, unread, timeLabel, onClick, inviteStatus, onAcceptInvite, onDeclineInvite, onReview,
}: NotificationItemProps) {
  const showInviteButtons = view.action === 'invite' && !inviteStatus;
  const showReviewButton = view.action === 'review';
  const expanded = showInviteButtons || showReviewButton || Boolean(view.quote) || (view.action === 'invite' && inviteStatus);

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={onClick}
      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onClick(); } }}
      className={cn('flex w-full flex-col gap-4 px-4 pt-4 text-left transition-colors active:bg-black/[0.03]', unread ? 'bg-[#F4FDDF]' : 'bg-white')}
    >
      <div className={cn('flex w-full gap-3', expanded ? 'items-start pb-4' : 'items-center')}>
        <SupportPicture visual={view.visual} />

        <div className={cn('flex min-w-0 flex-1 flex-col', expanded ? 'gap-3' : 'gap-1')}>
          <p className="my-0 text-[14px] font-medium leading-[18px] text-[#141530] [word-break:break-word]">
            {view.segments.map((segment, index) =>
              segment.bold ? <span key={index} className="font-semibold">{segment.text}</span> : <span key={index}>{segment.text}</span>,
            )}
          </p>

          {view.quote && (
            <div className="flex w-full gap-2">
              <span className="w-1 flex-shrink-0 self-stretch rounded-[2px] bg-[#818181]" />
              <p className="my-0 min-w-0 flex-1 text-[14px] font-medium leading-5 text-[#646464] line-clamp-3">{view.quote}</p>
            </div>
          )}

          {showInviteButtons && (
            <div className="flex items-start gap-4" onClick={(e) => e.stopPropagation()}>
              <button
                type="button"
                onClick={onAcceptInvite}
                className="min-h-8 rounded-[12px] bg-[#9DCC36] px-4 py-2 text-[12px] font-bold leading-normal text-[#141530] active:scale-95 transition-transform"
              >
                Aceitar
              </button>
              <button
                type="button"
                onClick={onDeclineInvite}
                className="min-h-8 rounded-[12px] border border-[#141530] px-4 py-2 text-[12px] font-bold leading-normal text-[#141530] active:scale-95 transition-transform"
              >
                Recusar
              </button>
            </div>
          )}

          {view.action === 'invite' && inviteStatus && (
            <span className="text-[12px] font-semibold leading-[18px] text-[#646464]">
              {inviteStatus === 'accepted' ? 'Convite aceito' : 'Convite recusado'}
            </span>
          )}

          {showReviewButton && (
            <div className="flex items-start" onClick={(e) => e.stopPropagation()}>
              <button
                type="button"
                onClick={onReview}
                className="min-h-8 rounded-[12px] bg-[#9DCC36] px-4 py-2 text-[12px] font-bold leading-normal text-[#141530] active:scale-95 transition-transform"
              >
                Avaliar
              </button>
            </div>
          )}

          <span className="text-[12px] font-medium leading-[18px] text-[#646464] whitespace-nowrap">{timeLabel}</span>
        </div>

        {unread && <span className="h-2 w-2 flex-shrink-0 rounded-full bg-[#86B61F]" aria-label="Não lida" />}
      </div>
      <div className="h-px w-full bg-[hsl(var(--divider))]" />
    </div>
  );
}

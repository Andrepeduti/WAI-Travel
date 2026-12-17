import type { ReactNode } from 'react';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { Icon } from '@/components/ui/Icon';
import { cn } from '@/lib/utils';
import { formatHandle, type ProfileVariant } from '@/types/profile';

interface ProfileMoreSheetProps {
  open: boolean;
  variant: ProfileVariant;
  username: string;
  /** Perfil já bloqueado: a opção de bloquear some (o botão do card desbloqueia). */
  blocked?: boolean;
  onClose: () => void;
  onShare: () => void;
  onOpenSettings?: () => void;
  onSignOut?: () => void;
  onReport?: () => void;
  onBlock?: () => void;
}

interface Row {
  key: string;
  icon: string;
  label: ReactNode;
  danger?: boolean;
  chevron?: boolean;
  onClick?: () => void;
}

export function ProfileMoreSheet({
  open,
  variant,
  username,
  blocked = false,
  onClose,
  onShare,
  onOpenSettings,
  onSignOut,
  onReport,
  onBlock,
}: ProfileMoreSheetProps) {
  const rows: Row[] = [{ key: 'share', icon: 'share', label: 'Compartilhar perfil', onClick: onShare }];

  if (variant === 'owner') {
    rows.push(
      { key: 'settings', icon: 'settings', label: 'Configurações', chevron: true, onClick: onOpenSettings },
      { key: 'sign-out', icon: 'logout', label: 'Sair da conta', danger: true, onClick: onSignOut },
    );
  } else {
    rows.push({ key: 'report', icon: 'flag', label: 'Denunciar perfil', danger: true, onClick: onReport });
    if (!blocked) {
      rows.push({ key: 'block', icon: 'block', label: `Bloquear ${formatHandle(username)}`, danger: true, onClick: onBlock });
    }
  }

  return (
    <BottomSheet open={open} onClose={onClose} title="Mais opções">
      <ul className="divide-y divide-border/60">
        {rows.filter((row) => row.onClick).map((row) => (
          <li key={row.key}>
            <button
              type="button"
              onClick={row.onClick}
              className={cn(
                'flex w-full items-center gap-3 py-4 text-left text-[16px] font-medium active:opacity-70',
                row.danger ? 'text-destructive' : 'text-[#141530]',
              )}
            >
              <Icon name={row.icon} size={22} />
              <span className="flex-1 truncate">{row.label}</span>
              {row.chevron && <Icon name="chevron_right" size={20} className="text-muted-foreground" />}
            </button>
          </li>
        ))}
      </ul>
    </BottomSheet>
  );
}

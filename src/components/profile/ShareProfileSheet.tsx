import { ChatCircle, Export, Link as LinkIcon, type Icon as PhosphorIcon } from '@phosphor-icons/react';
import { toast } from 'sonner';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { UserAvatar } from '@/components/ui/UserAvatar';
import type { ProfileData } from '@/types/profile';

interface ShareProfileSheetProps {
  open: boolean;
  profile: ProfileData;
  onClose: () => void;
}

interface ShareAction {
  key: string;
  label: string;
  icon: PhosphorIcon;
  run: () => void | Promise<void>;
}

export function ShareProfileSheet({ open, profile, onClose }: ShareProfileSheetProps) {
  const url = `${window.location.origin}/u/${profile.username}`;
  const shareText = `Veja os lugares que ${profile.name} já visitou no WAI`;

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(url);
      toast.success('Link copiado');
    } catch {
      toast.error('Não foi possível copiar o link.');
    }
    onClose();
  };

  const shareNative = async () => {
    try {
      await navigator.share({ title: profile.name, text: shareText, url });
    } catch {
      // Compartilhamento cancelado pelo usuário: nada a fazer.
    }
    onClose();
  };

  const actions: ShareAction[] = [
    { key: 'copy', label: 'Copiar link', icon: LinkIcon, run: copyLink },
    {
      key: 'whatsapp',
      label: 'WhatsApp',
      icon: ChatCircle,
      run: () => {
        window.open(`https://wa.me/?text=${encodeURIComponent(`${shareText}: ${url}`)}`, '_blank', 'noopener,noreferrer');
        onClose();
      },
    },
    ...(typeof navigator.share === 'function'
      ? [{ key: 'more', label: 'Mais', icon: Export, run: shareNative }]
      : []),
  ];

  return (
    <BottomSheet open={open} onClose={onClose} title="Compartilhar perfil">
      <p className="-mt-2 mb-4 text-[14px] text-muted-foreground">Convide amigos para ver os lugares que você já visitou.</p>

      <div className="flex items-center gap-3 rounded-2xl bg-field p-4">
        <UserAvatar src={profile.avatar} alt={profile.name} size={52} />
        <div className="min-w-0">
          <p className="truncate text-[16px] font-semibold text-[#141530]">{profile.name}</p>
          <p className="truncate text-[13px] text-muted-foreground">{url.replace(/^https?:\/\//, '')}</p>
        </div>
      </div>

      <p className="mb-3 mt-5 text-[14px] font-semibold text-[#141530]">Compartilhar em</p>
      <div className="flex gap-5">
        {actions.map(({ key, label, icon: ActionIcon, run }) => (
          <button key={key} type="button" onClick={run} className="flex flex-col items-center gap-2 active:opacity-70">
            <span className="flex h-12 w-12 items-center justify-center rounded-full border border-border">
              <ActionIcon size={22} className="text-[#141530]" />
            </span>
            <span className="text-[12px] text-[#141530]">{label}</span>
          </button>
        ))}
      </div>
    </BottomSheet>
  );
}

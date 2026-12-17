import { DotsThree } from '@phosphor-icons/react';
import { BackButton } from '@/components/ui/BackButton';
import { Icon } from '@/components/ui/Icon';
import { formatHandle } from '@/types/profile';

interface ProfileTopBarProps {
  username: string;
  /** Sem `onBack` (meu perfil, aba raiz) o botão some e o título continua centralizado. */
  onBack?: () => void;
  onMore: () => void;
}

/** Faixa escura do topo do perfil: voltar, @usuário e menu "mais opções". */
export function ProfileTopBar({ username, onBack, onMore }: ProfileTopBarProps) {
  return (
    <div
      className="flex items-center justify-between px-4"
      style={{ paddingTop: 'calc(max(16px, env(safe-area-inset-top)) + 12px)' }}
    >
      {onBack ? (
        <BackButton
          onClick={onBack}
          className="bg-white"
          icon={<Icon name="chevron_left" size={22} className="text-[#141530] [&>svg]:stroke-[2.5]" />}
        />
      ) : (
        <span className="h-10 w-10" aria-hidden />
      )}
      <span className="max-w-[55%] truncate rounded-full bg-[#D9D9D9] px-3 py-1 text-[14px] font-medium text-[#141530]">
        {formatHandle(username)}
      </span>
      <button
        type="button"
        onClick={onMore}
        aria-label="Mais opções"
        className="flex h-10 w-10 items-center justify-center rounded-full bg-white active:scale-95 transition-transform"
      >
        <DotsThree size={24} weight="bold" className="text-[#141530]" />
      </button>
    </div>
  );
}

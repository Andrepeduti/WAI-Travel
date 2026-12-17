import { InstagramLogo, Link as LinkIcon } from '@phosphor-icons/react';
import { Icon } from '@/components/ui/Icon';
import { Skeleton } from '@/components/ui/skeleton';
import { UserAvatar } from '@/components/ui/UserAvatar';
import { formatCount } from '@/lib/formatCount';
import { cn } from '@/lib/utils';
import type { ProfileData, ProfileVariant } from '@/types/profile';

export type ProfileAction = 'edit' | 'follow' | 'following' | 'unblock';

interface ProfileHeaderCardProps {
  profile: ProfileData;
  variant: ProfileVariant;
  followers: number;
  action: ProfileAction;
  actionDisabled?: boolean;
  /** Perfil bloqueado: contadores e redes ficam ocultos. */
  blocked?: boolean;
  onAction: () => void;
  onOpenFollowers: () => void;
  onOpenFollowing: () => void;
}

const instagramUrl = (handle: string) => `https://instagram.com/${handle.replace(/^@/, '')}`;
const websiteUrl = (url: string) => (/^https?:\/\//i.test(url) ? url : `https://${url}`);

const ACTION_LABEL: Record<ProfileAction, string> = {
  edit: 'Editar perfil',
  follow: 'Seguir',
  following: 'Seguindo',
  unblock: 'Desbloquear',
};

export function ProfileHeaderCard({
  profile,
  variant,
  followers,
  action,
  actionDisabled,
  blocked = false,
  onAction,
  onOpenFollowers,
  onOpenFollowing,
}: ProfileHeaderCardProps) {
  const emptyBio = variant === 'owner'
    ? 'Conte um pouco sobre você e o seu jeito de viajar.'
    : 'Ainda não escreveu uma bio.';
  const links = [
    profile.instagram && { key: 'instagram', label: 'Instagram', href: instagramUrl(profile.instagram), icon: InstagramLogo },
    profile.website && { key: 'website', label: 'Link', href: websiteUrl(profile.website), icon: LinkIcon },
  ].filter(Boolean) as { key: string; label: string; href: string; icon: typeof LinkIcon }[];

  return (
    <div className="rounded-3xl bg-white p-6 shadow-[0_4px_24px_rgba(20,21,48,0.08)]">
      <div className="flex items-center gap-4">
        <UserAvatar src={profile.avatar} alt={profile.name} size={84} className="flex-shrink-0" />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <h1 className="truncate text-[18px] font-semibold text-[#141530]">{profile.name}</h1>
            {profile.isCreator && (
              <span
                className="flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-full bg-[#F4C430]"
                aria-label="Criador"
              >
                <Icon name="workspace_premium" size={14} className="text-[#141530]" />
              </span>
            )}
          </div>
          <div className="mt-2 flex items-center gap-4 text-[14px] text-[#4A4B63]">
            <button type="button" onClick={onOpenFollowers} className="active:opacity-70">
              <strong className="font-semibold text-[#141530]">{blocked ? '–' : formatCount(followers)}</strong> seguidores
            </button>
            <button type="button" onClick={onOpenFollowing} className="active:opacity-70">
              <strong className="font-semibold text-[#141530]">{blocked ? '–' : formatCount(profile.following)}</strong> seguindo
            </button>
          </div>
        </div>
      </div>

      <p className={cn('mt-4 text-[14px] leading-relaxed', profile.bio ? 'text-[#141530]/80' : 'text-muted-foreground')}>
        {profile.bio || emptyBio}
      </p>

      <div className="mt-4 flex items-center gap-3">
        <button
          type="button"
          onClick={onAction}
          disabled={actionDisabled}
          className={cn(
            'h-12 flex-1 rounded-full text-[15px] font-bold transition-all active:scale-[0.98] disabled:opacity-60',
            action === 'follow' ? 'bg-primary text-[#080B43]' : 'border border-[#141530] text-[#141530]',
          )}
        >
          {ACTION_LABEL[action]}
        </button>
        {links.map(({ key, label, href, icon: LinkGlyph }) => (
          <a
            key={key}
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={label}
            className="flex h-12 w-12 flex-shrink-0 items-center justify-center rounded-xl bg-field active:opacity-70"
          >
            <LinkGlyph size={20} className="text-[#141530]" />
          </a>
        ))}
      </div>
    </div>
  );
}

export function ProfileHeaderCardSkeleton() {
  return (
    <div className="rounded-3xl bg-white p-6 shadow-[0_4px_24px_rgba(20,21,48,0.08)]">
      <div className="flex items-center gap-4">
        <Skeleton className="h-[84px] w-[84px] rounded-full" />
        <div className="flex-1 space-y-2">
          <Skeleton className="h-5 w-40" />
          <Skeleton className="h-4 w-48" />
        </div>
      </div>
      <Skeleton className="mt-4 h-4 w-full" />
      <Skeleton className="mt-2 h-4 w-2/3" />
      <Skeleton className="mt-4 h-12 w-full rounded-full" />
    </div>
  );
}

import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { CreatorHighlights } from '@/components/profile/CreatorHighlights';
import { CreatorStoreSection } from '@/components/profile/CreatorStoreSection';
import { InterestsCard } from '@/components/profile/InterestsCard';
import { ProfileHeaderCard, ProfileHeaderCardSkeleton, type ProfileAction } from '@/components/profile/ProfileHeaderCard';
import { ProfileMoreSheet } from '@/components/profile/ProfileMoreSheet';
import { ProfileReportSheet } from '@/components/profile/ProfileReportSheet';
import { ProfileTopBar } from '@/components/profile/ProfileTopBar';
import { ShareProfileSheet } from '@/components/profile/ShareProfileSheet';
import { VisitedPlacesCard } from '@/components/profile/VisitedPlacesCard';
import { Icon } from '@/components/ui/Icon';
import { ConfirmSheet } from '@/components/ui/ConfirmSheet';
import { useAuth } from '@/contexts/AuthContext';
import { useCreatorStore } from '@/hooks/useCreatorStore';
import { useProfileSocial } from '@/hooks/useProfileSocial';
import { useVisitedPlaces } from '@/hooks/useVisitedPlaces';
import type { UserItinerary } from '@/lib/itinerariesApi';
import { formatHandle, type ProfileData, type ProfileVariant } from '@/types/profile';

type ProfileSheet = 'more' | 'share' | 'report' | 'block' | 'unfollow';

interface ProfileScreenProps {
  profile: ProfileData;
  /** `owner`: meu perfil · `visitor`: perfil de outra pessoa. */
  variant: ProfileVariant;
  loading?: boolean;
  /** Omitido no meu perfil (aba raiz com navbar). */
  onBack?: () => void;
  onEditProfile?: () => void;
  onOpenSettings?: () => void;
  onOpenFollowList: (tab: 'followers' | 'following') => void;
  onItineraryClick: (itinerary: UserItinerary) => void;
  onSeeAllItineraries?: () => void;
  /** Dono sem roteiros à venda: abre o fluxo de criar e vender. */
  onPublishItinerary?: () => void;
}

export function ProfileScreen({
  profile,
  variant,
  loading = false,
  onBack,
  onEditProfile,
  onOpenSettings,
  onOpenFollowList,
  onItineraryClick,
  onSeeAllItineraries,
  onPublishItinerary,
}: ProfileScreenProps) {
  const isOwner = variant === 'owner';
  const navigate = useNavigate();
  const { signOut } = useAuth();
  const [sheet, setSheet] = useState<ProfileSheet | null>(null);

  const social = useProfileSocial(profile.userId, !isOwner);
  const { store, loading: storeLoading } = useCreatorStore(profile.userId, profile.isCreator && !social.isBlocked);
  const { places, stats: placesStats, loading: placesLoading } = useVisitedPlaces(profile.userId);
  const placesPath = isOwner ? '/me/lugares' : `/u/${profile.username}/lugares`;

  // A tela só aparece quando tudo que muda o layout já chegou (relação de seguir e dados do criador).
  const pending = loading || social.loading || placesLoading || (profile.isCreator && !social.isBlocked && storeLoading);

  const handle = formatHandle(profile.username);
  const showContent = !social.isBlocked;
  const closeSheet = () => setSheet(null);

  const action: ProfileAction = isOwner
    ? 'edit'
    : social.isBlocked ? 'unblock' : social.isFollowing ? 'following' : 'follow';

  const handleAction = async () => {
    if (action === 'edit') onEditProfile?.();
    else if (action === 'follow') await social.follow();
    else if (action === 'following') setSheet('unfollow');
    else if (await social.unblock()) toast.success(`${handle} foi desbloqueada`);
  };

  const confirmUnfollow = async () => {
    await social.unfollow();
    closeSheet();
  };

  const confirmBlock = async () => {
    const blocked = await social.block();
    closeSheet();
    if (blocked) toast.success(`${handle} foi bloqueada`);
  };

  const handleSignOut = async () => {
    await signOut();
    navigate('/login', { replace: true });
  };

  return (
    <div className="min-h-[100dvh] bg-[#F3F3F3] pb-32">
      <div className="relative">
        <div className="absolute inset-x-0 top-0 h-[260px] rounded-b-[40px] bg-[#141530]" aria-hidden />
        <div className="relative">
          <ProfileTopBar username={profile.username} onBack={onBack} onMore={() => setSheet('more')} />
          <div className="px-4 pt-6">
            {pending ? (
              <ProfileHeaderCardSkeleton />
            ) : (
              <ProfileHeaderCard
                profile={profile}
                variant={variant}
                followers={Math.max(0, profile.followers + social.followersDelta)}
                action={action}
                actionDisabled={social.busy}
                blocked={social.isBlocked}
                onAction={handleAction}
                onOpenFollowers={() => onOpenFollowList('followers')}
                onOpenFollowing={() => onOpenFollowList('following')}
              />
            )}
          </div>
        </div>
      </div>

      <div className="flex flex-col gap-4 px-4 pt-4">
        {!pending && social.isBlocked && (
          <section className="flex flex-col items-center gap-3 rounded-2xl bg-white p-6 text-center">
            <span className="flex h-14 w-14 items-center justify-center rounded-full bg-field">
              <Icon name="block" size={26} className="text-[#141530]" />
            </span>
            <h2 className="text-[16px] font-semibold text-[#141530]">Você bloqueou {handle}</h2>
            <p className="text-[14px] text-muted-foreground">
              Os lugares, roteiros e interesses dela ficam ocultos enquanto o bloqueio estiver ativo.
            </p>
          </section>
        )}

        {!pending && showContent && profile.isCreator && (
          <>
            <CreatorHighlights stats={store.stats} />
            <CreatorStoreSection
              variant={variant}
              itineraries={store.itineraries}
              ratingsById={store.ratingsById}
              loading={storeLoading}
              onItineraryClick={onItineraryClick}
              onSeeAll={onSeeAllItineraries}
              onPublish={onPublishItinerary}
            />
          </>
        )}

        {showContent && (
          <>
            <VisitedPlacesCard
              variant={variant}
              firstName={profile.name.split(' ')[0]}
              countriesCount={placesStats.countries}
              places={places}
              placesCount={placesStats.places}
              loading={pending}
              onOpen={() => navigate(placesPath)}
              onAddFirst={() => navigate(placesPath, { state: { openAdd: true } })}
            />
            <InterestsCard variant={variant} interests={profile.interests} loading={pending} onAdd={onEditProfile} />
          </>
        )}
      </div>

      <ProfileMoreSheet
        open={sheet === 'more'}
        variant={variant}
        username={profile.username}
        blocked={social.isBlocked}
        onClose={closeSheet}
        onShare={() => setSheet('share')}
        onOpenSettings={onOpenSettings}
        onSignOut={handleSignOut}
        onReport={() => setSheet('report')}
        onBlock={() => setSheet('block')}
      />
      <ShareProfileSheet open={sheet === 'share'} profile={profile} onClose={closeSheet} />
      <ProfileReportSheet
        open={sheet === 'report'}
        username={profile.username}
        onClose={closeSheet}
        onSubmit={social.report}
      />
      <ConfirmSheet
        open={sheet === 'block'}
        title={`Bloquear ${handle}?`}
        description="Ela não vai conseguir ver seu perfil, seus lugares nem te encontrar na busca. Ela não será avisada. Vocês deixam de se seguir."
        confirmLabel="Bloquear"
        loading={social.busy}
        onConfirm={confirmBlock}
        onClose={closeSheet}
      />
      <ConfirmSheet
        open={sheet === 'unfollow'}
        title={`Deixar de seguir ${handle}?`}
        description="Você não vai mais ver os novos roteiros e lugares dela no seu feed. Dá pra seguir de novo quando quiser."
        confirmLabel="Deixar de seguir"
        loading={social.busy}
        onConfirm={confirmUnfollow}
        onClose={closeSheet}
      />
    </div>
  );
}

import { toast } from 'sonner';
import { BackButton } from '@/components/ui/BackButton';
import { Icon } from '@/components/ui/Icon';
import { Skeleton } from '@/components/ui/skeleton';
import { useReferral, type ReferralStatus } from '@/hooks/useReferral';
import { useAuth } from '@/contexts/AuthContext';
import { markInviteSent } from '@/lib/firstSteps';
import heartMascot from '@/assets/referral/wai-heart-mascot.svg';

interface ReferFriendScreenProps {
  onBack: () => void;
}

const GREEN = '#9DCC36';
const GREEN_TEXT = '#86B61F';
const VIOLET = '#141530';

async function copyToClipboard(text: string, successMessage: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    toast.success(successMessage);
    return true;
  } catch {
    toast.error('Não foi possível copiar. Tente novamente.');
    return false;
  }
}

/** Campo de uma linha com texto + botão de copiar (link e cupom no Figma). */
function CopyField({ icon, value, label, copiedMessage, bordered, onCopied }: {
  icon: string;
  value: string;
  label: string;
  copiedMessage: string;
  bordered?: boolean;
  onCopied?: () => void;
}) {
  return (
    <div
      className="flex items-center gap-4 bg-white"
      style={{ padding: '12px 16px', borderRadius: 8, border: bordered ? '1px solid #D6D6D6' : 'none' }}
    >
      <div className="flex flex-1 min-w-0 items-center gap-3">
        <Icon name={icon} size={24} style={{ color: VIOLET }} />
        <span className="truncate" style={{ fontSize: 'var(--text-sm)', fontWeight: 'var(--font-weight-medium)', color: VIOLET }}>
          {value}
        </span>
      </div>
      <button type="button" aria-label={label} onClick={async () => { if (await copyToClipboard(value, copiedMessage)) onCopied?.(); }} className="flex-shrink-0 active:opacity-60">
        <Icon name="content_copy" size={24} style={{ color: GREEN }} />
      </button>
    </div>
  );
}

function ProgressCard({ status }: { status: ReferralStatus }) {
  const { progress, goal, coupon } = status;
  const remaining = Math.max(goal - progress, 0);
  const unlocked = !!coupon;

  const count = progress === 0
    ? { lead: 'Nenhuma pessoa ', rest: 'aceitou seu convite para o WAI ainda' }
    : progress === 1
      ? { lead: '1 pessoa ', rest: 'aceitou seu convite para o WAI' }
      : { lead: `${progress} pessoas `, rest: 'aceitaram seu convite para o WAI' };

  return (
    <div className="bg-white flex flex-col" style={{ padding: 24, borderRadius: 16, border: '1px solid #F2F2F2' }}>
      <div className="flex flex-col gap-4">
        <img src={heartMascot} alt="" width={90} height={120} style={{ width: 90, height: 120 }} />

        <p style={{ fontSize: 22, lineHeight: '28px', fontWeight: 'var(--font-weight-semibold)', color: VIOLET }}>
          <span style={{ color: GREEN_TEXT }}>{count.lead}</span>
          {count.rest}
        </p>

        {unlocked ? (
          <div className="flex flex-col gap-6" style={{ background: '#130E39', padding: 24, borderRadius: 16 }}>
            <Icon name="redeem" size={32} style={{ color: GREEN }} />
            <div className="flex flex-col gap-6">
              <div className="flex flex-col gap-3">
                <p style={{ fontSize: 18, fontWeight: 'var(--font-weight-semibold)', color: '#FEFEFE' }}>Cupom desbloqueado!</p>
                <p style={{ fontSize: 'var(--text-sm)', fontWeight: 'var(--font-weight-medium)', color: '#B6B6B6' }}>
                  {coupon.percent}% de desconto na sua assinatura ou na compra de roteiros.
                </p>
              </div>
              <CopyField icon="local_offer" value={coupon.code} label="Copiar cupom" copiedMessage="Cupom copiado" />
              <div className="flex items-start gap-2">
                <Icon name="info" size={16} style={{ color: '#3587F2' }} />
                <p style={{ fontSize: 'var(--text-xs)', fontWeight: 'var(--font-weight-medium)', color: '#B6B6B6' }}>
                  Na assinatura, o desconto é aplicado automaticamente.
                </p>
              </div>
            </div>
          </div>
        ) : (
          <>
            <p style={{ fontSize: 14, fontWeight: 'var(--font-weight-medium)', lineHeight: 1.3, color: '#646464' }}>
              {progress === 0 ? `Convide ${goal} pessoas` : `Convide mais ${remaining} ${remaining === 1 ? 'pessoa' : 'pessoas'}`} para ganhar 15% de desconto pra usar no app
            </p>
            <div className="flex items-center gap-4">
              <div className="flex flex-1 gap-1" role="progressbar" aria-valuemin={0} aria-valuemax={goal} aria-valuenow={progress}>
                {Array.from({ length: goal }, (_, i) => (
                  <div key={i} className="flex-1" style={{ height: 21, borderRadius: 6, background: i < progress ? GREEN : '#B6B6B6' }} />
                ))}
              </div>
              <span style={{ fontSize: 'var(--text-sm)', fontWeight: 'var(--font-weight-medium)', color: VIOLET }}>
                {progress}/{goal}
              </span>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

export function ReferFriendScreen({ onBack }: ReferFriendScreenProps) {
  const { status, loading, error, reload } = useReferral();
  const { user } = useAuth();

  return (
    <div className="min-h-[100dvh] bg-white pb-10">
      <div className="sticky top-0 z-20 bg-[#F3F3F3]">
        <div className="flex items-center gap-3 px-4 pb-6" style={{ paddingTop: 'calc(max(16px, env(safe-area-inset-top)) + 12px)' }}>
          <BackButton onClick={onBack} />
          <h1 className="text-foreground" style={{ fontSize: 'var(--text-xl)', fontWeight: 'var(--font-weight-bold)' }}>
            Indique um amigo
          </h1>
        </div>
      </div>

      <div className="bg-[#F3F3F3] px-4 pb-6">
        {loading ? (
          <Skeleton className="w-full" style={{ height: 360, borderRadius: 16 }} />
        ) : error || !status ? (
          <div className="bg-white flex flex-col items-center gap-3 text-center" style={{ padding: 24, borderRadius: 16, border: '1px solid #F2F2F2' }}>
            <p className="text-muted-foreground" style={{ fontSize: 'var(--text-sm)' }}>Não foi possível carregar suas indicações.</p>
            <button type="button" onClick={reload} className="underline" style={{ fontSize: 'var(--text-sm)', fontWeight: 'var(--font-weight-semibold)', color: VIOLET }}>
              Tentar novamente
            </button>
          </div>
        ) : (
          <ProgressCard status={status} />
        )}
      </div>

      {status && (
        <div className="flex flex-col gap-6" style={{ padding: 24 }}>
          <div className="flex flex-col gap-4">
            <h2 style={{ fontSize: 18, lineHeight: '28px', fontWeight: 'var(--font-weight-semibold)', color: VIOLET }}>Continue compartilhando</h2>
            <p style={{ fontSize: 16, lineHeight: '22px', fontWeight: 'var(--font-weight-medium)', color: '#7F7F7F' }}>
              Convide quem você gosta para se juntar a mais de 100 milhões de viajantes que já vivem essa experiência. Faça parte da mudança.
            </p>
          </div>
          <div className="flex flex-col gap-4">
            <h3 style={{ fontSize: 16, lineHeight: '28px', fontWeight: 'var(--font-weight-semibold)', color: VIOLET }}>Seu link</h3>
            <CopyField
              icon="link"
              value={status.link}
              label="Copiar link"
              copiedMessage="Link copiado"
              bordered
              onCopied={() => markInviteSent(user?.id)}
            />
          </div>
        </div>
      )}
    </div>
  );
}

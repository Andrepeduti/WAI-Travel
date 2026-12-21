import { BackButton } from '@/components/ui/BackButton';
import { Skeleton } from '@/components/ui/skeleton';
import { SettingsToggle } from '@/components/settings/SettingsToggle';
import { useNotificationPreferences } from '@/hooks/useNotificationPreferences';
import { enablePush, getPushPermission, syncPushPermission } from '@/lib/pushNotifications';
import { useAuth } from '@/contexts/AuthContext';
import { toast } from 'sonner';

interface NotificationSettingsScreenProps {
  onBack: () => void;
}

interface NotificationOption {
  key: string;
  title: string;
  description: string;
}

const GROUPS: { title: string; options: NotificationOption[] }[] = [
  {
    title: 'Conta',
    options: [
      { key: 'followers', title: 'Novos seguidores', description: 'Saiba quando alguém começar a seguir você' },
      { key: 'collaboration', title: 'Colaboração', description: 'Saiba quando compartilharem um roteiro com você ou aceitarem seu convite' },
      { key: 'subscription', title: 'Assinatura', description: 'Receba atualizações sobre sua assinatura' },
    ],
  },
  {
    title: 'Roteiros',
    options: [
      { key: 'itinerary_sold', title: 'Roteiro vendido', description: 'Saiba quando alguém comprar seu roteiro' },
      { key: 'itinerary_purchased', title: 'Roteiro comprado', description: 'Receba atualizações sobre suas compras' },
      { key: 'itinerary_ready', title: 'Roteiro pronto para publicar', description: 'Saiba quando seu roteiro estiver pronto para publicar' },
      { key: 'itinerary_updates', title: 'Atualizações do roteiro', description: 'Saiba quando houver mudanças nos seus roteiros' },
      { key: 'reviews', title: 'Avaliações', description: 'Saiba quando alguém avaliar seus roteiros.' },
    ],
  },
  {
    title: 'Lembretes',
    options: [
      { key: 'upcoming_trips', title: 'Viagens próximas', description: 'Receba lembretes sobre suas próximas viagens' },
      { key: 'review_reminder', title: 'Lembrete para avaliar roteiro', description: 'Lembre-se de avaliar os roteiros que comprou.' },
    ],
  },
  {
    title: 'Descobertas e benefícios',
    options: [
      { key: 'recommended', title: 'Roteiros recomendados', description: 'Receba sugestões de roteiros para suas viagens' },
      { key: 'boost', title: 'Impulsionamento do roteiro', description: 'Acompanhe o desempenho dos seus roteiros impulsionados.' },
    ],
  },
];

/** Card do Figma: branco, padding 24px, borda #F2F2F2, raio 16px e sem sombra. */
const CARD_STYLE = { padding: 24, borderRadius: 16, border: '1px solid #F2F2F2', boxShadow: 'none' } as const;

export function NotificationSettingsScreen({ onBack }: NotificationSettingsScreenProps) {
  const { enabled, loading, setEnabled, setCategory, isCategoryOn } = useNotificationPreferences();
  const { user } = useAuth();

  /**
   * Interruptor geral casado com a permissão do celular:
   * - desligar: só para de enviar (a permissão do aparelho continua);
   * - ligar sem permissão ainda pedida: abre o pedido do sistema e fica como a pessoa escolher;
   * - ligar com permissão negada: continua desligado e explica onde liberar.
   */
  const handleMasterToggle = async (value: boolean) => {
    if (!value) {
      setEnabled(false);
      return;
    }
    const permission = await getPushPermission();
    if (permission === 'granted' || permission === 'unsupported') {
      setEnabled(true);
      return;
    }
    if (permission === 'denied') {
      toast('Para receber notificações, permita o WAI em Ajustes › Notificações no seu celular.');
      return;
    }
    await enablePush();
    if (user) await syncPushPermission(user.id);
  };

  return (
    <div className="min-h-[100dvh] bg-[#F3F3F3] pb-10">
      <div className="sticky top-0 z-20 bg-[#F3F3F3]">
        <div className="flex items-center gap-3 px-4 pb-2" style={{ paddingTop: 'calc(max(16px, env(safe-area-inset-top)) + 12px)' }}>
          <BackButton onClick={onBack} />
          <h1 className="text-foreground" style={{ fontSize: 'var(--text-xl)', fontWeight: 'var(--font-weight-bold)' }}>
            Notificações
          </h1>
        </div>
      </div>

      <div className="px-5 pt-3 space-y-4">
        <div className="bg-white flex items-center justify-between gap-3" style={CARD_STYLE}>
          <span className="text-foreground" style={{ fontSize: 'var(--text-base)', fontWeight: 'var(--font-weight-semibold)' }}>
            Notificações
          </span>
          {loading ? (
            <Skeleton className="h-5 w-9 rounded-full" />
          ) : (
            <SettingsToggle
              checked={enabled}
              onCheckedChange={(value) => void handleMasterToggle(value)}
              ariaLabel="Ativar notificações"
            />
          )}
        </div>

        {GROUPS.map((group) => (
          <div key={group.title} className="bg-white" style={CARD_STYLE}>
            <h2 className="text-foreground mb-6" style={{ fontSize: 'var(--text-base)', fontWeight: 'var(--font-weight-semibold)' }}>
              {group.title}
            </h2>
            <div className="space-y-5">
              {group.options.map((option, idx) => (
                <div
                  key={option.key}
                  className="flex items-center justify-between gap-2"
                  style={{
                    paddingTop: idx > 0 ? '20px' : 0,
                    borderTop: idx > 0 ? '1px solid hsl(var(--divider))' : 'none',
                  }}
                >
                  <div className="flex-1 min-w-0">
                    <span className="block text-foreground" style={{ fontSize: 'var(--text-sm)', fontWeight: 'var(--font-weight-medium)' }}>
                      {option.title}
                    </span>
                    <span className="block text-muted-foreground mt-2" style={{ fontSize: 'var(--text-xs)' }}>
                      {option.description}
                    </span>
                  </div>
                  {loading ? (
                    <Skeleton className="h-5 w-9 rounded-full" />
                  ) : (
                    <SettingsToggle
                      checked={enabled && isCategoryOn(option.key)}
                      onCheckedChange={(value) => setCategory(option.key, value)}
                      disabled={!enabled}
                      ariaLabel={option.title}
                    />
                  )}
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

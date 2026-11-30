import { useState, type ReactNode } from 'react';
import { toast } from 'sonner';
import { BackButton } from '@/components/ui/BackButton';
import { Icon } from '@/components/ui/Icon';
import { Skeleton } from '@/components/ui/skeleton';
import { FormField } from '@/components/settings/FormSheet';
import { useCurrentUser } from '@/hooks/use-current-user';
import { usePayoutAccount } from '@/hooks/usePayoutAccount';
import { formatCpf, isValidCpf, maskCpf, onlyDigits } from '@/lib/pixKey';

interface PaymentSettingsScreenProps {
  onBack: () => void;
}

// A chave Pix é sempre o CPF: o cadastro tem só 2 passos (CPF e revisão) e não há edição,
// já que o CPF é vinculado à conta e não pode mudar.
type View = 'summary' | 'create-cpf' | 'create-review';

const TITLES: Record<View, string> = {
  summary: 'Conta de recebimento',
  'create-cpf': 'Cadastrar conta',
  'create-review': 'Cadastrar conta',
};

const CREATE_STEPS = 2;

const PREVIOUS_VIEW: Partial<Record<View, View>> = {
  'create-cpf': 'summary',
  'create-review': 'create-cpf',
};

function InfoNote({ children }: { children: ReactNode }) {
  return (
    <div className="flex items-start gap-3 rounded-xl p-4 bg-[#F3F3F3]">
      <Icon name="info" size={16} className="text-foreground flex-shrink-0 mt-0.5" />
      <p className="text-muted-foreground" style={{ fontSize: 'var(--text-xs)' }}>{children}</p>
    </div>
  );
}

function StepIndicator({ step }: { step: number }) {
  return (
    <div className="flex items-center gap-2 mb-6">
      <span className="text-muted-foreground" style={{ fontSize: 'var(--text-xs)' }}>{step} de {CREATE_STEPS}</span>
      <div className="flex items-center gap-1.5">
        {Array.from({ length: CREATE_STEPS }, (_, i) => i + 1).map((n) => (
          <span
            key={n}
            className="h-1.5 rounded-full"
            style={{
              width: n === step ? 28 : 6,
              background: n < step ? 'hsl(var(--primary))' : n === step ? 'hsl(var(--foreground))' : 'hsl(var(--muted-foreground) / 0.4)',
            }}
          />
        ))}
      </div>
    </div>
  );
}

interface AccountCardProps {
  name: string;
  cpf: string;
  pixKey: string;
  action?: ReactNode;
}

/** Dados da conta. Banco, agência e conta entram quando houver consulta da chave Pix. */
function AccountCard({ name, cpf, pixKey, action }: AccountCardProps) {
  const line = { fontSize: 'var(--text-xs)' } as const;
  return (
    <div className="rounded-xl shadow-none bg-card p-4 flex items-start gap-3">
      <span className="flex-shrink-0 w-6 h-6 rounded-md flex items-center justify-center" style={{ background: 'hsl(var(--primary) / 0.2)' }}>
        <Icon name="pix" size={16} />
      </span>
      <div className="flex-1 min-w-0 space-y-1">
        <span className="block text-foreground" style={{ fontSize: 'var(--text-base)', fontWeight: 'var(--font-weight-semibold)' }}>Chave Pix</span>
        {name && <span className="block text-muted-foreground" style={line}>{name}</span>}
        <span className="block text-muted-foreground" style={line}>CPF {cpf}</span>
        <span className="block text-muted-foreground truncate" style={line}>PIX: {pixKey}</span>
      </div>
      {action}
    </div>
  );
}

export function PaymentSettingsScreen({ onBack }: PaymentSettingsScreenProps) {
  const { user } = useCurrentUser();
  const { account, loading, save } = usePayoutAccount();
  const [view, setView] = useState<View>('summary');
  const [cpf, setCpf] = useState('');
  const [pixKey, setPixKey] = useState('');
  const [saving, setSaving] = useState(false);

  const goBack = () => {
    const previous = PREVIOUS_VIEW[view];
    if (previous) setView(previous);
    else onBack();
  };

  const startCreate = () => { setCpf(''); setPixKey(''); setView('create-cpf'); };
  const startEdit = () => {
    if (!account) return;
    setCpf(formatCpf(account.cpf));
    setPixKey(account.pixKey);
    setView('edit-pix');
  };

  const handleConfirm = async () => {
    setSaving(true);
    try {
      await save({ cpf: onlyDigits(cpf), pixKey });
      toast.success('Alterações salvas.');
      setView('summary');
    } catch {
      toast.error('Não foi possível salvar. Tente novamente.');
    } finally {
      setSaving(false);
    }
  };

  const heading = (title: string, description: string) => (
    <>
      <h2 className="text-foreground mb-2" style={{ fontSize: '22px', fontWeight: 'var(--font-weight-semibold)' }}>{title}</h2>
      <p className="text-muted-foreground mb-6" style={{ fontSize: '14px' }}>{description}</p>
    </>
  );

  const reviewCard = <AccountCard name={user.name} cpf={formatCpf(cpf)} pixKey={pixKey.trim()} />;

  // Rodapé de cada passo: botão secundário, botão principal e se o principal está habilitado.
  const footer: Partial<Record<View, { secondary: string; primary: string; enabled: boolean; onPrimary: () => void }>> = {
    'create-cpf': { secondary: 'Cancelar', primary: 'Continuar', enabled: isValidCpf(cpf), onPrimary: () => setView('create-pix') },
    'create-pix': { secondary: 'Voltar', primary: 'Continuar', enabled: isValidPixKey(pixKey), onPrimary: () => setView('create-review') },
    'create-review': { secondary: 'Voltar', primary: 'Confirmar', enabled: !saving, onPrimary: handleConfirm },
    'edit-pix': { secondary: 'Cancelar', primary: 'Revisar', enabled: isValidPixKey(pixKey) && pixKey.trim() !== (account?.pixKey ?? '').trim(), onPrimary: () => setView('edit-review') },
    'edit-review': { secondary: 'Voltar', primary: 'Confirmar', enabled: !saving, onPrimary: handleConfirm },
  };
  const bar = footer[view];
  // No Figma, o resumo/estado vazio tem fundo cinza e os passos de cadastro/alteração são brancos.
  const pageBg = view === 'summary' ? 'bg-[#F3F3F3]' : 'bg-white';

  const renderBody = () => {
    switch (view) {
      case 'create-cpf':
        return (
          <>
            <StepIndicator step={1} />
            {heading('Cadastre seu CPF', 'Informe seu CPF para receber os valores das suas vendas na WAI.')}
            <div className="space-y-3 mb-4">
              <FormField required label="CPF" value={cpf} onChange={(v) => setCpf(formatCpf(v))} placeholder="000.000.000-00" inputMode="numeric" />
              <FormField label="Nome completo" value={user.name} onChange={() => undefined} readOnly />
            </div>
            <InfoNote>O CPF informado será vinculado à sua conta WAI e não poderá ser alterado depois.</InfoNote>
          </>
        );
      case 'create-pix':
      case 'edit-pix':
        return (
          <>
            {view === 'create-pix' && <StepIndicator step={2} />}
            {heading('Cadastre sua chave Pix', 'A chave PIX deve estar vinculada ao mesmo CPF informado anteriormente para receber seus pagamentos.')}
            <div className="mb-4">
              <FormField required label="Chave PIX" value={pixKey} onChange={setPixKey} placeholder="email@provedor.com.br" />
            </div>
            <InfoNote>Você pode alterar sua chave Pix a qualquer momento, desde que esteja vinculada ao CPF cadastrado.</InfoNote>
          </>
        );
      case 'create-review':
      case 'edit-review':
        return (
          <>
            {view === 'create-review' && <StepIndicator step={3} />}
            {heading('Revise seus dados', 'Confira seus dados antes de confirmar o cadastro.')}
            {reviewCard}
          </>
        );
      default:
        return null;
    }
  };

  const renderSummary = () => {
    if (loading) return <Skeleton className="h-28 w-full rounded-2xl" />;
    if (!account) {
      return (
        <div className="flex flex-col items-center text-center pt-24">
          <img src="/paymentRecive.png" alt="" className="w-40 h-auto mb-6" />
          <h2 className="text-foreground mb-2" style={{ fontSize: 'var(--text-lg)', fontWeight: 'var(--font-weight-bold)' }}>Nenhuma conta cadastrada</h2>
          <p className="text-muted-foreground mb-6 max-w-[280px]" style={{ fontSize: '14px' }}>
            Cadastre seus dados bancários para receber os valores das suas vendas de roteiros.
          </p>
          <button
            type="button"
            onClick={startCreate}
            className="btn-outline h-12 gap-2"
            style={{
              padding: '12px 16px 12px 24px',
              borderRadius: '16px',
              borderColor: 'hsl(var(--foreground))',
              fontSize: 'var(--text-base)',
              fontWeight: 'var(--font-weight-semibold)',
            }}
          >
            Adicionar conta bancária
          </button>
        </div>
      );
    }
    return (
      <>
        <h2 className="text-foreground mb-2" style={{ fontSize: '16px', fontWeight: 'var(--font-weight-semibold)' }}>Dados bancários</h2>
        <p className="text-muted-foreground mb-4" style={{ fontSize: '14px' }}>
          Esses são os dados que vamos enviar os valores que você recebeu pela venda dos roteiros.
        </p>
        <div className="mb-4">
          <AccountCard
            name={user.name}
            cpf={maskCpf(account.cpf)}
            pixKey={account.pixKey}
            action={
              <button type="button" onClick={startEdit} className="flex items-center gap-1 text-foreground flex-shrink-0" style={{ fontSize: 'var(--text-sm)', fontWeight: 'var(--font-weight-semibold)' }}>
                Alterar
                <Icon name="chevron_right" size={16} />
              </button>
            }
          />
        </div>
      </>
    );
  };

  return (
    <div className={`min-h-[100dvh] ${pageBg} pb-32`}>
      <div className={`sticky top-0 z-20 ${pageBg}`}>
        <div className="flex items-center gap-3 px-4 pb-2" style={{ paddingTop: 'calc(max(16px, env(safe-area-inset-top)) + 12px)' }}>
          <BackButton onClick={goBack} />
          <h1 className="text-foreground" style={{ fontSize: 'var(--text-xl)', fontWeight: 'var(--font-weight-bold)' }}>
            {TITLES[view]}
          </h1>
        </div>
      </div>

      <div className="px-4 pt-4">{view === 'summary' ? renderSummary() : renderBody()}</div>

      {bar && (
        <div className={`fixed bottom-0 left-1/2 -translate-x-1/2 w-full ${pageBg} border-t border-border px-4 pt-4 pb-[calc(env(safe-area-inset-bottom)+12px)] z-30 flex gap-3`}>
          <button type="button" onClick={goBack} disabled={saving} className="btn-outline flex-1 h-14 !rounded-[16px] !border-foreground bg-white" style={{ fontSize: '16px', fontWeight: 'var(--font-weight-bold)' }}>
            {bar.secondary}
          </button>
          <button
            type="button"
            onClick={bar.onPrimary}
            disabled={!bar.enabled}
            className="btn-primary flex-1 h-14 !rounded-[16px] disabled:!opacity-100 disabled:!bg-[#E4E4E4] disabled:!text-[#9A9A9A] disabled:cursor-not-allowed"
            style={{ fontSize: '16px', fontWeight: 'var(--font-weight-bold)' }}
          >
            {saving ? 'Salvando...' : bar.primary}
          </button>
        </div>
      )}
    </div>
  );
}

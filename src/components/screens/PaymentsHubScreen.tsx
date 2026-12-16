import type { ComponentType } from 'react';
import { CreditCard } from '@phosphor-icons/react/dist/csr/CreditCard';
import { Bank } from '@phosphor-icons/react/dist/csr/Bank';
import { Warning } from '@phosphor-icons/react/dist/csr/Warning';
import { CaretRight } from '@phosphor-icons/react/dist/csr/CaretRight';
import type { IconProps } from '@phosphor-icons/react';
import { BackButton } from '@/components/ui/BackButton';
import { usePayoutAccount } from '@/hooks/usePayoutAccount';

interface PaymentsHubScreenProps {
  onBack: () => void;
  onOpenSavedCards: () => void;
  onOpenPayoutAccount: () => void;
}

interface HubRowProps {
  icon: ComponentType<IconProps>;
  title: string;
  description: string;
  warning?: boolean;
  onClick: () => void;
}

function HubRow({ icon: Glyph, title, description, warning, onClick }: HubRowProps) {
  return (
    <button type="button" onClick={onClick} className="w-full flex items-center justify-between gap-3 text-left">
      <span className="flex items-center gap-3 min-w-0">
        <Glyph size={24} color="#141530" className="flex-shrink-0" aria-hidden="true" />
        <span className="flex flex-col min-w-0">
          <span style={{ fontSize: 16, fontWeight: 600, color: '#141530', lineHeight: '24px' }}>{title}</span>
          <span style={{ fontSize: 14, fontWeight: 500, color: '#646464', lineHeight: '20px' }}>{description}</span>
        </span>
      </span>
      <span className="flex items-center gap-2 flex-shrink-0">
        {warning && <Warning size={16} weight="fill" color="#FFAE00" aria-label="Pendente" />}
        <CaretRight size={16} color="#141530" aria-hidden="true" />
      </span>
    </button>
  );
}

function SectionTitle({ children }: { children: string }) {
  return <h2 style={{ fontSize: 16, fontWeight: 600, color: '#171F2C' }}>{children}</h2>;
}

/** "Pagamentos e repasses": cartões do viajante e conta de recebimento do criador. */
export function PaymentsHubScreen({ onBack, onOpenSavedCards, onOpenPayoutAccount }: PaymentsHubScreenProps) {
  const { account, loading } = usePayoutAccount();

  return (
    <div className="min-h-[100dvh] bg-white pb-6">
      <div className="sticky top-0 z-20 bg-white">
        <div className="flex items-center gap-4 px-4 pb-6" style={{ paddingTop: 'calc(max(16px, env(safe-area-inset-top)) + 12px)' }}>
          <BackButton onClick={onBack} />
          <h1 style={{ fontSize: 20, fontWeight: 700, color: '#171F2C' }}>Pagamentos e repasses</h1>
        </div>
      </div>

      <div className="px-4 flex flex-col gap-6">
        <section className="flex flex-col gap-4">
          <SectionTitle>Viajante</SectionTitle>
          <HubRow
            icon={CreditCard}
            title="Cartões salvos"
            description="Gerencie os cartões para compras no app"
            onClick={onOpenSavedCards}
          />
        </section>

        <div className="h-px w-full" style={{ background: '#F2F2F2' }} />

        <section className="flex flex-col gap-4">
          <SectionTitle>Criador</SectionTitle>
          <HubRow
            icon={Bank}
            title="Conta para recebimento"
            description="Gerencie onde receber pelas vendas dos seus roteiros"
            warning={!loading && !account}
            onClick={onOpenPayoutAccount}
          />
        </section>
      </div>
    </div>
  );
}

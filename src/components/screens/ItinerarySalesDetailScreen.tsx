import { useState } from 'react';
import { useBackHandler } from '@/lib/backStack';
import { Icon } from '@/components/ui/Icon';
import { CaretLeft } from '@phosphor-icons/react/dist/csr/CaretLeft';
import { cn } from '@/lib/utils';
import { SalesBalanceTab } from '@/components/screens/sales/SalesBalanceTab';
import { SalesOverviewTab } from '@/components/screens/sales/SalesOverviewTab';
import { SalesPerformanceTab } from '@/components/screens/sales/SalesPerformanceTab';
import { SalesAudienceTab } from '@/components/screens/sales/SalesAudienceTab';

interface ItinerarySalesDetailScreenProps {
  onBack: () => void;
}

type TabId = 'balance' | 'sales' | 'performance' | 'audience';

const TABS: { id: TabId; label: string }[] = [
  { id: 'balance', label: 'Saldo' },
  { id: 'sales', label: 'Vendas' },
  { id: 'performance', label: 'Desempenho' },
  { id: 'audience', label: 'Público' },
];

const PERIODS = [
  { days: 7, label: 'Últimos 7 dias' },
  { days: 30, label: 'Últimos 30 dias' },
  { days: 90, label: 'Últimos 90 dias' },
  { days: 365, label: 'Este ano' },
];

/**
 * Visão detalhada de vendas do criador (aberta por "Acessar mais" no dashboard do roteiro).
 * Tabs: Saldo · Vendas · Desempenho · Público.
 */
export function ItinerarySalesDetailScreen({ onBack }: ItinerarySalesDetailScreenProps) {
  // Arrastar da borda esquerda executa o mesmo que a seta de voltar.
  useBackHandler(onBack);
  const [tab, setTab] = useState<TabId>('balance');
  // O período vale para as tabs Vendas/Desempenho/Público; a tab Saldo não depende dele.
  const [periodDays, setPeriodDays] = useState(30);

  return (
    <div className="min-h-[100dvh] bg-[#F6F6F6]">
      <div className="flex items-center justify-between gap-3 px-4 pt-12 pb-8">
        <div className="flex items-center gap-4">
          <button onClick={onBack} aria-label="Voltar" className="w-6 h-6 flex items-center justify-center">
            <CaretLeft size={24} color="#141530" />
          </button>
          <h1 className="font-['Urbanist'] font-semibold text-[20px] leading-[24px] text-[#141530]">Suas vendas</h1>
        </div>
        <div className="relative">
          <select
            value={periodDays}
            onChange={(e) => setPeriodDays(Number(e.target.value))}
            className="h-12 pl-4 pr-9 bg-white rounded-[12px] appearance-none font-['Urbanist'] font-semibold text-[14px] text-[#141530] outline-none shadow-sm"
          >
            {PERIODS.map((p) => (
              <option key={p.days} value={p.days}>
                {p.label}
              </option>
            ))}
          </select>
          <Icon
            name="expand_more"
            size={20}
            className="absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none text-[#141530]"
          />
        </div>
      </div>

      <div className="flex gap-4 mx-4 mb-8 border-b border-[#E7E7EE]">
        {TABS.map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={cn(
              "pb-2 -mb-px font-['Urbanist'] text-[16px] leading-[19px] border-b-2 transition-colors",
              tab === t.id
                ? 'border-[#141530] text-[#141530] font-semibold'
                : 'border-transparent text-[#7F7F7F] font-medium',
            )}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'balance' && <SalesBalanceTab />}
      {tab === 'sales' && <SalesOverviewTab periodDays={periodDays} />}
      {tab === 'performance' && <SalesPerformanceTab periodDays={periodDays} />}
      {tab === 'audience' && <SalesAudienceTab periodDays={periodDays} />}
    </div>
  );
}

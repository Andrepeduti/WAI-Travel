import { useEffect, useMemo, useState } from 'react';
import { endOfMonth, format, isToday, startOfMonth } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { toast } from 'sonner';

import { Icon } from '@/components/ui/Icon';
import { useAuth } from '@/contexts/AuthContext';
import {
  getBalanceHistory,
  getPayoutOverview,
  type BalanceHistoryItem,
  type PayoutOverview,
} from '@/lib/salesBalanceApi';
import { cn } from '@/lib/utils';
import { BalanceTabSkeleton } from '@/components/screens/sales/SalesSkeletons';

const formatBRL = (cents: number) =>
  `R$ ${(Math.abs(cents) / 100).toLocaleString('pt-BR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

const PREVIEW_COUNT = 5;

export function SalesBalanceTab() {
  const { user } = useAuth();
  const [overview, setOverview] = useState<PayoutOverview | null>(null);
  const [history, setHistory] = useState<BalanceHistoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');
  const [showAll, setShowAll] = useState(false);

  useEffect(() => {
    if (!user?.id) return;
    let cancelled = false;
    setLoading(true);
    Promise.all([getPayoutOverview(), getBalanceHistory(user.id)]).then(([ov, hist]) => {
      if (cancelled) return;
      setOverview(ov);
      setHistory(hist);
      setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [user?.id]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return history;
    return history.filter((h) => `${h.title} ${h.subtitle}`.toLowerCase().includes(q));
  }, [history, query]);

  const visible = showAll || query ? filtered : filtered.slice(0, PREVIEW_COUNT);

  const nextDateLabel = overview?.nextPayoutDate
    ? format(new Date(`${overview.nextPayoutDate}T12:00:00`), 'dd/MM/yyyy')
    : '—';

  const handleRedeem = () => {
    if (!overview?.hasAccount) {
      toast.info('Cadastre seu CPF como chave Pix para receber os repasses.');
      return;
    }
    toast.info(
      overview.nextPayoutDate
        ? `Os repasses são feitos automaticamente via Pix em ${nextDateLabel}.`
        : 'Os repasses são feitos automaticamente via Pix.',
    );
  };

  const dateLabel = (iso: string) => {
    const d = new Date(iso);
    return isToday(d) ? `Hoje, ${format(d, 'HH:mm')}` : format(d, "d 'de' MMM, HH:mm", { locale: ptBR });
  };

  if (loading) return <BalanceTabSkeleton />;

  return (
    <div className="flex flex-col gap-4 px-4 pb-10">
      {/* Saldo disponível */}
      <div className="bg-[#141530] rounded-[16px] p-6 flex flex-col gap-4 text-white">
        <div className="flex flex-col gap-1">
          <h2 className="font-['Urbanist'] font-semibold text-[16px] leading-[19px]">
            Saldo disponível para resgate
          </h2>
          <p className="font-['Urbanist'] font-medium text-[14px] leading-[17px] text-[#B6B6B6]">
            Valor das suas vendas concluídas até {format(endOfMonth(new Date()), 'dd/MM')}.
          </p>
        </div>
        <span className="font-['Urbanist'] font-bold text-[24px] leading-[29px]">
          {loading ? '—' : formatBRL(overview?.availableCents ?? 0)}
        </span>
        <button
          onClick={handleRedeem}
          className="self-start flex items-center gap-1 h-10 px-4 rounded-[12px] bg-[#9DCC36] text-[#141530] font-['Urbanist'] font-bold text-[14px] active:scale-95 transition-transform"
        >
          Resgatar saldo
          <Icon name="chevron_right" size={18} className="text-[#141530]" />
        </button>
      </div>

      {/* Próximo resgate */}
      <div className="bg-white rounded-[16px] p-6 flex flex-col gap-4 shadow-sm">
        <div className="flex flex-col gap-1">
          <h2 className="font-['Urbanist'] font-semibold text-[16px] leading-[19px] text-[#141530]">
            Próximo resgate
          </h2>
          <p className="font-['Urbanist'] font-medium text-[14px] leading-[17px] text-[#676767]">
            Vendas feitas a partir de {format(startOfMonth(new Date()), 'dd/MM')}.
          </p>
        </div>
        <span className="font-['Urbanist'] font-bold text-[20px] leading-[24px] text-[#141530]">
          {loading ? '—' : formatBRL(overview?.pendingCents ?? 0)}
        </span>
        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-2">
            <Icon name="calendar_today" size={16} className="text-[#141530]" />
            <span className="font-['Urbanist'] font-semibold text-[14px] text-[#141530]">
              Disponível em
            </span>
          </div>
          <span className="pl-6 font-['Urbanist'] font-medium text-[14px] text-[#7F7F7F]">{nextDateLabel}</span>
        </div>
      </div>

      {/* Histórico */}
      <div className="bg-white rounded-[16px] p-6 flex flex-col gap-4 shadow-sm">
        <h2 className="font-['Urbanist'] font-semibold text-[16px] leading-[19px] text-[#141530]">
          Histórico de vendas
        </h2>
        <div className="flex items-center gap-2 h-11 px-3 mb-2 rounded-[12px] bg-[#F3F3F3]">
          <Icon name="search" size={20} className="text-[#141530]" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar por uma transação..."
            className="flex-1 bg-transparent outline-none font-['Urbanist'] font-medium text-[14px] text-[#141530] placeholder:text-[#7F7F7F]"
          />
        </div>

        {loading ? (
          <p className="text-muted-foreground text-xs">Carregando…</p>
        ) : visible.length === 0 ? (
          <p className="text-muted-foreground text-[13px] text-center py-6">
            {query ? 'Nenhuma transação encontrada.' : 'Suas vendas e resgates aparecerão aqui.'}
          </p>
        ) : (
          <ul className="flex flex-col divide-y divide-[#E7E7EE]">
            {visible.map((h) => (
              <li key={h.id} className="flex items-center gap-3 py-4 first:pt-0 last:pb-0">
                {h.imageUrl ? (
                  <img src={h.imageUrl} alt="" className="w-[55px] h-[55px] rounded-[8px] object-cover shrink-0" />
                ) : (
                  <div className="w-[55px] h-[55px] rounded-[8px] bg-[#E7E7EE] flex items-center justify-center shrink-0">
                    <Icon name="account_balance" size={24} className="text-[#141530]" />
                  </div>
                )}
                <div className="flex-1 min-w-0 flex flex-col">
                  <span className="font-['Urbanist'] font-semibold text-[14px] text-[#141530] truncate">{h.title}</span>
                  <span className="font-['Urbanist'] font-medium text-[12px] text-[#7F7F7F] truncate">{h.subtitle}</span>
                </div>
                <div className="flex flex-col items-end shrink-0">
                  <span
                    className={cn(
                      "font-['Urbanist'] font-semibold text-[14px]",
                      h.amountCents >= 0 ? 'text-[#2E7D32]' : 'text-[#141530]',
                    )}
                  >
                    {h.amountCents >= 0 ? '+ ' : '- '}
                    {formatBRL(h.amountCents)}
                  </span>
                  <span className="font-['Urbanist'] font-medium text-[12px] text-[#7F7F7F]">{dateLabel(h.createdAt)}</span>
                </div>
                <Icon name="chevron_right" size={20} className="text-[#141530] shrink-0" />
              </li>
            ))}
          </ul>
        )}

        {!showAll && !query && filtered.length > PREVIEW_COUNT && (
          <button
            onClick={() => setShowAll(true)}
            className="h-12 rounded-[16px] border border-[#141530] flex items-center justify-center gap-1 font-['Urbanist'] font-semibold text-[14px] text-[#141530] active:scale-[0.99]"
          >
            Ir para todas as vendas
            <Icon name="chevron_right" size={18} className="text-[#141530]" />
          </button>
        )}
      </div>
    </div>
  );
}

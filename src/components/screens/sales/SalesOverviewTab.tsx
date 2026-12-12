import { useEffect, useMemo, useState } from 'react';
import { useDragScroll } from '@/hooks/use-drag-scroll';
import { format, startOfDay, startOfMonth, subDays, subMonths } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';

import { Icon } from '@/components/ui/Icon';
import { useAuth } from '@/contexts/AuthContext';
import { getSellerSales, type SellerItineraryInfo, type SellerSale } from '@/lib/salesReportApi';
import { KpiCard, trendLabel } from '@/components/screens/sales/KpiCard';
import { OverviewTabSkeleton } from '@/components/screens/sales/SalesSkeletons';

const formatBRL = (cents: number) =>
  `R$ ${(cents / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const PREVIEW_COUNT = 5;

interface SalesOverviewTabProps {
  periodDays: number;
}

export function SalesOverviewTab({ periodDays }: SalesOverviewTabProps) {
  const { user } = useAuth();
  const [sales, setSales] = useState<SellerSale[]>([]);
  const [itineraries, setItineraries] = useState<Record<string, SellerItineraryInfo>>({});
  const [loading, setLoading] = useState(true);
  const [showAllItineraries, setShowAllItineraries] = useState(false);
  const drag = useDragScroll<HTMLDivElement>();

  // Janela atual: de (hoje - (dias-1)) 00:00 até agora; anterior: mesma duração logo antes.
  const { start, prevStart } = useMemo(() => {
    const s = startOfDay(subDays(new Date(), periodDays - 1));
    return { start: s, prevStart: subDays(s, periodDays) };
  }, [periodDays]);

  useEffect(() => {
    if (!user?.id) return;
    let cancelled = false;
    setLoading(true);
    getSellerSales(user.id, prevStart.toISOString()).then((res) => {
      if (cancelled) return;
      setSales(res.sales);
      setItineraries(res.itineraries);
      setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [user?.id, prevStart]);

  const { current, previous } = useMemo(() => {
    const cur: SellerSale[] = [];
    const prev: SellerSale[] = [];
    for (const s of sales) {
      const d = new Date(s.created_at);
      if (d >= start) cur.push(s);
      else if (d >= prevStart) prev.push(s);
    }
    return { current: cur, previous: prev };
  }, [sales, start, prevStart]);

  const totals = (rows: SellerSale[]) => {
    const gross = rows.reduce((a, r) => a + (r.gross_cents ?? 0), 0);
    const net = rows.reduce((a, r) => a + (r.net_cents ?? 0), 0);
    return { gross, net, count: rows.length, ticket: rows.length ? Math.round(gross / rows.length) : 0 };
  };
  const cur = useMemo(() => totals(current), [current]);
  const prev = useMemo(() => totals(previous), [previous]);

  // Receita bruta por roteiro (janela atual), do maior para o menor.
  const byItinerary = useMemo(() => {
    const map = new Map<string, { id: string; count: number; gross: number; net: number }>();
    for (const s of current) {
      const e = map.get(s.itinerary_id) ?? { id: s.itinerary_id, count: 0, gross: 0, net: 0 };
      e.count += 1;
      e.gross += s.gross_cents ?? 0;
      e.net += s.net_cents ?? 0;
      map.set(s.itinerary_id, e);
    }
    return Array.from(map.values()).sort((a, b) => b.net - a.net);
  }, [current]);

  // Insight: só aparece quando a receita cresceu em relação à janela anterior.
  const insight = useMemo(() => {
    if (cur.gross <= 0 || prev.gross <= 0 || cur.gross <= prev.gross) return null;
    const pct = Math.round(((cur.gross - prev.gross) / prev.gross) * 100);
    const top = byItinerary[0] ? itineraries[byItinerary[0].id]?.title : null;
    return { pct, top };
  }, [cur.gross, prev.gross, byItinerary, itineraries]);

  // Gráfico: diário até 30 dias, mensal acima disso (como no Figma).
  const chartData = useMemo(() => {
    const monthly = periodDays > 30;
    const buckets: { key: string; label: string; revenue: number }[] = [];
    if (monthly) {
      const months = periodDays >= 365 ? 12 : Math.ceil(periodDays / 30) + 1;
      for (let i = months - 1; i >= 0; i -= 1) {
        const d = startOfMonth(subMonths(new Date(), i));
        buckets.push({ key: format(d, 'yyyy-MM'), label: format(d, 'MMM', { locale: ptBR }), revenue: 0 });
      }
    } else {
      for (let i = periodDays - 1; i >= 0; i -= 1) {
        const d = subDays(startOfDay(new Date()), i);
        buckets.push({ key: format(d, 'yyyy-MM-dd'), label: format(d, 'dd/MM'), revenue: 0 });
      }
    }
    const index = new Map(buckets.map((b) => [b.key, b]));
    for (const s of sales) {
      const d = new Date(s.created_at);
      const b = index.get(format(d, monthly ? 'yyyy-MM' : 'yyyy-MM-dd'));
      if (b && d >= (monthly ? subMonths(startOfMonth(new Date()), buckets.length - 1) : start)) {
        b.revenue += s.gross_cents ?? 0;
      }
    }
    return buckets;
  }, [sales, periodDays, start]);

  const visibleItineraries = showAllItineraries ? byItinerary : byItinerary.slice(0, PREVIEW_COUNT);

  if (loading) {
    return (
      <div className="flex flex-col gap-4">
        <h2 className="px-4 font-['Urbanist'] font-semibold text-[18px] leading-[22px] text-[#171F2C]">
          Resumo financeiro
        </h2>
        <OverviewTabSkeleton />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4 pb-10">
      <h2 className="px-4 font-['Urbanist'] font-semibold text-[18px] leading-[22px] text-[#171F2C]">
        Resumo financeiro
      </h2>

      {insight && (
        <div className="mx-4 flex items-start gap-3 p-3 rounded-[12px] bg-[#E4E2FB] border border-[#C9C5F5]">
          <Icon name="lightbulb" size={20} className="text-[#141530] shrink-0 mt-0.5" />
          <div className="flex flex-col gap-1">
            <p className="font-['Urbanist'] font-semibold text-[14px] leading-[17px] text-[#141530]">
              Suas vendas estão crescendo
            </p>
            <p className="font-['Urbanist'] font-medium text-[12px] leading-[15px] text-[#4A4A6A]">
              Sua receita cresceu {insight.pct}% em relação ao período anterior
              {insight.top ? `, impulsionada principalmente pelo roteiro ${insight.top}.` : '.'}
            </p>
          </div>
        </div>
      )}

      <div className="px-4 grid grid-cols-2 gap-3">
        <KpiCard icon="payments" label="Receita bruta" value={formatBRL(cur.gross)} trend={trendLabel(cur.gross, prev.gross)} trendDays={periodDays} />
        <KpiCard icon="account_balance_wallet" label="Receita líquida" value={formatBRL(cur.net)} trend={trendLabel(cur.net, prev.net)} trendDays={periodDays} />
        <KpiCard icon="shopping_bag" label="Roteiros vendidos" value={cur.count.toLocaleString('pt-BR')} trend={trendLabel(cur.count, prev.count)} trendDays={periodDays} />
        <KpiCard icon="sell" label="Ticket médio" value={formatBRL(cur.ticket)} trend={trendLabel(cur.ticket, prev.ticket)} trendDays={periodDays} />
      </div>

      {/* Evolução da receita bruta */}
      <div className="mx-4 bg-white rounded-[16px] p-6 flex flex-col gap-3 h-[260px] shadow-sm">
        <h3 className="font-['Urbanist'] font-medium text-[14px] leading-[17px] text-[#141530]">
          Evolução da receita bruta
        </h3>
        <div className="flex-1 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={chartData} margin={{ top: 4, right: 8, left: -16, bottom: 0 }}>
              <CartesianGrid stroke="#E7E7EE" />
              <XAxis
                dataKey="label"
                tick={{ fontSize: 10, fill: '#141530', fontFamily: 'Urbanist' }}
                interval="preserveStartEnd"
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                allowDecimals={false}
                tick={{ fontSize: 10, fill: '#141530', fontFamily: 'Urbanist' }}
                axisLine={false}
                tickLine={false}
                width={36}
                // `revenue` está em centavos: converte para reais antes de abreviar.
                tickFormatter={(cents) => {
                  const reais = cents / 100;
                  if (reais <= 0) return '0';
                  return reais >= 1000 ? `${Math.round(reais / 100) / 10}k` : String(Math.round(reais));
                }}
              />
              <Tooltip
                contentStyle={{ borderRadius: 12, border: 'none', boxShadow: '0 4px 12px rgba(0,0,0,0.08)', fontSize: 12 }}
                formatter={(value: any) => [formatBRL(value), 'Receita bruta']}
              />
              <Line type="monotone" dataKey="revenue" stroke="#7987FF" strokeWidth={2} dot={false} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Vendas por roteiro */}
      <div className="flex flex-col gap-3 mt-4">
        <div className="px-4 flex items-center justify-between">
          <h3 className="font-['Urbanist'] font-semibold text-[18px] leading-[22px] text-[#171F2C]">Vendas por roteiro</h3>
          {byItinerary.length > PREVIEW_COUNT && (
            <button
              onClick={() => setShowAllItineraries((v) => !v)}
              className="flex items-center gap-1 font-['Urbanist'] font-semibold text-[14px] text-[#141530]"
            >
              {showAllItineraries ? 'Exibir menos' : 'Exibir todas'}
              <Icon name="chevron_right" size={20} className="text-[#141530]" />
            </button>
          )}
        </div>

        {loading ? (
          <p className="px-4 text-muted-foreground text-xs">Carregando…</p>
        ) : visibleItineraries.length === 0 ? (
          <p className="px-4 text-muted-foreground text-[13px]">Nenhuma venda no período.</p>
        ) : (
          <div
            ref={drag.ref}
            {...(showAllItineraries ? {} : drag.handlers)}
            className={
              showAllItineraries
                ? 'px-4 flex flex-col gap-3'
                : 'flex gap-3 overflow-x-auto px-4 pb-2 scrollbar-hide snap-x snap-mandatory scroll-px-4 cursor-grab select-none'
            }
          >
            {visibleItineraries.map((row) => {
              const it = itineraries[row.id];
              return (
                <div
                  key={row.id}
                  className={`bg-white rounded-[16px] overflow-hidden shadow-sm ${showAllItineraries ? 'w-full' : 'w-[260px] shrink-0 snap-start'}`}
                >
                  {it?.coverUrl ? (
                    <img src={it.coverUrl} alt="" draggable={false} className="w-full h-[130px] object-cover" />
                  ) : (
                    <div className="w-full h-[130px] bg-[#E7E7EE]" />
                  )}
                  <div className="p-4 flex flex-col gap-3">
                    <p className="font-['Urbanist'] font-semibold text-[14px] text-[#141530] truncate">
                      {it?.title ?? 'Roteiro'}
                    </p>
                    <div className="flex items-center justify-between border-b border-[#E7E7EE] pb-3">
                      <span className="font-['Urbanist'] font-medium text-[14px] text-[#141530]">Vendas</span>
                      <span className="font-['Urbanist'] font-semibold text-[14px] text-[#141530]">{row.count}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="font-['Urbanist'] font-medium text-[14px] text-[#141530]">Receita líquida</span>
                      <span className="font-['Urbanist'] font-semibold text-[14px] text-[#141530]">{formatBRL(row.net)}</span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

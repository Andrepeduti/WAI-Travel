import { useEffect, useMemo, useState } from 'react';
import { startOfDay, subDays } from 'date-fns';

import { Icon } from '@/components/ui/Icon';
import { useAuth } from '@/contexts/AuthContext';
import { KpiCard, trendLabel } from '@/components/screens/sales/KpiCard';
import {
  getCreatorPerformance,
  getFollowerStats,
  getTrendingDestination,
  getRatingStats,
  type FollowerStats,
  type ItineraryPerformance,
  type RatingStats,
  type TrendingDestination,
} from '@/lib/creatorPerformanceApi';
import { getSellerSales, type SellerSale } from '@/lib/salesReportApi';
import { PerformanceTabSkeleton } from '@/components/screens/sales/SalesSkeletons';

const pct = (n: number) => `${n.toFixed(2).replace('.', ',')}%`;
const pctShort = (n: number) => `${(Math.round(n * 10) / 10).toString().replace('.', ',')}%`;
const rate = (num: number, den: number) => (den > 0 ? (num / den) * 100 : 0);

interface SalesPerformanceTabProps {
  periodDays: number;
}

export function SalesPerformanceTab({ periodDays }: SalesPerformanceTabProps) {
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [rows, setRows] = useState<ItineraryPerformance[]>([]);
  const [sales, setSales] = useState<SellerSale[]>([]);
  const [followers, setFollowers] = useState<FollowerStats>({ current: 0, previous: 0 });
  const [ratings, setRatings] = useState<RatingStats>({ current: null, previous: null });
  const [trending, setTrending] = useState<TrendingDestination | null>(null);

  // Mesma regra de janelas do dashboard: [hoje-(dias-1), agora] vs. a janela imediatamente anterior.
  const { start, prevStart } = useMemo(() => {
    const s = startOfDay(subDays(new Date(), periodDays - 1));
    return { start: s, prevStart: subDays(s, periodDays) };
  }, [periodDays]);

  useEffect(() => {
    if (!user?.id) return;
    let cancelled = false;
    setLoading(true);
    (async () => {
      const [perf, salesRes, fol, trend] = await Promise.all([
        getCreatorPerformance(periodDays),
        getSellerSales(user.id, prevStart.toISOString()),
        getFollowerStats(user.id, start.toISOString(), prevStart.toISOString()),
        getTrendingDestination(periodDays),
      ]);
      const rat = await getRatingStats(perf.map((p) => p.id), start.toISOString(), prevStart.toISOString());
      if (cancelled) return;
      setRows(perf);
      setSales(salesRes.sales);
      setFollowers(fol);
      setRatings(rat);
      setTrending(trend);
      setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [user?.id, periodDays, start, prevStart]);

  // Vendas por roteiro (atual / anterior).
  const salesCount = useMemo(() => {
    const cur = new Map<string, number>();
    const prev = new Map<string, number>();
    let curTotal = 0;
    let prevTotal = 0;
    for (const s of sales) {
      if (new Date(s.created_at) >= start) {
        cur.set(s.itinerary_id, (cur.get(s.itinerary_id) ?? 0) + 1);
        curTotal += 1;
      } else {
        prev.set(s.itinerary_id, (prev.get(s.itinerary_id) ?? 0) + 1);
        prevTotal += 1;
      }
    }
    return { cur, prev, curTotal, prevTotal };
  }, [sales, start]);

  const totals = useMemo(() => {
    const sum = (f: (r: ItineraryPerformance) => number) => rows.reduce((a, r) => a + f(r), 0);
    const views = sum((r) => r.viewsCurrent);
    const viewsPrev = sum((r) => r.viewsPrevious);
    // Engajamento = favoritos + compartilhamentos.
    const eng = sum((r) => r.favsCurrent + r.sharesCurrent);
    const engPrev = sum((r) => r.favsPrevious + r.sharesPrevious);
    return { views, viewsPrev, eng, engPrev };
  }, [rows]);

  // Taxas só consideram roteiros COM visualização registrada na janela. O tracking começou
  // recentemente e favoritos/compras podem acontecer sem abrir o detalhe; sem esse filtro o
  // numerador ficava maior que o denominador (ex.: conversão 150%). Também limitadas a 100%.
  const cap = (n: number) => Math.min(n, 100);
  const tracked = rows.filter((r) => r.viewsCurrent > 0);
  const trackedPrev = rows.filter((r) => r.viewsPrevious > 0);
  const sumOf = (list: ItineraryPerformance[], f: (r: ItineraryPerformance) => number) =>
    list.reduce((a, r) => a + f(r), 0);

  const conversion = cap(
    rate(sumOf(tracked, (r) => salesCount.cur.get(r.id) ?? 0), sumOf(tracked, (r) => r.viewsCurrent)),
  );
  const conversionPrev = cap(
    rate(sumOf(trackedPrev, (r) => salesCount.prev.get(r.id) ?? 0), sumOf(trackedPrev, (r) => r.viewsPrevious)),
  );
  const engRate = cap(
    rate(sumOf(tracked, (r) => r.favsCurrent + r.sharesCurrent), sumOf(tracked, (r) => r.viewsCurrent)),
  );
  const engRatePrev = cap(
    rate(sumOf(trackedPrev, (r) => r.favsPrevious + r.sharesPrevious), sumOf(trackedPrev, (r) => r.viewsPrevious)),
  );

  // Top roteiros.
  const top = useMemo(() => {
    const items = rows.map((r) => {
      const sold = salesCount.cur.get(r.id) ?? 0;
      return {
        r,
        sold,
        conv: Math.min(rate(sold, r.viewsCurrent), 100),
        eng: Math.min(rate(r.favsCurrent + r.sharesCurrent, r.viewsCurrent), 100),
      };
    });
    const best = <T,>(list: T[], key: (t: T) => number) =>
      list.length ? list.reduce((a, b) => (key(b) > key(a) ? b : a)) : null;

    const mostSold = best(items.filter((i) => i.sold > 0), (i) => i.sold);
    const bestConv = best(items.filter((i) => i.sold > 0 && i.r.viewsCurrent > 0), (i) => i.conv);
    const bestEng = best(items.filter((i) => i.eng > 0), (i) => i.eng);

    const out: { r: ItineraryPerformance; text: string; badge: string }[] = [];
    if (mostSold)
      out.push({ r: mostSold.r, badge: 'Mais vendido', text: `Esse roteiro teve ${mostSold.sold} ${mostSold.sold === 1 ? 'venda' : 'vendas'}.` });
    if (bestConv)
      out.push({ r: bestConv.r, badge: 'Maior conversão', text: `Esse roteiro teve ${pctShort(bestConv.conv)} de conversão.` });
    if (bestEng)
      out.push({ r: bestEng.r, badge: 'Maior engajamento', text: `Esse roteiro teve ${pctShort(bestEng.eng)} de engajamento.` });
    return out;
  }, [rows, salesCount]);

  // Oportunidades: 3 itens fixos (como no Figma). Cada um usa dado real quando existe volume
  // suficiente; senão mostra uma dica neutra (sem números inventados).
  const opportunities = useMemo(() => {
    // 1) Destino em alta (interesse na plataforma: visualizações + favoritos + vendas).
    const trendItem = trending
      ? {
          title: `${trending.destination} está em alta!`,
          text:
            trending.previous > 0
              ? `${trending.destination} teve +${Math.round(((trending.current - trending.previous) / trending.previous) * 100)}% de interesse nos últimos ${periodDays === 1 ? 'dias' : `${periodDays} dias`}.`
              : `${trending.destination} ganhou ${trending.current} interações nos últimos ${periodDays} dias.`,
        }
      : {
          title: 'Destinos em alta',
          text: 'Ainda não há volume suficiente de interesse no período para apontar um destino em alta.',
        };

    // 2) Duração x vendas (média de vendas por roteiro em cada faixa).
    const avg = (list: ItineraryPerformance[]) =>
      list.length ? list.reduce((a, r) => a + (salesCount.cur.get(r.id) ?? 0), 0) / list.length : 0;
    const short = rows.filter((r) => r.durationDays != null && r.durationDays <= 5);
    const long = rows.filter((r) => r.durationDays != null && r.durationDays >= 6);
    let revenueItem = {
      title: 'Potencial de receita',
      text: 'Publique roteiros com durações diferentes para descobrir qual formato vende mais.',
    };
    if (short.length && long.length) {
      const a = avg(short);
      const b = avg(long);
      const [hi, lo, hiLabel, loLabel] = b >= a ? [b, a, '6 dias ou mais', 'até 5 dias'] : [a, b, 'até 5 dias', '6 dias ou mais'];
      if (lo > 0 && hi / lo >= 1.2) {
        revenueItem = {
          title: 'Potencial de receita',
          text: `Seus roteiros de ${hiLabel} vendem ${(Math.round((hi / lo) * 10) / 10).toString().replace('.', ',')}× mais que os de ${loLabel}.`,
        };
      }
    }

    // 3) Muita visualização e nenhuma venda.
    const unsold = rows
      .filter((r) => r.viewsCurrent >= 5 && (salesCount.cur.get(r.id) ?? 0) === 0)
      .sort((a, b) => b.viewsCurrent - a.viewsCurrent)[0];
    const recommendation = unsold
      ? {
          title: 'Recomendação',
          text: `${unsold.title} teve ${unsold.viewsCurrent} visualizações e nenhuma venda. Revise preço, capa e descrição para converter melhor.`,
        }
      : {
          title: 'Recomendação',
          text: 'Capa, descrição e preço bem ajustados ajudam seus roteiros a converter mais visualizações em vendas.',
        };

    return [trendItem, revenueItem, recommendation];
  }, [rows, salesCount, trending, periodDays]);

  const ratingValue = ratings.current ?? null;

  if (loading) {
    return (
      <div className="flex flex-col gap-4">
        <h2 className="px-4 font-['Urbanist'] font-semibold text-[18px] leading-[22px] text-[#171F2C]">Performance</h2>
        <PerformanceTabSkeleton />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4 px-4 pb-10">
      <h2 className="font-['Urbanist'] font-semibold text-[18px] leading-[22px] text-[#171F2C]">Performance</h2>

      <div className="grid grid-cols-2 gap-3">
        <KpiCard icon="visibility" label="Visualizações" value={loading ? '—' : totals.views.toLocaleString('pt-BR')} trend={trendLabel(totals.views, totals.viewsPrev)} trendDays={periodDays} />
        <KpiCard icon="trending_up" label="Conversão" value={loading ? '—' : pct(conversion)} trend={trendLabel(conversion, conversionPrev)} trendDays={periodDays} />
        <KpiCard icon="groups" label="Engajamento" value={loading ? '—' : totals.eng.toLocaleString('pt-BR')} trend={trendLabel(totals.eng, totals.engPrev)} trendDays={periodDays} />
        <KpiCard
          icon="star"
          label="Avaliação média"
          value={loading ? '—' : ratingValue != null ? ratingValue.toFixed(1).replace('.', ',') : '–'}
          trend={trendLabel(ratings.current ?? 0, ratings.previous ?? 0)}
          trendDays={periodDays}
        />
        <KpiCard icon="person_add" label="Novos seguidores" value={loading ? '—' : followers.current.toLocaleString('pt-BR')} trend={trendLabel(followers.current, followers.previous)} trendDays={periodDays} />
        <KpiCard icon="favorite" label="Taxa de engajamento" value={loading ? '—' : pct(engRate)} trend={trendLabel(engRate, engRatePrev)} trendDays={periodDays} />
      </div>

      {/* Top roteiros */}
      <div className="bg-white rounded-[16px] p-4 flex flex-col gap-4 shadow-sm">
        <h3 className="font-['Urbanist'] font-semibold text-[16px] leading-[19px] text-[#141530]">Top 3 roteiros</h3>
        {loading ? (
          <p className="text-muted-foreground text-xs">Carregando…</p>
        ) : top.length === 0 ? (
          <p className="text-muted-foreground text-[13px]">Os destaques aparecem quando seus roteiros tiverem vendas e engajamento no período.</p>
        ) : (
          <ul className="flex flex-col divide-y divide-[#E7E7EE]">
            {top.map((t) => (
              <li key={t.badge} className="flex items-center gap-3 py-4 first:pt-0 last:pb-0">
                {t.r.coverUrl ? (
                  <img src={t.r.coverUrl} alt="" className="w-[64px] h-[64px] rounded-[8px] object-cover shrink-0" />
                ) : (
                  <div className="w-[64px] h-[64px] rounded-[8px] bg-[#E7E7EE] shrink-0" />
                )}
                <div className="flex-1 min-w-0 flex flex-col gap-1">
                  <span className="font-['Urbanist'] font-semibold text-[14px] text-[#141530] truncate">{t.r.title}</span>
                  <span className="font-['Urbanist'] font-medium text-[12px] text-[#7F7F7F]">{t.text}</span>
                  <span className="self-start px-3 py-1 rounded-[9px] border border-[#141530] font-['Urbanist'] font-medium text-[12px] text-[#141530]">
                    {t.badge}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Oportunidades */}
      {!loading && (
        <div className="bg-white rounded-[16px] p-4 flex flex-col gap-4 shadow-sm">
          <h3 className="font-['Urbanist'] font-semibold text-[16px] leading-[19px] text-[#141530]">Oportunidades</h3>
          <ul className="flex flex-col divide-y divide-[#E7E7EE]">
            {opportunities.map((o) => (
              <li key={o.title} className="flex flex-col gap-1 py-4 first:pt-0 last:pb-0">
                <div className="flex items-center gap-2">
                  <Icon name="lightbulb" size={18} className="text-[#141530]" />
                  <span className="font-['Urbanist'] font-semibold text-[14px] text-[#141530]">{o.title}</span>
                </div>
                <p className="pl-6 font-['Urbanist'] font-medium text-[12px] leading-[15px] text-[#7F7F7F]">{o.text}</p>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

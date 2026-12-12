import { useEffect, useState } from 'react';
import { Cell, Pie, PieChart, ResponsiveContainer } from 'recharts';

import { getCreatorAudience, type AudienceStats } from '@/lib/creatorAudienceApi';
import { AudienceTabSkeleton } from '@/components/screens/sales/SalesSkeletons';

const AGE_COLORS = ['#7987FF', '#F472B6', '#C084FC', '#FBBF24'];

interface SalesAudienceTabProps {
  periodDays: number;
}

function Card({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="bg-white rounded-[16px] p-6 flex flex-col gap-4">
      <h3 className="font-['Urbanist'] font-semibold text-[16px] leading-[19px] text-[#141530]">{title}</h3>
      {children}
    </div>
  );
}

/** Maior percentual primeiro; empates mantêm a ordem original. */
const byPercentDesc = <T extends { percent: number }>(items: T[]) =>
  [...items].sort((a, b) => b.percent - a.percent);

const Empty = ({ text }: { text: string }) => (
  <p className="font-['Urbanist'] font-medium text-[13px] text-[#7F7F7F]">{text}</p>
);

export function SalesAudienceTab({ periodDays }: SalesAudienceTabProps) {
  const [stats, setStats] = useState<AudienceStats | null>(null);

  useEffect(() => {
    let cancelled = false;
    setStats(null);
    getCreatorAudience(periodDays).then((s) => {
      if (!cancelled) setStats(s);
    });
    return () => {
      cancelled = true;
    };
  }, [periodDays]);

  const ages = stats ? byPercentDesc(stats.ages) : [];
  const seasons = stats ? byPercentDesc(stats.seasons) : [];
  const interests = stats ? byPercentDesc(stats.interests) : [];

  return (
    <div className="flex flex-col gap-4 px-4 pb-10">
      <h2 className="font-['Urbanist'] font-semibold text-[18px] leading-[22px] text-[#171F2C]">Seu público</h2>

      {!stats ? (
        <AudienceTabSkeleton />
      ) : !stats.hasData ? (
        <Card title="Sem vendas no período">
          <Empty text="Ainda não há vendas concluídas no período selecionado." />
        </Card>
      ) : (
        <>
          <Card title="Duração média da viagem">
            {stats.duration ? (
              <div className="flex flex-col gap-1">
                <span className="font-['Urbanist'] font-bold text-[20px] leading-[24px] text-[#141530]">
                  {stats.duration.label}
                </span>
                <span className="font-['Urbanist'] font-medium text-[12px] text-[#7F7F7F]">
                  {stats.duration.percent}% das suas vendas
                </span>
              </div>
            ) : (
              <Empty text="Sem dados de duração no período." />
            )}
          </Card>

          <Card title="Faixa etária">
            {stats.ages.length === 0 ? (
              <Empty text={stats.agesHidden ? 'Para proteger a privacidade dos compradores, a faixa etária aparece quando houver compradores suficientes no período.' : 'Os compradores ainda não informaram a data de nascimento.'} />
            ) : (
              <div className="flex items-center gap-6">
                <div className="w-[120px] h-[120px] shrink-0">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie data={ages} dataKey="percent" nameKey="label" innerRadius={36} outerRadius={60} stroke="none">
                        {ages.map((_, i) => (
                          <Cell key={i} fill={AGE_COLORS[i % AGE_COLORS.length]} />
                        ))}
                      </Pie>
                    </PieChart>
                  </ResponsiveContainer>
                </div>
                <ul className="flex flex-col gap-2">
                  {ages.map((a, i) => (
                    <li key={a.label} className="flex items-center gap-2 font-['Urbanist'] font-medium text-[14px] text-[#141530]">
                      <span className="w-3 h-3 rounded-full shrink-0" style={{ background: AGE_COLORS[i % AGE_COLORS.length] }} />
                      {a.label} ({a.percent}%)
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </Card>

          <Card title="Estação preferida">
            {stats.seasons.length === 0 ? (
              <Empty text="Seus roteiros vendidos não têm uma época recomendada definida." />
            ) : (
              <div className="flex flex-col gap-3">
                {seasons.map((s) => (
                  <div key={s.label} className="flex items-center gap-3">
                    <span className="w-[72px] font-['Urbanist'] font-medium text-[14px] text-[#141530]">{s.label}</span>
                    <div className="flex-1 h-2 rounded-full bg-[#E3E3E3] overflow-hidden">
                      <div className="h-full rounded-full bg-[#7FB414]" style={{ width: `${s.percent}%` }} />
                    </div>
                    <span className="w-10 text-right font-['Urbanist'] font-semibold text-[14px] text-[#141530]">{s.percent}%</span>
                  </div>
                ))}
              </div>
            )}
          </Card>

          <Card title="Estilo preferido">
            {stats.interests.length === 0 ? (
              <Empty text="Seus roteiros vendidos não têm tags definidas." />
            ) : (
              <div className="grid grid-cols-4 gap-2">
                {interests.map((i) => (
                  <div key={i.label} className="flex flex-col items-center gap-2">
                    <span className="text-[24px] leading-none">{i.emoji ?? '✨'}</span>
                    <span className="font-['Urbanist'] font-medium text-[12px] text-[#141530] text-center">{i.label}</span>
                    <span className="font-['Urbanist'] font-semibold text-[14px] text-[#141530]">{i.percent}%</span>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </>
      )}
    </div>
  );
}

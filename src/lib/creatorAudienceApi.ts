import { supabase } from '@/integrations/supabase/client';
import { TAG_CATEGORIES } from '@/data/itineraryTags';

const TAG_BY_ID = new Map(TAG_CATEGORIES.flatMap((c) => c.tags).map((t) => [t.id, t]));

export interface AudienceShare {
  label: string;
  emoji?: string;
  /** 0–100 */
  percent: number;
}

export interface AudienceStats {
  buyers: number;
  /** true quando há ao menos uma venda concluída no período. */
  hasData: boolean;
  duration: AudienceShare | null; // faixa de duração mais comum
  /** Vazio quando há poucos compradores distintos (privacidade) ou ninguém informou a data de nascimento. */
  ages: AudienceShare[];
  agesHidden: boolean;
  seasons: AudienceShare[];
  interests: AudienceShare[]; // top 4
}

const EMPTY: AudienceStats = { buyers: 0, hasData: false, duration: null, ages: [], seasons: [], interests: [], agesHidden: false };

const share = (count: number, total: number) => (total > 0 ? Math.round((count / total) * 100) : 0);

export async function getCreatorAudience(days: number): Promise<AudienceStats> {
  const { data, error } = await supabase.rpc('get_creator_audience_stats' as any, { p_days: days });
  if (error || !data) {
    if (error) console.error('[creatorAudienceApi] audience failed', error);
    return EMPTY;
  }
  const d: any = data;
  const buyers = Number(d.buyers ?? 0);
  if (!d.duration) return { ...EMPTY, buyers };
  const agesHidden = !d.age;

  const dur = d.duration;
  const durBuckets = [
    { label: '1 a 3 dias', n: Number(dur.d1_3 ?? 0) },
    { label: '4 a 6 dias', n: Number(dur.d4_6 ?? 0) },
    { label: '7 a 10 dias', n: Number(dur.d7_10 ?? 0) },
    { label: '11 dias ou mais', n: Number(dur.d11p ?? 0) },
  ];
  const topDur = durBuckets.reduce((a, b) => (b.n > a.n ? b : a));
  const duration =
    Number(dur.total ?? 0) > 0 && topDur.n > 0
      ? { label: topDur.label, percent: share(topDur.n, Number(dur.total)) }
      : null;

  const ageTotal = Number(d.age?.total ?? 0);
  const ages: AudienceShare[] = [
    { label: 'Até 24 anos', percent: share(Number(d.age?.a_ate24 ?? 0), ageTotal) },
    { label: '25-34 anos', percent: share(Number(d.age?.a_25_34 ?? 0), ageTotal) },
    { label: '35-44 anos', percent: share(Number(d.age?.a_35_44 ?? 0), ageTotal) },
    { label: '45+ anos', percent: share(Number(d.age?.a_45p ?? 0), ageTotal) },
  ].filter((a) => a.percent > 0);

  const seasonTotal = Number(d.seasons?.total ?? 0);
  const seasons: AudienceShare[] = [
    { label: 'Verão', percent: share(Number(d.seasons?.summer ?? 0), seasonTotal) },
    { label: 'Primavera', percent: share(Number(d.seasons?.spring ?? 0), seasonTotal) },
    { label: 'Outono', percent: share(Number(d.seasons?.autumn ?? 0), seasonTotal) },
    { label: 'Inverno', percent: share(Number(d.seasons?.winter ?? 0), seasonTotal) },
    { label: 'Qualquer época', percent: share(Number(d.seasons?.any ?? 0), seasonTotal) },
  ];

  // Tags do anúncio (ids; anúncios antigos podem ter o rótulo). Uma venda pode ter várias tags,
  // então os percentuais não precisam somar 100%.
  const tagTotal = Number(d.tags_total ?? 0);
  const interests: AudienceShare[] = Object.entries((d.tags ?? {}) as Record<string, number>)
    .map(([id, n]) => {
      const t = TAG_BY_ID.get(id);
      return { label: t?.label ?? id, emoji: t?.emoji, percent: share(Number(n), tagTotal) };
    })
    .sort((a, b) => b.percent - a.percent)
    .slice(0, 4);

  return { buyers, hasData: true, agesHidden, duration, ages, seasons: seasonTotal > 0 ? seasons : [], interests };
}

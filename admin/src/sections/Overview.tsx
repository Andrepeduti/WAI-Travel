import { api } from '../api';
import { LoadState, PageHeader, Panel, SplitBar, Stat, StatGrid, fmt, pct, useAsync } from '../ui';

export function OverviewSection({ onNavigate }: { onNavigate: (route: string) => void }) {
  const { data, error, loading, reload } = useAsync(api.overview);

  return (
    <>
      <PageHeader title="Visão geral" subtitle="Usuários, perfis e roteiros do WAI hoje" onReload={reload} loading={loading} />
      <LoadState loading={loading && !data} error={error} onRetry={reload}>
        {data && (
          <>
            <StatGrid>
              <Stat label="Usuários cadastrados" value={fmt(data.users_total)} sub="Todas as contas criadas" />
              <Stat
                label="Chegaram na Home"
                value={fmt(data.users_completed)}
                sub={`${pct(data.users_completed, data.users_total)} concluíram o perfil`}
              />
              <Stat label="Usuários bloqueados" value={fmt(data.blocked_users)} sub={`${fmt(data.blocks_total)} bloqueios no total`} />
              <Stat label="Selos ativos" value={fmt(data.badges)} />
            </StatGrid>

            <div className="grid-2">
              <Panel
                title="Criadores x viajantes"
                hint="Entre quem concluiu o cadastro. Com ícone da loja = escolheu “Publicar e vender meus roteiros” ou teve o acesso de criador liberado."
              >
                <SplitBar
                  parts={[
                    { label: 'Com ícone da loja (criadores)', value: data.with_store_icon, color: 'navy' },
                    { label: 'Sem ícone da loja (viajantes)', value: data.without_store_icon, color: 'green' },
                  ]}
                />
                <div className="inline-stats">
                  <span><strong>{fmt(data.creators_approved)}</strong> criadores liberados</span>
                  <button type="button" className="link" onClick={() => onNavigate('lista-de-espera')}>
                    <strong>{fmt(data.waitlist_pending)}</strong> na lista de espera →
                  </button>
                </div>
              </Panel>

              <Panel title="Premium x free" hint="Assinaturas ainda não existem no app: o número aparece quando o plano pago for lançado.">
                {data.premium_users == null ? (
                  <SplitBar
                    parts={[
                      { label: 'Premium', value: 0, color: 'navy' },
                      { label: 'Free', value: data.users_total, color: 'green' },
                    ]}
                  />
                ) : (
                  <SplitBar
                    parts={[
                      { label: 'Premium', value: data.premium_users, color: 'navy' },
                      { label: 'Free', value: Math.max(data.users_total - data.premium_users, 0), color: 'green' },
                    ]}
                  />
                )}
              </Panel>
            </div>

            <Panel title="Roteiros">
              <StatGrid>
                <Stat
                  label="Loja WAI · total"
                  value={fmt(data.store_free + data.store_paid)}
                  sub="Roteiros ativos à venda"
                />
                <Stat label="Loja WAI · grátis" value={fmt(data.store_free)} />
                <Stat label="Loja WAI · pagos" value={fmt(data.store_paid)} />
                <Stat label="Roteiros pessoais" value={fmt(data.personal_itineraries)} sub="Criados pelos usuários (sem excluídos e sem cópias compradas)" />
                <Stat label="Atividades criadas" value={fmt(data.activities_total)} sub="Em todos os roteiros" />
              </StatGrid>
              <button type="button" className="link" onClick={() => onNavigate('roteiros')}>
                Ver roteiros por destino e por país →
              </button>
            </Panel>

            {data.reports_pending > 0 && (
              <div className="callout">
                <span><strong>{fmt(data.reports_pending)}</strong> denúncia(s) aguardando análise.</span>
                <button type="button" className="btn" onClick={() => onNavigate('denuncias')}>Analisar</button>
              </div>
            )}
          </>
        )}
      </LoadState>
    </>
  );
}

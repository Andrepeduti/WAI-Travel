import { api } from '../api';
import { SIGNUP_STAGES, stageLabel } from '../labels';
import { BarList, LoadState, PageHeader, Panel, SplitBar, Stat, StatGrid, fmt, pct, useAsync } from '../ui';

export function SignupSection() {
  const { data, error, loading, reload } = useAsync(api.signupFunnel);

  // Ordem do fluxo (não do maior para o menor), para ler como um funil.
  const stages = data
    ? SIGNUP_STAGES.map((s) => ({ id: s.id, count: data.stages.find((x) => x.stage === s.id)?.count ?? 0 }))
        .concat(data.stages.filter((x) => !SIGNUP_STAGES.some((s) => s.id === x.stage)).map((x) => ({ id: x.stage, count: x.count })))
    : [];

  return (
    <>
      <PageHeader title="Cadastro" subtitle="Quem concluiu o perfil e onde parou quem não concluiu" onReload={reload} loading={loading} />
      <LoadState loading={loading && !data} error={error} onRetry={reload}>
        {data && (
          <>
            <StatGrid>
              <Stat label="Contas criadas" value={fmt(data.total)} />
              <Stat label="Chegaram na Home" value={fmt(data.completed)} sub={pct(data.completed, data.total)} />
              <Stat
                label="Não chegaram na Home"
                value={fmt(data.not_completed)}
                sub={pct(data.not_completed, data.total)}
                tone={data.not_completed > 0 ? 'attention' : 'default'}
              />
            </StatGrid>

            <Panel title="Concluíram x não concluíram o cadastro">
              <SplitBar
                parts={[
                  { label: 'Chegaram na Home', value: data.completed, color: 'green' },
                  { label: 'Não chegaram', value: data.not_completed, color: 'navy' },
                ]}
              />
            </Panel>

            <Panel
              title={`Onde pararam (${fmt(data.not_completed)} pessoas)`}
              hint="Percentual sobre quem não chegou na Home. A tela do onboarding passou a ser registrada a partir desta versão do app: quem parou antes entra em “sem rastreio”."
            >
              <BarList
                total={data.not_completed}
                empty="Todo mundo que criou conta chegou na Home."
                items={stages.map((s) => ({ key: s.id, label: stageLabel(s.id), value: s.count }))}
              />
            </Panel>

            <Panel title="Comece por aqui" hint="Passo a passo exibido na Home depois do cadastro.">
              <StatGrid>
                <Stat label="Iniciaram" value={fmt(data.first_steps_started)} />
                <Stat
                  label="Finalizaram"
                  value={fmt(data.first_steps_finished)}
                  sub={`${pct(data.first_steps_finished, data.first_steps_started)} de quem iniciou`}
                />
              </StatGrid>
            </Panel>
          </>
        )}
      </LoadState>
    </>
  );
}

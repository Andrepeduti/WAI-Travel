import { api } from '../api';
import { countryFlag, countryName } from '../labels';
import { BarList, LoadState, PageHeader, Panel, Stat, StatGrid, fmt, useAsync } from '../ui';

export function TravelersSection() {
  const { data, error, loading, reload } = useAsync(api.travelerStats);

  return (
    <>
      <PageHeader title="Viajantes" subtitle="Interesses do onboarding e lugares visitados" onReload={reload} loading={loading} />
      <LoadState loading={loading && !data} error={error} onRetry={reload}>
        {data && (
          <>
            <StatGrid>
              <Stat label="Países visitados" value={fmt(data.visited_countries)} sub="Países diferentes adicionados no app" />
              <Stat label="Lugares visitados" value={fmt(data.visited_places)} sub="Registros no total" />
              <Stat label="Viajantes com lugares" value={fmt(data.visited_travelers)} />
            </StatGrid>

            <div className="grid-2">
              <Panel title="Pessoas por interesse" hint="Quantas pessoas marcaram cada interesse.">
                <BarList
                  empty="Ninguém escolheu interesses ainda."
                  items={data.interests.map((i) => ({ key: i.name, label: i.name, value: i.count }))}
                />
              </Panel>

              <Panel title="Pessoas que visitaram cada país">
                <BarList
                  empty="Nenhum lugar visitado ainda."
                  items={data.visited_by_country.map((c) => ({
                    key: c.code,
                    label: `${countryFlag(c.code)} ${countryName(c.code)}`,
                    value: c.users,
                    extra: `${fmt(c.places)} lugar${c.places === 1 ? '' : 'es'}`,
                  }))}
                />
              </Panel>
            </div>
          </>
        )}
      </LoadState>
    </>
  );
}

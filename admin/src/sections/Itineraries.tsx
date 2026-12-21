import { useMemo, useState } from 'react';
import { api, type CountRow } from '../api';
import { UNIDENTIFIED, computeCountryStats } from '../countries';
import { LoadState, PageHeader, Panel, SearchInput, fmt, useAsync } from '../ui';

type SortKey = 'store' | 'total';

function CountTable({ rows, nameLabel }: { rows: CountRow[]; nameLabel: string }) {
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<SortKey>('total');
  const [showAll, setShowAll] = useState(false);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows
      .filter((r) => !q || r.name.toLowerCase().includes(q))
      .sort((a, b) => b[sort] - a[sort] || b.total - a.total || a.name.localeCompare(b.name));
  }, [rows, query, sort]);

  const visible = showAll ? filtered : filtered.slice(0, 25);
  const top = Math.max(...filtered.map((r) => r[sort]), 1);

  return (
    <>
      <div className="toolbar">
        <SearchInput value={query} onChange={setQuery} placeholder={`Filtrar ${nameLabel.toLowerCase()}…`} />
        <div className="segmented" role="group" aria-label="Ordenar por">
          <button type="button" className={sort === 'store' ? 'active' : ''} onClick={() => setSort('store')}>Loja WAI</button>
          <button type="button" className={sort === 'total' ? 'active' : ''} onClick={() => setSort('total')}>Todos</button>
        </div>
      </div>
      {filtered.length === 0 ? (
        <p className="empty">Nada encontrado.</p>
      ) : (
        <table className="table">
          <thead>
            <tr>
              <th>{nameLabel}</th>
              <th className="num">Loja WAI</th>
              <th className="num">Todos os roteiros</th>
              <th className="bar-col" aria-hidden />
            </tr>
          </thead>
          <tbody>
            {visible.map((r) => (
              <tr key={r.name}>
                <td>{r.name}</td>
                <td className="num">{fmt(r.store)}</td>
                <td className="num">{fmt(r.total)}</td>
                <td className="bar-col">
                  <span className="bar-track">
                    <span className="bar-fill" style={{ width: `${(r[sort] / top) * 100}%` }} />
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {filtered.length > 25 && (
        <button type="button" className="link" onClick={() => setShowAll((v) => !v)}>
          {showAll ? 'Mostrar menos' : `Mostrar todos (${fmt(filtered.length)})`}
        </button>
      )}
    </>
  );
}

export function ItinerariesSection() {
  const { data, error, loading, reload } = useAsync(api.itineraryStats);
  const countries = useMemo(() => (data ? computeCountryStats(data) : null), [data]);

  return (
    <>
      <PageHeader
        title="Roteiros & destinos"
        subtitle="Loja WAI = roteiros ativos à venda. Todos = roteiros não excluídos (pessoais + loja), sem as cópias compradas."
        onReload={reload}
        loading={loading}
      />
      <LoadState loading={loading && !data} error={error} onRetry={reload}>
        {data && countries && (
          <>
          <div className="grid-2">
            <Panel title="Roteiros por destino" hint="Um roteiro com várias cidades conta uma vez em cada cidade.">
              <CountTable rows={data.by_destination} nameLabel="Destino" />
            </Panel>
            <Panel
              title="Roteiros por país"
              hint="País deduzido do destino com o mesmo tradutor do app. Um roteiro com cidades de vários países conta uma vez em cada país."
            >
              <CountTable rows={countries.byCountry} nameLabel="País" />
            </Panel>
          </div>

          {countries.unresolved.length > 0 && (
            <Panel
              title={`Destinos sem país identificado (${fmt(countries.unresolved.length)})`}
              hint={`Formam a linha “${UNIDENTIFIED}”. Para corrigir, inclua a cidade no tradutor do app (CITY_TO_COUNTRY em src/lib/countryResolver.ts) — o app e o portal passam a reconhecê-la.`}
            >
              <CountTable rows={countries.unresolved} nameLabel="Destino" />
            </Panel>
          )}
          </>
        )}
      </LoadState>
    </>
  );
}

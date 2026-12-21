import { api } from '../api';
import { PAYMENT_METHOD_LABELS, tagLabel } from '../labels';
import { BarList, LoadState, PageHeader, Panel, Stat, StatGrid, fmt, fmtMoney, pct, useAsync } from '../ui';

export function EngagementSection() {
  const { data, error, loading, reload } = useAsync(api.engagementStats);

  return (
    <>
      <PageHeader title="Interações" subtitle="Follows, favoritos, vendas, avaliações e buscas" onReload={reload} loading={loading} />
      <LoadState loading={loading && !data} error={error} onRetry={reload}>
        {data && (
          <>
            <StatGrid>
              <Stat label="Follows" value={fmt(data.follows)} sub="Conexões ativas (unfollow remove)" />
              <Stat label="Favoritos" value={fmt(data.favorites)} sub="Total de favoritos ativos, somando todos os usuários (desfavoritar remove)" />
              <Stat label="Roteiros favoritados" value={fmt(data.favorited_itineraries)} sub="Roteiros diferentes com pelo menos 1 favorito" />
              <Stat
                label="Roteiros vendidos"
                value={fmt(data.sales_completed)}
                sub={`${fmtMoney(data.sales_revenue_cents)} pagos${data.sales_refunded ? ` · ${fmt(data.sales_refunded)} reembolsados` : ''}`}
              />
              <Stat label="Roteiros excluídos" value={fmt(data.itineraries_deleted)} />
            </StatGrid>

            <div className="grid-2">
              <Panel
                title="Avaliações por estrela"
                hint={`${fmt(data.reviews_total)} avaliações${data.reviews_avg != null ? ` · média ${Number(data.reviews_avg).toLocaleString('pt-BR')} ★` : ''}`}
              >
                <BarList
                  total={data.reviews_total}
                  empty="Nenhuma avaliação ainda."
                  items={data.reviews_by_star.map((r) => ({
                    key: String(r.stars),
                    label: `${'★'.repeat(r.stars)}${'☆'.repeat(5 - r.stars)}  ${r.stars} estrela${r.stars > 1 ? 's' : ''}`,
                    value: r.count,
                  }))}
                />
              </Panel>

              <Panel title="Pagamentos" hint="Vendas concluídas por método de pagamento.">
                <BarList
                  total={data.sales_completed}
                  empty="Nenhuma venda concluída ainda."
                  items={data.payment_methods.map((m) => ({
                    key: m.method,
                    label: PAYMENT_METHOD_LABELS[m.method] ?? m.method,
                    value: m.count,
                  }))}
                />
                <div className="inline-stats">
                  <span>
                    <strong>{fmt(data.coupon_sales)}</strong> compra(s) com cupom
                    {data.coupon_sales > 0 && <> · {fmtMoney(data.coupon_discount_cents)} de desconto</>}
                  </span>
                  <span className="muted">{pct(data.coupon_sales, data.sales_completed)} das vendas</span>
                </div>
              </Panel>
            </div>

            <Panel
              title="Categorias de roteiro mais buscadas"
              hint={`${fmt(data.categories_total)} buscas registradas · toques nas categorias da Home e filtros de tipo de viagem na busca. Registrado a partir desta versão do app.`}
            >
              <BarList
                total={data.categories_total}
                empty="Nenhuma busca por categoria registrada ainda."
                items={data.categories.map((c) => ({ key: c.tag, label: tagLabel(c.tag), value: c.count }))}
              />
            </Panel>
          </>
        )}
      </LoadState>
    </>
  );
}

import { useEffect, useState } from 'react';
import { api, errorMessage, type Report, type ReportKind, type ReportStatus } from '../api';
import { REPORT_STATUS_LABELS, tagLabel } from '../labels';
import {
  Avatar, Badge, LoadState, PageHeader, Pagination, Panel,
  fmt, fmtDate, fmtMoney, handle, useAsync,
} from '../ui';

const PAGE_SIZE = 10;

const statusTone = (s: string) => (s === 'pending' ? 'warning' : s === 'resolved' ? 'danger' : 'neutral');

function ProfileTarget({ p }: { p: NonNullable<Report['profile']> }) {
  return (
    <div className="target">
      <div className="user-cell">
        <Avatar src={p.avatar_url} name={p.name || p.username || '?'} size={44} />
        <div>
          <strong>{p.name || 'Sem nome'}</strong>
          <span className="muted">{handle(p.username)} · {p.email}</span>
        </div>
      </div>
      <div className="chips">
        {p.is_creator && <Badge tone="navy">Criador</Badge>}
        {p.has_badge && <Badge tone="green">Com selo</Badge>}
        <Badge tone={p.reports_received > 1 ? 'danger' : 'neutral'}>{fmt(p.reports_received)} denúncia(s) recebida(s)</Badge>
        <Badge tone={p.blocked_by > 0 ? 'warning' : 'neutral'}>Bloqueado por {fmt(p.blocked_by)}</Badge>
        <Badge>{fmt(p.followers_count)} seguidores</Badge>
        <Badge>{fmt(p.store_itineraries)} roteiro(s) na loja</Badge>
      </div>
      <dl className="facts">
        <div><dt>Bio</dt><dd>{p.bio?.trim() || <span className="muted">vazia</span>}</dd></div>
        {p.location && <div><dt>Local</dt><dd>{p.location}</dd></div>}
        {p.instagram && <div><dt>Instagram</dt><dd>{p.instagram}</dd></div>}
        {p.website && <div><dt>Site</dt><dd>{p.website}</dd></div>}
        <div><dt>Conta criada</dt><dd>{fmtDate(p.created_at)}</dd></div>
      </dl>
    </div>
  );
}

function ItineraryTarget({ it }: { it: NonNullable<Report['itinerary']> }) {
  const l = it.listing;
  return (
    <div className="target">
      <div className="itinerary-head">
        {it.cover_image_url && <img className="cover" src={it.cover_image_url} alt="" />}
        <div>
          <strong>{l?.title || it.title || 'Roteiro sem título'}</strong>
          <span className="muted block">
            {it.destinations?.join(' · ') || 'Sem destino'} · por {it.owner ? `${it.owner.name} (${handle(it.owner.username)})` : 'usuário removido'}
          </span>
        </div>
      </div>
      <div className="chips">
        {it.deleted_at ? <Badge tone="danger">Excluído em {fmtDate(it.deleted_at)}</Badge> : null}
        {l ? (
          <Badge tone={l.status === 'active' ? 'green' : 'neutral'}>
            Loja: {l.status === 'active' ? 'à venda' : l.status ?? '—'}
          </Badge>
        ) : (
          <Badge>{it.is_personal ? 'Roteiro pessoal' : 'Não publicado'}</Badge>
        )}
        {l && <Badge>{l.price_cents ? fmtMoney(l.price_cents) : 'Grátis'}</Badge>}
        {l && <Badge>{fmt(l.sales_count ?? 0)} venda(s)</Badge>}
        {l && (l.review_count ?? 0) > 0 && <Badge>{Number(l.avg_rating ?? 0).toLocaleString('pt-BR')} ★ ({fmt(l.review_count)})</Badge>}
        <Badge>{fmt(it.activities)} atividade(s)</Badge>
        <Badge tone={it.reports_received > 1 ? 'danger' : 'neutral'}>{fmt(it.reports_received)} denúncia(s) recebida(s)</Badge>
      </div>
      <dl className="facts">
        {l?.description && <div><dt>Descrição na loja</dt><dd className="quote">{l.description}</dd></div>}
        {l?.tags?.length ? <div><dt>Tags</dt><dd>{l.tags.map(tagLabel).join(', ')}</dd></div> : null}
        <div><dt>Criado em</dt><dd>{fmtDate(it.created_at)}</dd></div>
        <div><dt>ID</dt><dd className="mono">{it.id}</dd></div>
      </dl>
    </div>
  );
}

function ReportCard({ report, onChanged }: { report: Report; onChanged: (msg: string) => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const setStatus = async (status: ReportStatus) => {
    setBusy(true);
    setError(null);
    try {
      await api.setReportStatus(report.kind, report.id, status);
      onChanged(`Denúncia marcada como ${REPORT_STATUS_LABELS[status].toLowerCase()}.`);
    } catch (err) {
      setError(errorMessage(err));
      setBusy(false);
    }
  };

  return (
    <article className="card">
      <header className="card-head">
        <div className="chips">
          <Badge tone="navy">{report.kind === 'profile' ? 'Perfil' : 'Roteiro'}</Badge>
          <Badge tone={statusTone(report.status)}>{REPORT_STATUS_LABELS[report.status] ?? report.status}</Badge>
          <span className="muted small">{fmtDate(report.created_at, true)}</span>
        </div>
        <div className="card-head-side">
          {report.status !== 'resolved' && (
            <button type="button" className="btn danger small" disabled={busy} onClick={() => setStatus('resolved')}>
              Procedente
            </button>
          )}
          {report.status !== 'dismissed' && (
            <button type="button" className="btn ghost small" disabled={busy} onClick={() => setStatus('dismissed')}>
              Improcedente
            </button>
          )}
          {report.status !== 'pending' && (
            <button type="button" className="btn ghost small" disabled={busy} onClick={() => setStatus('pending')}>
              Reabrir
            </button>
          )}
        </div>
      </header>
      {error && <p className="error">{error}</p>}

      <div className="report-body">
        <div>
          <h3>Denúncia</h3>
          <p><strong>{report.reason}</strong></p>
          <p className="quote">{report.details?.trim() || <span className="muted">Sem texto adicional.</span>}</p>
          <p className="muted small">
            Por {report.reporter ? `${report.reporter.name || 'sem nome'} (${handle(report.reporter.username)})` : 'usuário removido'}
            {report.reporter && ` · já fez ${fmt(report.reporter.reports_made)} denúncia(s)`}
          </p>
        </div>
        <div>
          <h3>{report.kind === 'profile' ? 'Perfil denunciado' : 'Roteiro denunciado'}</h3>
          {report.profile && <ProfileTarget p={report.profile} />}
          {report.itinerary && <ItineraryTarget it={report.itinerary} />}
          {!report.profile && !report.itinerary && <p className="muted">O alvo não existe mais (conta ou roteiro removido).</p>}
        </div>
      </div>
    </article>
  );
}

export function ReportsSection() {
  const [status, setStatus] = useState<ReportStatus | 'all'>('pending');
  const [kind, setKind] = useState<ReportKind | 'all'>('all');
  const [offset, setOffset] = useState(0);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => { setOffset(0); }, [status, kind]);

  const { data, error, loading, reload } = useAsync(
    () => api.listReports(status, kind, PAGE_SIZE, offset),
    [status, kind, offset],
  );

  return (
    <>
      <PageHeader title="Denúncias" subtitle="Denúncias de perfis e roteiros feitas pelos usuários" onReload={reload} loading={loading} />
      <Panel actions={<span className="muted">{data ? `${fmt(data.total)} denúncia(s)` : ''}</span>}>
        <div className="toolbar">
          <div className="segmented" role="group" aria-label="Status">
            {([['pending', 'Pendentes'], ['resolved', 'Procedentes'], ['dismissed', 'Improcedentes'], ['all', 'Todas']] as const).map(([id, label]) => (
              <button key={id} type="button" className={status === id ? 'active' : ''} onClick={() => setStatus(id)}>{label}</button>
            ))}
          </div>
          <div className="segmented" role="group" aria-label="Tipo">
            {([['all', 'Tudo'], ['profile', 'Perfis'], ['itinerary', 'Roteiros']] as const).map(([id, label]) => (
              <button key={id} type="button" className={kind === id ? 'active' : ''} onClick={() => setKind(id)}>{label}</button>
            ))}
          </div>
        </div>
        {notice && <p className="notice">{notice}</p>}
        <LoadState loading={loading && !data} error={error} onRetry={reload}>
          {data && data.items.length === 0 ? (
            <p className="empty">{status === 'pending' ? 'Nenhuma denúncia pendente. 🎉' : 'Nada encontrado.'}</p>
          ) : (
            <div className={`cards ${loading ? 'is-loading' : ''}`}>
              {data?.items.map((r) => (
                <ReportCard
                  key={`${r.kind}-${r.id}`}
                  report={r}
                  onChanged={(msg) => { setNotice(msg); reload(); }}
                />
              ))}
            </div>
          )}
          {data && <Pagination total={data.total} limit={PAGE_SIZE} offset={offset} onChange={setOffset} />}
        </LoadState>
      </Panel>
    </>
  );
}

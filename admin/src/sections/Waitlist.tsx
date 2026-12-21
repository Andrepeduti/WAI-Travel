import { useEffect, useState } from 'react';
import { api, errorMessage, type WaitlistEntry } from '../api';
import { ITINERARY_TYPE_LABELS, SOCIAL_NETWORKS } from '../labels';
import {
  Avatar, Badge, LoadState, Modal, PageHeader, Pagination, Panel, SearchInput,
  fmt, fmtDate, handle, useAsync, useDebounced,
} from '../ui';

const PAGE_SIZE = 10;
type Status = 'pending' | 'approved' | 'all';

function SocialAnswer({ entry }: { entry: WaitlistEntry }) {
  if (!entry.social_handle) return <span className="muted">Não informou</span>;
  const net = entry.social_network ? SOCIAL_NETWORKS[entry.social_network] : undefined;
  const h = entry.social_handle.replace(/^@+/, '');
  const text = `${net?.label ?? entry.social_network ?? 'Rede'} · @${h}`;
  return net?.url ? (
    <a href={net.url(h)} target="_blank" rel="noreferrer noopener">{text} ↗</a>
  ) : (
    <span>{text}</span>
  );
}

function ApproveModal({ entry, onClose, onDone }: { entry: WaitlistEntry; onClose: () => void; onDone: () => void }) {
  const [grantBadge, setGrantBadge] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const confirm = async () => {
    setBusy(true);
    setError(null);
    try {
      await api.setCreator(entry.user_id, true, grantBadge);
      onDone();
    } catch (err) {
      setError(errorMessage(err));
      setBusy(false);
    }
  };

  return (
    <Modal title="Tornar criador" onClose={busy ? () => {} : onClose}>
      <p>
        <strong>{entry.name || 'Sem nome'}</strong> ({handle(entry.username)}) passa a poder criar e publicar
        roteiros à venda na loja WAI.
      </p>
      <label className="checkbox">
        <input type="checkbox" checked={grantBadge} onChange={(e) => setGrantBadge(e.target.checked)} />
        <span>Dar o selo de criador junto</span>
      </label>
      {error && <p className="error">{error}</p>}
      <div className="modal-actions">
        <button type="button" className="btn ghost" onClick={onClose} disabled={busy}>Cancelar</button>
        <button type="button" className="btn" onClick={confirm} disabled={busy}>
          {busy ? 'Liberando…' : 'Tornar criador'}
        </button>
      </div>
    </Modal>
  );
}

export function WaitlistSection() {
  const [status, setStatus] = useState<Status>('pending');
  const [search, setSearch] = useState('');
  const debounced = useDebounced(search.trim());
  const [offset, setOffset] = useState(0);
  const [toApprove, setToApprove] = useState<WaitlistEntry | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => { setOffset(0); }, [debounced, status]);

  const { data, error, loading, reload } = useAsync(
    () => api.listWaitlist(status, debounced, PAGE_SIZE, offset),
    [status, debounced, offset],
  );

  return (
    <>
      <PageHeader
        title="Lista de espera de criadores"
        subtitle="Respostas do formulário de criador do onboarding. Fila por ordem de chegada."
        onReload={reload}
        loading={loading}
      />
      <Panel actions={<span className="muted">{data ? `${fmt(data.total)} pessoa(s)` : ''}</span>}>
        <div className="toolbar">
          <SearchInput value={search} onChange={setSearch} placeholder="Buscar por nome, @username ou e-mail…" />
          <div className="segmented" role="group" aria-label="Status">
            {([['pending', 'Aguardando'], ['approved', 'Aprovados'], ['all', 'Todos']] as const).map(([id, label]) => (
              <button key={id} type="button" className={status === id ? 'active' : ''} onClick={() => setStatus(id)}>
                {label}
              </button>
            ))}
          </div>
        </div>
        {notice && <p className="notice">{notice}</p>}
        <LoadState loading={loading && !data} error={error} onRetry={reload}>
          {data && data.items.length === 0 ? (
            <p className="empty">{status === 'pending' ? 'Ninguém aguardando na fila.' : 'Nada encontrado.'}</p>
          ) : (
            <div className={`cards ${loading ? 'is-loading' : ''}`}>
              {data?.items.map((e) => (
                <article key={e.user_id} className="card">
                  <header className="card-head">
                    <div className="user-cell">
                      <Avatar src={e.avatar_url} name={e.name || e.username || '?'} size={44} />
                      <div>
                        <strong>{e.name || 'Sem nome'}</strong>
                        <span className="muted">{handle(e.username)} · {e.email}</span>
                      </div>
                    </div>
                    <div className="card-head-side">
                      <span className="muted small">Inscrição em {fmtDate(e.applied_at)}</span>
                      {e.approved ? (
                        <Badge tone="green">Criador desde {fmtDate(e.approved_at)}</Badge>
                      ) : (
                        <button type="button" className="btn" onClick={() => setToApprove(e)}>Tornar criador</button>
                      )}
                    </div>
                  </header>

                  <dl className="answers">
                    <div>
                      <dt>Que tipo de roteiro você gostaria de criar na WAI?</dt>
                      <dd>
                        {e.itinerary_types.length ? (
                          <div className="chips">
                            {e.itinerary_types.map((t) => <Badge key={t}>{ITINERARY_TYPE_LABELS[t] ?? t}</Badge>)}
                          </div>
                        ) : <span className="muted">Não respondeu</span>}
                      </dd>
                    </div>
                    <div>
                      <dt>Você tem algum perfil para compartilhar suas viagens?</dt>
                      <dd><SocialAnswer entry={e} /></dd>
                    </div>
                    <div>
                      <dt>Por que você quer ser um criador WAI?</dt>
                      <dd className="quote">{e.motivation?.trim() || <span className="muted">Não respondeu</span>}</dd>
                    </div>
                    <div>
                      <dt>Quais destinos você conhece bem e poderia criar roteiros para vender?</dt>
                      <dd>
                        {e.destinations?.length ? (
                          <div className="chips">
                            {e.destinations.map((d, i) => (
                              <Badge key={`${d.name}-${i}`}>
                                {d.flag ? `${d.flag} ` : ''}{d.name}{d.location ? `, ${d.location}` : ''}
                              </Badge>
                            ))}
                          </div>
                        ) : <span className="muted">Não respondeu</span>}
                      </dd>
                    </div>
                  </dl>
                </article>
              ))}
            </div>
          )}
          {data && <Pagination total={data.total} limit={PAGE_SIZE} offset={offset} onChange={setOffset} />}
        </LoadState>
      </Panel>

      {toApprove && (
        <ApproveModal
          entry={toApprove}
          onClose={() => setToApprove(null)}
          onDone={() => {
            setNotice(`${toApprove.name || handle(toApprove.username)} agora é criador.`);
            setToApprove(null);
            reload();
          }}
        />
      )}
    </>
  );
}

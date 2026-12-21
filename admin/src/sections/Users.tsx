import { useEffect, useState, type FormEvent } from 'react';
import { api, errorMessage, type AdminUser } from '../api';
import {
  Avatar, Badge, LoadState, Modal, PageHeader, Pagination, Panel, SearchInput, Toggle,
  fmt, fmtDate, handle, useAsync, useDebounced,
} from '../ui';

const PAGE_SIZE = 20;

function DeleteUserModal({ user, onClose, onDeleted }: {
  user: AdminUser;
  onClose: () => void;
  onDeleted: () => void;
}) {
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api.deleteUser(user.user_id, password);
      onDeleted();
    } catch (err) {
      setError(errorMessage(err));
      setBusy(false);
    }
  };

  return (
    <Modal title="Excluir usuário" onClose={busy ? () => {} : onClose}>
      <p>
        A conta de <strong>{user.name || 'sem nome'}</strong> ({handle(user.username)}) será excluída
        <strong> definitivamente</strong>, com roteiros, favoritos, follows e demais dados ligados a ela.
        Não dá para desfazer.
      </p>
      <form onSubmit={submit} className="stack">
        <label className="field">
          <span>Confirme a senha do portal</span>
          <input
            type="password"
            className="input"
            autoFocus
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </label>
        {error && <p className="error">{error}</p>}
        <div className="modal-actions">
          <button type="button" className="btn ghost" onClick={onClose} disabled={busy}>Cancelar</button>
          <button type="submit" className="btn danger" disabled={busy || !password}>
            {busy ? 'Excluindo…' : 'Excluir definitivamente'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

export function UsersSection() {
  const [search, setSearch] = useState('');
  const debounced = useDebounced(search.trim());
  const [offset, setOffset] = useState(0);
  const [toDelete, setToDelete] = useState<AdminUser | null>(null);
  const [badgeBusy, setBadgeBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => { setOffset(0); }, [debounced]);

  const { data, error, loading, reload } = useAsync(
    () => api.listUsers(debounced, PAGE_SIZE, offset),
    [debounced, offset],
  );
  const [items, setItems] = useState<AdminUser[]>([]);
  useEffect(() => { if (data) setItems(data.items); }, [data]);

  const setBadge = async (u: AdminUser, value: boolean) => {
    setBadgeBusy(u.user_id);
    setNotice(null);
    try {
      await api.setBadge(u.user_id, value);
      setItems((list) => list.map((x) => (x.user_id === u.user_id ? { ...x, has_badge: value } : x)));
      setNotice(`Selo ${value ? 'dado a' : 'removido de'} ${u.name || handle(u.username)}.`);
    } catch (err) {
      setNotice(errorMessage(err));
    } finally {
      setBadgeBusy(null);
    }
  };

  return (
    <>
      <PageHeader title="Usuários" subtitle="Busca no servidor por nome, @ ou e-mail" onReload={reload} loading={loading} />
      <Panel
        actions={<span className="muted">{data ? `${fmt(data.total)} usuário(s)` : ''}</span>}
        title={debounced ? `Resultados para “${debounced}”` : 'Mais recentes'}
      >
        <div className="toolbar">
          <SearchInput value={search} onChange={setSearch} placeholder="Buscar por nome, @username ou e-mail…" />
        </div>
        {notice && <p className="notice">{notice}</p>}
        <LoadState loading={loading && !data} error={error} onRetry={reload}>
          {items.length === 0 ? (
            <p className="empty">Nenhum usuário encontrado.</p>
          ) : (
            <div className="table-wrap">
              <table className={`table ${loading ? 'is-loading' : ''}`}>
                <thead>
                  <tr>
                    <th>Usuário</th>
                    <th>E-mail</th>
                    <th>Cadastro</th>
                    <th>Perfil</th>
                    <th>Selo</th>
                    <th aria-label="Ações" />
                  </tr>
                </thead>
                <tbody>
                  {items.map((u) => (
                    <tr key={u.user_id}>
                      <td>
                        <div className="user-cell">
                          <Avatar src={u.avatar_url} name={u.name || u.username || '?'} />
                          <div>
                            <strong>{u.name || 'Sem nome'}</strong>
                            <span className="muted">{handle(u.username)}</span>
                          </div>
                        </div>
                      </td>
                      <td className="muted small">{u.email || '—'}</td>
                      <td className="small">
                        {fmtDate(u.created_at)}
                        {u.last_sign_in_at && <span className="muted block">último acesso {fmtDate(u.last_sign_in_at)}</span>}
                      </td>
                      <td>
                        <div className="chips">
                          {u.is_creator && <Badge tone="navy">Criador</Badge>}
                          {!u.is_creator && u.wants_to_sell && <Badge tone="warning">Quer vender</Badge>}
                          {!u.onboarding_completed && <Badge>Cadastro incompleto</Badge>}
                          {u.onboarding_completed && !u.is_creator && !u.wants_to_sell && <Badge>Viajante</Badge>}
                        </div>
                      </td>
                      <td>
                        <Toggle
                          label={`Selo de ${u.name}`}
                          checked={u.has_badge}
                          disabled={badgeBusy === u.user_id}
                          onChange={(v) => setBadge(u, v)}
                        />
                      </td>
                      <td className="actions">
                        <button type="button" className="btn danger ghost small" onClick={() => setToDelete(u)}>
                          Excluir
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {data && <Pagination total={data.total} limit={PAGE_SIZE} offset={offset} onChange={setOffset} />}
        </LoadState>
      </Panel>

      {toDelete && (
        <DeleteUserModal
          user={toDelete}
          onClose={() => setToDelete(null)}
          onDeleted={() => {
            setNotice(`Usuário ${toDelete.name || handle(toDelete.username)} excluído.`);
            setToDelete(null);
            reload();
          }}
        />
      )}
    </>
  );
}

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { errorMessage } from './api';

/* ------------------------------- Formatação ------------------------------- */

const nf = new Intl.NumberFormat('pt-BR');
export const fmt = (n: number | null | undefined) => (n == null ? '—' : nf.format(n));

export const pct = (part: number, total: number) =>
  total > 0 ? `${(Math.round((part / total) * 1000) / 10).toLocaleString('pt-BR')}%` : '0%';

const money = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
export const fmtMoney = (cents: number | null | undefined) => money.format((cents ?? 0) / 100);

export const fmtDate = (iso: string | null | undefined, withTime = false) => {
  if (!iso) return '—';
  const d = new Date(iso);
  return withTime
    ? d.toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })
    : d.toLocaleDateString('pt-BR');
};

export const handle = (username: string | null | undefined) => (username ? `@${username}` : 'sem @');

/* ---------------------------------- Dados ---------------------------------- */

/** Carrega dados de uma função; `reload` refaz a chamada. */
export function useAsync<T>(fn: () => Promise<T>, deps: unknown[] = []) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const seq = useRef(0);

  const run = useCallback(() => {
    const id = ++seq.current;
    setLoading(true);
    setError(null);
    fn()
      .then((d) => { if (id === seq.current) setData(d); })
      .catch((e) => { if (id === seq.current) setError(errorMessage(e)); })
      .finally(() => { if (id === seq.current) setLoading(false); });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  useEffect(() => { run(); }, [run]);
  return { data, error, loading, reload: run };
}

export function useDebounced<T>(value: T, ms = 350) {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

/* ------------------------------- Componentes ------------------------------- */

export function PageHeader({ title, subtitle, onReload, loading }: {
  title: string;
  subtitle?: string;
  onReload?: () => void;
  loading?: boolean;
}) {
  return (
    <header className="page-header">
      <div>
        <h1>{title}</h1>
        {subtitle && <p className="muted">{subtitle}</p>}
      </div>
      {onReload && (
        <button type="button" className="btn ghost" onClick={onReload} disabled={loading}>
          {loading ? 'Atualizando…' : 'Atualizar'}
        </button>
      )}
    </header>
  );
}

export function Panel({ title, hint, children, actions, className = '' }: {
  title?: string;
  hint?: ReactNode;
  children: ReactNode;
  actions?: ReactNode;
  className?: string;
}) {
  return (
    <section className={`panel ${className}`}>
      {(title || actions) && (
        <div className="panel-head">
          <div>
            {title && <h2>{title}</h2>}
            {hint && <p className="muted small">{hint}</p>}
          </div>
          {actions}
        </div>
      )}
      {children}
    </section>
  );
}

export function StatGrid({ children }: { children: ReactNode }) {
  return <div className="stat-grid">{children}</div>;
}

export function Stat({ label, value, sub, tone }: {
  label: string;
  value: ReactNode;
  sub?: ReactNode;
  tone?: 'default' | 'attention';
}) {
  return (
    <div className={`stat ${tone === 'attention' ? 'stat-attention' : ''}`}>
      <span className="stat-label">{label}</span>
      <strong className="stat-value">{value}</strong>
      {sub && <span className="stat-sub">{sub}</span>}
    </div>
  );
}

export interface BarItem {
  key: string;
  label: ReactNode;
  value: number;
  /** Texto extra à direita do número (ex.: percentual). */
  extra?: string;
}

/** Barras horizontais de uma série só (magnitude): uma cor, valor sempre escrito. */
export function BarList({ items, total, empty = 'Sem dados ainda.', max }: {
  items: BarItem[];
  /** Base do percentual; sem ela, mostra só o número. */
  total?: number;
  empty?: string;
  max?: number;
}) {
  if (!items.length) return <p className="empty">{empty}</p>;
  const top = Math.max(...items.map((i) => i.value), 1);
  const shown = max ? items.slice(0, max) : items;
  return (
    <ul className="bar-list">
      {shown.map((i) => (
        <li key={i.key} title={`${typeof i.label === 'string' ? i.label : ''}: ${fmt(i.value)}${total ? ` (${pct(i.value, total)})` : ''}`}>
          <span className="bar-label">{i.label}</span>
          <span className="bar-track">
            <span className="bar-fill" style={{ width: `${Math.max((i.value / top) * 100, i.value > 0 ? 1.5 : 0)}%` }} />
          </span>
          <span className="bar-value">
            {fmt(i.value)}
            {(!!i.extra || !!total) && <em>{i.extra ?? pct(i.value, total!)}</em>}
          </span>
        </li>
      ))}
    </ul>
  );
}

/** Divisão de um total em duas partes (ex.: com loja x sem loja). */
export function SplitBar({ parts }: { parts: { label: string; value: number; color: 'navy' | 'green' }[] }) {
  const total = parts.reduce((s, p) => s + p.value, 0);
  return (
    <div className="split">
      <div className="split-bar" role="img" aria-label={parts.map((p) => `${p.label}: ${p.value}`).join(', ')}>
        {total === 0 ? (
          <span className="split-seg empty-seg" style={{ width: '100%' }} />
        ) : (
          parts.filter((p) => p.value > 0).map((p) => (
            <span
              key={p.label}
              className={`split-seg seg-${p.color}`}
              style={{ width: `${(p.value / total) * 100}%` }}
              title={`${p.label}: ${fmt(p.value)} (${pct(p.value, total)})`}
            />
          ))
        )}
      </div>
      <ul className="legend">
        {parts.map((p) => (
          <li key={p.label}>
            <span className={`swatch seg-${p.color}`} />
            <span>{p.label}</span>
            <strong>{fmt(p.value)}</strong>
            <em>{pct(p.value, total)}</em>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function LoadState({ loading, error, onRetry, children }: {
  loading: boolean;
  error: string | null;
  onRetry?: () => void;
  children: ReactNode;
}) {
  if (error) {
    return (
      <div className="alert">
        <span>{error}</span>
        {onRetry && <button type="button" className="btn ghost" onClick={onRetry}>Tentar de novo</button>}
      </div>
    );
  }
  if (loading) return <div className="loading">Carregando…</div>;
  return <>{children}</>;
}

export function Pagination({ total, limit, offset, onChange }: {
  total: number;
  limit: number;
  offset: number;
  onChange: (offset: number) => void;
}) {
  if (total <= limit) return null;
  const page = Math.floor(offset / limit) + 1;
  const pages = Math.ceil(total / limit);
  return (
    <div className="pagination">
      <button type="button" className="btn ghost" disabled={page <= 1} onClick={() => onChange(offset - limit)}>
        ← Anterior
      </button>
      <span className="muted">Página {fmt(page)} de {fmt(pages)}</span>
      <button type="button" className="btn ghost" disabled={page >= pages} onClick={() => onChange(offset + limit)}>
        Próxima →
      </button>
    </div>
  );
}

export function SearchInput({ value, onChange, placeholder }: {
  value: string;
  onChange: (v: string) => void;
  placeholder: string;
}) {
  return (
    <input
      type="search"
      className="input search"
      value={value}
      placeholder={placeholder}
      onChange={(e) => onChange(e.target.value)}
    />
  );
}

export function Avatar({ src, name, size = 36 }: { src?: string | null; name: string; size?: number }) {
  const [broken, setBroken] = useState(false);
  const initials = (name || '?').trim().split(/\s+/).slice(0, 2).map((p) => p[0]?.toUpperCase()).join('') || '?';
  return src && !broken ? (
    <img className="avatar" src={src} alt="" width={size} height={size} onError={() => setBroken(true)} />
  ) : (
    <span className="avatar avatar-fallback" style={{ width: size, height: size }}>{initials}</span>
  );
}

export function Badge({ children, tone = 'neutral' }: {
  children: ReactNode;
  tone?: 'neutral' | 'green' | 'navy' | 'warning' | 'danger';
}) {
  return <span className={`badge badge-${tone}`}>{children}</span>;
}

export function Modal({ title, children, onClose }: { title: string; children: ReactNode; onClose: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="modal-backdrop" onMouseDown={onClose}>
      <div className="modal" role="dialog" aria-modal="true" aria-label={title} onMouseDown={(e) => e.stopPropagation()}>
        <h2>{title}</h2>
        {children}
      </div>
    </div>
  );
}

export function Toggle({ checked, onChange, disabled, label }: {
  checked: boolean;
  onChange: (v: boolean) => void;
  disabled?: boolean;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      className={`toggle ${checked ? 'on' : ''}`}
      disabled={disabled}
      onClick={() => onChange(!checked)}
    >
      <span className="toggle-knob" />
      <span className="toggle-text">{checked ? 'true' : 'false'}</span>
    </button>
  );
}

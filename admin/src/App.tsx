import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { SESSION_EXPIRED_EVENT, api, errorMessage, loadSession, login, logout, type AdminSession } from './api';
import { fmt } from './ui';
import { OverviewSection } from './sections/Overview';
import { SignupSection } from './sections/Signup';
import { ItinerariesSection } from './sections/Itineraries';
import { EngagementSection } from './sections/Engagement';
import { TravelersSection } from './sections/Travelers';
import { UsersSection } from './sections/Users';
import { WaitlistSection } from './sections/Waitlist';
import { ReportsSection } from './sections/Reports';

type Route =
  | 'visao-geral' | 'cadastro' | 'roteiros' | 'interacoes' | 'viajantes'
  | 'usuarios' | 'lista-de-espera' | 'denuncias';

const NAV: { group: string; items: { id: Route; label: string }[] }[] = [
  {
    group: 'Métricas',
    items: [
      { id: 'visao-geral', label: 'Visão geral' },
      { id: 'cadastro', label: 'Cadastro' },
      { id: 'roteiros', label: 'Roteiros & destinos' },
      { id: 'interacoes', label: 'Interações' },
      { id: 'viajantes', label: 'Viajantes' },
    ],
  },
  {
    group: 'Gestão',
    items: [
      { id: 'usuarios', label: 'Usuários' },
      { id: 'lista-de-espera', label: 'Lista de espera' },
      { id: 'denuncias', label: 'Denúncias' },
    ],
  },
];

const ROUTES = NAV.flatMap((g) => g.items.map((i) => i.id));
const readRoute = (): Route => {
  const r = window.location.hash.replace(/^#\/?/, '') as Route;
  return ROUTES.includes(r) ? r : 'visao-geral';
};

function LoginScreen({ onLogin }: { onLogin: (s: AdminSession) => void }) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      onLogin(await login(username, password));
    } catch (err) {
      setError(errorMessage(err));
      setBusy(false);
    }
  };

  return (
    <div className="login">
      <form className="login-card" onSubmit={submit}>
        <div className="brand">
          <span className="brand-mark">WAI</span>
          <span>Portal Admin</span>
        </div>
        <label className="field">
          <span>Login</span>
          <input className="input" autoFocus autoComplete="username" value={username} onChange={(e) => setUsername(e.target.value)} />
        </label>
        <label className="field">
          <span>Senha</span>
          <input className="input" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
        </label>
        {error && <p className="error">{error}</p>}
        <button type="submit" className="btn block" disabled={busy || !username || !password}>
          {busy ? 'Entrando…' : 'Entrar'}
        </button>
      </form>
    </div>
  );
}

export function App() {
  const [session, setSession] = useState<AdminSession | null>(() => loadSession());
  const [route, setRoute] = useState<Route>(readRoute);
  const [counts, setCounts] = useState<{ waitlist: number; reports: number } | null>(null);

  useEffect(() => {
    const onHash = () => setRoute(readRoute());
    const onExpired = () => setSession(null);
    window.addEventListener('hashchange', onHash);
    window.addEventListener(SESSION_EXPIRED_EVENT, onExpired);
    return () => {
      window.removeEventListener('hashchange', onHash);
      window.removeEventListener(SESSION_EXPIRED_EVENT, onExpired);
    };
  }, []);

  // Contadores do menu (pendências), atualizados a cada troca de seção.
  useEffect(() => {
    if (!session) return;
    api.overview()
      .then((o) => setCounts({ waitlist: o.waitlist_pending, reports: o.reports_pending }))
      .catch(() => {});
  }, [session, route]);

  const navigate = useCallback((r: string) => {
    window.location.hash = `/${r}`;
    window.scrollTo({ top: 0 });
  }, []);

  if (!session) return <LoginScreen onLogin={setSession} />;

  const badge = (id: Route) =>
    id === 'lista-de-espera' ? counts?.waitlist : id === 'denuncias' ? counts?.reports : undefined;

  return (
    <div className="shell">
      <aside className="sidebar">
        <div className="brand">
          <span className="brand-mark">WAI</span>
          <span>Portal Admin</span>
        </div>
        <nav>
          {NAV.map((g) => (
            <div key={g.group} className="nav-group">
              <span className="nav-group-label">{g.group}</span>
              {g.items.map((i) => {
                const b = badge(i.id);
                return (
                  <a key={i.id} href={`#/${i.id}`} className={route === i.id ? 'active' : ''} aria-current={route === i.id ? 'page' : undefined}>
                    <span>{i.label}</span>
                    {!!b && <span className="nav-count">{fmt(b)}</span>}
                  </a>
                );
              })}
            </div>
          ))}
        </nav>
        <div className="sidebar-foot">
          <span className="muted">Logado como <strong>{session.username}</strong></span>
          <button
            type="button"
            className="btn ghost small"
            onClick={async () => { await logout(); setSession(null); }}
          >
            Sair
          </button>
        </div>
      </aside>

      <main className="content">
        {route === 'visao-geral' && <OverviewSection onNavigate={navigate} />}
        {route === 'cadastro' && <SignupSection />}
        {route === 'roteiros' && <ItinerariesSection />}
        {route === 'interacoes' && <EngagementSection />}
        {route === 'viajantes' && <TravelersSection />}
        {route === 'usuarios' && <UsersSection />}
        {route === 'lista-de-espera' && <WaitlistSection />}
        {route === 'denuncias' && <ReportsSection />}
      </main>
    </div>
  );
}

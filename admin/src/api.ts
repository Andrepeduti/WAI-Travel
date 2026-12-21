import { createClient } from '@supabase/supabase-js';

/**
 * Cliente do portal. Usa a chave pública (anon): quem protege os dados é o token
 * de sessão do admin, validado no banco por cada função admin_*.
 */
const supabase = createClient(
  import.meta.env.VITE_SUPABASE_URL,
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
  { auth: { persistSession: false, autoRefreshToken: false, storageKey: 'wai-admin-auth' } },
);

/* --------------------------------- Sessão --------------------------------- */

const SESSION_KEY = 'wai-admin-session';

export interface AdminSession {
  token: string;
  username: string;
  expires_at: string;
}

export function loadSession(): AdminSession | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const s = JSON.parse(raw) as AdminSession;
    if (!s.token || new Date(s.expires_at).getTime() <= Date.now()) {
      localStorage.removeItem(SESSION_KEY);
      return null;
    }
    return s;
  } catch {
    return null;
  }
}

function saveSession(s: AdminSession | null) {
  if (s) localStorage.setItem(SESSION_KEY, JSON.stringify(s));
  else localStorage.removeItem(SESSION_KEY);
}

/** Disparado quando o banco recusa o token (sessão expirou ou foi encerrada). */
export const SESSION_EXPIRED_EVENT = 'wai-admin:session-expired';

export class AdminError extends Error {
  code: string;
  constructor(code: string, message?: string) {
    super(message ?? code);
    this.code = code;
  }
}

const ERROR_MESSAGES: Record<string, string> = {
  invalid_credentials: 'Login ou senha incorretos.',
  too_many_attempts: 'Muitas tentativas erradas. Aguarde 15 minutos e tente de novo.',
  not_authorized: 'Sua sessão expirou. Entre novamente.',
  invalid_password: 'Senha incorreta.',
  user_not_found: 'Usuário não encontrado (talvez já tenha sido excluído).',
  invalid_status: 'Status inválido.',
};

export const errorMessage = (e: unknown) =>
  e instanceof AdminError
    ? ERROR_MESSAGES[e.code] ?? e.message
    : e instanceof Error
      ? e.message
      : 'Erro inesperado.';

async function call<T>(fn: string, args: Record<string, unknown> = {}): Promise<T> {
  const session = loadSession();
  if (!session) {
    window.dispatchEvent(new Event(SESSION_EXPIRED_EVENT));
    throw new AdminError('not_authorized');
  }
  const { data, error } = await supabase.rpc(fn, { p_token: session.token, ...args });
  if (error) {
    const code = Object.keys(ERROR_MESSAGES).find((k) => error.message?.includes(k));
    if (code === 'not_authorized') {
      saveSession(null);
      window.dispatchEvent(new Event(SESSION_EXPIRED_EVENT));
    }
    throw new AdminError(code ?? 'unknown', code ? ERROR_MESSAGES[code] : error.message);
  }
  return data as T;
}

export async function login(username: string, password: string): Promise<AdminSession> {
  const { data, error } = await supabase.rpc('admin_login', { p_username: username, p_password: password });
  if (error) throw new AdminError('unknown', error.message);
  const res = data as Partial<AdminSession> & { error?: string };
  if (res?.error) throw new AdminError(res.error, ERROR_MESSAGES[res.error]);
  const session = res as AdminSession;
  saveSession(session);
  return session;
}

export async function logout() {
  const session = loadSession();
  saveSession(null);
  if (session) await supabase.rpc('admin_logout', { p_token: session.token });
}

/* --------------------------------- Tipos ---------------------------------- */

export interface Overview {
  users_total: number;
  users_completed: number;
  with_store_icon: number;
  without_store_icon: number;
  creators_approved: number;
  waitlist_pending: number;
  badges: number;
  blocked_users: number;
  blocks_total: number;
  store_free: number;
  store_paid: number;
  personal_itineraries: number;
  activities_total: number;
  reports_pending: number;
  premium_users: number | null;
}

export interface SignupFunnel {
  total: number;
  completed: number;
  not_completed: number;
  stages: { stage: string; count: number }[];
  first_steps_started: number;
  first_steps_finished: number;
}

export interface CountRow {
  name: string;
  store: number;
  total: number;
}

export interface DestinationRow extends CountRow {
  /** País do cadastro de cidades (quando existe). */
  hint: string | null;
}

export interface ItineraryStats {
  by_destination: DestinationRow[];
  /** Conjuntos de destinos (minúsculos) por roteiro: s = na loja, t = todos. */
  combos: { d: string[]; s: number; t: number }[];
}

export interface EngagementStats {
  follows: number;
  favorites: number;
  favorited_itineraries: number;
  sales_completed: number;
  sales_revenue_cents: number;
  sales_refunded: number;
  itineraries_deleted: number;
  payment_methods: { method: string; count: number }[];
  coupon_sales: number;
  coupon_discount_cents: number;
  reviews_total: number;
  reviews_avg: number | null;
  reviews_by_star: { stars: number; count: number }[];
  categories: { tag: string; count: number }[];
  categories_total: number;
}

export interface TravelerStats {
  interests: { name: string; count: number }[];
  visited_countries: number;
  visited_places: number;
  visited_travelers: number;
  visited_by_country: { code: string; users: number; places: number }[];
}

export interface Page<T> {
  total: number;
  items: T[];
}

export interface AdminUser {
  user_id: string;
  name: string;
  username: string | null;
  email: string;
  avatar_url: string;
  created_at: string;
  onboarding_completed: boolean;
  has_badge: boolean;
  is_creator: boolean;
  wants_to_sell: boolean;
  last_sign_in_at: string | null;
}

export interface WaitlistEntry {
  user_id: string;
  name: string;
  username: string | null;
  email: string;
  avatar_url: string;
  applied_at: string;
  itinerary_types: string[];
  social_network: string | null;
  social_handle: string | null;
  motivation: string;
  destinations: { name?: string; location?: string; flag?: string; countryCode?: string | null }[];
  approved: boolean;
  approved_at: string | null;
  has_badge: boolean;
}

export type ReportStatus = 'pending' | 'resolved' | 'dismissed';
export type ReportKind = 'profile' | 'itinerary';

export interface Report {
  id: string;
  kind: ReportKind;
  reason: string;
  details: string;
  status: ReportStatus;
  created_at: string;
  reporter: { user_id: string; name: string; username: string | null; reports_made: number } | null;
  profile: {
    user_id: string;
    name: string;
    username: string | null;
    email: string;
    avatar_url: string;
    bio: string;
    location: string;
    instagram: string;
    website: string;
    created_at: string;
    followers_count: number;
    has_badge: boolean;
    is_creator: boolean;
    reports_received: number;
    blocked_by: number;
    store_itineraries: number;
  } | null;
  itinerary: {
    id: string;
    title: string;
    destinations: string[];
    cover_image_url: string | null;
    is_personal: boolean;
    created_at: string;
    deleted_at: string | null;
    activities: number;
    reports_received: number;
    owner: { user_id: string; name: string; username: string | null } | null;
    listing: {
      title: string;
      description: string | null;
      tags: string[] | null;
      price_cents: number | null;
      status: string | null;
      avg_rating: number | null;
      review_count: number | null;
      sales_count: number | null;
    } | null;
  } | null;
}

/* ---------------------------------- RPCs ---------------------------------- */

export const api = {
  overview: () => call<Overview>('admin_overview'),
  signupFunnel: () => call<SignupFunnel>('admin_signup_funnel'),
  itineraryStats: () => call<ItineraryStats>('admin_itinerary_stats'),
  engagementStats: () => call<EngagementStats>('admin_engagement_stats'),
  travelerStats: () => call<TravelerStats>('admin_traveler_stats'),

  listUsers: (search: string, limit: number, offset: number) =>
    call<Page<AdminUser>>('admin_list_users', { p_search: search || null, p_limit: limit, p_offset: offset }),
  setBadge: (userId: string, value: boolean) =>
    call<{ ok: boolean }>('admin_set_badge', { p_user_id: userId, p_value: value }),
  deleteUser: (userId: string, password: string) =>
    call<{ ok: boolean }>('admin_delete_user', { p_user_id: userId, p_password: password }),

  listWaitlist: (status: 'pending' | 'approved' | 'all', search: string, limit: number, offset: number) =>
    call<Page<WaitlistEntry>>('admin_list_waitlist', {
      p_status: status,
      p_search: search || null,
      p_limit: limit,
      p_offset: offset,
    }),
  setCreator: (userId: string, enabled: boolean, grantBadge = true) =>
    call<{ ok: boolean }>('admin_set_creator', { p_user_id: userId, p_enabled: enabled, p_grant_badge: grantBadge }),

  listReports: (status: ReportStatus | 'all', kind: ReportKind | 'all', limit: number, offset: number) =>
    call<Page<Report>>('admin_list_reports', { p_status: status, p_kind: kind, p_limit: limit, p_offset: offset }),
  setReportStatus: (kind: ReportKind, id: string, status: ReportStatus) =>
    call<{ ok: boolean }>('admin_set_report_status', { p_kind: kind, p_report_id: id, p_status: status }),
};

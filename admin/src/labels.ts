// Rótulos exibidos no portal. As tags vêm da fonte única do app.
import { TAG_LABEL_BY_ID } from '../../src/data/itineraryTags';

/** Telas do cadastro, na ordem do fluxo (profiles.onboarding_step = índice). */
export const SIGNUP_STAGES: { id: string; label: string; hint?: string }[] = [
  { id: 'email', label: 'Confirmação do e-mail (código/link)', hint: 'Criou a conta e não confirmou o e-mail' },
  { id: 'unknown', label: 'Não abriu o onboarding / sem rastreio', hint: 'E-mail confirmado, mas sem tela registrada (inclui contas anteriores ao rastreio)' },
  { id: 'step_0', label: 'Tela 1 · Nome e nascimento' },
  { id: 'step_1', label: 'Tela 2 · Escolha do @' },
  { id: 'step_2', label: 'Tela 3 · Interesses' },
  { id: 'step_3', label: 'Tela 4 · Objetivos (organizar, explorar, vender)' },
];

export const stageLabel = (id: string) => SIGNUP_STAGES.find((s) => s.id === id)?.label ?? id;

export const PAYMENT_METHOD_LABELS: Record<string, string> = {
  PIX: 'Pix',
  CARD: 'Cartão de crédito',
  UNKNOWN: 'Não informado',
};

// Tags que só existem no filtro de busca (FiltersScreen), fora do catálogo de publicação.
const EXTRA_TAG_LABELS: Record<string, string> = { historico: 'Histórico' };

export const tagLabel = (id: string) =>
  TAG_LABEL_BY_ID[id] ?? EXTRA_TAG_LABELS[id] ?? id.replace(/-/g, ' ').replace(/^\w/, (c) => c.toUpperCase());

// Mesmas opções de src/lib/creatorApplicationApi.ts (ITINERARY_TYPE_OPTIONS).
export const ITINERARY_TYPE_LABELS: Record<string, string> = {
  budget: 'Roteiros econômicos',
  luxury: 'Roteiros de luxo',
  solo: 'Viagens solo',
  family: 'Viagens em família',
  couple: 'Viagens em casal',
  friends: 'Viagens com amigos',
  gastronomy: 'Gastronomia',
  culture: 'Cultura e história',
  adventure: 'Aventura e natureza',
  other: 'Outras experiências',
};

// Mesmas redes de src/components/auth/SocialIcons.tsx.
export const SOCIAL_NETWORKS: Record<string, { label: string; url?: (h: string) => string }> = {
  instagram: { label: 'Instagram', url: (h) => `https://instagram.com/${h}` },
  tiktok: { label: 'TikTok', url: (h) => `https://www.tiktok.com/@${h}` },
  youtube: { label: 'YouTube', url: (h) => `https://www.youtube.com/@${h}` },
  twitter: { label: 'X (Twitter)', url: (h) => `https://x.com/${h}` },
  facebook: { label: 'Facebook', url: (h) => `https://facebook.com/${h}` },
  reddit: { label: 'Reddit', url: (h) => `https://www.reddit.com/user/${h}` },
  snapchat: { label: 'Snapchat', url: (h) => `https://www.snapchat.com/add/${h}` },
};

const regionNames = (() => {
  try {
    return new Intl.DisplayNames(['pt-BR'], { type: 'region' });
  } catch {
    return null;
  }
})();

export const countryName = (code: string) => {
  try {
    return regionNames?.of(code.toUpperCase()) ?? code;
  } catch {
    return code;
  }
};

export const countryFlag = (code: string) =>
  /^[A-Za-z]{2}$/.test(code)
    ? String.fromCodePoint(...code.toUpperCase().split('').map((c) => 0x1f1e6 + c.charCodeAt(0) - 65))
    : '';

export const REPORT_STATUS_LABELS: Record<string, string> = {
  pending: 'Pendente',
  resolved: 'Procedente',
  dismissed: 'Improcedente',
};

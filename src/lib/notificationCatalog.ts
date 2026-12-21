/**
 * Catálogo de tipos de notificação (Figma › Notification).
 *
 * Cada linha de `notifications` tem um `type` + `metadata`. Este catálogo traduz isso em:
 *  - o texto da central (com trechos em negrito),
 *  - a imagem de apoio (avatar, ícone ou avatar + selo),
 *  - a ação inline (Aceitar/Recusar, Avaliar) e
 *  - o destino ao tocar (`NotificationTarget`), usado pela central e pelo push.
 *
 * `title`/`body` gravados no banco são o texto do PUSH (regras do Figma: título ≤ 30,
 * texto ≤ 110, máx. 1 emoji). A central monta o próprio texto a partir do `metadata` e só
 * cai no `body` quando o tipo é desconhecido.
 *
 * Metadata conhecido (todas as chaves opcionais):
 *  actorName, actorAvatar, actorId, itineraryId, itineraryTitle, itineraryCover, inviteId, status,
 *  role, amountCents, count, destination, dayNumber, daysLeft, planName, comment, priceCents.
 */

/** Chave da preferência em Configurações › Notificações. `null` = transacional (não desliga). */
export type NotificationCategory =
  | 'itinerary_purchased'
  | 'itinerary_updates'
  | 'itinerary_sold'
  | 'reviews'
  | 'itinerary_ready'
  | 'boost'
  | 'upcoming_trips'
  | 'review_reminder'
  | 'followers'
  | 'collaboration'
  | 'subscription'
  | 'recommended';

/** Para onde a notificação leva. Mesmo contrato para o toque na central e no push. */
export type NotificationTarget =
  /** Roteiro pessoal (meu, comprado ou colaborativo). */
  | { kind: 'itinerary'; itineraryId: string }
  /** Roteiro comprado: `itineraryId` é o roteiro da loja; abre a cópia de quem comprou. */
  | { kind: 'purchased'; itineraryId: string }
  /** Anúncio do roteiro à venda. */
  | { kind: 'listing'; itineraryId: string; title?: string; cover?: string; authorName?: string; authorAvatar?: string; priceCents?: number }
  /** Painel do roteiro publicado (desempenho/impulsionamento). */
  | { kind: 'creator-dashboard'; itineraryId: string }
  | { kind: 'profile'; userId: string; name?: string; avatar?: string }
  | { kind: 'own-profile' }
  /** Lista dos meus seguidores. */
  | { kind: 'followers' }
  | { kind: 'sales' }
  | { kind: 'plan' }
  | { kind: 'saved-cards' }
  | { kind: 'purchases' }
  | { kind: 'my-store' }
  | { kind: 'refer-friend' }
  /** Bottom sheet de avaliação do roteiro comprado (aberto pela própria central). */
  | { kind: 'review'; itineraryId: string }
  | { kind: 'none' };

export type NotificationIconKey = 'star' | 'wallet' | 'storefront' | 'trend-up' | 'money' | 'credit-card' | 'gift' | 'bell';

/** Imagem de apoio à esquerda do texto. */
export type NotificationVisual =
  | { kind: 'avatar'; src: string }
  | { kind: 'icon'; icon: NotificationIconKey }
  | { kind: 'walter' }
  /** Imagem principal (38px) + selo (32px) sobreposto embaixo à direita. */
  | { kind: 'stack'; main: string; badge: { src: string } | { icon: NotificationIconKey } };

export type NotificationAction = 'invite' | 'review' | null;

export interface TextSegment {
  text: string;
  bold?: boolean;
}

export interface NotificationView {
  category: NotificationCategory | null;
  segments: TextSegment[];
  visual: NotificationVisual;
  target: NotificationTarget;
  action: NotificationAction;
  /** Citação abaixo do texto (comentário da avaliação). */
  quote?: string;
}

export interface NotificationInput {
  type: string;
  title: string;
  body: string;
  actor_id: string | null;
  metadata: Record<string, unknown> | null;
}

// ── helpers ──────────────────────────────────────────────────────────────

const str = (value: unknown): string => (typeof value === 'string' ? value.trim() : typeof value === 'number' ? String(value) : '');
const num = (value: unknown): number | null => {
  const n = typeof value === 'number' ? value : typeof value === 'string' ? Number(value) : NaN;
  return Number.isFinite(n) ? n : null;
};

/** `**negrito**` → segmentos. Valores interpolados passam por `b()`, que remove asteriscos. */
export function parseSegments(markup: string): TextSegment[] {
  const parts = markup.split('**');
  return parts
    .map((text, index) => ({ text, bold: index % 2 === 1 }))
    .filter((segment) => segment.text.length > 0);
}

const clean = (value: string) => value.replace(/\*/g, '');
const b = (value: string) => `**${clean(value)}**`;
const quoted = (title: string) => b(`“${title}”`);

const formatBRL = (cents: number) =>
  (cents / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }).replace(/\u00a0/g, ' ');

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

interface Ctx {
  meta: Record<string, unknown>;
  actorName: string;
  actorAvatar: string;
  actorId: string;
  itineraryId: string;
  title: string;
  cover: string;
}

/** Avatar se houver imagem; senão ícone. */
const avatarOr = (src: string, icon: NotificationIconKey): NotificationVisual =>
  src ? { kind: 'avatar', src } : { kind: 'icon', icon };

/** Imagem principal + selo; degrada para avatar simples ou ícone quando falta imagem. */
const stackOr = (main: string, badge: { src: string } | { icon: NotificationIconKey }, fallback: NotificationIconKey): NotificationVisual => {
  const badgeOk = 'icon' in badge || Boolean(badge.src);
  if (main && badgeOk) return { kind: 'stack', main, badge };
  if (main) return { kind: 'avatar', src: main };
  if ('src' in badge && badge.src) return { kind: 'avatar', src: badge.src };
  return { kind: 'icon', icon: fallback };
};

const itineraryTarget = (c: Ctx): NotificationTarget => (c.itineraryId ? { kind: 'itinerary', itineraryId: c.itineraryId } : { kind: 'none' });
const listingTarget = (c: Ctx): NotificationTarget =>
  c.itineraryId
    ? {
        kind: 'listing',
        itineraryId: c.itineraryId,
        title: c.title || undefined,
        cover: c.cover || undefined,
        authorName: str(c.meta.authorName) || undefined,
        authorAvatar: str(c.meta.authorAvatar) || undefined,
        priceCents: num(c.meta.priceCents) ?? undefined,
      }
    : { kind: 'none' };

type Spec = (c: Ctx) => Omit<NotificationView, 'segments'> & { text: string };

// ── catálogo ─────────────────────────────────────────────────────────────

const SPECS: Record<string, Spec> = {
  // Compras (viajante)
  purchase_confirmed: (c) => ({
    category: 'itinerary_purchased',
    text: `Você comprou o roteiro ${quoted(c.title)}.`,
    visual: avatarOr(c.cover, 'bell'),
    target: c.itineraryId ? { kind: 'purchased', itineraryId: c.itineraryId } : { kind: 'purchases' },
    action: null,
  }),
  pix_expiring: (c) => ({
    category: 'itinerary_purchased',
    text: `Seu Pix de ${quoted(c.title)} expira em ${b('10 minutos')}. Conclua o pagamento.`,
    visual: avatarOr(c.cover, 'money'),
    target: listingTarget(c),
    action: null,
  }),
  payment_declined: (c) => ({
    category: 'itinerary_purchased',
    text: `A compra de ${quoted(c.title)} ${b('não foi concluída')}. Tente outro cartão ou pague com Pix.`,
    visual: avatarOr(c.cover, 'credit-card'),
    target: listingTarget(c),
    action: null,
  }),
  refund_approved: (c) => ({
    category: 'itinerary_purchased',
    text: `O ${b('reembolso')} de ${quoted(c.title)} foi ${b('aprovado')}.`,
    visual: stackOr(c.cover, { icon: 'money' }, 'money'),
    target: { kind: 'purchases' },
    action: null,
  }),
  // metadata.count = atividades incluídas; sem contagem vira "atualizou o roteiro".
  itinerary_updated: (c) => ({
    category: 'itinerary_updates',
    text: (num(c.meta.count) ?? 0) > 0
      ? `${b(c.actorName)} incluiu ${b(plural(num(c.meta.count) ?? 0, 'atividade', 'atividades'))} no roteiro ${quoted(c.title)}.`
      : `${b(c.actorName)} atualizou o roteiro ${quoted(c.title)}.`,
    visual: stackOr(c.cover, { src: c.actorAvatar }, 'bell'),
    target: itineraryTarget(c),
    action: null,
  }),

  // Vendas e ganhos (criador)
  itinerary_sold: (c) => ({
    category: 'itinerary_sold',
    text: `${b(c.actorName)} comprou seu roteiro ${quoted(c.title)}.`,
    visual: stackOr(c.cover, { src: c.actorAvatar }, 'wallet'),
    target: { kind: 'sales' },
    action: null,
  }),
  balance_released: (c) => ({
    category: 'itinerary_sold',
    text: `Você já pode resgatar ${b(formatBRL(num(c.meta.amountCents) ?? 0))} das suas vendas.`,
    visual: { kind: 'icon', icon: 'wallet' },
    target: { kind: 'sales' },
    action: null,
  }),
  payout_sent: (c) => ({
    category: 'itinerary_sold',
    text: `Enviamos ${b(formatBRL(num(c.meta.amountCents) ?? 0))} para a sua chave Pix.`,
    visual: { kind: 'icon', icon: 'wallet' },
    target: { kind: 'sales' },
    action: null,
  }),
  itinerary_reviewed: (c) => ({
    category: 'reviews',
    text: `${b(c.actorName)} avaliou seu roteiro ${quoted(c.title)}.`,
    visual: avatarOr(c.actorAvatar, 'star'),
    target: listingTarget(c),
    action: null,
    quote: str(c.meta.comment) ? `“${str(c.meta.comment)}”` : undefined,
  }),
  review_milestone: (c) => ({
    category: 'reviews',
    text: `Seu roteiro ${quoted(c.title)} já tem ${b(plural(num(c.meta.count) ?? 0, 'avaliação', 'avaliações'))}.`,
    visual: avatarOr(c.cover, 'star'),
    target: listingTarget(c),
    action: null,
  }),
  itinerary_ready_to_publish: (c) => ({
    category: 'itinerary_ready',
    text: `Seu roteiro ${quoted(c.title)} está ${b('pronto para publicar')}.`,
    visual: avatarOr(c.cover, 'storefront'),
    target: itineraryTarget(c),
    action: null,
  }),
  boost_ended: (c) => ({
    category: 'boost',
    text: `O impulsionamento de ${quoted(c.title)} ${b('terminou')}.`,
    visual: stackOr(c.cover, { icon: 'trend-up' }, 'trend-up'),
    target: c.itineraryId ? { kind: 'creator-dashboard', itineraryId: c.itineraryId } : { kind: 'none' },
    action: null,
  }),
  boost_milestone: (c) => ({
    category: 'boost',
    text: `${quoted(c.title)} recebeu ${b(plural(num(c.meta.count) ?? 0, 'visualização', 'visualizações'))} com o impulsionamento.`,
    visual: avatarOr(c.cover, 'trend-up'),
    target: c.itineraryId ? { kind: 'creator-dashboard', itineraryId: c.itineraryId } : { kind: 'none' },
    action: null,
  }),

  // Programa de criadores (transacional)
  creator_access_granted: () => ({
    category: null,
    text: `Seu ${b('acesso de criador')} foi ${b('liberado')}. Agora você pode publicar seus roteiros na loja.`,
    visual: { kind: 'icon', icon: 'storefront' },
    target: { kind: 'my-store' },
    action: null,
  }),
  creator_questionnaire_pending: () => ({
    category: null,
    text: `Falta pouco para ser criador. Termine o ${b('questionário')} para entrar na lista de espera.`,
    visual: { kind: 'icon', icon: 'storefront' },
    target: { kind: 'my-store' },
    action: null,
  }),
  question_received: (c) => ({
    category: null,
    text: `Você recebeu uma ${b('dúvida')} sobre ${quoted(c.title)}. Responda pelo e-mail que enviamos.`,
    visual: avatarOr(c.cover, 'bell'),
    target: { kind: 'none' },
    action: null,
  }),
  question_reminder: (c) => ({
    category: null,
    text: `Uma dúvida sobre ${quoted(c.title)} espera sua resposta. ${b('Responda por e-mail')} para evitar impacto no seu perfil.`,
    visual: avatarOr(c.cover, 'bell'),
    target: { kind: 'none' },
    action: null,
  }),
  question_answered: (c) => ({
    category: null,
    text: `${b(c.actorName)} respondeu sua dúvida sobre ${quoted(c.title)}. Veja a resposta no seu e-mail.`,
    visual: stackOr(c.cover, { src: c.actorAvatar }, 'bell'),
    target: { kind: 'none' },
    action: null,
  }),
  question_pending: (c) => ({
    category: null,
    text: `Sua dúvida sobre ${quoted(c.title)} ainda está ${b('sem resposta')}. Estamos acompanhando.`,
    visual: stackOr(c.cover, { src: c.actorAvatar }, 'bell'),
    target: { kind: 'none' },
    action: null,
  }),

  // Lembretes de viagem
  trip_packing: (c) => ({
    category: 'upcoming_trips',
    text: `${quoted(c.title)} começa em ${b('3 dias')} e ainda faltam ${b(plural(num(c.meta.count) ?? 0, 'item', 'itens'))} do checklist.`,
    visual: avatarOr(c.cover, 'bell'),
    target: itineraryTarget(c),
    action: null,
  }),
  trip_starts_tomorrow: (c) => ({
    category: 'upcoming_trips',
    text: `Sua viagem ${quoted(c.title)} começa ${b('amanhã')}.`,
    visual: avatarOr(c.cover, 'bell'),
    target: itineraryTarget(c),
    action: null,
  }),
  trip_day: (c) => ({
    category: 'upcoming_trips',
    text: `Hoje é ${b(`dia ${num(c.meta.dayNumber) ?? 1}`)}${str(c.meta.destination) ? ` em ${b(str(c.meta.destination))}` : ''}. Confira o que está planejado.`,
    visual: avatarOr(c.cover, 'bell'),
    target: itineraryTarget(c),
    action: null,
  }),
  review_request: (c) => ({
    category: 'review_reminder',
    text: `Como foi sua experiência com o roteiro ${quoted(c.title)}?`,
    visual: avatarOr(c.cover, 'star'),
    target: c.itineraryId ? { kind: 'review', itineraryId: c.itineraryId } : { kind: 'purchases' },
    action: 'review',
  }),

  // Conta e amigos
  follow: (c) => ({
    category: 'followers',
    text: `${b(c.actorName)} começou a seguir você.`,
    visual: avatarOr(c.actorAvatar, 'bell'),
    target: c.actorId ? { kind: 'profile', userId: c.actorId, name: c.actorName, avatar: c.actorAvatar || undefined } : { kind: 'none' },
    action: null,
  }),
  followers_digest: (c) => {
    const others = num(c.meta.count) ?? 0;
    return {
      category: 'followers',
      text: others > 0
        ? `${b(c.actorName)} e mais ${b(plural(others, 'pessoa', 'pessoas'))} começaram a seguir você hoje.`
        : `${b(c.actorName)} começou a seguir você.`,
      visual: avatarOr(c.actorAvatar, 'bell'),
      target: { kind: 'followers' },
      action: null,
    };
  },
  itinerary_invite: (c) => ({
    category: 'collaboration',
    text: `${b(c.actorName)} compartilhou o roteiro ${quoted(c.title)} com você.`,
    visual: stackOr(c.actorAvatar, { src: c.cover }, 'bell'),
    target: itineraryTarget(c),
    action: 'invite',
  }),
  itinerary_invite_accepted: (c) => ({
    category: 'collaboration',
    text: `${b(c.actorName)} aceitou seu convite para ${str(c.meta.role) === 'editor' ? 'editar' : 'ver'} ${quoted(c.title)}.`,
    visual: avatarOr(c.actorAvatar, 'bell'),
    target: itineraryTarget(c),
    action: null,
  }),
  invite_reward: (c) => ({
    category: null,
    text: `${b(plural(num(c.meta.count) ?? 0, 'amigo entrou', 'amigos entraram'))} no WAI com o seu convite. Seu cupom de ${b('15% de desconto')} já está ativo.`,
    visual: { kind: 'icon', icon: 'gift' },
    target: { kind: 'refer-friend' },
    action: null,
  }),

  // Assinatura
  trial_ending: (c) => ({
    category: 'subscription',
    text: `Seu ${b('teste grátis')} do ${clean(str(c.meta.planName) || 'Viajante Pro')} termina em ${b(plural(num(c.meta.daysLeft) ?? 2, 'dia', 'dias'))}.`,
    visual: { kind: 'icon', icon: 'star' },
    target: { kind: 'plan' },
    action: null,
  }),
  subscription_renewed: (c) => ({
    category: 'subscription',
    text: `Sua assinatura ${clean(str(c.meta.planName) || 'Viajante Pro')} foi ${b('renovada')}.`,
    visual: { kind: 'icon', icon: 'star' },
    target: { kind: 'plan' },
    action: null,
  }),
  subscription_canceled: (c) => ({
    category: 'subscription',
    text: `Sua assinatura ${clean(str(c.meta.planName) || 'Viajante Pro')} foi ${b('cancelada')}.`,
    visual: { kind: 'icon', icon: 'star' },
    target: { kind: 'plan' },
    action: null,
  }),
  card_update_needed: (c) => ({
    category: 'subscription',
    text: `Não conseguimos renovar o ${clean(str(c.meta.planName) || 'Viajante Pro')}. ${b('Atualize seu cartão')} para manter seus benefícios.`,
    visual: { kind: 'icon', icon: 'credit-card' },
    target: { kind: 'saved-cards' },
    action: null,
  }),

  // Descobertas
  walter_recommendations: (c) => ({
    category: 'recommended',
    text: `Walter encontrou ${b(plural(num(c.meta.count) ?? 0, 'roteiro', 'roteiros'))} para a sua viagem${str(c.meta.destination) ? ` a ${b(str(c.meta.destination))}` : ''}.`,
    visual: { kind: 'walter' },
    target: itineraryTarget(c),
    action: null,
  }),
  new_itinerary_for_sale: (c) => ({
    category: 'recommended',
    text: `${b(c.actorName)} publicou um novo roteiro: ${quoted(c.title)}.`,
    visual: stackOr(c.cover, { src: c.actorAvatar }, 'storefront'),
    target: listingTarget({ ...c, meta: { ...c.meta, authorName: c.actorName, authorAvatar: c.actorAvatar } }),
    action: null,
  }),
};

/** Traduz uma linha de `notifications` no que a central mostra e para onde leva. */
export function describeNotification(item: NotificationInput): NotificationView {
  const meta = item.metadata ?? {};
  const ctx: Ctx = {
    meta,
    actorName: str(meta.actorName) || 'Alguém',
    actorAvatar: str(meta.actorAvatar),
    actorId: str(meta.actorId) || item.actor_id || '',
    itineraryId: str(meta.itineraryId),
    title: str(meta.itineraryTitle) || 'seu roteiro',
    cover: str(meta.itineraryCover),
  };

  const spec = SPECS[item.type];
  if (!spec) {
    return {
      category: null,
      segments: [{ text: item.body || item.title }],
      visual: avatarOr(ctx.actorAvatar, 'bell'),
      target: { kind: 'none' },
      action: null,
    };
  }
  const { text, ...rest } = spec(ctx);
  return { ...rest, segments: parseSegments(text) };
}

/** Tipos conhecidos, para a fase de push e para testes. */
export const NOTIFICATION_TYPES = Object.keys(SPECS);

/** Categoria de um tipo (`null` = transacional). Usado pelo push para respeitar as preferências. */
export function notificationCategory(type: string): NotificationCategory | null {
  return describeNotification({ type, title: '', body: '', actor_id: null, metadata: {} }).category;
}

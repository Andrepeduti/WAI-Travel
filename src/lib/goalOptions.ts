/**
 * Objetivos do usuário no WAI (salvos em profiles.goals).
 * - `sell` libera a aba "Minha loja" e leva o usuário ao fluxo de perfil de criador.
 */
export const SELL_GOAL_ID = 'sell';

export const GOAL_OPTIONS: { id: string; emoji: string; title: string; description: string }[] = [
  {
    id: 'organize',
    emoji: '🧳',
    title: 'Organizar minhas viagens',
    description: 'Planejar roteiros, organizar reservas e acompanhar tudo em um só lugar.',
  },
  {
    id: 'discover',
    emoji: '📍',
    title: 'Explorar roteiros e destinos',
    description: 'Descobrir e comprar roteiros criados por outros viajantes.',
  },
  {
    id: SELL_GOAL_ID,
    emoji: '💰',
    title: 'Publicar e vender meus roteiros',
    description: 'Compartilhar minhas viagens e ganhar dinheiro com os roteiros que eu criar.',
  },
];

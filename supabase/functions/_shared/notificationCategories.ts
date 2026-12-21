/**
 * Tipo de notificação → chave da preferência em Configurações › Notificações.
 * `null` = transacional: sempre enviada (Programa de criadores, recompensa de convites).
 *
 * Espelho de `src/lib/notificationCatalog.ts` (o teste `notificationCategories.test.ts`
 * garante que os dois continuam iguais). Sem dependências de Deno: é importado pelo app também.
 */
export const NOTIFICATION_CATEGORIES: Record<string, string | null> = {
  // Compras
  purchase_confirmed: 'itinerary_purchased',
  pix_expiring: 'itinerary_purchased',
  payment_declined: 'itinerary_purchased',
  refund_approved: 'itinerary_purchased',
  itinerary_updated: 'itinerary_updates',
  // Vendas e ganhos
  itinerary_sold: 'itinerary_sold',
  balance_released: 'itinerary_sold',
  payout_sent: 'itinerary_sold',
  itinerary_reviewed: 'reviews',
  review_milestone: 'reviews',
  itinerary_ready_to_publish: 'itinerary_ready',
  boost_ended: 'boost',
  boost_milestone: 'boost',
  // Programa de criadores (transacional)
  creator_access_granted: null,
  creator_questionnaire_pending: null,
  question_received: null,
  question_reminder: null,
  question_answered: null,
  question_pending: null,
  // Lembretes de viagem
  trip_packing: 'upcoming_trips',
  trip_starts_tomorrow: 'upcoming_trips',
  trip_day: 'upcoming_trips',
  review_request: 'review_reminder',
  // Conta e amigos
  follow: 'followers',
  followers_digest: 'followers',
  itinerary_invite: 'collaboration',
  itinerary_invite_accepted: 'collaboration',
  invite_reward: null,
  // Assinatura
  trial_ending: 'subscription',
  subscription_renewed: 'subscription',
  subscription_canceled: 'subscription',
  card_update_needed: 'subscription',
  // Descobertas
  walter_recommendations: 'recommended',
  new_itinerary_for_sale: 'recommended',
};

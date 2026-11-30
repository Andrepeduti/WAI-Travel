-- As Edge Functions de pagamento usam o service_role. Algumas tabelas foram recriadas sem
-- GRANT para ele (ex.: itineraries → "permission denied for table itineraries").
-- service_role ignora RLS, mas ainda precisa de privilégio de tabela.
GRANT ALL ON TABLE public.itineraries              TO service_role;
GRANT ALL ON TABLE public.itinerary_sales          TO service_role;
GRANT ALL ON TABLE public.itinerary_store_listing  TO service_role;
GRANT ALL ON TABLE public.referral_coupons         TO service_role;
GRANT ALL ON TABLE public.referrals                TO service_role;
GRANT ALL ON TABLE public.payout_accounts          TO service_role;
GRANT ALL ON TABLE public.platform_settings        TO service_role;
GRANT ALL ON TABLE public.creator_fee_overrides    TO service_role;
GRANT ALL ON TABLE public.creator_ledger           TO service_role;
GRANT ALL ON TABLE public.creator_payouts          TO service_role;
GRANT ALL ON TABLE public.webhook_events           TO service_role;

-- A tabela foi criada sem GRANTs: o usuário logado recebia 42501 (permission denied)
-- ao denunciar um roteiro. As policies de RLS já limitam o acesso ao próprio reporter.
GRANT SELECT, INSERT ON TABLE public.itinerary_reports TO authenticated;
GRANT ALL ON TABLE public.itinerary_reports TO service_role;

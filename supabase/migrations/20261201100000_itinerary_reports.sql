-- Denúncias de roteiros da loja
CREATE TABLE IF NOT EXISTS public.itinerary_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reporter_id uuid NOT NULL,
  itinerary_id uuid NOT NULL,
  reason text NOT NULL DEFAULT 'Roteiro denunciado',
  details text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'pending',
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT itinerary_reports_unique_open UNIQUE (reporter_id, itinerary_id, status)
);

CREATE INDEX IF NOT EXISTS idx_itinerary_reports_itinerary ON public.itinerary_reports (itinerary_id);

ALTER TABLE public.itinerary_reports ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view itinerary reports they created"
ON public.itinerary_reports
FOR SELECT
TO authenticated
USING (auth.uid() = reporter_id);

CREATE POLICY "Users can report itineraries"
ON public.itinerary_reports
FOR INSERT
TO authenticated
WITH CHECK (auth.uid() = reporter_id);

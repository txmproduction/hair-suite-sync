-- HairTrack : rappel envoyé au client la veille de son rendez-vous.
-- Peut être exécuté plusieurs fois sans risque.
ALTER TABLE public.rdv ADD COLUMN IF NOT EXISTS rappel_envoye_le timestamptz;

CREATE INDEX IF NOT EXISTS rdv_rappels_a_envoyer
  ON public.rdv (debut) WHERE rappel_envoye_le IS NULL;

CREATE EXTENSION IF NOT EXISTS pg_cron;
CREATE EXTENSION IF NOT EXISTS pg_net WITH SCHEMA extensions;

-- Toutes les 15 minutes. L'adresse ne renvoie aucune donnée et n'envoie chaque
-- rappel qu'une fois : l'appeler plus souvent est sans effet, aucun secret n'est requis.
SELECT cron.schedule(
  'hairtrack-rappels-veille',
  '*/15 * * * *',
  $$SELECT net.http_post(url := 'https://hairtrack.fr/api/public/rappels', body := '{}'::jsonb, timeout_milliseconds := 30000)$$
);

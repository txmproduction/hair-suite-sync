-- HairTrack : abonnement protégé + délai minimum et validation des réservations.
-- Peut être exécuté plusieurs fois sans risque. Aucune donnée n'est supprimée.

-- 1. Un gérant ne modifie que les informations de sa page.
--    Abonnement, essai, suspension, statut et notes sont réservés au serveur.
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.salons FROM anon, authenticated;
GRANT UPDATE (nom, adresse, telephone, categorie, description, slug, reservation_en_ligne,
              photo_couverture_url, ville, code_postal, latitude, longitude)
  ON public.salons TO authenticated;
GRANT INSERT (nom, adresse, telephone, categorie, description, gerant_user_id)
  ON public.salons TO authenticated;

-- 2. Un compte = un salon : impossible de relancer un essai gratuit en recréant un salon.
CREATE OR REPLACE FUNCTION securite.un_salon_par_compte()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, securite
AS $$
BEGIN
  IF auth.uid() IS NOT NULL
     AND EXISTS (SELECT 1 FROM public.salons s WHERE s.gerant_user_id = auth.uid()) THEN
    RAISE EXCEPTION 'Votre compte gère déjà un salon.';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_un_salon_par_compte ON public.salons;
CREATE TRIGGER trg_un_salon_par_compte
  BEFORE INSERT ON public.salons
  FOR EACH ROW EXECUTE FUNCTION securite.un_salon_par_compte();

-- 3. Les acomptes payés en ligne ne sont écrits que par le serveur : ce sont eux
--    qui déterminent les sommes à reverser aux salons.
CREATE OR REPLACE FUNCTION securite.proteger_acompte_en_ligne()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, securite
AS $$
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN NEW;
  END IF;
  IF TG_OP = 'INSERT' THEN
    NEW.paiement_ref := NULL;
    NEW.origine := 'salon';
    RETURN NEW;
  END IF;
  NEW.salon_id := OLD.salon_id;
  NEW.origine := OLD.origine;
  NEW.paiement_ref := OLD.paiement_ref;
  IF OLD.origine = 'en_ligne' THEN
    NEW.acompte := OLD.acompte;
  END IF;
  -- Le salon tranche sans attendre le paiement : aucun acompte n'a été versé.
  IF OLD.statut::text = 'en_attente_paiement'
     AND NEW.statut::text <> 'en_attente_paiement' THEN
    NEW.acompte := 0;
    NEW.paiement_ref := NULL;
    NEW.expire_at := NULL;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_proteger_acompte_en_ligne ON public.rdv;
CREATE TRIGGER trg_proteger_acompte_en_ligne
  BEFORE INSERT OR UPDATE ON public.rdv
  FOR EACH ROW EXECUTE FUNCTION securite.proteger_acompte_en_ligne();

-- 4. Règles de réservation choisies par chaque salon.
ALTER TABLE public.parametres_salon
  ADD COLUMN IF NOT EXISTS delai_reservation_min integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS validation_manuelle boolean NOT NULL DEFAULT false;

ALTER TABLE public.parametres_salon
  DROP CONSTRAINT IF EXISTS parametres_salon_delai_reservation_check;
ALTER TABLE public.parametres_salon
  ADD CONSTRAINT parametres_salon_delai_reservation_check
  CHECK (delai_reservation_min BETWEEN 0 AND 10080);

ALTER TYPE public.statut_rdv ADD VALUE IF NOT EXISTS 'en_attente_validation';

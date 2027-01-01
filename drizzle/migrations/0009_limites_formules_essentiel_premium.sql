-- Formule Premium : accès complet, sauf si le dernier abonnement enregistré est Essentiel.
CREATE OR REPLACE FUNCTION securite.acces_premium(p_salon uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, securite
AS $$
  SELECT securite.acces_complet(p_salon)
     AND COALESCE(
       (SELECT s.plan <> 'essentiel' FROM public.subscriptions s
         WHERE s.salon_id = p_salon ORDER BY s.created_at DESC LIMIT 1),
       true
     )
$$;

REVOKE ALL ON FUNCTION securite.acces_premium(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION securite.acces_premium(uuid) TO authenticated, anon, service_role;

-- Collaborateurs actifs : 2 pendant l'essai, 3 avec Essentiel, illimités avec Premium.
CREATE OR REPLACE FUNCTION securite.limite_employes_essai()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, securite
AS $$
DECLARE
  v_actifs integer;
  v_max integer;
BEGIN
  IF NOT NEW.actif THEN
    RETURN NEW;
  END IF;
  IF TG_OP = 'UPDATE' AND OLD.actif THEN
    RETURN NEW;
  END IF;
  IF securite.acces_premium(NEW.salon_id) THEN
    RETURN NEW;
  END IF;
  v_max := CASE WHEN securite.acces_complet(NEW.salon_id) THEN 3 ELSE 2 END;
  SELECT count(*) INTO v_actifs
  FROM public.employes e
  WHERE e.salon_id = NEW.salon_id AND e.actif AND e.id <> NEW.id;
  IF v_actifs >= v_max THEN
    RAISE EXCEPTION 'HT_LIMITE_EMPLOYES';
  END IF;
  RETURN NEW;
END;
$$;

-- Acompte en ligne réservé à Premium.
CREATE OR REPLACE FUNCTION securite.acompte_abonnement()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, securite
AS $$
BEGIN
  IF NEW.acompte_actif AND NOT securite.acces_premium(NEW.salon_id) THEN
    RAISE EXCEPTION 'HT_ACOMPTE_ABONNEMENT';
  END IF;
  RETURN NEW;
END;
$$;
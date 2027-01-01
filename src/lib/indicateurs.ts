// Calculs du suivi mensuel (sans accès à la base, donc testables).

export type RdvStat = {
  debut: string;
  statut: string;
  origine: string;
};
export type EncaissementStat = { created_at: string; montant: number | string };
export type ClientStat = { created_at: string; rdv: { created_at: string; origine: string }[] };

export type Indicateurs = {
  rdv: number;
  enLigne: number;
  tauxEnLigne: number | null;
  aVenir: number;
  absences: number;
  tauxAbsence: number | null;
  annulations: number;
  nouveauxEnLigne: number;
  nouveauxSalon: number;
  ca: number;
  encaissements: number;
  panierMoyen: number | null;
  jours: { jour: number; enLigne: number; salon: number; ca: number }[];
};

/** Statuts qui ne sont pas (ou plus) de vrais rendez-vous. */
const HORS_COMPTE = new Set(["annule", "en_attente_paiement", "en_attente_validation"]);

export function calculerIndicateurs(
  mois: Date,
  donnees: { rdvs: RdvStat[]; encaissements: EncaissementStat[]; clients: ClientStat[] },
  maintenant = new Date(),
): Indicateurs {
  const nbJours = new Date(mois.getFullYear(), mois.getMonth() + 1, 0).getDate();
  const jours = Array.from({ length: nbJours }, (_, i) => ({
    jour: i + 1,
    enLigne: 0,
    salon: 0,
    ca: 0,
  }));
  const pris = donnees.rdvs.filter((r) => !HORS_COMPTE.has(r.statut));
  for (const r of pris) {
    const j = jours[new Date(r.debut).getDate() - 1];
    if (j) j[r.origine === "en_ligne" ? "enLigne" : "salon"] += 1;
  }
  let ca = 0;
  for (const e of donnees.encaissements) {
    ca += Number(e.montant);
    const j = jours[new Date(e.created_at).getDate() - 1];
    if (j) j.ca += Number(e.montant);
  }
  const enLigne = pris.filter((r) => r.origine === "en_ligne").length;
  const passes = pris.filter((r) => new Date(r.debut) <= maintenant);
  const absences = pris.filter((r) => r.statut === "no_show").length;
  const nouveauxEnLigne = donnees.clients.filter((c) => {
    const premier = [...c.rdv].sort((a, b) => a.created_at.localeCompare(b.created_at))[0];
    return premier?.origine === "en_ligne";
  }).length;
  return {
    rdv: pris.length,
    enLigne,
    tauxEnLigne: pris.length ? (enLigne / pris.length) * 100 : null,
    aVenir: pris.length - passes.length,
    absences,
    tauxAbsence: passes.length ? (absences / passes.length) * 100 : null,
    annulations: donnees.rdvs.filter((r) => r.statut === "annule").length,
    nouveauxEnLigne,
    nouveauxSalon: donnees.clients.length - nouveauxEnLigne,
    ca,
    encaissements: donnees.encaissements.length,
    panierMoyen: donnees.encaissements.length ? ca / donnees.encaissements.length : null,
    jours,
  };
}

/** Évolution en %, ou null quand la comparaison n'a pas de sens. */
export const evolution = (actuel: number, precedent: number): number | null =>
  precedent > 0 ? ((actuel - precedent) / precedent) * 100 : null;

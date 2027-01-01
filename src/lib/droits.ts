/**
 * Limites de l'essai gratuit et libellés du comparatif.
 * Les seuils sont également appliqués en base (triggers `securite.*`).
 */

export const LIMITES_ESSAI = {
  employes: 2,
  rdvParMois: 60,
  acomptes: false,
} as const;

export const LIMITES_ESSENTIEL = { employes: 3 } as const;

/** Codes d'erreur levés par les garde-fous de la base de données. */
export const CODES_LIMITE = {
  HT_LIMITE_EMPLOYES: {
    titre: "Agrandissez votre équipe avec Premium",
    texte: `L'essai gratuit permet ${LIMITES_ESSAI.employes} collaborateurs et la formule Essentiel ${LIMITES_ESSENTIEL.employes}. Avec Premium, il n'y a pas de limite.`,
  },
  HT_LIMITE_RDV: {
    titre: "Rendez-vous illimités avec un abonnement",
    texte: `L'essai gratuit est limité à ${LIMITES_ESSAI.rdvParMois} rendez-vous par mois. Essentiel et Premium suppriment cette limite.`,
  },
  HT_ACOMPTE_ABONNEMENT: {
    titre: "L'acompte en ligne fait partie de Premium",
    texte:
      "Le client paie une partie à la réservation : vous limitez les rendez-vous manqués. Cette option s'active avec la formule Premium.",
  },
} as const;

export type CodeLimite = keyof typeof CODES_LIMITE;

/** Retrouve un code de limite dans un message d'erreur base de données. */
export function codeLimiteDe(message: unknown): CodeLimite | null {
  const texte = typeof message === "string" ? message : String((message as Error)?.message ?? "");
  return (Object.keys(CODES_LIMITE) as CodeLimite[]).find((c) => texte.includes(c)) ?? null;
}

export type LigneComparatif = {
  libelle: string;
  essai: string | boolean;
  essentiel: string | boolean;
  premium: string | boolean;
};

/** Uniquement ce qui change d'une formule à l'autre, et que l'application applique vraiment. */
export const COMPARATIF: LigneComparatif[] = [
  {
    libelle: "Rendez-vous par mois",
    essai: `${LIMITES_ESSAI.rdvParMois}`,
    essentiel: "Illimités",
    premium: "Illimités",
  },
  {
    libelle: "Collaborateurs",
    essai: `${LIMITES_ESSAI.employes}`,
    essentiel: `${LIMITES_ESSENTIEL.employes}`,
    premium: "Illimités",
  },
  { libelle: "Acompte payé à la réservation", essai: false, essentiel: false, premium: true },
  { libelle: "Suivi mensuel détaillé", essai: true, essentiel: false, premium: true },
];

/** Présent dans toutes les formules, essai compris. */
export const INCLUS_PARTOUT = [
  "Page de réservation en ligne",
  "Agenda jour et semaine",
  "Caisse",
  "Fichier clients",
  "Chiffre d'affaires et export",
  "Alertes à chaque réservation",
];

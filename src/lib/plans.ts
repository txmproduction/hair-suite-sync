export type PlanId = "essentiel" | "premium";

export type Plan = {
  id: PlanId;
  nom: string;
  /** Prix mensuel en centimes d'euro (doit refléter le tarif Stripe). */
  prixCentimes: number;
  /** Clé du tarif mensuel dans le catalogue Stripe. */
  lookupKey: string;
  accroche: string;
  fonctionnalites: string[];
};

export const PLANS: Plan[] = [
  {
    id: "essentiel",
    nom: "Essentiel",
    prixCentimes: 2900,
    lookupKey: "hairtrack_essentiel_mensuel",
    accroche: "Tout le nécessaire pour gérer votre salon au quotidien.",
    fonctionnalites: [
      "Réservation en ligne 24 h/24",
      "Rendez-vous illimités",
      "Agenda, caisse et fichier clients",
      "Jusqu'à 3 collaborateurs",
    ],
  },
  {
    id: "premium",
    nom: "Premium",
    prixCentimes: 5900,
    lookupKey: "hairtrack_premium_mensuel",
    accroche: "Pour remplir votre agenda et ne plus perdre d'argent sur les absences.",
    fonctionnalites: [
      "Tout ce qu'il y a dans Essentiel",
      "Acompte payé par carte à la réservation",
      "Suivi mensuel : nouveaux clients, part en ligne, absences",
      "Collaborateurs illimités",
    ],
  },
];

export const planPar = (id: string | null | undefined): Plan | undefined =>
  PLANS.find((p) => p.id === id);

export const prixLisible = (centimes: number) =>
  new Intl.NumberFormat("fr-FR", {
    style: "currency",
    currency: "EUR",
    minimumFractionDigits: centimes % 100 === 0 ? 0 : 2,
  }).format(centimes / 100);

export const STATUTS_ABONNEMENT: Record<string, string> = {
  trialing: "Période d'essai",
  active: "Actif",
  past_due: "Paiement en échec",
  unpaid: "Paiement en échec",
  incomplete: "Paiement à finaliser",
  canceled: "Résilié",
};

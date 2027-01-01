// Règles de l'assistant de configuration (sans dépendance à l'écran, donc testables).
import { extraireVilleCodePostal } from "./adresse";
import { CATALOGUE_PRESTATIONS } from "./catalogue-prestations";
import { CATEGORIES, type CategorieSalon } from "./categories";

export const ETAPES = [
  { id: "accueil", chapitre: 0 },
  { id: "logo", chapitre: 0 },
  { id: "metier", chapitre: 0 },
  { id: "adresse", chapitre: 0 },
  { id: "horaires", chapitre: 0 },
  { id: "photos", chapitre: 0 },
  { id: "prestations", chapitre: 1 },
  { id: "equipe", chapitre: 1 },
  { id: "delai", chapitre: 2 },
  { id: "validation", chapitre: 2 },
  { id: "annulation", chapitre: 2 },
  { id: "acompte", chapitre: 2 },
  { id: "notifications", chapitre: 2 },
  { id: "lien", chapitre: 3 },
  { id: "ouverture", chapitre: 3 },
  { id: "visite", chapitre: 4 },
  { id: "fin", chapitre: 4 },
] as const;

export type EtapeId = (typeof ETAPES)[number]["id"];

export const CHAPITRES = [
  "Votre espace",
  "Votre activité",
  "Vos réservations",
  "Votre lien",
  "Prise en main",
] as const;

export const estEtape = (v: unknown): v is EtapeId => ETAPES.some((e) => e.id === v);

/** Couleurs proposées pour repérer les prestations dans l'agenda. */
export const COULEURS = [
  "#C9A227",
  "#2F6FED",
  "#1FA97A",
  "#E4572E",
  "#8E5BD0",
  "#5A5A5A",
  "#D64583",
  "#0E8FA8",
  "#8A5A2B",
  "#6B8E23",
  "#B3261E",
  "#27408B",
];

/** Première couleur encore libre ; au-delà de la palette, la moins utilisée. */
export function couleurSuivante(utilisees: string[]): string {
  const compte = (c: string) => utilisees.filter((u) => u.toUpperCase() === c).length;
  return COULEURS.reduce((a, b) => (compte(b) < compte(a) ? b : a));
}

/** Durées proposées, en minutes (la base n'accepte que des multiples de 5). */
export const DUREES = [
  5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55, 60, 75, 90, 105, 120, 135, 150, 165, 180, 210, 240,
  270, 300, 360, 420, 480,
];

export function dureeFR(min: number): string {
  const h = Math.floor(min / 60);
  const m = min % 60;
  if (!h) return `${m} min`;
  return m ? `${h} h ${String(m).padStart(2, "0")}` : `${h} h`;
}

/** Délais minimum proposés entre la réservation et le rendez-vous, en minutes. */
export const PREAVIS = [
  { min: 0, titre: "Aucun délai" },
  { min: 60, titre: "1 heure avant" },
  { min: 120, titre: "2 heures avant" },
  { min: 240, titre: "4 heures avant" },
  { min: 720, titre: "12 heures avant" },
  { min: 1440, titre: "24 heures avant" },
  { min: 2880, titre: "48 heures avant" },
];

/** Premier quart d'heure réservable si un client ouvre la page à l'instant donné. */
export function premierInstantReservable(maintenant: Date, preavisMin: number): Date {
  const quart = 15 * 60_000;
  return new Date(Math.ceil((maintenant.getTime() + preavisMin * 60_000) / quart) * quart);
}

/** Lit un prix saisi à la française (« 45,50 »). Null si ce n'est pas un prix. */
export function lirePrix(v: string): number | null {
  const propre = v.replace(/[\s€]/g, "").replace(",", ".");
  if (!/^\d{1,5}(\.\d{1,2})?$/.test(propre)) return null;
  return Number(propre);
}

/** Adresse de page : minuscules, sans accent ni espace. */
export const normaliserLien = (v: string) =>
  v
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

export type AdresseSaisie = { rue: string; codePostal: string; ville: string };

/** Sépare une adresse libre en rue, code postal et ville pour la faire confirmer. */
export function decouperAdresse(adresse: string | null | undefined): AdresseSaisie {
  const texte = (adresse ?? "").trim();
  const lieu = extraireVilleCodePostal(texte);
  if (!lieu) return { rue: texte, codePostal: "", ville: "" };
  const rue = texte.slice(0, texte.lastIndexOf(lieu.codePostal)).replace(/[\s,]+$/, "");
  return { rue, codePostal: lieu.codePostal, ville: lieu.ville };
}

export const composerAdresse = (a: AdresseSaisie) =>
  `${a.rue.trim().replace(/,+$/, "")}, ${a.codePostal.trim()} ${a.ville.trim()}`;

export type Horaire = { jour: number; ferme: boolean; ouverture: string; fermeture: string };

/** Semaine complète (lundi = 0), y compris les jours absents de la base. */
export function semaineComplete(
  lignes: { jour: number; ferme: boolean; ouverture: string; fermeture: string }[],
): Horaire[] {
  return Array.from({ length: 7 }, (_, jour) => {
    const h = lignes.find((l) => l.jour === jour);
    return {
      jour,
      ferme: h?.ferme ?? jour === 6,
      ouverture: (h?.ouverture ?? "09:00").slice(0, 5),
      fermeture: (h?.fermeture ?? "19:00").slice(0, 5),
    };
  });
}

/** Message d'erreur si les horaires empêcheraient toute réservation, sinon null. */
export function erreurHoraires(semaine: Horaire[], jours: readonly string[]): string | null {
  const ouverts = semaine.filter((h) => !h.ferme);
  if (!ouverts.length) return "Ouvrez au moins un jour pour recevoir des réservations.";
  for (const h of ouverts) {
    if (!h.ouverture || !h.fermeture) return `${jours[h.jour]} : indiquez les deux heures.`;
    if (h.fermeture <= h.ouverture)
      return `${jours[h.jour]} : l'heure de fin doit être après l'heure de début.`;
  }
  return null;
}

/** Idées de prestations du métier, sans celles déjà saisies. */
export function suggestionsPrestations(categorie: CategorieSalon, dejaSaisies: string[]): string[] {
  const label = CATEGORIES.find((c) => c.value === categorie)?.label;
  const prises = new Set(dejaSaisies.map((n) => n.trim().toLowerCase()));
  return CATALOGUE_PRESTATIONS.filter(
    (p) => p.metier === label && !prises.has(p.nom.toLowerCase()),
  ).map((p) => p.nom);
}

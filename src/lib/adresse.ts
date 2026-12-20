// Aides texte partagées (sans dépendance serveur) : adresse et recherche.

/** Compare sans accents ni casse. */
export const sansAccents = (v: string) =>
  v
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

/**
 * Retrouve le code postal et la ville dans une adresse libre
 * (« 512 rue des Peupliers 74460 Marnaz »). Codes à 5 chiffres (France) ou 4 (Suisse).
 */
export function extraireVilleCodePostal(
  adresse: string | null | undefined,
): { codePostal: string; ville: string } | null {
  const m = /(?:^|[\s,])(\d{5}|\d{4})\s+([^\d,]{2,60})\s*$/.exec((adresse ?? "").trim());
  if (!m?.[1] || !m[2]) return null;
  // Un numéro rural (« 1450 route de Thonon ») n'est pas un code postal suisse.
  // Les codes suisses à quatre chiffres doivent suivre une virgule explicite.
  if (m[1].length === 4 && !/,\s*\d{4}\s/.test((adresse ?? "").trim())) return null;
  return { codePostal: m[1], ville: m[2].trim() };
}

/**
 * Motif de recherche tolérant aux accents pour la base : chaque lettre pouvant
 * porter un accent devient « un caractère quelconque », les caractères réservés aussi.
 * Le résultat est ensuite revérifié précisément avec `correspond`.
 */
export function motifRecherche(terme: string): string {
  const base = sansAccents(terme.trim())
    .replace(/[aeiouycn]/g, "_")
    .replace(/[^a-z0-9_ ]/g, "_");
  return `*${base}*`;
}

/** Vrai si `texte` contient `terme`, sans tenir compte des accents ni de la casse. */
export const correspond = (texte: string | null | undefined, terme: string) =>
  sansAccents(texte ?? "").includes(sansAccents(terme.trim()));

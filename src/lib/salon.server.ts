// Localisation d'un salon à partir de son adresse : ville, code postal et position,
// indispensables pour apparaître dans la recherche par ville et « autour de moi ».
import { extraireVilleCodePostal } from "./adresse";

export type Localisation = {
  ville: string | null;
  code_postal: string | null;
  latitude: number | null;
  longitude: number | null;
};

type Reponse = {
  features?: {
    geometry?: { coordinates?: number[] };
    properties?: { city?: string; postcode?: string; score?: number };
  }[];
};

/** Géocodage officiel français (sans clé). Repli : lecture du code postal dans l'adresse. */
export async function localiserAdresse(adresse: string): Promise<Localisation> {
  const repli = extraireVilleCodePostal(adresse);
  const vide: Localisation = {
    ville: repli?.ville ?? null,
    code_postal: repli?.codePostal ?? null,
    latitude: null,
    longitude: null,
  };
  if (adresse.trim().length < 5) return vide;
  const chercher = async (q: string, commune: boolean) => {
    const r = await fetch(
      `https://data.geopf.fr/geocodage/search?limit=1${commune ? "&type=municipality" : ""}&q=${encodeURIComponent(q.slice(0, 200))}`,
      { signal: AbortSignal.timeout(6000) },
    );
    if (!r.ok) return null;
    const f = ((await r.json()) as Reponse).features?.[0];
    const [lng, lat] = f?.geometry?.coordinates ?? [];
    if (!f?.properties || (f.properties.score ?? 0) < 0.5) return null;
    if (typeof lat !== "number" || typeof lng !== "number") return null;
    // Si l'adresse indique un code postal, le résultat doit le respecter.
    if (repli && f.properties.postcode && repli.codePostal !== f.properties.postcode) return null;
    return { ville: f.properties.city, code_postal: f.properties.postcode, lat, lng };
  };
  try {
    // Adresse précise d'abord ; à défaut, le centre de la commune indiquée.
    const exact = await chercher(adresse, false);
    const trouve =
      exact ?? (repli ? await chercher(`${repli.codePostal} ${repli.ville}`, true) : null);
    if (!trouve) return vide;
    return {
      ville: (exact ? trouve.ville : vide.ville) ?? trouve.ville ?? null,
      code_postal: trouve.code_postal ?? vide.code_postal,
      latitude: trouve.lat,
      longitude: trouve.lng,
    };
  } catch {
    return vide;
  }
}

// Logo du salon : rangé à côté des photos, sous un nom « logo-<date>.png ».
// Le plus récent fait foi, ce qui évite toute colonne dédiée et tout problème de cache.
import { supabase } from "@/integrations/supabase/client";

const BUCKET = "photos-salons";
const PREFIXE = "/api/public/photos-salons/";
const NOM_LOGO = /^logo-\d{1,16}\.png$/;

/** Dernier logo d'un dossier, d'après la liste des fichiers du stockage. */
export function urlLogo(salonId: string, fichiers: { name: string }[] | null): string | null {
  const dernier = (fichiers ?? [])
    .map((f) => f.name)
    .filter((n) => NOM_LOGO.test(n))
    .sort()
    .at(-1);
  return dernier ? `${PREFIXE}${salonId}/${dernier}` : null;
}

async function lister(salonId: string) {
  const { data, error } = await supabase.storage
    .from(BUCKET)
    .list(salonId, { search: "logo-", limit: 100 });
  if (error) throw error;
  return data ?? [];
}

export const logoQuery = (salonId: string | undefined) => ({
  queryKey: ["logo-salon", salonId],
  enabled: !!salonId,
  staleTime: 60_000,
  queryFn: async () => urlLogo(salonId!, await lister(salonId!)),
});

/** PNG de 600 px maximum : léger, et la transparence du logo est conservée. */
async function preparer(fichier: File): Promise<Blob> {
  const url = URL.createObjectURL(fichier);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    // Un SVG sans dimensions annonce 0 px : on lui donne une taille par défaut.
    const l = img.naturalWidth || 600;
    const h = img.naturalHeight || 600;
    const ratio = Math.min(1, 600 / Math.max(l, h));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(l * ratio));
    canvas.height = Math.max(1, Math.round(h * ratio));
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Image illisible");
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, "image/png"));
    if (!blob) throw new Error("Image illisible");
    return blob;
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function supprimerLogo(salonId: string, sauf?: string) {
  const anciens = (await lister(salonId))
    .map((f) => f.name)
    .filter((n) => NOM_LOGO.test(n) && n !== sauf)
    .map((n) => `${salonId}/${n}`);
  if (!anciens.length) return;
  const { error } = await supabase.storage.from(BUCKET).remove(anciens);
  if (error) throw error;
}

export async function envoyerLogo(salonId: string, fichier: File) {
  const blob = await preparer(fichier);
  const nom = `logo-${Date.now()}.png`;
  const { error } = await supabase.storage
    .from(BUCKET)
    .upload(`${salonId}/${nom}`, blob, { contentType: "image/png" });
  if (error) throw error;
  // Le nouveau logo est déjà en place : un ancien fichier resté là serait sans effet.
  await supprimerLogo(salonId, nom).catch(() => undefined);
}

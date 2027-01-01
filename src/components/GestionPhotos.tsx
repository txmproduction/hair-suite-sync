import { useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { ArrowLeft, ArrowRight, ImagePlus, Loader2, Star, Trash2 } from "lucide-react";

const BUCKET = "photos-salons";
const PREFIXE = "/api/public/photos-salons/";
const MAX_PHOTOS = 12;

type Photo = { id: string; url: string; ordre: number; attribution: string | null };

/** Réduit la photo du téléphone (souvent 4 à 12 Mo) en JPEG de 1600 px maximum. */
async function compresser(fichier: File): Promise<Blob> {
  const url = URL.createObjectURL(fichier);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const ratio = Math.min(1, 1600 / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(img.naturalWidth * ratio);
    canvas.height = Math.round(img.naturalHeight * ratio);
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Image illisible");
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, "image/jpeg", 0.85));
    if (!blob) throw new Error("Image illisible");
    return blob;
  } finally {
    URL.revokeObjectURL(url);
  }
}

/**
 * Photos du salon : ajout depuis la galerie ou l'appareil photo, suppression,
 * ordre. Règle simple : la première photo est la photo de couverture.
 */
export function GestionPhotos({ salonId }: { salonId: string }) {
  const queryClient = useQueryClient();
  const champ = useRef<HTMLInputElement>(null);
  const [occupe, setOccupe] = useState(false);

  const { data: photos = [] } = useQuery({
    queryKey: ["photos-salon", salonId],
    queryFn: async (): Promise<Photo[]> => {
      const { data, error } = await supabase
        .from("photos_salon")
        .select("id, url, ordre, attribution")
        .eq("salon_id", salonId)
        .order("ordre")
        .order("created_at");
      if (error) throw error;
      const liste = data ?? [];
      // Couverture lue en base au même moment que la liste, jamais depuis l'écran.
      const { data: salon } = await supabase
        .from("salons")
        .select("photo_couverture_url")
        .eq("id", salonId)
        .maybeSingle();
      const couverture = salon?.photo_couverture_url ?? null;
      // Une couverture existante hors liste est reprise comme première photo.
      if (couverture && !liste.some((p) => p.url === couverture)) {
        const ordre = Math.min(0, ...liste.map((p) => p.ordre)) - 1;
        const { data: cree } = await supabase
          .from("photos_salon")
          .insert({ salon_id: salonId, url: couverture, ordre })
          .select("id, url, ordre, attribution")
          .single();
        if (cree) return [cree, ...liste];
      }
      return liste;
    },
  });

  /** Enregistre l'ordre affiché et aligne la couverture sur la première photo. */
  async function appliquer(liste: Photo[]) {
    for (const [i, p] of liste.entries()) {
      if (p.ordre !== i) {
        const { error } = await supabase.from("photos_salon").update({ ordre: i }).eq("id", p.id);
        if (error) throw error;
      }
    }
    const { error } = await supabase
      .from("salons")
      .update({ photo_couverture_url: liste[0]?.url ?? null })
      .eq("id", salonId);
    if (error) throw error;
  }

  async function executer(action: () => Promise<void>, succes?: string) {
    setOccupe(true);
    try {
      await action();
      if (succes) toast.success(succes);
    } catch {
      toast.error("L'opération n'a pas abouti. Réessayez.");
    } finally {
      await queryClient.invalidateQueries({ queryKey: ["photos-salon", salonId] });
      await queryClient.invalidateQueries({ queryKey: ["contexte"] });
      setOccupe(false);
    }
  }

  const ajouter = (fichiers: FileList) =>
    executer(async () => {
      const places = MAX_PHOTOS - photos.length;
      const choisis = [...fichiers].slice(0, Math.max(places, 0));
      if (!choisis.length) {
        toast.error(`Vous avez déjà ${MAX_PHOTOS} photos. Supprimez-en une pour en ajouter.`);
        return;
      }
      const ajoutees: Photo[] = [];
      for (const [i, f] of choisis.entries()) {
        const blob = await compresser(f);
        const chemin = `${salonId}/${Date.now() + i}.jpg`;
        const { error } = await supabase.storage
          .from(BUCKET)
          .upload(chemin, blob, { contentType: "image/jpeg" });
        if (error) throw error;
        const { data, error: e2 } = await supabase
          .from("photos_salon")
          .insert({ salon_id: salonId, url: `${PREFIXE}${chemin}`, ordre: photos.length + i })
          .select("id, url, ordre, attribution")
          .single();
        if (e2) throw e2;
        ajoutees.push(data);
      }
      await appliquer([...photos, ...ajoutees]);
      toast.success(ajoutees.length > 1 ? `${ajoutees.length} photos ajoutées` : "Photo ajoutée");
    });

  const supprimer = (photo: Photo) =>
    executer(async () => {
      const { error } = await supabase.from("photos_salon").delete().eq("id", photo.id);
      if (error) throw error;
      if (photo.url.startsWith(PREFIXE))
        await supabase.storage.from(BUCKET).remove([photo.url.slice(PREFIXE.length)]);
      await appliquer(photos.filter((p) => p.id !== photo.id));
    }, "Photo supprimée");

  const deplacer = (index: number, vers: number) =>
    executer(async () => {
      const liste = [...photos];
      const [p] = liste.splice(index, 1);
      if (!p) return;
      liste.splice(vers, 0, p);
      await appliquer(liste);
    }, vers === 0 ? "Photo de couverture modifiée" : undefined);

  return (
    <div className="card-soft space-y-4 p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-semibold">Photos</h2>
          <p className="text-sm text-muted-foreground">
            La première photo est la photo de couverture de votre page. {photos.length}/{MAX_PHOTOS}
          </p>
        </div>
        <Button type="button" onClick={() => champ.current?.click()} disabled={occupe}>
          {occupe ? (
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
          ) : (
            <ImagePlus className="mr-2 h-4 w-4" />
          )}
          Ajouter des photos
        </Button>
        <input
          ref={champ}
          type="file"
          accept="image/*"
          multiple
          className="hidden"
          aria-label="Choisir des photos"
          onChange={(e) => {
            if (e.target.files?.length) void ajouter(e.target.files);
            e.target.value = "";
          }}
        />
      </div>

      {photos.length === 0 ? (
        <p className="rounded-lg bg-secondary p-4 text-sm text-muted-foreground">
          Aucune photo pour l'instant. Ajoutez-en depuis votre galerie ou prenez-en une avec
          l'appareil photo.
        </p>
      ) : (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {photos.map((p, i) => (
            <li key={p.id} className="overflow-hidden rounded-xl border border-border bg-card">
              <div className="relative aspect-4/3 bg-secondary">
                <img
                  src={p.url}
                  alt={`Photo ${i + 1} du salon`}
                  loading="lazy"
                  className="h-full w-full object-cover"
                />
                {i === 0 && (
                  <span className="absolute left-2 top-2 inline-flex items-center gap-1 rounded-full bg-gold px-2 py-0.5 text-xs font-medium text-white">
                    <Star className="h-3 w-3 fill-current" /> Couverture
                  </span>
                )}
              </div>
              {p.attribution && (
                <p className="truncate px-2 pt-1 text-[11px] text-muted-foreground">
                  Photo Google · {p.attribution}
                </p>
              )}
              <div className="flex items-center justify-between gap-1 p-1">
                <div className="flex">
                  <Button type="button"
                    variant="ghost"
                    size="icon"
                    disabled={occupe || i === 0}
                    aria-label={`Avancer la photo ${i + 1}`}
                    onClick={() => deplacer(i, i - 1)}
                  >
                    <ArrowLeft className="h-4 w-4" />
                  </Button>
                  <Button type="button"
                    variant="ghost"
                    size="icon"
                    disabled={occupe || i === photos.length - 1}
                    aria-label={`Reculer la photo ${i + 1}`}
                    onClick={() => deplacer(i, i + 1)}
                  >
                    <ArrowRight className="h-4 w-4" />
                  </Button>
                </div>
                <div className="flex">
                  <Button type="button"
                    variant="ghost"
                    size="icon"
                    disabled={occupe || i === 0}
                    aria-label={`Mettre la photo ${i + 1} en couverture`}
                    onClick={() => deplacer(i, 0)}
                  >
                    <Star className="h-4 w-4" />
                  </Button>
                  <Button type="button"
                    variant="ghost"
                    size="icon"
                    disabled={occupe}
                    aria-label={`Supprimer la photo ${i + 1}`}
                    onClick={() => {
                      if (window.confirm("Supprimer cette photo ?")) void supprimer(p);
                    }}
                  >
                    <Trash2 className="h-4 w-4 text-destructive" />
                  </Button>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

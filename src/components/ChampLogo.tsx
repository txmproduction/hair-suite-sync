import { useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ImagePlus, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { envoyerLogo, logoQuery, supprimerLogo } from "@/lib/logo";

/** Dépôt du logo du salon : aperçu, remplacement, suppression. */
export function ChampLogo({ salonId }: { salonId: string }) {
  const queryClient = useQueryClient();
  const champ = useRef<HTMLInputElement>(null);
  const [occupe, setOccupe] = useState(false);
  const { data: logo } = useQuery(logoQuery(salonId));

  async function executer(action: () => Promise<void>, succes: string) {
    setOccupe(true);
    try {
      await action();
      await queryClient.invalidateQueries({ queryKey: ["logo-salon", salonId] });
      toast.success(succes);
    } catch {
      toast.error("Le logo n'a pas pu être enregistré. Essayez avec une image JPG ou PNG.");
    } finally {
      setOccupe(false);
    }
  }

  return (
    <div className="flex flex-col items-center gap-4 sm:flex-row">
      <button
        type="button"
        onClick={() => champ.current?.click()}
        disabled={occupe}
        aria-label={logo ? "Changer le logo" : "Choisir un logo"}
        className="flex h-40 w-40 shrink-0 items-center justify-center overflow-hidden rounded-2xl border-2 border-dashed border-border bg-card p-3 transition-colors hover:border-gold"
      >
        {occupe ? (
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        ) : logo ? (
          <img src={logo} alt="Votre logo" className="max-h-full max-w-full object-contain" />
        ) : (
          <span className="flex flex-col items-center gap-2 text-sm text-muted-foreground">
            <ImagePlus className="h-6 w-6" />
            Votre logo
          </span>
        )}
      </button>
      <div className="flex flex-col items-center gap-2 sm:items-start">
        <Button type="button" onClick={() => champ.current?.click()} disabled={occupe}>
          {logo ? "Changer le logo" : "Choisir une image"}
        </Button>
        {logo && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={occupe}
            onClick={() => executer(() => supprimerLogo(salonId), "Logo retiré")}
          >
            Retirer
          </Button>
        )}
        <p className="text-xs text-muted-foreground">JPG ou PNG, depuis votre galerie.</p>
      </div>
      <input
        ref={champ}
        type="file"
        accept="image/*"
        className="hidden"
        aria-label="Fichier du logo"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (f) void executer(() => envoyerLogo(salonId, f), "Logo enregistré");
        }}
      />
    </div>
  );
}

import { useState, type ReactNode } from "react";
import { ArrowLeft, ArrowRight, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";

export type PropsEtape = {
  salonId: string;
  suivant: () => void;
  precedent: () => void;
};

/**
 * Un écran = une question. Le bouton principal enregistre puis avance :
 * `onSuivant` renvoie false (ou lève une erreur) pour rester sur place.
 */
export function Ecran({
  surtitre,
  question,
  aide,
  children,
  onSuivant,
  suivant,
  precedent,
  libelle = "Continuer",
  passer,
  bloque = false,
  sansBouton = false,
}: {
  surtitre?: string | undefined;
  question: string;
  aide?: ReactNode;
  children?: ReactNode;
  onSuivant?: (() => Promise<boolean | void>) | undefined;
  suivant: () => void;
  precedent?: (() => void) | undefined;
  libelle?: string;
  passer?: string | undefined;
  bloque?: boolean;
  sansBouton?: boolean;
}) {
  const [enCours, setEnCours] = useState(false);

  async function avancer() {
    setEnCours(true);
    try {
      if ((await onSuivant?.()) === false) return;
      suivant();
    } catch (e) {
      const message = (e as { message?: string } | null)?.message;
      toast.error(message || "L'enregistrement n'a pas abouti. Vérifiez votre connexion.");
    } finally {
      setEnCours(false);
    }
  }

  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        if (!enCours && !bloque && !sansBouton) void avancer();
      }}
      className="animate-in fade-in slide-in-from-bottom-2 duration-300 motion-reduce:animate-none"
    >
      {surtitre && <p className="mb-2 text-base text-muted-foreground">{surtitre}</p>}
      <h1 className="text-balance text-2xl font-semibold sm:text-3xl">{question}</h1>
      {aide && <div className="mt-2 text-muted-foreground">{aide}</div>}
      <div className="mt-6">{children}</div>

      <div className="fixed inset-x-0 bottom-0 z-20 border-t border-border bg-card/95 backdrop-blur">
        <div className="mx-auto flex max-w-5xl items-center gap-2 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          {precedent && (
            <Button
              type="button"
              variant="ghost"
              size="lg"
              className="px-3"
              aria-label="Étape précédente"
              onClick={precedent}
              disabled={enCours}
            >
              <ArrowLeft className="h-4 w-4 sm:mr-2" />
              <span className="hidden sm:inline">Retour</span>
            </Button>
          )}
          <div className="ml-auto flex items-center gap-2">
            {passer && (
              <Button
                type="button"
                variant="ghost"
                size="lg"
                className="px-3"
                onClick={suivant}
                disabled={enCours}
              >
                {passer}
              </Button>
            )}
            {!sansBouton && (
              <Button type="submit" size="lg" className="px-5 sm:px-8" disabled={enCours || bloque}>
                {libelle}
                {enCours ? (
                  <Loader2 className="ml-2 h-4 w-4 animate-spin" />
                ) : (
                  <ArrowRight className="ml-2 h-4 w-4" />
                )}
              </Button>
            )}
          </div>
        </div>
      </div>
    </form>
  );
}

/** Grand choix tactile (un seul sélectionné). */
export function Choix({
  actif,
  onClick,
  titre,
  detail,
}: {
  actif: boolean;
  onClick: () => void;
  titre: string;
  detail?: string;
}) {
  return (
    <button
      type="button"
      aria-pressed={actif}
      onClick={onClick}
      className={`min-h-14 w-full rounded-xl border bg-card px-4 py-3 text-left transition-colors ${
        actif ? "border-gold bg-gold-soft ring-1 ring-gold" : "border-border hover:border-gold"
      }`}
    >
      <span className="block font-medium">{titre}</span>
      {detail && <span className="block text-sm text-muted-foreground">{detail}</span>}
    </button>
  );
}

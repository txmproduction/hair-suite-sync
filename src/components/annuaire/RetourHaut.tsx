import { useEffect, useState } from "react";
import { ArrowUp } from "lucide-react";
import { Button } from "@/components/ui/button";
import { defilerVers } from "@/lib/defilement";

/** Bouton flottant, visible dès que l'on a quitté le premier écran de la page. */
export function RetourHaut() {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const maj = () => setVisible(window.scrollY > window.innerHeight * 0.8);
    maj();
    window.addEventListener("scroll", maj, { passive: true });
    return () => window.removeEventListener("scroll", maj);
  }, []);
  if (!visible) return null;
  return (
    <Button
      type="button"
      variant="outline"
      onClick={() => defilerVers(() => 0, 1000)}
      className="fixed bottom-[calc(1rem+env(safe-area-inset-bottom))] left-1/2 z-40 -translate-x-1/2 h-11 rounded-full bg-card px-5 shadow-card"
    >
      <ArrowUp className="mr-2 h-4 w-4" /> Retour en haut
    </Button>
  );
}

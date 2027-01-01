import { useEffect, useState } from "react";
import { Bell, BellOff, Check } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  activerNotifications,
  desactiverNotifications,
  notificationsActives,
  pushSupporte,
} from "@/lib/push-client";

/** Notifications de la pro : un message sur cet appareil à chaque réservation en ligne. */
export function NotificationsReservations() {
  const [actives, setActives] = useState(false);
  const [supporte, setSupporte] = useState(true);
  const [enCours, setEnCours] = useState(false);

  useEffect(() => {
    setSupporte(pushSupporte());
    notificationsActives()
      .then(setActives)
      .catch(() => undefined);
  }, []);

  async function basculer() {
    setEnCours(true);
    try {
      if (actives) {
        await desactiverNotifications();
        setActives(false);
        toast.success("Notifications désactivées sur cet appareil.");
        return;
      }
      const resultat = await activerNotifications();
      if (resultat === "ok") {
        setActives(true);
        toast.success("Notifications activées sur cet appareil.");
      } else if (resultat === "refuse") {
        toast.error("Autorisation refusée. Autorisez les notifications dans les réglages.");
      } else {
        toast.error("Les notifications n'ont pas pu être activées sur cet appareil.");
      }
    } finally {
      setEnCours(false);
    }
  }

  if (!supporte)
    return (
      <div className="space-y-2 text-sm">
        <p className="font-medium">Sur iPhone, installez d'abord HairTrack :</p>
        <ol className="list-decimal space-y-1 pl-5 text-muted-foreground">
          <li>Ouvrez hairtrack.fr dans Safari.</li>
          <li>Touchez le bouton Partager, puis « Sur l'écran d'accueil ».</li>
          <li>Ouvrez HairTrack depuis son icône et revenez à cette page.</li>
        </ol>
      </div>
    );

  return (
    <div className="space-y-3">
      {actives && (
        <p className="flex items-center gap-2 text-sm font-medium">
          <Check className="h-4 w-4 text-gold" /> Actives sur cet appareil
        </p>
      )}
      <Button
        type="button"
        variant={actives ? "outline" : "default"}
        disabled={enCours}
        onClick={basculer}
      >
        {actives ? <BellOff className="mr-2 h-4 w-4" /> : <Bell className="mr-2 h-4 w-4" />}
        {actives ? "Désactiver" : "Activer les notifications"}
      </Button>
    </div>
  );
}

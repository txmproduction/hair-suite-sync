import { useQuery } from "@tanstack/react-query";
import { MapPin, Phone } from "lucide-react";
import { labelCategorie } from "@/lib/categories";
import { dureeFR } from "@/lib/configuration";
import { euro, type Prestation, type Salon } from "@/lib/hairtrack";
import { logoQuery } from "@/lib/logo";

/** Ce que verront les clients, mis à jour à chaque étape enregistrée. */
export function ApercuClient({ salon, prestations }: { salon: Salon; prestations: Prestation[] }) {
  const { data: logo } = useQuery(logoQuery(salon.id));
  return (
    <aside aria-label="Aperçu de votre page" className="sticky top-28">
      <p className="mb-3 text-sm text-muted-foreground">Ce que voient vos clients</p>
      <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-card">
        {salon.photo_couverture_url && (
          <img src={salon.photo_couverture_url} alt="" className="h-28 w-full object-cover" />
        )}
        <div className="space-y-3 p-4">
          <div className="flex items-center gap-3">
            {logo && <img src={logo} alt="" className="h-12 w-12 shrink-0 object-contain" />}
            <div className="min-w-0">
              <p className="truncate font-semibold">{salon.nom}</p>
              <p className="text-xs text-muted-foreground">{labelCategorie(salon.categorie)}</p>
            </div>
          </div>
          <div className="space-y-1 text-xs text-muted-foreground">
            {salon.adresse && (
              <p className="flex gap-2">
                <MapPin className="h-3.5 w-3.5 shrink-0" /> {salon.adresse}
              </p>
            )}
            {salon.telephone && (
              <p className="flex gap-2">
                <Phone className="h-3.5 w-3.5 shrink-0" /> {salon.telephone}
              </p>
            )}
          </div>
          <ul className="divide-y divide-border border-t border-border">
            {prestations.slice(0, 5).map((p) => (
              <li key={p.id} className="flex items-center gap-2 py-2 text-xs">
                <span
                  className="h-7 w-1 shrink-0 rounded-full"
                  style={{ backgroundColor: p.couleur }}
                />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{p.nom}</span>
                  <span className="text-muted-foreground">{dureeFR(p.duree_min)}</span>
                </span>
                <span className="font-semibold">{euro(Number(p.prix))}</span>
              </li>
            ))}
          </ul>
          {prestations.length > 5 && (
            <p className="text-xs text-muted-foreground">et {prestations.length - 5} de plus</p>
          )}
        </div>
      </div>
    </aside>
  );
}

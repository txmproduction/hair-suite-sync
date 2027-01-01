import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Minus, Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useDialogAbonnement } from "@/components/DialogAbonnement";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { CategorieSalon } from "@/lib/categories";
import {
  COULEURS,
  couleurSuivante,
  dureeFR,
  DUREES,
  lirePrix,
  suggestionsPrestations,
} from "@/lib/configuration";
import { euro, type Employe, type Prestation } from "@/lib/hairtrack";
import { Choix, Ecran, type PropsEtape } from "./Ecran";

const FELICITATION = "Super, votre espace prend forme.";

type Saisie = { id?: string; nom: string; duree: number; prix: string; couleur: string };

/**
 * Trois temps : combien de prestations, puis une fiche par prestation
 * (chacune enregistrée aussitôt validée), puis la liste à relire.
 */
export function EtapePrestations({
  salonId,
  suivant,
  precedent,
  categorie,
  prestations,
}: PropsEtape & { categorie: CategorieSalon; prestations: Prestation[] }) {
  const queryClient = useQueryClient();
  const [nombre, setNombre] = useState(3);
  const [vue, setVue] = useState<"nombre" | "liste">(prestations.length ? "liste" : "nombre");
  const [serie, setSerie] = useState<{ rang: number; total: number } | null>(null);
  const [saisie, setSaisie] = useState<Saisie | null>(null);
  const [aSupprimer, setASupprimer] = useState<Prestation | null>(null);

  const vierge = (couleursPrises: string[]): Saisie => ({
    nom: "",
    duree: 60,
    prix: "",
    couleur: couleurSuivante(couleursPrises),
  });
  const couleurs = prestations.map((p) => p.couleur);

  async function enregistrer(s: Saisie) {
    const nom = s.nom.trim();
    if (nom.length < 2) throw new Error("Donnez un nom à cette prestation.");
    const prix = lirePrix(s.prix);
    if (prix === null) throw new Error("Indiquez le prix en euros, par exemple 55 ou 45,50.");
    const valeurs = { nom, prix, duree_min: s.duree, couleur: s.couleur };
    const ordre = Math.max(-1, ...prestations.map((p) => p.ordre)) + 1;
    const { error } = s.id
      ? await supabase.from("prestations").update(valeurs).eq("id", s.id)
      : await supabase.from("prestations").insert({ ...valeurs, salon_id: salonId, ordre });
    if (error) throw error;
    await queryClient.invalidateQueries({ queryKey: ["prestations"] });
    if (!s.id && serie && serie.rang < serie.total) {
      setSerie({ ...serie, rang: serie.rang + 1 });
      setSaisie(vierge([...couleurs, s.couleur]));
    } else {
      setSerie(null);
      setSaisie(null);
      setVue("liste");
    }
  }

  async function supprimer(p: Prestation) {
    const { error } = await supabase.from("prestations").delete().eq("id", p.id);
    setASupprimer(null);
    if (error) {
      toast.error(error.message);
      return;
    }
    await queryClient.invalidateQueries({ queryKey: ["prestations"] });
    toast.success("Prestation supprimée");
  }

  if (saisie) {
    const rang = saisie.id ? null : serie;
    const idees = saisie.id
      ? []
      : suggestionsPrestations(
          categorie,
          prestations.map((p) => p.nom),
        ).slice(0, 8);
    const durees = [...new Set([...DUREES, saisie.duree])].sort((a, b) => a - b);
    return (
      <Ecran
        key={saisie.id ?? `n${rang?.rang ?? 0}-${prestations.length}`}
        surtitre={rang ? `Prestation ${rang.rang} sur ${rang.total}` : undefined}
        question={saisie.id ? "Modifier la prestation" : "Décrivez cette prestation"}
        suivant={() => undefined}
        precedent={() => {
          setSaisie(null);
          setSerie(null);
          setVue(prestations.length ? "liste" : "nombre");
        }}
        libelle="Enregistrer"
        onSuivant={() => enregistrer(saisie)}
      >
        <div className="space-y-5">
          <div className="space-y-2">
            <Label htmlFor="p-nom">Nom de la prestation</Label>
            <Input
              id="p-nom"
              className="h-12"
              autoComplete="off"
              maxLength={120}
              value={saisie.nom}
              onChange={(e) => setSaisie({ ...saisie, nom: e.target.value })}
            />
            {!saisie.nom && idees.length > 0 && (
              <div className="flex flex-wrap gap-2 pt-1">
                {idees.map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setSaisie({ ...saisie, nom: n })}
                    className="min-h-9 rounded-full border border-border bg-card px-3 text-sm hover:border-gold"
                  >
                    {n}
                  </button>
                ))}
              </div>
            )}
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label htmlFor="p-duree">Durée</Label>
              <select
                id="p-duree"
                value={saisie.duree}
                onChange={(e) => setSaisie({ ...saisie, duree: Number(e.target.value) })}
                className="h-12 w-full rounded-md border border-input bg-transparent px-3 text-base"
              >
                {durees.map((d) => (
                  <option key={d} value={d}>
                    {dureeFR(d)}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="p-prix">Prix (€)</Label>
              <Input
                id="p-prix"
                className="h-12"
                inputMode="decimal"
                autoComplete="off"
                placeholder="55"
                value={saisie.prix}
                onChange={(e) => setSaisie({ ...saisie, prix: e.target.value })}
              />
            </div>
          </div>
          <p className="text-sm text-muted-foreground">
            Comptez dans la durée le temps de préparation entre deux clients : le créneau suivant
            s'ouvre juste après.
          </p>
          <fieldset>
            <legend className="text-sm font-medium">Couleur dans l'agenda</legend>
            <div className="mt-3 flex flex-wrap gap-3">
              {[...new Set([...COULEURS, saisie.couleur])].map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setSaisie({ ...saisie, couleur: c })}
                  aria-label={`Couleur ${c}`}
                  aria-pressed={saisie.couleur === c}
                  style={{ backgroundColor: c }}
                  className={`h-10 w-10 rounded-full ring-offset-2 ring-offset-background ${
                    saisie.couleur === c ? "ring-2 ring-foreground" : ""
                  }`}
                />
              ))}
            </div>
          </fieldset>
        </div>
      </Ecran>
    );
  }

  if (vue === "nombre")
    return (
      <Ecran
        key="nombre"
        surtitre={`${FELICITATION} Parlons de votre activité.`}
        question="Combien de prestations différentes proposez-vous ?"
        aide="Une estimation suffit, vous pourrez en ajouter ou en retirer."
        suivant={() => undefined}
        precedent={precedent}
        onSuivant={async () => {
          setSerie({ rang: 1, total: nombre });
          setSaisie(vierge(couleurs));
        }}
      >
        <div className="flex items-center justify-center gap-6 py-6">
          <Button
            type="button"
            variant="outline"
            className="h-14 w-14 rounded-full"
            aria-label="Une de moins"
            disabled={nombre <= 1}
            onClick={() => setNombre((n) => Math.max(1, n - 1))}
          >
            <Minus className="h-5 w-5" />
          </Button>
          <span aria-live="polite" className="w-20 text-center text-6xl font-semibold tabular-nums">
            {nombre}
          </span>
          <Button
            type="button"
            variant="outline"
            className="h-14 w-14 rounded-full"
            aria-label="Une de plus"
            disabled={nombre >= 40}
            onClick={() => setNombre((n) => Math.min(40, n + 1))}
          >
            <Plus className="h-5 w-5" />
          </Button>
        </div>
      </Ecran>
    );

  return (
    <Ecran
      key="liste"
      surtitre={FELICITATION}
      question={prestations.length ? "Voici vos prestations" : "Ajoutez votre première prestation"}
      aide="Relisez les durées et les prix : ce sont ceux que verront vos clients."
      suivant={suivant}
      precedent={precedent}
      bloque={!prestations.length}
      libelle="Tout est juste"
    >
      <ul className="divide-y divide-border rounded-xl border border-border bg-card empty:hidden">
        {prestations.map((p) => (
          <li key={p.id} className="flex items-center gap-3 px-4 py-3">
            <span
              className="h-10 w-2 shrink-0 rounded-full"
              style={{ backgroundColor: p.couleur }}
            />
            <div className="min-w-0 flex-1">
              <p className="break-words font-medium">{p.nom}</p>
              <p className="text-sm text-muted-foreground">
                {dureeFR(p.duree_min)}, {euro(Number(p.prix))}
              </p>
            </div>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label={`Modifier ${p.nom}`}
              onClick={() =>
                setSaisie({
                  id: p.id,
                  nom: p.nom,
                  duree: p.duree_min,
                  prix: String(Number(p.prix)).replace(".", ","),
                  couleur: p.couleur,
                })
              }
            >
              <Pencil className="h-4 w-4" />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label={`Supprimer ${p.nom}`}
              onClick={() => setASupprimer(p)}
            >
              <Trash2 className="h-4 w-4" />
            </Button>
          </li>
        ))}
      </ul>
      <Button
        type="button"
        variant="outline"
        size="lg"
        className="mt-3 w-full"
        onClick={() => setSaisie(vierge(couleurs))}
      >
        <Plus className="mr-2 h-4 w-4" /> Ajouter une prestation
      </Button>

      <AlertDialog open={!!aSupprimer} onOpenChange={(o) => !o && setASupprimer(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Supprimer « {aSupprimer?.nom} » ?</AlertDialogTitle>
            <AlertDialogDescription>
              Elle disparaît de votre page de réservation. Les rendez-vous déjà pris restent dans
              l'agenda, sans nom de prestation.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Garder</AlertDialogCancel>
            <AlertDialogAction onClick={() => aSupprimer && void supprimer(aSupprimer)}>
              Supprimer
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Ecran>
  );
}

export function EtapeEquipe({
  salonId,
  suivant,
  precedent,
  moi,
  employes,
}: PropsEtape & { moi: Employe; employes: Employe[] }) {
  const queryClient = useQueryClient();
  const abonnement = useDialogAbonnement();
  const autres = employes.filter((e) => e.id !== moi.id);
  const [equipe, setEquipe] = useState(autres.length > 0);
  const [monNom, setMonNom] = useState(moi.nom);
  const [nom, setNom] = useState("");
  const [email, setEmail] = useState("");
  const [ajout, setAjout] = useState(false);

  async function ajouter(): Promise<boolean> {
    if (nom.trim().length < 2) {
      toast.error("Indiquez le prénom de cette personne.");
      return false;
    }
    if (email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      toast.error("Cet e-mail n'est pas valide.");
      return false;
    }
    setAjout(true);
    const { error } = await supabase.from("employes").insert({
      salon_id: salonId,
      nom: nom.trim(),
      email: email.trim().toLowerCase() || null,
      couleur: couleurSuivante(employes.map((e) => e.couleur)),
      ordre: employes.length,
    });
    setAjout(false);
    if (error) {
      if (!abonnement.depuisErreur(error.message)) toast.error(error.message);
      return false;
    }
    setNom("");
    setEmail("");
    await queryClient.invalidateQueries({ queryKey: ["employes"] });
    return true;
  }

  return (
    <Ecran
      question="Travaillez-vous en solo ou en équipe ?"
      aide="En équipe, chacun a sa colonne dans l'agenda et vos clients choisissent avec qui ils réservent."
      suivant={suivant}
      precedent={precedent}
      onSuivant={async () => {
        if (monNom.trim().length < 2) throw new Error("Indiquez votre nom.");
        if (equipe && (nom.trim() || email.trim()) && !(await ajouter())) return false;
        if (monNom.trim() !== moi.nom) {
          const { error } = await supabase
            .from("employes")
            .update({ nom: monNom.trim() })
            .eq("id", moi.id);
          if (error) throw error;
        }
        await queryClient.invalidateQueries({ queryKey: ["employes"] });
        await queryClient.invalidateQueries({ queryKey: ["contexte"] });
        return true;
      }}
    >
      {abonnement.dialog}
      <div className="grid grid-cols-2 gap-2">
        <Choix
          titre="En solo"
          actif={!equipe}
          onClick={() => {
            if (autres.length)
              toast.message("Des collaborateurs existent déjà. Gérez-les dans Admin, Employés.");
            else setEquipe(false);
          }}
        />
        <Choix titre="En équipe" actif={equipe} onClick={() => setEquipe(true)} />
      </div>
      <div className="mt-6 space-y-2">
        <Label htmlFor="e-moi">Votre nom, tel que vos clients le voient</Label>
        <Input
          id="e-moi"
          className="h-12"
          value={monNom}
          onChange={(e) => setMonNom(e.target.value)}
        />
      </div>
      {equipe && (
        <div className="mt-6 space-y-3 rounded-xl border border-border bg-card p-4">
          {autres.map((e) => (
            <p key={e.id} className="flex items-center gap-3">
              <span className="h-3 w-3 rounded-full" style={{ backgroundColor: e.couleur }} />
              <span className="font-medium">{e.nom}</span>
              <span className="truncate text-sm text-muted-foreground">{e.email}</span>
            </p>
          ))}
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="e-nom">Prénom</Label>
              <Input
                id="e-nom"
                className="h-12"
                value={nom}
                onChange={(e) => setNom(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="e-mail">E-mail (facultatif)</Label>
              <Input
                id="e-mail"
                type="email"
                className="h-12"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>
          </div>
          <p className="text-sm text-muted-foreground">
            Avec cet e-mail, la personne crée son compte sur HairTrack et retrouve son agenda.
          </p>
          <Button type="button" variant="outline" disabled={ajout} onClick={() => void ajouter()}>
            <Plus className="mr-2 h-4 w-4" /> Ajouter
          </Button>
        </div>
      )}
    </Ecran>
  );
}

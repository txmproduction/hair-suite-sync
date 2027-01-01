import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { AppShell, useContexte } from "@/components/AppShell";
import { useCategories, useEmployes, useHorairesSalon, usePrestations } from "@/lib/queries";
import { euro, JOURS } from "@/lib/hairtrack";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { toast } from "sonner";
import { CarteNotifications } from "@/components/CarteNotifications";
import {
  bicValide,
  ibanFormate,
  ibanMasque,
  ibanValide,
  normaliserIban,
} from "@/lib/iban";
import { ArrowDown, ArrowUp, Copy, Pencil, Plus, Trash2 } from "lucide-react";
import { useServerFn } from "@tanstack/react-start";
import {
  definirPinFn,
  enrolerAppareilFn,
  listerAppareilsFn,
  revoquerAppareilFn,
  supprimerPinFn,
} from "@/lib/pin.functions";
import { useDialogAbonnement } from "@/components/DialogAbonnement";
import { etatDroitsFn } from "@/lib/droits.functions";
import { Lock } from "lucide-react";
import { ChampLogo } from "@/components/ChampLogo";
import { NotificationsReservations } from "@/components/NotificationsReservations";
import { COULEURS, PREAVIS } from "@/lib/configuration";
import { GestionPhotos } from "@/components/GestionPhotos";
import { localiserMonSalonFn } from "@/lib/salon.functions";
import { CATEGORIES, type CategorieSalon } from "@/lib/categories";

/** Droits d'abonnement du salon (limites de l'essai gratuit). */
function useDroits() {
  return useQuery({
    queryKey: ["droits"],
    queryFn: () => etatDroitsFn(),
    staleTime: 30_000,
  });
}


export const Route = createFileRoute("/_authenticated/admin")({
  component: Admin,
});

function Admin() {
  const { data: ctx } = useContexte();
  if (ctx && ctx.employe?.role !== "gerant") {
    return (
      <AppShell titre="Admin">
        <div className="card-soft p-6 text-sm text-muted-foreground">
          Cette section est réservée au gérant du salon.
        </div>
      </AppShell>
    );
  }
  return (
    <AppShell titre="Administration">
      <div className="card-soft mb-4 flex flex-wrap items-center justify-between gap-3 p-5">
        <div>
          <h2 className="font-semibold">Configurer mon espace pas à pas</h2>
          <p className="text-sm text-muted-foreground">
            Une question à la fois : horaires, prestations, lien de réservation et prise en main.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button asChild>
            <Link to="/configuration">Lancer l'assistant</Link>
          </Button>
          <Button asChild variant="outline">
            <Link to="/configuration" search={{ etape: "visite" }}>
              Revoir la prise en main
            </Link>
          </Button>
        </div>
      </div>
      <Tabs defaultValue="salon">
        <TabsList className="mb-4 flex-wrap">
          <TabsTrigger value="salon">Salon</TabsTrigger>
          <TabsTrigger value="employes">Employés</TabsTrigger>
          <TabsTrigger value="prestations">Prestations</TabsTrigger>
          <TabsTrigger value="reservation">Réservation</TabsTrigger>
        </TabsList>
        <TabsContent value="salon">
          <div className="space-y-4">
            <OngletSalon />
            <CarteNotifications />
          </div>
        </TabsContent>
        <TabsContent value="employes">
          <OngletEmployes />
        </TabsContent>
        <TabsContent value="prestations">
          <OngletPrestations />
        </TabsContent>
        <TabsContent value="reservation">
          <OngletReservation />
        </TabsContent>
      </Tabs>
    </AppShell>
  );
}

/* ---------------- Salon ---------------- */

function OngletSalon() {
  const { data: ctx } = useContexte();
  const queryClient = useQueryClient();
  const salon = ctx?.salon;
  const salonId = salon?.id;
  const { data: horaires = [] } = useHorairesSalon(salonId);
  const [nom, setNom] = useState("");
  const [adresse, setAdresse] = useState("");
  const [telephone, setTelephone] = useState("");
  const [categorie, setCategorie] = useState<CategorieSalon>("coiffeur");
  const localiser = useServerFn(localiserMonSalonFn);

  useEffect(() => {
    if (salon) {
      setNom(salon.nom);
      setAdresse(salon.adresse ?? "");
      setTelephone(salon.telephone ?? "");
      setCategorie(salon.categorie);
    }
  }, [salon]);

  async function enregistrer() {
    if (!salonId) return;
    if (!nom.trim()) {
      toast.error("Indiquez le nom du salon.");
      return;
    }
    const { error } = await supabase
      .from("salons")
      .update({ nom: nom.trim(), adresse: adresse.trim(), telephone: telephone.trim(), categorie })
      .eq("id", salonId);
    if (error) {
      toast.error(error.message);
      return;
    }
    // Ville, code postal et position : nécessaires pour sortir dans la recherche.
    const lieu = await localiser().catch(() => null);
    if (lieu?.ok && lieu.ville) toast.success(`Salon enregistré — ${lieu.codePostal ?? ""} ${lieu.ville}`);
    else
      toast.warning(
        "Salon enregistré, mais la ville n'a pas été reconnue : ajoutez le code postal et la ville à la fin de l'adresse.",
      );
    queryClient.invalidateQueries();
  }

  async function majHoraire(jour: number, valeurs: Partial<{ ferme: boolean; ouverture: string; fermeture: string }>) {
    if (!salonId) return;
    const existant = horaires.find((h) => h.jour === jour);
    const { error } = existant
      ? await supabase.from("horaires_salon").update(valeurs).eq("id", existant.id)
      : await supabase.from("horaires_salon").insert({ salon_id: salonId, jour, ...valeurs });
    if (error) {
      toast.error(error.message);
      return;
    }
    queryClient.invalidateQueries({ queryKey: ["horaires_salon"] });
  }

  return (
    <div className="space-y-4">
      <div className="card-soft space-y-4 p-5">
        <h2 className="font-semibold">Informations</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="s-nom">Nom</Label>
            <Input id="s-nom" value={nom} onChange={(e) => setNom(e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="s-adr">Adresse</Label>
            <Input
              id="s-adr"
              value={adresse}
              placeholder="N°, rue, code postal et ville"
              onChange={(e) => setAdresse(e.target.value)}
            />
            <p className="text-xs text-muted-foreground">
              {salon?.ville
                ? `Référencé à ${salon.code_postal ?? ""} ${salon.ville}`
                : "Ville non reconnue : terminez l'adresse par le code postal et la ville pour apparaître dans la recherche."}
            </p>
          </div>
          <div className="space-y-2">
            <Label>Métier</Label>
            <Select value={categorie} onValueChange={(v) => setCategorie(v as CategorieSalon)}>
              <SelectTrigger aria-label="Métier">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {CATEGORIES.map((c) => (
                  <SelectItem key={c.value} value={c.value}>
                    {c.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label htmlFor="s-tel">Téléphone</Label>
            <Input id="s-tel" value={telephone} onChange={(e) => setTelephone(e.target.value)} />
          </div>
        </div>
        <Button onClick={enregistrer}>Enregistrer</Button>
      </div>

      {salonId && (
        <div className="card-soft space-y-4 p-5">
          <h2 className="font-semibold">Logo</h2>
          <ChampLogo salonId={salonId} />
        </div>
      )}

      {salonId && <GestionPhotos salonId={salonId} />}

      <div className="card-soft p-5">
        <h2 className="mb-3 font-semibold">Horaires d'ouverture</h2>
        <div className="space-y-3">
          {JOURS.map((label, jour) => {
            const h = horaires.find((x) => x.jour === jour);
            const ferme = h?.ferme ?? false;
            return (
              <div key={label} className="flex flex-wrap items-center gap-3">
                <span className="w-24 text-sm font-medium">{label}</span>
                <Switch
                  checked={!ferme}
                  onCheckedChange={(v) => majHoraire(jour, { ferme: !v })}
                  aria-label={`Ouvert le ${label}`}
                />
                <Input
                  type="time"
                  step={300}
                  disabled={ferme}
                  value={(h?.ouverture ?? "09:00:00").slice(0, 5)}
                  onChange={(e) => majHoraire(jour, { ouverture: e.target.value })}
                  className="w-28"
                />
                <span className="text-muted-foreground">→</span>
                <Input
                  type="time"
                  step={300}
                  disabled={ferme}
                  value={(h?.fermeture ?? "19:00:00").slice(0, 5)}
                  onChange={(e) => majHoraire(jour, { fermeture: e.target.value })}
                  className="w-28"
                />
                {ferme && <span className="text-sm text-muted-foreground">Fermé</span>}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

/* ---------------- Employés ---------------- */

function OngletEmployes() {
  const { data: ctx } = useContexte();
  const salonId = ctx?.salon?.id;
  const queryClient = useQueryClient();
  const { data: employes = [] } = useEmployes(salonId, true);
  const [edition, setEdition] = useState<string | null>(null);
  const [ouvert, setOuvert] = useState(false);
  const { data: droits } = useDroits();
  const abonnement = useDialogAbonnement();
  const [form, setForm] = useState({
    nom: "",
    email: "",
    telephone: "",
    photo_url: "",
    voit_ca_global: false,
  });

  // Limite d'essai atteinte : le bouton reste visible mais ouvre la fenêtre
  // de conversion (le refus réel est appliqué en base de données).
  const limiteAtteinte =
    !!droits && !droits.accesComplet && droits.employesActifs >= droits.limiteEmployes;

  async function ajouter(e: React.FormEvent) {
    e.preventDefault();
    if (!salonId) return;
    const { error } = await supabase.from("employes").insert({
      salon_id: salonId,
      nom: form.nom,
      email: form.email || null,
      telephone: form.telephone || null,
      photo_url: form.photo_url || null,
      voit_ca_global: form.voit_ca_global,
    });
    if (error) {
      setOuvert(false);
      if (!abonnement.depuisErreur(error.message)) toast.error(error.message);
      return;
    }
    toast.success("Employé ajouté. Il pourra créer son compte avec cet e-mail.");
    setForm({ nom: "", email: "", telephone: "", photo_url: "", voit_ca_global: false });
    setOuvert(false);
    queryClient.invalidateQueries({ queryKey: ["employes"] });
    queryClient.invalidateQueries({ queryKey: ["droits"] });
  }

  async function maj(id: string, valeurs: { nom?: string; telephone?: string; photo_url?: string; actif?: boolean; voit_ca_global?: boolean; voit_clients?: boolean }) {
    const { error } = await supabase.from("employes").update(valeurs).eq("id", id);
    if (error) {
      if (!abonnement.depuisErreur(error.message)) toast.error(error.message);
      return;
    }
    queryClient.invalidateQueries({ queryKey: ["employes"] });
    queryClient.invalidateQueries({ queryKey: ["droits"] });
  }

  return (
    <div className="space-y-4">
      {abonnement.dialog}
      <div className="flex flex-wrap items-center gap-3">
        <Button
          variant={limiteAtteinte ? "outline" : "default"}
          className={limiteAtteinte ? "opacity-60" : undefined}
          onClick={() =>
            limiteAtteinte ? abonnement.ouvrir("HT_LIMITE_EMPLOYES") : setOuvert(true)
          }
        >
          {limiteAtteinte ? (
            <Lock className="mr-2 h-4 w-4" />
          ) : (
            <Plus className="mr-2 h-4 w-4" />
          )}
          Ajouter un employé
        </Button>
        {droits && !droits.accesComplet && (
          <span className="text-xs text-muted-foreground">
            Essai gratuit — {droits.employesActifs} / {droits.limiteEmployes} collaborateurs ·{" "}
            {droits.rdvDuMois} / {droits.limiteRdv} rendez-vous ce mois-ci
          </span>
        )}
      </div>


      <div className="card-soft divide-y divide-border">
        {employes.map((e) => (
          <div key={e.id} className="p-5">
            <div className="flex items-center gap-3">
              {e.photo_url ? (
                <img src={e.photo_url} alt={e.nom} className="h-10 w-10 rounded-full object-cover" />
              ) : (
                <span className="flex h-10 w-10 items-center justify-center rounded-full bg-gold-soft text-sm font-semibold text-gold-foreground">
                  {e.nom.slice(0, 2).toUpperCase()}
                </span>
              )}
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">
                  {e.nom}
                  {e.role === "gerant" && (
                    <span className="ml-2 rounded-full bg-gold-soft px-2 py-0.5 text-xs text-gold-foreground">
                      Gérant
                    </span>
                  )}
                </p>
                <p className="truncate text-xs text-muted-foreground">{e.email ?? "—"}</p>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-xs text-muted-foreground">Actif</span>
                <Switch
                  checked={e.actif}
                  onCheckedChange={(v) => maj(e.id, { actif: v })}
                  aria-label={`Activer ${e.nom}`}
                />
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label="Horaires"
                  onClick={() => setEdition(edition === e.id ? null : e.id)}
                >
                  <Pencil className="h-4 w-4" />
                </Button>
              </div>
            </div>
            {edition === e.id && (
              <div className="mt-4 space-y-4 border-t border-border pt-4">
                <div className="grid gap-3 sm:grid-cols-3">
                  <div className="space-y-2">
                    <Label>Nom</Label>
                    <Input
                      defaultValue={e.nom}
                      onBlur={(ev) => maj(e.id, { nom: ev.target.value })}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>Téléphone</Label>
                    <Input
                      defaultValue={e.telephone ?? ""}
                      onBlur={(ev) => maj(e.id, { telephone: ev.target.value })}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>Photo (URL)</Label>
                    <Input
                      defaultValue={e.photo_url ?? ""}
                      onBlur={(ev) => maj(e.id, { photo_url: ev.target.value })}
                    />
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <Switch
                    checked={e.voit_ca_global}
                    onCheckedChange={(v) => maj(e.id, { voit_ca_global: v })}
                    aria-label="Voit le CA du salon"
                  />
                  <span className="text-sm">
                    Peut voir le chiffre d'affaires du salon (sinon uniquement le sien)
                  </span>
                </div>
                <div className="flex items-center gap-3">
                  <Switch
                    checked={e.voit_clients}
                    onCheckedChange={(v) => maj(e.id, { voit_clients: v })}
                    aria-label="Voit la liste des clients"
                    disabled={e.role === "gerant"}
                  />
                  <span className="text-sm">
                    Peut consulter la liste des clients (lecture seule)
                  </span>
                </div>
                <BlocPin employe={e} />
                <HorairesEmploye employeId={e.id} salonId={salonId!} />

              </div>
            )}
          </div>
        ))}
      </div>

      <BlocAppareils />



      <Dialog open={ouvert} onOpenChange={setOuvert}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Nouvel employé</DialogTitle>
          </DialogHeader>
          <form onSubmit={ajouter} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="e-nom">Nom</Label>
              <Input
                id="e-nom"
                required
                value={form.nom}
                onChange={(ev) => setForm({ ...form, nom: ev.target.value })}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="e-mail">E-mail (pour sa connexion)</Label>
              <Input
                id="e-mail"
                type="email"
                value={form.email}
                onChange={(ev) => setForm({ ...form, email: ev.target.value })}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="e-tel">Téléphone</Label>
              <Input
                id="e-tel"
                value={form.telephone}
                onChange={(ev) => setForm({ ...form, telephone: ev.target.value })}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="e-photo">Photo (URL)</Label>
              <Input
                id="e-photo"
                value={form.photo_url}
                onChange={(ev) => setForm({ ...form, photo_url: ev.target.value })}
              />
            </div>
            <div className="flex items-center gap-3">
              <Switch
                checked={form.voit_ca_global}
                onCheckedChange={(v) => setForm({ ...form, voit_ca_global: v })}
                aria-label="Voit le CA du salon"
              />
              <span className="text-sm">Peut voir le CA du salon</span>
            </div>
            <Button type="submit" className="w-full">
              Ajouter
            </Button>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function BlocPin({ employe }: { employe: { id: string; pin_maj_le: string | null } }) {
  const queryClient = useQueryClient();
  const definir = useServerFn(definirPinFn);
  const supprimer = useServerFn(supprimerPinFn);
  const [pin, setPin] = useState("");
  const [enCours, setEnCours] = useState(false);

  async function enregistrer() {
    setEnCours(true);
    try {
      await definir({ data: { employeId: employe.id, pin } });
      setPin("");
      toast.success("Code PIN enregistré");
      queryClient.invalidateQueries({ queryKey: ["employes"] });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Erreur");
    } finally {
      setEnCours(false);
    }
  }

  async function retirer() {
    try {
      await supprimer({ data: { employeId: employe.id } });
      toast.success("Code PIN supprimé");
      queryClient.invalidateQueries({ queryKey: ["employes"] });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Erreur");
    }
  }

  return (
    <div className="rounded-xl border border-border p-3">
      <p className="text-sm font-medium">Code PIN (tablette partagée)</p>
      <p className="mt-1 text-xs text-muted-foreground">
        {employe.pin_maj_le
          ? "Un code est déjà défini. Saisissez-en un nouveau pour le remplacer."
          : "Aucun code défini : cette personne n'apparaît pas sur la tablette partagée."}
      </p>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <Input
          value={pin}
          onChange={(ev) => setPin(ev.target.value.replace(/\D/g, "").slice(0, 4))}
          inputMode="numeric"
          placeholder="4 chiffres"
          className="w-40"
        />
        <Button size="sm" disabled={pin.length !== 4 || enCours} onClick={enregistrer}>
          Enregistrer
        </Button>
        {employe.pin_maj_le && (
          <Button size="sm" variant="ghost" onClick={retirer}>
            Supprimer
          </Button>
        )}
      </div>
    </div>
  );
}

function BlocAppareils() {
  const lister = useServerFn(listerAppareilsFn);
  const enroler = useServerFn(enrolerAppareilFn);
  const revoquer = useServerFn(revoquerAppareilFn);
  const { data: appareils = [], refetch } = useQuery({
    queryKey: ["appareils-partages"],
    queryFn: () => lister({}),
  });
  const [nom, setNom] = useState("");
  const [lien, setLien] = useState<string | null>(null);

  async function ajouter() {
    try {
      const { token } = await enroler({ data: { nom } });
      setNom("");
      setLien(`${window.location.origin}/caisse-partagee?appareil=${token}`);
      refetch();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Erreur");
    }
  }

  return (
    <div className="card-soft mt-6 space-y-4 p-5">
      <div>
        <h3 className="font-semibold">Tablettes partagées</h3>
        <p className="mt-1 text-sm text-muted-foreground">
          Ouvrez le lien d'installation sur la tablette du comptoir : elle affichera l'écran
          « Qui êtes-vous ? », et chacun ouvrira sa propre session avec son code PIN.
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Input
          value={nom}
          onChange={(e) => setNom(e.target.value)}
          placeholder="Nom de l'appareil"
          className="w-56"
        />
        <Button size="sm" onClick={ajouter}>
          <Plus className="mr-2 h-4 w-4" />
          Ajouter un appareil
        </Button>
      </div>
      {lien && (
        <div className="rounded-xl bg-secondary p-3 text-sm">
          <p className="font-medium">Lien d'installation (affiché une seule fois)</p>
          <p className="mt-1 break-all">{lien}</p>
          <Button
            size="sm"
            variant="outline"
            className="mt-2"
            onClick={() => {
              navigator.clipboard.writeText(lien);
              toast.success("Lien copié");
            }}
          >
            <Copy className="mr-2 h-4 w-4" />
            Copier
          </Button>
        </div>
      )}
      <div className="space-y-2">
        {appareils.map((a) => (
          <div
            key={a.id}
            className="flex items-center justify-between rounded-xl border border-border px-3 py-2 text-sm"
          >
            <span>
              {a.nom}
              {a.derniere_utilisation_le && (
                <span className="ml-2 text-xs text-muted-foreground">
                  dernière utilisation {new Date(a.derniere_utilisation_le).toLocaleString("fr-FR")}
                </span>
              )}
            </span>
            <Button
              size="sm"
              variant="ghost"
              onClick={async () => {
                await revoquer({ data: { id: a.id } });
                refetch();
              }}
            >
              <Trash2 className="h-4 w-4" />
            </Button>
          </div>
        ))}
        {!appareils.length && (
          <p className="text-sm text-muted-foreground">Aucun appareil partagé pour le moment.</p>
        )}
      </div>
    </div>
  );
}

function HorairesEmploye({ employeId, salonId }: { employeId: string; salonId: string }) {

  const queryClient = useQueryClient();
  const { data: horaires = [] } = useQuery({
    queryKey: ["horaires_employe", employeId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("horaires_employe")
        .select("*")
        .eq("employe_id", employeId)
        .order("jour");
      if (error) throw error;
      return data;
    },
  });

  async function maj(jour: number, valeurs: { travaille?: boolean; debut?: string; fin?: string }) {
    const existant = horaires.find((h) => h.jour === jour);
    const { error } = existant
      ? await supabase.from("horaires_employe").update(valeurs).eq("id", existant.id)
      : await supabase
          .from("horaires_employe")
          .insert({ salon_id: salonId, employe_id: employeId, jour, ...valeurs });
    if (error) {
      toast.error(error.message);
      return;
    }
    queryClient.invalidateQueries({ queryKey: ["horaires_employe", employeId] });
  }

  return (
    <div>
      <h3 className="mb-2 text-sm font-semibold text-muted-foreground">Horaires de travail</h3>
      <div className="space-y-2">
        {JOURS.map((label, jour) => {
          const h = horaires.find((x) => x.jour === jour);
          const travaille = h?.travaille ?? false;
          return (
            <div key={label} className="flex flex-wrap items-center gap-3">
              <span className="w-24 text-sm">{label}</span>
              <Switch
                checked={travaille}
                onCheckedChange={(v) => maj(jour, { travaille: v })}
                aria-label={`Travaille le ${label}`}
              />
              <Input
                type="time"
                step={300}
                disabled={!travaille}
                value={(h?.debut ?? "09:00:00").slice(0, 5)}
                onChange={(e) => maj(jour, { debut: e.target.value })}
                className="w-28"
              />
              <span className="text-muted-foreground">→</span>
              <Input
                type="time"
                step={300}
                disabled={!travaille}
                value={(h?.fin ?? "19:00:00").slice(0, 5)}
                onChange={(e) => maj(jour, { fin: e.target.value })}
                className="w-28"
              />
            </div>
          );
        })}
      </div>
    </div>
  );
}

/* ---------------- Prestations ---------------- */

function OngletPrestations() {
  const { data: ctx } = useContexte();
  const salonId = ctx?.salon?.id;
  const queryClient = useQueryClient();
  const { data: categories = [] } = useCategories(salonId);
  const { data: prestations = [] } = usePrestations(salonId, true);
  const [nouvelleCat, setNouvelleCat] = useState("");
  const [edition, setEdition] = useState<{
    id?: string;
    categorie_id: string;
    nom: string;
    duree_min: number;
    prix: number;
    couleur: string;
  } | null>(null);

  function rafraichir() {
    queryClient.invalidateQueries({ queryKey: ["prestations"] });
    queryClient.invalidateQueries({ queryKey: ["categories"] });
  }

  async function ajouterCategorie(e: React.FormEvent) {
    e.preventDefault();
    if (!salonId || !nouvelleCat.trim()) return;
    const { error } = await supabase
      .from("categories")
      .insert({ salon_id: salonId, nom: nouvelleCat.trim(), ordre: categories.length });
    if (error) {
      toast.error(error.message);
      return;
    }
    setNouvelleCat("");
    rafraichir();
  }

  async function supprimerCategorie(id: string) {
    const { error } = await supabase.from("categories").delete().eq("id", id);
    if (error) {
      toast.error(error.message);
      return;
    }
    rafraichir();
  }

  async function enregistrerPrestation() {
    if (!salonId || !edition) return;
    const valeurs = {
      salon_id: salonId,
      categorie_id: edition.categorie_id || null,
      nom: edition.nom,
      duree_min: edition.duree_min,
      prix: edition.prix,
      couleur: edition.couleur,
    };
    const { error } = edition.id
      ? await supabase.from("prestations").update(valeurs).eq("id", edition.id)
      : await supabase.from("prestations").insert(valeurs);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success("Prestation enregistrée");
    setEdition(null);
    rafraichir();
  }

  async function dupliquer(p: (typeof prestations)[number]) {
    const { error } = await supabase.from("prestations").insert({
      salon_id: p.salon_id,
      categorie_id: p.categorie_id,
      nom: `${p.nom} (copie)`,
      duree_min: p.duree_min,
      prix: p.prix,
      couleur: p.couleur,
      ordre: p.ordre + 1,
    });
    if (error) {
      toast.error(error.message);
      return;
    }
    rafraichir();
  }

  async function supprimer(id: string) {
    const { error } = await supabase.from("prestations").delete().eq("id", id);
    if (error) {
      toast.error(error.message);
      return;
    }
    rafraichir();
  }

  async function deplacer(p: (typeof prestations)[number], sens: -1 | 1) {
    const liste = prestations
      .filter((x) => x.categorie_id === p.categorie_id)
      .sort((a, b) => a.ordre - b.ordre);
    const i = liste.findIndex((x) => x.id === p.id);
    const voisin = liste[i + sens];
    if (!voisin) return;
    await supabase.from("prestations").update({ ordre: voisin.ordre }).eq("id", p.id);
    await supabase.from("prestations").update({ ordre: p.ordre }).eq("id", voisin.id);
    rafraichir();
  }

  const groupes = [
    ...categories.map((c) => ({ id: c.id, nom: c.nom })),
    { id: "", nom: "Sans catégorie" },
  ];

  return (
    <div className="space-y-4">
      <div className="card-soft p-5">
        <h2 className="mb-3 font-semibold">Catégories</h2>
        <form onSubmit={ajouterCategorie} className="flex gap-2">
          <Input
            placeholder="Nouvelle catégorie (ex. Couleur)"
            value={nouvelleCat}
            onChange={(e) => setNouvelleCat(e.target.value)}
          />
          <Button type="submit">Ajouter</Button>
        </form>
        <div className="mt-3 flex flex-wrap gap-2">
          {categories.map((c) => (
            <span
              key={c.id}
              className="flex items-center gap-2 rounded-full bg-secondary px-3 py-1 text-sm"
            >
              {c.nom}
              <button
                onClick={() => supprimerCategorie(c.id)}
                aria-label={`Supprimer ${c.nom}`}
                className="text-muted-foreground hover:text-destructive"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </span>
          ))}
        </div>
      </div>

      <Button
        onClick={() =>
          setEdition({
            categorie_id: categories[0]?.id ?? "",
            nom: "",
            duree_min: 30,
            prix: 0,
            couleur: COULEURS[0]!,
          })
        }
      >
        <Plus className="mr-2 h-4 w-4" />
        Nouvelle prestation
      </Button>

      {groupes.map((g) => {
        const liste = prestations
          .filter((p) => (p.categorie_id ?? "") === g.id)
          .sort((a, b) => a.ordre - b.ordre);
        if (!liste.length) return null;
        return (
          <div key={g.id || "sans"} className="card-soft divide-y divide-border">
            <h3 className="px-5 py-3 text-sm font-semibold text-muted-foreground">{g.nom}</h3>
            {liste.map((p) => (
              <div key={p.id} className="flex items-center gap-3 px-5 py-3">
                <span
                  className="h-8 w-2 shrink-0 rounded-full"
                  style={{ backgroundColor: p.couleur }}
                />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{p.nom}</p>
                  <p className="text-xs text-muted-foreground">
                    {p.duree_min} min · {euro(Number(p.prix))}
                  </p>
                </div>
                <div className="flex items-center">
                  <button
                    onClick={() => deplacer(p, -1)}
                    aria-label="Monter"
                    className="rounded-md p-2 text-muted-foreground hover:bg-secondary"
                  >
                    <ArrowUp className="h-4 w-4" />
                  </button>
                  <button
                    onClick={() => deplacer(p, 1)}
                    aria-label="Descendre"
                    className="rounded-md p-2 text-muted-foreground hover:bg-secondary"
                  >
                    <ArrowDown className="h-4 w-4" />
                  </button>
                  <button
                    onClick={() => dupliquer(p)}
                    aria-label="Dupliquer"
                    className="rounded-md p-2 text-muted-foreground hover:bg-secondary"
                  >
                    <Copy className="h-4 w-4" />
                  </button>
                  <button
                    onClick={() =>
                      setEdition({
                        id: p.id,
                        categorie_id: p.categorie_id ?? "",
                        nom: p.nom,
                        duree_min: p.duree_min,
                        prix: Number(p.prix),
                        couleur: p.couleur,
                      })
                    }
                    aria-label="Modifier"
                    className="rounded-md p-2 text-muted-foreground hover:bg-secondary"
                  >
                    <Pencil className="h-4 w-4" />
                  </button>
                  <button
                    onClick={() => supprimer(p.id)}
                    aria-label="Supprimer"
                    className="rounded-md p-2 text-muted-foreground hover:bg-secondary hover:text-destructive"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        );
      })}

      <Dialog open={!!edition} onOpenChange={(o) => !o && setEdition(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{edition?.id ? "Modifier la prestation" : "Nouvelle prestation"}</DialogTitle>
          </DialogHeader>
          {edition && (
            <div className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="p-nom">Nom</Label>
                <Input
                  id="p-nom"
                  value={edition.nom}
                  onChange={(e) => setEdition({ ...edition, nom: e.target.value })}
                />
              </div>
              <div className="space-y-2">
                <Label>Catégorie</Label>
                <Select
                  value={edition.categorie_id}
                  onValueChange={(v) => setEdition({ ...edition, categorie_id: v })}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Sans catégorie" />
                  </SelectTrigger>
                  <SelectContent>
                    {categories.map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.nom}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-2">
                  <Label htmlFor="p-duree">Durée (min, pas de 5)</Label>
                  <Input
                    id="p-duree"
                    type="number"
                    min={5}
                    step={5}
                    value={edition.duree_min}
                    onChange={(e) =>
                      setEdition({ ...edition, duree_min: Number(e.target.value) })
                    }
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="p-prix">Prix (€)</Label>
                  <Input
                    id="p-prix"
                    type="number"
                    min={0}
                    step={0.5}
                    value={edition.prix}
                    onChange={(e) => setEdition({ ...edition, prix: Number(e.target.value) })}
                  />
                </div>
              </div>
              <div className="space-y-2">
                <Label>Couleur</Label>
                <div className="flex flex-wrap gap-2">
                  {COULEURS.map((c) => (
                    <button
                      key={c}
                      onClick={() => setEdition({ ...edition, couleur: c })}
                      aria-label={`Couleur ${c}`}
                      style={{ backgroundColor: c }}
                      className={`h-8 w-8 rounded-full ring-offset-2 ${
                        edition.couleur === c ? "ring-2 ring-ring" : ""
                      }`}
                    />
                  ))}
                </div>
              </div>
              <Button className="w-full" onClick={enregistrerPrestation}>
                Enregistrer
              </Button>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

/* ---------------- Réservation ---------------- */

function OngletReservation() {
  const { data: ctx } = useContexte();
  const queryClient = useQueryClient();
  const salonId = ctx?.salon?.id;
  const [type, setType] = useState<"montant" | "pourcentage">("pourcentage");
  const [valeur, setValeur] = useState(0);
  const [delai, setDelai] = useState(24);
  const [preavis, setPreavis] = useState(0);
  const [manuelle, setManuelle] = useState(false);
  // Réglages récents : ignorés tant que la base ne les connaît pas.
  const reglesDisponibles = ctx?.parametres?.delai_reservation_min !== undefined;

  useEffect(() => {
    if (ctx?.parametres) {
      setType(ctx.parametres.acompte_type);
      setValeur(Number(ctx.parametres.acompte_valeur));
      setDelai(ctx.parametres.delai_annulation_h);
      setPreavis(ctx.parametres.delai_reservation_min ?? 0);
      setManuelle(ctx.parametres.validation_manuelle ?? false);
    }
  }, [ctx?.parametres]);

  async function enregistrer() {
    if (!salonId) return;
    const { error } = await supabase.from("parametres_salon").upsert({
      salon_id: salonId,
      acompte_type: type,
      acompte_valeur: valeur,
      delai_annulation_h: delai,
      ...(reglesDisponibles
        ? { delai_reservation_min: preavis, validation_manuelle: manuelle }
        : {}),
    });
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success("Paramètres enregistrés");
    queryClient.invalidateQueries();
  }

  return (
    <div className="space-y-4">
      <SectionEnLigne />
      <div className="card-soft space-y-3 p-5">
        <h2 className="font-semibold">Notifications de réservation</h2>
        <p className="text-sm text-muted-foreground">
          Recevez un message sur cet appareil à chaque réservation ou annulation en ligne.
        </p>
        <NotificationsReservations />
      </div>
      <SectionAcompte />
      <div className="card-soft space-y-4 p-5">
        <h2 className="font-semibold">Paramètres de réservation</h2>
        <div className="grid gap-4 sm:grid-cols-3">
          <div className="space-y-2">
            <Label>Type d'acompte</Label>
            <Select value={type} onValueChange={(v) => setType(v as "montant" | "pourcentage")}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="pourcentage">Pourcentage</SelectItem>
                <SelectItem value="montant">Montant fixe</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label htmlFor="r-val">{type === "pourcentage" ? "Acompte (%)" : "Acompte (€)"}</Label>
            <Input
              id="r-val"
              type="number"
              min={0}
              step={type === "pourcentage" ? 1 : 0.5}
              value={valeur}
              onChange={(e) => setValeur(Number(e.target.value))}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="r-delai">Annulation gratuite (heures)</Label>
            <Input
              id="r-delai"
              type="number"
              min={0}
              value={delai}
              onChange={(e) => setDelai(Number(e.target.value))}
            />
          </div>
        </div>
        {reglesDisponibles && (
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label>Délai minimum pour réserver</Label>
              <Select value={String(preavis)} onValueChange={(v) => setPreavis(Number(v))}>
                <SelectTrigger aria-label="Délai minimum pour réserver">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {(PREAVIS.some((p) => p.min === preavis)
                    ? PREAVIS
                    : [{ min: preavis, titre: `${preavis} min avant` }, ...PREAVIS]
                  ).map((p) => (
                    <SelectItem key={p.min} value={String(p.min)}>
                      {p.titre}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="r-valid">Validation des demandes</Label>
              <div className="flex min-h-9 items-center gap-3">
                <Switch id="r-valid" checked={manuelle} onCheckedChange={setManuelle} />
                <span className="text-sm">
                  {manuelle ? "J'accepte ou refuse chaque demande" : "Confirmation immédiate"}
                </span>
              </div>
            </div>
          </div>
        )}
        <Button onClick={enregistrer}>Enregistrer</Button>
      </div>
    </div>
  );
}

/* ---------------- Acompte en ligne + coordonnées bancaires ---------------- */

function SectionAcompte() {
  const { data: ctx } = useContexte();
  const queryClient = useQueryClient();
  const salonId = ctx?.salon?.id;
  const actif = !!ctx?.parametres?.acompte_actif;
  const { data: droits } = useDroits();
  const abonnement = useDialogAbonnement();
  const reserve = !!droits && !droits.accesComplet;

  const { data: banque } = useQuery({
    queryKey: ["coordonnees-bancaires", salonId],
    enabled: !!salonId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("coordonnees_bancaires")
        .select("iban, bic, titulaire_compte")
        .eq("salon_id", salonId!)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
  });

  const [ouvert, setOuvert] = useState(false);
  const [iban, setIban] = useState("");
  const [bic, setBic] = useState("");
  const [titulaire, setTitulaire] = useState("");
  const [enregistrement, setEnregistrement] = useState(false);

  // Les infos déjà saisies pré-remplissent toujours le formulaire.
  useEffect(() => {
    if (banque) {
      setIban(ibanFormate(banque.iban));
      setBic(banque.bic);
      setTitulaire(banque.titulaire_compte);
    }
  }, [banque]);

  async function definirActif(v: boolean) {
    if (!salonId) return;
    const { error } = await supabase
      .from("parametres_salon")
      .upsert({ salon_id: salonId, acompte_actif: v });
    if (error) {
      if (!abonnement.depuisErreur(error.message)) toast.error(error.message);
      return;
    }
    await queryClient.invalidateQueries();
    toast.success(
      v ? "Acompte en ligne activé." : "Acompte désactivé : réservations confirmées sans paiement.",
    );
  }

  function basculer(v: boolean) {
    if (!v) {
      void definirActif(false);
      return;
    }
    // Acompte réservé à l'abonnement complet (refus également appliqué en base).
    if (droits && !droits.accesComplet) {
      abonnement.ouvrir("HT_ACOMPTE_ABONNEMENT");
      return;
    }
    // On exige des coordonnées bancaires valides avant toute activation.
    setOuvert(true);
  }

  async function valider() {
    if (!salonId) return;
    const ibanPropre = normaliserIban(iban);
    const bicPropre = normaliserIban(bic);
    if (!ibanValide(ibanPropre)) {
      toast.error("IBAN invalide. Vérifiez la saisie.");
      return;
    }
    if (!bicValide(bicPropre)) {
      toast.error("BIC invalide (8 ou 11 caractères).");
      return;
    }
    if (!titulaire.trim()) {
      toast.error("Indiquez le titulaire du compte.");
      return;
    }
    setEnregistrement(true);
    const { error } = await supabase.from("coordonnees_bancaires").upsert({
      salon_id: salonId,
      iban: ibanPropre,
      bic: bicPropre,
      titulaire_compte: titulaire.trim(),
    });
    setEnregistrement(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    await queryClient.invalidateQueries({ queryKey: ["coordonnees-bancaires", salonId] });
    setOuvert(false);
    if (!actif) await definirActif(true);
    else toast.success("Coordonnées bancaires enregistrées.");
  }

  return (
    <div className="card-soft space-y-4 p-5">
      {abonnement.dialog}
      <h2 className="flex items-center gap-2 font-semibold">
        Acompte en ligne
        {reserve && (
          <span className="flex items-center gap-1 rounded-full bg-gold-soft px-2 py-0.5 text-xs font-medium text-gold-foreground">
            <Lock className="h-3 w-3" /> Abonnement complet
          </span>
        )}
      </h2>

      <div
        className={`flex items-center gap-3 ${reserve ? "opacity-60" : ""}`}
        onClick={() => reserve && abonnement.ouvrir("HT_ACOMPTE_ABONNEMENT")}
      >
        <Switch
          checked={actif}
          onCheckedChange={basculer}
          disabled={reserve}
          aria-label="Demander un acompte"
        />
        <span className="text-sm">
          {actif
            ? "Un acompte est demandé à vos clients lors de la réservation"
            : "Demander un acompte en ligne à mes clients"}
        </span>
      </div>
      {reserve && (
        <button
          type="button"
          className="text-left text-xs text-gold-foreground underline"
          onClick={() => abonnement.ouvrir("HT_ACOMPTE_ABONNEMENT")}
        >
          Pourquoi cette fonctionnalité est-elle désactivée ?
        </button>
      )}


      {banque ? (
        <div className="space-y-1 rounded-xl bg-secondary p-4 text-sm">
          <p className="font-medium">{banque.titulaire_compte}</p>
          <p className="text-muted-foreground">
            IBAN {ibanMasque(banque.iban)} · BIC {banque.bic}
          </p>
          <Button variant="outline" size="sm" className="mt-2" onClick={() => setOuvert(true)}>
            Modifier mes coordonnées bancaires
          </Button>
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">
          Pour activer l'acompte, renseignez le compte bancaire sur lequel vos acomptes seront
          reversés.
        </p>
      )}

      <Dialog open={ouvert} onOpenChange={setOuvert}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Coordonnées bancaires</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-2">
              <Label htmlFor="b-titulaire">Titulaire du compte</Label>
              <Input
                id="b-titulaire"
                value={titulaire}
                onChange={(e) => setTitulaire(e.target.value)}
                placeholder="Salon Léa SARL"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="b-iban">IBAN</Label>
              <Input
                id="b-iban"
                value={iban}
                onChange={(e) => setIban(e.target.value.toUpperCase())}
                placeholder="FR76 3000 6000 0112 3456 7890 189"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="b-bic">BIC</Label>
              <Input
                id="b-bic"
                value={bic}
                onChange={(e) => setBic(e.target.value.toUpperCase())}
                placeholder="AGRIFRPP123"
              />
            </div>
            <p className="text-xs text-muted-foreground">
              Ces informations sont strictement confidentielles : seules vous et l'équipe HairTrack
              y avez accès, jamais vos clients ni vos employés.
            </p>
            <div className="flex gap-2">
              <Button disabled={enregistrement} onClick={valider}>
                {actif ? "Enregistrer" : "Enregistrer et activer l'acompte"}
              </Button>
              <Button variant="ghost" onClick={() => setOuvert(false)}>
                Annuler
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

/* ---------------- Réservation en ligne ---------------- */

function SectionEnLigne() {
  const { data: ctx } = useContexte();
  const queryClient = useQueryClient();
  const salon = ctx?.salon;
  const [slug, setSlug] = useState("");
  const [actif, setActif] = useState(true);

  useEffect(() => {
    if (salon) {
      setSlug(salon.slug ?? "");
      setActif(salon.reservation_en_ligne);
    }
  }, [salon]);

  const lien =
    typeof window !== "undefined" && slug ? `${window.location.origin}/reserver/${slug}` : "";

  async function enregistrerSlug() {
    if (!salon) return;
    const propre = slug
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "");
    if (propre.length < 3) {
      toast.error("L'adresse doit contenir au moins 3 caractères.");
      return;
    }
    const { error } = await supabase.from("salons").update({ slug: propre }).eq("id", salon.id);
    if (error) {
      toast.error(
        error.code === "23505" ? "Cette adresse est déjà utilisée." : error.message,
      );
      return;
    }
    setSlug(propre);
    toast.success("Adresse de réservation enregistrée");
    queryClient.invalidateQueries();
  }

  async function basculer(v: boolean) {
    if (!salon) return;
    setActif(v);
    const { error } = await supabase
      .from("salons")
      .update({ reservation_en_ligne: v })
      .eq("id", salon.id);
    if (error) {
      toast.error(error.message);
      return;
    }
    queryClient.invalidateQueries();
  }

  return (
    <div className="card-soft space-y-4 p-5">
      <h2 className="font-semibold">Réservation en ligne</h2>

      <div className="flex items-center gap-3">
        <Switch checked={actif} onCheckedChange={basculer} aria-label="Réservation en ligne" />
        <span className="text-sm">
          {actif ? "Page de réservation active" : "Réservation en ligne désactivée"}
        </span>
      </div>

      <div className="grid gap-4 sm:grid-cols-[1fr_auto]">
        <div className="space-y-2">
          <Label htmlFor="r-slug">Adresse de ma page</Label>
          <div className="flex items-center gap-2">
            <span className="text-sm text-muted-foreground">/reserver/</span>
            <Input id="r-slug" value={slug} onChange={(e) => setSlug(e.target.value)} />
          </div>
        </div>
        <div className="flex items-end">
          <Button onClick={enregistrerSlug}>Enregistrer l'adresse</Button>
        </div>
      </div>

      {slug && (
        <div className="flex flex-wrap items-center gap-2">
          <code className="rounded-md bg-secondary px-3 py-2 text-xs">{lien}</code>
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              navigator.clipboard.writeText(lien);
              toast.success("Lien copié");
            }}
          >
            <Copy className="mr-1 h-4 w-4" /> Copier
          </Button>
          <Button variant="outline" size="sm" asChild>
            <Link to="/reserver/$slug" params={{ slug }}>
              Voir ma page
            </Link>
          </Button>
        </div>
      )}

      <p className="text-xs text-muted-foreground">
        Configuration actuelle : acompte{" "}
        {ctx?.parametres?.acompte_actif && Number(ctx.parametres.acompte_valeur) > 0
          ? ctx.parametres.acompte_type === "pourcentage"
            ? `${Number(ctx.parametres.acompte_valeur)} % du prix`
            : euro(Number(ctx.parametres.acompte_valeur))
          : "désactivé (confirmation immédiate)"}{" "}
        · annulation gratuite jusqu'à {ctx?.parametres?.delai_annulation_h ?? 24} h avant le rendez-vous.
      </p>
    </div>
  );
}


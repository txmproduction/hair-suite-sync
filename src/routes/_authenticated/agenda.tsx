import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { AppShell, useContexte } from "@/components/AppShell";
import { useClients, useEmployes, useHorairesSalon, usePrestations, useRdv } from "@/lib/queries";
import {
  calculAcompte,
  dateFR,
  dateISO,
  euro,
  heureFR,
  JOURS,
  jourIndex,
  MOYENS,
  STATUTS,
  type MoyenPaiement,
  type StatutRdv,
} from "@/lib/hairtrack";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { toast } from "sonner";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useDialogAbonnement } from "@/components/DialogAbonnement";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { FicheClientContenu } from "@/components/FicheClientContenu";
import { deciderRdvFn } from "@/lib/rdv.functions";
import { useIsMobile } from "@/hooks/use-mobile";

export const Route = createFileRoute("/_authenticated/agenda")({
  component: Agenda,
});

const ROW = 22; // hauteur d'un créneau de 15 min

function Agenda() {
  const { data: ctx } = useContexte();
  const salonId = ctx?.employe?.salon_id;
  const queryClient = useQueryClient();

  const [jour, setJour] = useState(() => {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    return d;
  });
  const [vue, setVue] = useState<"jour" | "semaine">("jour");
  const [employeSemaine, setEmployeSemaine] = useState<string>("");

  const { data: employes = [] } = useEmployes(salonId);
  const { data: prestations = [] } = usePrestations(salonId);
  const { data: clients = [] } = useClients(salonId);
  const { data: horaires = [] } = useHorairesSalon(salonId);

  const finPeriode = useMemo(() => {
    const d = new Date(jour);
    d.setDate(d.getDate() + (vue === "jour" ? 1 : 7));
    return d;
  }, [jour, vue]);

  const { data: rdvs = [] } = useRdv(salonId, jour, finPeriode);

  const [minH, maxH] = useMemo(() => {
    if (!horaires.length) return [8, 20];
    const ouvertes = horaires.filter((h) => !h.ferme);
    if (!ouvertes.length) return [8, 20];
    const min = Math.min(...ouvertes.map((h) => Number(h.ouverture.slice(0, 2))));
    const max = Math.max(...ouvertes.map((h) => Number(h.fermeture.slice(0, 2))));
    return [min, Math.max(max, min + 1)];
  }, [horaires]);

  const creneaux = useMemo(() => {
    const out: number[] = [];
    for (let m = minH * 60; m < maxH * 60; m += 15) out.push(m);
    return out;
  }, [minH, maxH]);

  const colonnes = useMemo(() => {
    if (vue === "jour") {
      return employes.map((e) => ({ id: e.id, libelle: e.nom, date: jour }));
    }
    const emp = employeSemaine || employes[0]?.id || "";
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(jour);
      d.setDate(d.getDate() + i);
      return { id: emp, libelle: `${JOURS[i]} ${d.getDate()}`, date: d };
    });
  }, [vue, employes, jour, employeSemaine]);

  // Création / détail
  const [creation, setCreation] = useState<{ employeId: string; date: Date; minutes: number } | null>(
    null,
  );
  const [detail, setDetail] = useState<(typeof rdvs)[number] | null>(null);

  function rdvDeColonne(col: { id: string; date: Date }) {
    return rdvs.filter(
      (r) =>
        (col.id === "tous" || r.employe_id === col.id) &&
        dateISO(new Date(r.debut)) === dateISO(col.date) &&
        r.statut !== "annule",
    );
  }


  async function deplacer(rdvId: string, employeId: string, date: Date, minutes: number) {
    const d = new Date(date);
    d.setHours(Math.floor(minutes / 60), minutes % 60, 0, 0);
    const { error } = await supabase
      .from("rdv")
      .update({ employe_id: employeId, debut: d.toISOString() })
      .eq("id", rdvId);
    if (error) { toast.error(error.message); return; }
    toast.success("Rendez-vous déplacé");
    queryClient.invalidateQueries({ queryKey: ["rdv"] });
  }

  const titreJour =
    vue === "jour"
      ? jour.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" })
      : `Du ${jour.toLocaleDateString("fr-FR", { day: "numeric", month: "short" })} au ${new Date(
          finPeriode.getTime() - 12 * 3_600_000,
        ).toLocaleDateString("fr-FR", { day: "numeric", month: "short" })}`;

  return (
    <AppShell>
      {salonId && <DemandesAValider salonId={salonId} />}
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div className="flex items-center gap-1">
          <Button
            variant="outline"
            size="icon"
            aria-label="Précédent"
            onClick={() => {
              const d = new Date(jour);
              d.setDate(d.getDate() - (vue === "jour" ? 1 : 7));
              setJour(d);
            }}
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <Button
            variant="outline"
            size="icon"
            aria-label="Suivant"
            onClick={() => {
              const d = new Date(jour);
              d.setDate(d.getDate() + (vue === "jour" ? 1 : 7));
              setJour(d);
            }}
          >
            <ChevronRight className="h-4 w-4" />
          </Button>
          <Button
            variant="ghost"
            onClick={() => {
              const d = new Date();
              d.setHours(0, 0, 0, 0);
              setJour(vue === "semaine" ? debutSemaineLocal(d) : d);
            }}
          >
            Aujourd'hui
          </Button>
        </div>
        <h1 className="text-lg font-semibold first-letter:uppercase">{titreJour}</h1>
        <div className="ml-auto flex items-center gap-2">
          {vue === "semaine" && (
            <Select
              value={employeSemaine || employes[0]?.id || ""}
              onValueChange={setEmployeSemaine}
            >
              <SelectTrigger className="w-40">
                <SelectValue placeholder="Employé" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="tous">Tous</SelectItem>
                {employes.map((e) => (
                  <SelectItem key={e.id} value={e.id}>
                    {e.nom}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}

          <Tabs
            value={vue}
            onValueChange={(v) => {
              const next = v as "jour" | "semaine";
              setVue(next);
              if (next === "semaine") {
                setJour(debutSemaineLocal(jour));
                return;
              }
              // Retour à la journée : aujourd'hui s'il est dans la semaine affichée,
              // et non le lundi.
              const ajd = new Date();
              ajd.setHours(0, 0, 0, 0);
              if (ajd >= jour && ajd < finPeriode) setJour(ajd);
            }}
          >
            <TabsList>
              <TabsTrigger value="jour">Jour</TabsTrigger>
              <TabsTrigger value="semaine">Semaine</TabsTrigger>
            </TabsList>
          </Tabs>
        </div>
      </div>

      {employes.length === 0 ? (
        <div className="card-soft p-6 text-sm text-muted-foreground">
          Ajoutez vos employés dans l'onglet Admin pour afficher l'agenda.
        </div>
      ) : (
        <div className="card-soft overflow-x-auto p-3">
          <div className="flex min-w-max">
            <div className="w-14 shrink-0 pt-9">
              {creneaux.map((m) => (
                <div key={m} style={{ height: ROW }} className="relative">
                  {m % 60 === 0 && (
                    <span className="absolute -top-2 right-2 text-xs text-muted-foreground">
                      {String(Math.floor(m / 60)).padStart(2, "0")}:00
                    </span>
                  )}
                </div>
              ))}
            </div>
            {colonnes.map((col, ci) => (
              <div
                key={`${col.id}-${ci}`}
                ref={vue === "semaine" && estAujourdhui(col.date) ? montrerColonne : undefined}
                className="w-40 shrink-0 border-l border-border px-1"
              >
                <div className="sticky top-0 mb-1 truncate pb-2 text-center text-sm font-medium capitalize">
                  {vue === "semaine" && estAujourdhui(col.date) ? (
                    <span className="rounded-full bg-foreground px-3 py-1 text-background">
                      {col.libelle}
                    </span>
                  ) : (
                    col.libelle
                  )}
                </div>
                <div className="relative">
                  {creneaux.map((m) => (
                    <div
                      key={m}
                      style={{ height: ROW }}
                      onClick={() =>
                        setCreation({
                          employeId: col.id === "tous" ? (employes[0]?.id ?? "") : col.id,
                          date: col.date,
                          minutes: m,
                        })
                      }
                      onDragOver={(e) => e.preventDefault()}
                      onDrop={(e) => {
                        const id = e.dataTransfer.getData("text/plain");
                        if (!id) return;
                        // En vue « Tous », la colonne ne désigne pas un
                        // collaborateur : on conserve celui du rendez-vous.
                        const cible =
                          col.id === "tous"
                            ? (rdvs.find((r) => r.id === id)?.employe_id ?? employes[0]?.id ?? "")
                            : col.id;
                        deplacer(id, cible, col.date, m);
                      }}
                      className={`cursor-pointer transition-colors hover:bg-secondary ${
                        m % 60 === 0 ? "border-t border-border" : "border-t border-border/40"
                      }`}
                    />
                  ))}
                  {rdvDeColonne(col).map((r, _ri, liste) => {
                    const d = new Date(r.debut);
                    const top = ((d.getHours() * 60 + d.getMinutes() - minH * 60) / 15) * ROW;
                    const debut = d.getTime();
                    const fin = debut + r.duree_min * 60000;
                    // En vue « Tous », plusieurs collaborateurs partagent la
                    // même colonne : on répartit les blocs qui se chevauchent
                    // côte à côte pour que tout reste lisible.
                    const chevauchants =
                      col.id === "tous"
                        ? liste.filter((o) => {
                            const od = new Date(o.debut).getTime();
                            return od < fin && od + o.duree_min * 60000 > debut;
                          })
                        : [r];
                    const index = Math.max(chevauchants.indexOf(r), 0);
                    const largeur = 100 / Math.max(chevauchants.length, 1);
                    // En vue jour, une colonne = un collaborateur : sa couleur
                    // distingue les intervenants d'un coup d'œil. En vue semaine
                    // par collaborateur, ou pour un pro seul, la couleur de
                    // prestation renseigne plus.
                    const couleur =
                      ((vue === "jour" && employes.length > 1) || col.id === "tous"
                        ? employes.find((e) => e.id === r.employe_id)?.couleur
                        : r.prestations?.couleur) ??
                      r.prestations?.couleur ??
                      "#C9A227";
                    return (
                      <button
                        key={r.id}
                        draggable
                        onDragStart={(e) => e.dataTransfer.setData("text/plain", r.id)}
                        onClick={() => setDetail(r)}
                        style={{
                          top,
                          height: (r.duree_min / 15) * ROW - 2,
                          left: `${index * largeur}%`,
                          width: `${largeur}%`,
                          borderLeft: `4px solid ${couleur}`,
                          backgroundColor: `${couleur}22`,
                        }}
                        className="absolute overflow-hidden rounded-md px-2 py-1 text-left text-xs leading-tight"
                      >

                        <span className="block truncate font-semibold">
                          {r.proches
                            ? `${r.proches.prenom} ${r.proches.nom}`
                            : (r.clients?.nom ?? "Client")}
                        </span>

                        <span className="block truncate text-muted-foreground">
                          {col.id === "tous"
                            ? (employes.find((e) => e.id === r.employe_id)?.nom ??
                              r.prestations?.nom)
                            : r.prestations?.nom}
                        </span>

                        <span className="flex flex-wrap items-center gap-1">
                          {r.origine === "en_ligne" && (
                            <span className="rounded-full bg-gold-soft px-1.5 text-[10px] font-medium text-gold-foreground">
                              En ligne
                            </span>
                          )}
                          {r.statut !== "a_venir" && (
                            <span className="truncate text-[10px] uppercase text-muted-foreground">
                              {STATUTS.find((s) => s.value === r.statut)?.label ??
                                (r.statut === "en_attente_paiement"
                                  ? "Attente paiement"
                                  : r.statut === "en_attente_validation"
                                    ? "À valider"
                                    : r.statut)}
                            </span>
                          )}
                        </span>

                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {creation && (
        <DialogCreation
          creation={creation}
          onClose={() => setCreation(null)}
          salonId={salonId!}
          employes={employes}
          prestations={prestations}
          clients={clients}
          acompteAuto={(prix: number) => calculAcompte(prix, ctx?.parametres ?? null)}
        />
      )}
      {detail && (
        <DialogDetail
          rdv={detail}
          onClose={() => setDetail(null)}
          prestations={prestations}
          employes={employes}
          monEmployeId={ctx?.employe?.id ?? null}
          delaiAnnulation={ctx?.parametres?.delai_annulation_h ?? 24}
        />
      )}
    </AppShell>
  );
}

/** Boutons Accepter / Refuser, partagés par la liste des demandes et la fiche. */
function ReponseDemande({ rdvId, onFait }: { rdvId: string; onFait?: () => void }) {
  const queryClient = useQueryClient();
  const [envoi, setEnvoi] = useState(false);

  async function repondre(decision: "accepter" | "refuser") {
    if (
      decision === "refuser" &&
      !window.confirm("Refuser cette demande ? Le créneau redeviendra libre.")
    )
      return;
    setEnvoi(true);
    try {
      await deciderRdvFn({ data: { rdvId, decision } });
      toast.success(decision === "accepter" ? "Rendez-vous confirmé" : "Demande refusée");
      onFait?.();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "La réponse n'a pas pu être enregistrée");
    } finally {
      setEnvoi(false);
      queryClient.invalidateQueries({ queryKey: ["rdv"] });
      queryClient.invalidateQueries({ queryKey: ["demandes"] });
    }
  }

  return (
    <div className="flex gap-2">
      <Button size="sm" disabled={envoi} onClick={() => void repondre("accepter")}>
        Accepter
      </Button>
      <Button
        size="sm"
        variant="outline"
        disabled={envoi}
        onClick={() => void repondre("refuser")}
      >
        Refuser
      </Button>
    </div>
  );
}

/** Demandes en attente, quel que soit le jour affiché : aucune ne doit être oubliée. */
function DemandesAValider({ salonId }: { salonId: string }) {
  const { data: demandes = [] } = useQuery({
    queryKey: ["demandes", salonId],
    refetchInterval: 60_000,
    retry: false,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("rdv")
        .select("id, debut, clients(nom, telephone), prestations(nom), employes(nom)")
        .eq("salon_id", salonId)
        .eq("statut", "en_attente_validation")
        .gte("debut", new Date().toISOString())
        .order("debut");
      if (error) throw error;
      return data;
    },
  });
  if (!demandes.length) return null;
  return (
    <section className="card-soft mb-4 overflow-hidden" aria-label="Demandes à valider">
      <h2 className="bg-gold-soft px-5 py-3 font-semibold text-gold-foreground">
        {demandes.length > 1 ? `${demandes.length} demandes à valider` : "1 demande à valider"}
      </h2>
      <ul className="divide-y divide-border">
        {demandes.map((d) => (
          <li key={d.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-3">
            <div className="min-w-48 flex-1">
              <p className="font-medium">{d.clients?.nom ?? "Client"}</p>
              <p className="text-sm text-muted-foreground">
                {d.prestations?.nom}, {dateFR(d.debut)} à {heureFR(d.debut)}
              </p>
              {d.clients?.telephone && (
                <a href={`tel:${d.clients.telephone}`} className="text-sm underline">
                  {d.clients.telephone}
                </a>
              )}
            </div>
            <ReponseDemande rdvId={d.id} />
          </li>
        ))}
      </ul>
    </section>
  );
}

const estAujourdhui = (d: Date) => dateISO(d) === dateISO(new Date());

/** Sur téléphone la semaine déborde : on amène la colonne du jour à l'écran. */
function montrerColonne(el: HTMLDivElement | null) {
  const zone = el?.closest(".overflow-x-auto");
  if (el && zone) zone.scrollLeft = Math.max(0, el.offsetLeft - zone.clientWidth / 2 + 80);
}

function debutSemaineLocal(d: Date) {
  const r = new Date(d);
  r.setDate(r.getDate() - jourIndex(r));
  r.setHours(0, 0, 0, 0);
  return r;
}

type Employe = { id: string; nom: string };
type Prestation = {
  id: string;
  nom: string;
  prix: number;
  duree_min: number;
  categorie_id: string | null;
};
type ClientLeger = { id: string; nom: string; telephone: string | null };

function DialogCreation({
  creation,
  onClose,
  salonId,
  employes,
  prestations,
  clients,
  acompteAuto,
}: {
  creation: { employeId: string; date: Date; minutes: number };
  onClose: () => void;
  salonId: string;
  employes: Employe[];
  prestations: Prestation[];
  clients: ClientLeger[];
  acompteAuto: (prix: number) => number;
}) {
  const queryClient = useQueryClient();
  const [recherche, setRecherche] = useState("");
  const [clientId, setClientId] = useState<string>("");
  const [nouveauNom, setNouveauNom] = useState("");
  const [nouveauTel, setNouveauTel] = useState("");
  const [prestationId, setPrestationId] = useState<string>(prestations[0]?.id ?? "");
  const [employeId, setEmployeId] = useState(creation.employeId);
  const [heure, setHeure] = useState(
    `${String(Math.floor(creation.minutes / 60)).padStart(2, "0")}:${String(
      creation.minutes % 60,
    ).padStart(2, "0")}`,
  );
  const [enCours, setEnCours] = useState(false);
  const abonnement = useDialogAbonnement();

  const resultats = recherche.trim()
    ? clients
        .filter(
          (c) =>
            c.nom.toLowerCase().includes(recherche.toLowerCase()) ||
            (c.telephone ?? "").includes(recherche),
        )
        .slice(0, 6)
    : [];
  const clientChoisi = clients.find((c) => c.id === clientId);
  const prestation = prestations.find((p) => p.id === prestationId);

  async function enregistrer() {
    if (!prestation) { toast.error("Choisissez une prestation"); return; }
    setEnCours(true);
    try {
      let idClient = clientId;
      if (!idClient) {
        if (!nouveauNom.trim()) throw new Error("Renseignez un client");
        const { data, error } = await supabase
          .from("clients")
          .insert({ salon_id: salonId, nom: nouveauNom.trim(), telephone: nouveauTel || null })
          .select()
          .single();
        if (error) throw error;
        idClient = data.id;
      }
      const [h, m] = heure.split(":").map(Number);
      const debut = new Date(creation.date);
      debut.setHours(h ?? 9, m ?? 0, 0, 0);

      const { error } = await supabase.from("rdv").insert({
        salon_id: salonId,
        client_id: idClient,
        employe_id: employeId,
        prestation_id: prestation.id,
        debut: debut.toISOString(),
        duree_min: prestation.duree_min,
        acompte: acompteAuto(Number(prestation.prix)),
      });
      if (error) throw error;
      queryClient.invalidateQueries({ queryKey: ["rdv"] });
      queryClient.invalidateQueries({ queryKey: ["clients"] });
      toast.success("Rendez-vous créé");
      onClose();
    } catch (error) {
      if (!abonnement.depuisErreur(error)) {
        toast.error(error instanceof Error ? error.message : "Erreur");
      }
    } finally {
      setEnCours(false);
    }
  }

  return (
    <>
    {abonnement.dialog}
    <Dialog open onOpenChange={onClose}>
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Nouveau rendez-vous</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-2">
            <Label>Client</Label>
            {clientChoisi ? (
              <div className="flex items-center justify-between rounded-md bg-secondary px-3 py-2 text-sm">
                <span>
                  {clientChoisi.nom}
                  {clientChoisi.telephone ? ` — ${clientChoisi.telephone}` : ""}
                </span>
                <Button variant="ghost" size="sm" onClick={() => setClientId("")}>
                  Changer
                </Button>
              </div>
            ) : (
              <>
                <Input
                  placeholder="Rechercher un client (nom ou téléphone)"
                  value={recherche}
                  onChange={(e) => setRecherche(e.target.value)}
                />
                {resultats.length > 0 && (
                  <div className="divide-y divide-border rounded-md border border-border">
                    {resultats.map((c) => (
                      <button
                        key={c.id}
                        onClick={() => {
                          setClientId(c.id);
                          setRecherche("");
                        }}
                        className="block w-full px-3 py-2 text-left text-sm hover:bg-secondary"
                      >
                        {c.nom}
                        {c.telephone ? ` — ${c.telephone}` : ""}
                      </button>
                    ))}
                  </div>
                )}
                <div className="grid grid-cols-2 gap-2">
                  <Input
                    placeholder="Nouveau : nom"
                    value={nouveauNom}
                    onChange={(e) => setNouveauNom(e.target.value)}
                  />
                  <Input
                    placeholder="Téléphone"
                    value={nouveauTel}
                    onChange={(e) => setNouveauTel(e.target.value)}
                  />
                </div>
              </>
            )}
          </div>

          <div className="space-y-2">
            <Label>Prestation</Label>
            <Select value={prestationId} onValueChange={setPrestationId}>
              <SelectTrigger>
                <SelectValue placeholder="Choisir" />
              </SelectTrigger>
              <SelectContent>
                {prestations.map((p) => (
                  <SelectItem key={p.id} value={p.id}>
                    {p.nom} — {p.duree_min} min — {euro(Number(p.prix))}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label>Employé</Label>
              <Select value={employeId} onValueChange={setEmployeId}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {employes.map((e) => (
                    <SelectItem key={e.id} value={e.id}>
                      {e.nom}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="heure">Heure</Label>
              <Input
                id="heure"
                type="time"
                step={300}
                value={heure}
                onChange={(e) => setHeure(e.target.value)}
              />
            </div>
          </div>

          {prestation && (
            <p className="text-sm text-muted-foreground">
              Durée bloquée : {prestation.duree_min} min · Acompte :{" "}
              {euro(acompteAuto(Number(prestation.prix)))}
            </p>
          )}

          <Button className="w-full" onClick={enregistrer} disabled={enCours}>
            Enregistrer le rendez-vous
          </Button>
        </div>
      </DialogContent>
    </Dialog>
    </>
  );
}

function DialogDetail({
  rdv,
  onClose,
  prestations,
  employes,
  monEmployeId,
  delaiAnnulation,
}: {
  rdv: {
    id: string;
    salon_id: string;
    client_id: string | null;
    employe_id: string;
    prestation_id: string | null;
    debut: string;
    duree_min: number;
    statut: StatutRdv;
    acompte: number;
    clients: { nom: string; telephone: string | null } | null;
    prestations: { nom: string; couleur: string; prix: number; duree_min: number } | null;
    proches?: { prenom: string; nom: string } | null;

  };
  onClose: () => void;
  prestations: Prestation[];
  employes: Employe[];
  monEmployeId: string | null;
  delaiAnnulation: number;
}) {
  const queryClient = useQueryClient();
  const [prestationId, setPrestationId] = useState(rdv.prestation_id ?? "");
  const [employeId, setEmployeId] = useState(rdv.employe_id);
  const [heure, setHeure] = useState(
    new Date(rdv.debut).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" }),
  );
  const [encaisser, setEncaisser] = useState(false);
  const [moyen, setMoyen] = useState<MoyenPaiement>("cb");
  const mobile = useIsMobile();

  const prix = Number(rdv.prestations?.prix ?? 0);
  const solde = Math.max(prix - Number(rdv.acompte ?? 0), 0);

  function rafraichir() {
    queryClient.invalidateQueries({ queryKey: ["rdv"] });
    queryClient.invalidateQueries({ queryKey: ["encaissements"] });
  }

  async function enregistrer() {
    const presta = prestations.find((p) => p.id === prestationId);
    const [h, m] = heure.split(":").map(Number);
    const debut = new Date(rdv.debut);
    debut.setHours(h ?? 9, m ?? 0, 0, 0);
    const { error } = await supabase
      .from("rdv")
      .update({
        prestation_id: prestationId || null,
        employe_id: employeId,
        debut: debut.toISOString(),
        duree_min: presta?.duree_min ?? rdv.duree_min,
      })
      .eq("id", rdv.id);
    if (error) { toast.error(error.message); return; }
    toast.success("Rendez-vous modifié");
    rafraichir();
    onClose();
  }

  async function changerStatut(statut: StatutRdv) {
    // L'annulation passe par le serveur, qui prévient le client.
    if (statut === "annule") {
      if (!window.confirm("Annuler ce rendez-vous ?")) return;
      try {
        await deciderRdvFn({ data: { rdvId: rdv.id, decision: "annuler" } });
        rafraichir();
        onClose();
      } catch (e) {
        toast.error(e instanceof Error ? e.message : "Annulation impossible");
      }
      return;
    }
    const { error } = await supabase.from("rdv").update({ statut }).eq("id", rdv.id);
    if (error) { toast.error(error.message); return; }
    rafraichir();
    onClose();
  }

  async function validerEncaissement() {
    const { error } = await supabase.from("encaissements").insert({
      salon_id: rdv.salon_id,
      employe_id: rdv.employe_id || monEmployeId,
      rdv_id: rdv.id,
      client_id: rdv.client_id,
      montant: solde,
      moyen,
      lignes: [{ nom: rdv.prestations?.nom ?? "Prestation", prix }],
    });
    if (error) { toast.error(error.message); return; }
    await supabase.from("rdv").update({ statut: "venu" }).eq("id", rdv.id);
    toast.success(`Encaissé ${euro(solde)}`);
    rafraichir();
    onClose();
  }

  const heuresAvant = (new Date(rdv.debut).getTime() - Date.now()) / 3600000;

  return (
    <Sheet open onOpenChange={onClose}>
      <SheetContent
        side={mobile ? "bottom" : "right"}
        className={
          mobile
            ? "h-dvh overflow-y-auto bg-background p-4 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1.5rem,env(safe-area-inset-bottom))] [&>button]:top-[max(1rem,env(safe-area-inset-top))]"
            : "w-full overflow-y-auto bg-background p-5 sm:max-w-lg"
        }
      >
        <SheetHeader className="mb-4 pr-8 text-left">
          <SheetTitle>{rdv.clients?.nom ?? "Rendez-vous"}</SheetTitle>
          <SheetDescription>
            {rdv.proches
              ? `Rendez-vous pour ${rdv.proches.prenom} ${rdv.proches.nom}`
              : "Rendez-vous et fiche client"}
          </SheetDescription>
        </SheetHeader>


        {encaisser ? (
          <div className="card-soft space-y-4 p-5">
            <div className="rounded-lg bg-secondary p-4 text-sm">
              <div className="flex justify-between">
                <span>{rdv.prestations?.nom}</span>
                <span>{euro(prix)}</span>
              </div>
              {Number(rdv.acompte) > 0 && (
                <div className="mt-1 flex justify-between text-muted-foreground">
                  <span>Acompte déjà versé</span>
                  <span>− {euro(Number(rdv.acompte))}</span>
                </div>
              )}
              <div className="mt-2 flex justify-between border-t border-border pt-2 text-base font-semibold">
                <span>Solde à encaisser</span>
                <span>{euro(solde)}</span>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {MOYENS.map((m) => (
                <Button
                  key={m.value}
                  variant={moyen === m.value ? "default" : "outline"}
                  className="h-14 text-base"
                  onClick={() => setMoyen(m.value)}
                >
                  {m.label}
                </Button>
              ))}
            </div>
            <Button className="h-14 w-full text-base" onClick={validerEncaissement}>
              Valider l'encaissement
            </Button>
            <Button variant="ghost" className="w-full" onClick={() => setEncaisser(false)}>
              Retour
            </Button>
          </div>
        ) : (
          <div className="card-soft space-y-4 p-5">
            <p className="text-sm text-muted-foreground">
              {heureFR(rdv.debut)} · {rdv.duree_min} min ·{" "}
              {rdv.clients?.telephone ?? "sans téléphone"}
            </p>
            <div className="space-y-2">
              <Label>Prestation</Label>
              <Select value={prestationId} onValueChange={setPrestationId}>
                <SelectTrigger>
                  <SelectValue placeholder="Choisir" />
                </SelectTrigger>
                <SelectContent>
                  {prestations.map((p) => (
                    <SelectItem key={p.id} value={p.id}>
                      {p.nom} — {p.duree_min} min
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <Label>Employé</Label>
                <Select value={employeId} onValueChange={setEmployeId}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {employes.map((e) => (
                      <SelectItem key={e.id} value={e.id}>
                        {e.nom}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="h-detail">Heure</Label>
                <Input
                  id="h-detail"
                  type="time"
                  step={300}
                  value={heure}
                  onChange={(e) => setHeure(e.target.value)}
                />
              </div>
            </div>
            {rdv.statut === "en_attente_validation" ? (
              <div className="space-y-2 rounded-xl bg-gold-soft p-4">
                <p className="text-sm font-medium">Ce client attend votre réponse.</p>
                <ReponseDemande rdvId={rdv.id} onFait={onClose} />
              </div>
            ) : (
              <div className="space-y-2">
                <Label>Statut</Label>
                <div className="flex flex-wrap gap-2">
                  {STATUTS.map((s) => (
                    <Button
                      key={s.value}
                      size="sm"
                      variant={rdv.statut === s.value ? "default" : "outline"}
                      onClick={() => changerStatut(s.value)}
                    >
                      {s.label}
                    </Button>
                  ))}
                </div>
              </div>
            )}
            {heuresAvant > 0 && heuresAvant < delaiAnnulation && (
              <p className="text-sm text-destructive">
                Annulation hors délai ({delaiAnnulation} h) : l'acompte reste dû.
              </p>
            )}
            <div className="flex flex-col gap-2">
              <Button className="h-12" onClick={() => setEncaisser(true)}>
                Terminer et encaisser
              </Button>
              <Button variant="outline" onClick={enregistrer}>
                Enregistrer les modifications
              </Button>
            </div>
          </div>
        )}

        {!encaisser && rdv.client_id && (
          <div className="mt-4">
            <h3 className="mb-2 text-sm font-semibold text-muted-foreground">Fiche client</h3>
            <FicheClientContenu clientId={rdv.client_id} notesEnPremier />
          </div>
        )}
        <Button variant="outline" className="mt-4 h-12 w-full" onClick={onClose}>
          Fermer
        </Button>
      </SheetContent>
    </Sheet>
  );
}

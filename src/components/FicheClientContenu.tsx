import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useContexte } from "@/components/AppShell";
import { dateFR, euro, heureFR, STATUTS } from "@/lib/hairtrack";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";
import { Lock, Mail, Phone } from "lucide-react";

/**
 * Fiche client : coordonnées, notes internes et historique.
 * Utilisée sur la page Clients et dans le panneau d'un rendez-vous de l'agenda.
 * Les notes ne sortent jamais de l'espace pro (aucune page publique ne les lit).
 */
export function FicheClientContenu({
  clientId,
  notesEnPremier = false,
}: {
  clientId: string;
  notesEnPremier?: boolean;
}) {
  const queryClient = useQueryClient();
  const { data: ctx } = useContexte();
  const gerant = ctx?.employe?.role === "gerant";
  const [notes, setNotes] = useState("");
  const [envoi, setEnvoi] = useState(false);

  const { data, isLoading } = useQuery({
    queryKey: ["client", clientId],
    queryFn: async () => {
      const [{ data: client }, { data: rdvs }, { data: encaissements }] = await Promise.all([
        supabase.from("clients").select("*").eq("id", clientId).maybeSingle(),
        supabase
          .from("rdv")
          .select("*, prestations(nom, prix), employes(nom), proches(prenom, nom)")
          .eq("client_id", clientId)
          .order("debut", { ascending: false }),
        supabase.from("encaissements").select("montant, rdv_id").eq("client_id", clientId),
      ]);
      return { client: client ?? null, rdvs: rdvs ?? [], encaissements: encaissements ?? [] };
    },
  });

  useEffect(() => {
    if (data?.client) setNotes(data.client.notes ?? "");
  }, [data?.client]);

  if (isLoading) return <p className="text-sm text-muted-foreground">Chargement de la fiche…</p>;
  if (!data?.client)
    return (
      <p className="card-soft p-5 text-sm text-muted-foreground">
        Vous n'avez pas accès à la fiche de ce client.
      </p>
    );

  const client = data.client;
  const totalDepense = data.encaissements.reduce((s, e) => s + Number(e.montant), 0);
  const encaisseParRdv = new Map<string, number>();
  for (const e of data.encaissements)
    if (e.rdv_id) encaisseParRdv.set(e.rdv_id, (encaisseParRdv.get(e.rdv_id) ?? 0) + Number(e.montant));
  const modifie = notes !== (client.notes ?? "");

  async function enregistrerNotes() {
    setEnvoi(true);
    const { error } = await supabase.from("clients").update({ notes }).eq("id", clientId);
    setEnvoi(false);
    if (error) {
      toast.error("Les notes n'ont pas pu être enregistrées.");
      return;
    }
    toast.success("Notes enregistrées");
    queryClient.invalidateQueries({ queryKey: ["client", clientId] });
    queryClient.invalidateQueries({ queryKey: ["clients"] });
  }

  const blocNotes = (
    <div className="card-soft p-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-muted-foreground">Notes</h2>
        <span className="inline-flex items-center gap-1 rounded-full bg-secondary px-2 py-0.5 text-xs text-muted-foreground">
          <Lock className="h-3 w-3" /> Internes, jamais visibles par le client
        </span>
      </div>
      {gerant ? (
        <>
          <Textarea
            rows={4}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            aria-label="Notes sur le client"
            placeholder="Préférences, allergies, formule de couleur…"
            className="text-base"
          />
          <Button className="mt-3" onClick={enregistrerNotes} disabled={envoi || !modifie}>
            Enregistrer les notes
          </Button>
        </>
      ) : (
        <p className="whitespace-pre-wrap text-sm">
          {client.notes?.trim() ? client.notes : "Aucune note pour ce client."}
        </p>
      )}
    </div>
  );

  const blocHistorique = (
    <div className="card-soft divide-y divide-border">
      <h2 className="px-5 py-3 text-sm font-semibold text-muted-foreground">
        Historique des rendez-vous
      </h2>
      {data.rdvs.length === 0 && (
        <p className="px-5 py-6 text-sm text-muted-foreground">Aucun rendez-vous.</p>
      )}
      {data.rdvs.map((r) => (
        <div key={r.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-5 py-3">
          <div className="min-w-0">
            <p className="truncate text-sm font-medium">
              {r.prestations?.nom ?? "Prestation"}
              {r.proches && (
                <span className="ml-2 rounded-full bg-secondary px-2 py-0.5 text-xs font-normal">
                  Pour {r.proches.prenom} {r.proches.nom}
                </span>
              )}
            </p>
            <p className="text-xs text-muted-foreground">
              {dateFR(r.debut)} à {heureFR(r.debut)} · {r.employes?.nom ?? "—"}
            </p>
          </div>
          <div className="flex shrink-0 flex-col items-end gap-1">
            <span className="text-sm font-medium">
              {euro(encaisseParRdv.get(r.id) ?? Number(r.prestations?.prix ?? 0))}
            </span>
            <span className="rounded-full bg-secondary px-2 py-0.5 text-xs">
              {STATUTS.find((s) => s.value === r.statut)?.label ?? "En attente"}
            </span>
          </div>
        </div>
      ))}
    </div>
  );

  return (
    <div className="space-y-4">
      <div className="card-soft p-5">
        <h2 className="text-xl font-semibold">{client.nom}</h2>
        <div className="mt-2 flex flex-col gap-1 text-sm">
          {client.telephone ? (
            <a href={`tel:${client.telephone}`} className="inline-flex items-center gap-2 underline-offset-4 hover:underline">
              <Phone className="h-4 w-4 text-muted-foreground" /> {client.telephone}
            </a>
          ) : (
            <span className="inline-flex items-center gap-2 text-muted-foreground">
              <Phone className="h-4 w-4" /> Pas de téléphone
            </span>
          )}
          {client.email && (
            <a href={`mailto:${client.email}`} className="inline-flex min-w-0 items-center gap-2 underline-offset-4 hover:underline">
              <Mail className="h-4 w-4 shrink-0 text-muted-foreground" />
              <span className="truncate">{client.email}</span>
            </a>
          )}
        </div>
        <p className="mt-4 text-sm">
          Total dépensé :{" "}
          <span className="text-lg font-semibold text-gold-foreground">{euro(totalDepense)}</span>
        </p>
      </div>
      {notesEnPremier ? (
        <>
          {blocNotes}
          {blocHistorique}
        </>
      ) : (
        <>
          {blocHistorique}
          {blocNotes}
        </>
      )}
    </div>
  );
}

// Point unique qui prévient la pro (notification) et le client (mail, SMS).
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { prevenirClient, type EvenementClient } from "./messages.server";
import { envoyerAuxComptes } from "./push.server";

const TITRES_PRO: Partial<Record<EvenementClient, string>> = {
  confirme: "Nouveau rendez-vous en ligne",
  demande: "Demande à valider",
  annule_client: "Rendez-vous annulé",
};

/** N'échoue jamais : un message perdu ne doit pas faire perdre un rendez-vous. */
export async function annoncerRdv(token: string, evenement: EvenementClient): Promise<void> {
  try {
    const { data: rdv } = await supabaseAdmin
      .from("rdv")
      .select(
        "debut, clients(nom, email, telephone), prestations(nom), employes(user_id), salons(nom, adresse, telephone, gerant_user_id)",
      )
      .eq("annulation_token", token)
      .maybeSingle();
    if (!rdv) return;
    const prestation = rdv.prestations?.nom ?? "Prestation";
    const titre = TITRES_PRO[evenement];
    const ids = [rdv.salons?.gerant_user_id, rdv.employes?.user_id].filter(
      (id): id is string => !!id,
    );
    const quand = new Date(rdv.debut).toLocaleString("fr-FR", {
      timeZone: "Europe/Paris",
      weekday: "long",
      day: "numeric",
      month: "long",
      hour: "2-digit",
      minute: "2-digit",
    });
    await Promise.allSettled([
      titre
        ? envoyerAuxComptes([...new Set(ids)], {
            titre,
            corps: `${rdv.clients?.nom ?? "Client"} · ${prestation} · ${quand}`,
            url: "/agenda",
          })
        : null,
      prevenirClient(evenement, {
        clientNom: rdv.clients?.nom ?? "",
        email: rdv.clients?.email ?? null,
        telephone: rdv.clients?.telephone ?? null,
        salon: rdv.salons?.nom ?? "votre salon",
        adresse: rdv.salons?.adresse ?? null,
        telephoneSalon: rdv.salons?.telephone ?? null,
        prestation,
        debut: rdv.debut,
        token,
      }),
    ]);
  } catch (erreur) {
    console.error("[annonce] message de rendez-vous ignoré", erreur);
  }
}

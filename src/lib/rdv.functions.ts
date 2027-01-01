import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

type Decision = "accepter" | "refuser" | "annuler";

/**
 * Réponse du salon : accepter ou refuser une demande, annuler un rendez-vous.
 * L'écriture passe par les droits du pro connecté ; le client est ensuite prévenu.
 */
export const deciderRdvFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: { rdvId: string; decision: Decision }) => {
    if (!["accepter", "refuser", "annuler"].includes(data.decision))
      throw new Error("Décision inconnue.");
    return { rdvId: String(data.rdvId), decision: data.decision };
  })
  .handler(async ({ data, context }) => {
    let requete = context.supabase
      .from("rdv")
      .update({ statut: data.decision === "accepter" ? "a_venir" : "annule" })
      .eq("id", data.rdvId);
    requete =
      data.decision === "annuler"
        ? requete.neq("statut", "annule")
        : requete.eq("statut", "en_attente_validation");
    const { data: rdv, error } = await requete.select("annulation_token, debut").maybeSingle();
    if (error) throw new Error(error.message);
    if (!rdv) throw new Error("Ce rendez-vous a déjà été traité ou annulé.");

    // Inutile d'écrire au client pour un rendez-vous déjà passé.
    if (new Date(rdv.debut).getTime() > Date.now()) {
      const { annoncerRdv } = await import("./annonces.server");
      await annoncerRdv(
        rdv.annulation_token,
        data.decision === "accepter"
          ? "accepte"
          : data.decision === "refuser"
            ? "refuse"
            : "annule_salon",
      );
    }
    return { ok: true as const };
  });

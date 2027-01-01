import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { envoyerPush } from "./webpush.server";

export type ChargePush = { titre: string; corps: string; url: string };

/** Envoie une notification à tous les appareils abonnés des comptes indiqués. */
async function envoyerAuxComptes(ids: string[], charge: ChargePush): Promise<number> {
  if (!ids.length) return 0;
  const { data: abonnements } = await supabaseAdmin
    .from("push_subscriptions")
    .select("id, endpoint, p256dh, auth")
    .in("user_id", ids);

  let envoyes = 0;
  await Promise.all(
    (abonnements ?? []).map(async (a) => {
      try {
        const statut = await envoyerPush(a, charge);
        if (statut === 404 || statut === 410) {
          await supabaseAdmin.from("push_subscriptions").delete().eq("id", a.id);
        } else if (statut < 300) {
          envoyes++;
        } else {
          console.error(`[push] service push a répondu ${statut}`);
        }
      } catch (erreur) {
        console.error("[push] envoi impossible", erreur);
      }
    }),
  );
  return envoyes;
}

/** Envoie une notification push à tous les super-administrateurs abonnés. */
export async function notifierSuperAdmins(charge: ChargePush): Promise<number> {
  try {
    const { data: admins } = await supabaseAdmin.from("super_admins").select("user_id");
    return await envoyerAuxComptes(
      (admins ?? []).map((a) => a.user_id),
      charge,
    );
  } catch (erreur) {
    // Une notification ne doit jamais faire échouer l'action métier.
    console.error("[push] notification super-admin ignorée", erreur);
    return 0;
  }
}

/**
 * Prévient le gérant et le praticien concerné d'une réservation en ligne
 * confirmée ou annulée. N'échoue jamais : le rendez-vous passe avant la notification.
 */
export async function notifierRdvEnLigne(
  annulationToken: string,
  evenement: "nouveau" | "annule",
): Promise<number> {
  try {
    const { data: rdv } = await supabaseAdmin
      .from("rdv")
      .select("debut, clients(nom), prestations(nom), employes(user_id), salons(gerant_user_id)")
      .eq("annulation_token", annulationToken)
      .maybeSingle();
    if (!rdv) return 0;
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
    return await envoyerAuxComptes([...new Set(ids)], {
      titre: evenement === "nouveau" ? "Nouveau rendez-vous en ligne" : "Rendez-vous annulé",
      corps: `${rdv.clients?.nom ?? "Client"} · ${rdv.prestations?.nom ?? "Prestation"} · ${quand}`,
      url: "/agenda",
    });
  } catch (erreur) {
    console.error("[push] notification de rendez-vous ignorée", erreur);
    return 0;
  }
}

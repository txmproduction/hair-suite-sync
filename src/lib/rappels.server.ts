// Rappels de la veille, déclenchés toutes les 15 minutes par la base (pg_cron).
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { annoncerRdv } from "./annonces.server";
import { messagesActifs } from "./messages.server";

const HEURE = 3_600_000;
const PAR_PASSAGE = 40;

/** Heure de Paris, pour ne jamais écrire à un client la nuit. */
export function heureConvenable(d: Date): boolean {
  const h = Number(
    new Intl.DateTimeFormat("fr-FR", {
      hour: "2-digit",
      hourCycle: "h23",
      timeZone: "Europe/Paris",
    })
      .formatToParts(d)
      .find((p) => p.type === "hour")?.value,
  );
  return h >= 9 && h < 20;
}

/** Pris moins de 26 h avant : la confirmation vient d'arriver, un rappel ferait doublon. */
export const merite = (rdv: { debut: string; created_at: string }) =>
  new Date(rdv.debut).getTime() - new Date(rdv.created_at).getTime() > 26 * HEURE;

export async function envoyerRappels(maintenant = new Date()): Promise<void> {
  if (!messagesActifs() || !heureConvenable(maintenant)) return;
  const { data, error } = await supabaseAdmin
    .from("rdv")
    .select("id, annulation_token, debut, created_at")
    .eq("statut", "a_venir")
    .is("rappel_envoye_le", null)
    .gt("debut", new Date(maintenant.getTime() + 2 * HEURE).toISOString())
    .lte("debut", new Date(maintenant.getTime() + 24 * HEURE).toISOString())
    .order("debut")
    .limit(500);
  if (error) {
    console.error("[rappels] lecture impossible", error.message);
    return;
  }
  for (const rdv of (data ?? []).filter(merite).slice(0, PAR_PASSAGE)) {
    // Réservé avant l'envoi : deux passages simultanés ne peuvent pas écrire deux fois.
    const { data: pris } = await supabaseAdmin
      .from("rdv")
      .update({ rappel_envoye_le: maintenant.toISOString() })
      .eq("id", rdv.id)
      .eq("statut", "a_venir")
      .is("rappel_envoye_le", null)
      .select("id");
    if (pris?.length) await annoncerRdv(rdv.annulation_token, "rappel");
  }
}

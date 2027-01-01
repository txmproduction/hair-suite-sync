// Mails et SMS aux clients, envoyés par Brevo.
// Inactif tant que les secrets ne sont pas définis :
//   BREVO_API_KEY           clé API Brevo (obligatoire)
//   BREVO_EMAIL_EXPEDITEUR  adresse validée dans Brevo (facultatif, voir EXPEDITEUR)
//   BREVO_SMS_EXPEDITEUR    nom affiché, 3 à 11 lettres ou chiffres (active les SMS, payants)
import { SITE } from "./site";

/** Adresse déjà validée dans le compte Brevo, à remplacer une fois hairtrack.fr validé. */
const EXPEDITEUR = "contact@txmprod.fr";

/** Les messages aux clients sont-ils configurés ? */
export const messagesActifs = () => !!process.env["BREVO_API_KEY"];

export type EvenementClient =
  "confirme" | "demande" | "accepte" | "refuse" | "annule_client" | "annule_salon" | "rappel";

export type InfosMessage = {
  clientNom: string;
  email: string | null;
  telephone: string | null;
  salon: string;
  adresse: string | null;
  telephoneSalon: string | null;
  prestation: string;
  debut: string;
  token: string;
};

const quand = (iso: string) =>
  new Date(iso).toLocaleString("fr-FR", {
    timeZone: "Europe/Paris",
    weekday: "long",
    day: "numeric",
    month: "long",
    hour: "2-digit",
    minute: "2-digit",
  });

const html = (v: string) =>
  v.replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] ?? c,
  );

/** Mobile français ou suisse au format international, sinon null (pas de SMS vers un fixe). */
export function mobileInternational(v: string | null): string | null {
  const n = (v ?? "").replace(/[^\d+]/g, "").replace(/^\+/, "00");
  const fr = /^(?:0033|33)?0?([67]\d{8})$/.exec(n);
  if (fr) return `33${fr[1]}`;
  const ch = /^(?:0041|41)0?(7[5-9]\d{7})$/.exec(n);
  return ch ? `41${ch[1]}` : null;
}

export function composerMessage(e: EvenementClient, i: InfosMessage) {
  const date = quand(i.debut);
  const textes: Record<EvenementClient, { sujet: string; phrase: string; sms: string }> = {
    confirme: {
      sujet: `Rendez-vous confirmé chez ${i.salon}`,
      phrase: "Votre rendez-vous est confirmé.",
      sms: `RDV confirmé chez ${i.salon}, ${date}.`,
    },
    demande: {
      sujet: `Demande de rendez-vous envoyée à ${i.salon}`,
      phrase: `Votre créneau est réservé en attendant la réponse de ${i.salon}. Vous recevrez un message dès qu'elle arrive.`,
      sms: `Demande envoyée à ${i.salon} pour ${date}. Vous recevrez sa réponse.`,
    },
    accepte: {
      sujet: `${i.salon} a accepté votre rendez-vous`,
      phrase: "Votre demande est acceptée : le rendez-vous est confirmé.",
      sms: `RDV accepté par ${i.salon}, ${date}.`,
    },
    refuse: {
      sujet: `${i.salon} n'est pas disponible à cette heure`,
      phrase: "Votre demande n'a pas pu être acceptée. Vous pouvez choisir un autre créneau.",
      sms: `${i.salon} ne peut pas vous recevoir ${date}. Choisissez un autre créneau.`,
    },
    annule_client: {
      sujet: `Rendez-vous annulé chez ${i.salon}`,
      phrase: "Votre annulation est bien enregistrée.",
      sms: `Annulation enregistrée : ${i.salon}, ${date}.`,
    },
    rappel: {
      sujet: `Rappel : votre rendez-vous chez ${i.salon}`,
      phrase: "Votre rendez-vous approche. Un empêchement ? Prévenez le salon dès que possible.",
      sms: `Rappel : RDV chez ${i.salon}, ${date}.`,
    },
    annule_salon: {
      sujet: `${i.salon} a annulé votre rendez-vous`,
      phrase: `Votre rendez-vous a été annulé par ${i.salon}.`,
      sms: `${i.salon} a annulé votre RDV ${date}.`,
    },
  };
  const t = textes[e];
  const lien = `${SITE}/reservation/${i.token}`;
  const ligne = (titre: string, v: string | null) =>
    v
      ? `<tr><td style="padding:6px 16px 6px 0;color:#6b6b66;vertical-align:top">${titre}</td><td style="padding:6px 0;font-weight:600">${html(v)}</td></tr>`
      : "";
  return {
    sujet: t.sujet,
    html: `<!doctype html><html lang="fr"><body style="margin:0;background:#f6f6f4;font-family:Arial,sans-serif;color:#1c1c1c"><div style="max-width:520px;margin:0 auto;padding:32px 20px"><div style="background:#fff;border-radius:12px;padding:28px"><p style="margin:0 0 12px">Bonjour ${html(i.clientNom)},</p><p style="margin:0 0 20px;line-height:1.5">${html(t.phrase)}</p><table style="border-collapse:collapse;font-size:15px">${ligne("Prestation", i.prestation)}${ligne("Date", date)}${ligne("Chez", i.salon)}${ligne("Adresse", i.adresse)}${ligne("Téléphone", i.telephoneSalon)}</table><p style="margin:24px 0 0"><a href="${lien}" style="display:inline-block;background:#1c1c1c;color:#fff;text-decoration:none;border-radius:8px;padding:12px 20px">Voir mon rendez-vous</a></p></div><p style="margin:16px 0 0;font-size:12px;color:#6b6b66">Message envoyé par HairTrack pour ${html(i.salon)}.</p></div></body></html>`,
    // Sans accents : un seul caractère spécial double le prix du SMS.
    sms: `${t.sms} ${lien}`.normalize("NFD").replace(/[\u0300-\u036f]/g, ""),
  };
}

async function appeler(chemin: string, cle: string, corps: unknown): Promise<boolean> {
  try {
    const r = await fetch(`https://api.brevo.com/v3/${chemin}`, {
      method: "POST",
      signal: AbortSignal.timeout(6000),
      headers: { "api-key": cle, "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify(corps),
    });
    if (!r.ok) console.error(`[brevo] ${chemin} a répondu ${r.status}`, await r.text());
    return r.ok;
  } catch (erreur) {
    console.error(`[brevo] ${chemin} injoignable`, erreur);
    return false;
  }
}

/** Envoie le mail et le SMS au client. N'échoue jamais : le rendez-vous passe avant. */
export async function prevenirClient(e: EvenementClient, i: InfosMessage) {
  const cle = process.env["BREVO_API_KEY"];
  if (!cle) return { email: false, sms: false };
  const m = composerMessage(e, i);
  const expediteur = process.env["BREVO_EMAIL_EXPEDITEUR"] || EXPEDITEUR;
  const nomSms = process.env["BREVO_SMS_EXPEDITEUR"];
  const mobile = mobileInternational(i.telephone);
  // L'annulation par le client lui-même ne vaut pas un SMS payant.
  const [email, sms] = await Promise.all([
    i.email
      ? appeler("smtp/email", cle, {
          sender: { name: i.salon.slice(0, 70), email: expediteur },
          to: [{ email: i.email, name: i.clientNom.slice(0, 70) }],
          subject: m.sujet,
          htmlContent: m.html,
        })
      : false,
    nomSms && mobile && e !== "annule_client"
      ? appeler("transactionalSMS/send", cle, {
          sender: nomSms,
          recipient: mobile,
          content: m.sms,
          type: "transactional",
        })
      : false,
  ]);
  return { email, sms };
}

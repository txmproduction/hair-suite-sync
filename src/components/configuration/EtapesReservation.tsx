import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Copy, ExternalLink, Loader2, Share2, TriangleAlert } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { NotificationsReservations } from "@/components/NotificationsReservations";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { dureeFR, normaliserLien, PREAVIS, premierInstantReservable } from "@/lib/configuration";
import { etatDroitsFn } from "@/lib/droits.functions";
import {
  dateISO,
  euro,
  type Employe,
  type Parametres,
  type Prestation,
  type Salon,
} from "@/lib/hairtrack";
import { bicValide, ibanFormate, ibanMasque, ibanValide, normaliserIban } from "@/lib/iban";
import { creneauxFn } from "@/lib/reservation.functions";
import { Choix, Ecran, type PropsEtape } from "./Ecran";

const DELAIS = [
  { h: 2, titre: "2 heures avant" },
  { h: 12, titre: "12 heures avant" },
  { h: 24, titre: "24 heures avant" },
  { h: 48, titre: "48 heures avant" },
  { h: 72, titre: "3 jours avant" },
];

/**
 * Enregistre des réglages récents. Sans changement, on n'écrit rien : l'assistant
 * reste utilisable même si la base n'a pas encore reçu ces colonnes.
 */
async function enregistrerRegle(
  salonId: string,
  valeurs: { delai_reservation_min?: number; validation_manuelle?: boolean },
) {
  const { error } = await supabase
    .from("parametres_salon")
    .upsert({ salon_id: salonId, ...valeurs });
  if (error?.code === "PGRST204" || error?.code === "42703")
    throw new Error(
      "Ce réglage n'est pas encore disponible. Gardez le choix actuel pour continuer.",
    );
  if (error) throw error;
}

const momentCourt = (d: Date) => {
  const heure = d.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
  const ecart = Math.round(
    (new Date(d).setHours(0, 0, 0, 0) - new Date().setHours(0, 0, 0, 0)) / 86_400_000,
  );
  const jour =
    ecart === 0
      ? "aujourd'hui"
      : ecart === 1
        ? "demain"
        : d.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" });
  return `${jour} à ${heure}`;
};

export function EtapeDelai({
  salonId,
  suivant,
  precedent,
  parametres,
}: PropsEtape & { parametres: Parametres | null }) {
  const queryClient = useQueryClient();
  const actuel = parametres?.delai_reservation_min ?? 0;
  const [preavis, setPreavis] = useState(actuel);
  const maintenant = new Date();
  const choix = PREAVIS.some((p) => p.min === actuel)
    ? PREAVIS
    : [{ min: actuel, titre: `${dureeFR(actuel)} avant` }, ...PREAVIS];
  return (
    <Ecran
      surtitre="Vos prestations sont prêtes. Fixons vos règles."
      question="Combien de temps à l'avance faut-il réserver ?"
      aide="Pour ne pas découvrir un client qui arrive dans un quart d'heure."
      suivant={suivant}
      precedent={precedent}
      onSuivant={async () => {
        if (preavis === actuel) return;
        await enregistrerRegle(salonId, { delai_reservation_min: preavis });
        await queryClient.invalidateQueries({ queryKey: ["contexte"] });
      }}
    >
      <div className="grid grid-cols-2 gap-2">
        {choix.map((p) => (
          <Choix
            key={p.min}
            titre={p.titre}
            actif={preavis === p.min}
            onClick={() => setPreavis(p.min)}
          />
        ))}
      </div>
      <div className="mt-4 rounded-xl bg-gold-soft p-4 text-gold-foreground" aria-live="polite">
        <p className="text-sm">
          Exemple : il est{" "}
          {maintenant.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}, un
          client ouvre votre page. Il peut réserver au plus tôt
        </p>
        <p className="mt-1 text-lg font-semibold first-letter:uppercase">
          {momentCourt(premierInstantReservable(maintenant, preavis))}
        </p>
        <p className="mt-1 text-sm">si vous êtes ouvert à cette heure-là.</p>
      </div>
    </Ecran>
  );
}

export function EtapeValidation({
  salonId,
  suivant,
  precedent,
  parametres,
  prestations,
}: PropsEtape & { parametres: Parametres | null; prestations: Prestation[] }) {
  const queryClient = useQueryClient();
  const actuel = parametres?.validation_manuelle ?? false;
  const [manuelle, setManuelle] = useState(actuel);
  const [reponse, setReponse] = useState<"oui" | "non" | null>(null);
  const exemple = prestations[0]?.nom ?? "une prestation";
  return (
    <Ecran
      question="Qui confirme les rendez-vous ?"
      aide="Dans les deux cas, le créneau est bloqué dès que le client réserve : personne d'autre ne peut le prendre."
      suivant={suivant}
      precedent={precedent}
      onSuivant={async () => {
        if (manuelle === actuel) return;
        await enregistrerRegle(salonId, { validation_manuelle: manuelle });
        await queryClient.invalidateQueries({ queryKey: ["contexte"] });
      }}
    >
      <div className="grid gap-2 sm:grid-cols-2">
        <Choix
          titre="Confirmation immédiate"
          detail="Le rendez-vous est confirmé tout seul"
          actif={!manuelle}
          onClick={() => setManuelle(false)}
        />
        <Choix
          titre="Je valide chaque demande"
          detail="Vous acceptez ou refusez"
          actif={manuelle}
          onClick={() => setManuelle(true)}
        />
      </div>
      <div className="mt-4 space-y-3 rounded-xl border border-border bg-card p-4">
        <p className="text-sm text-muted-foreground">
          Exemple : Claire réserve « {exemple} » demain à 10:00.
        </p>
        {!manuelle ? (
          <p>
            Claire voit « Rendez-vous confirmé ». Il apparaît dans votre agenda, vous n'avez rien à
            faire.
          </p>
        ) : reponse === null ? (
          <>
            <p>Claire voit « Demande envoyée ». Dans votre agenda, vous répondez :</p>
            <div className="flex gap-2">
              <Button type="button" onClick={() => setReponse("oui")}>
                Accepter
              </Button>
              <Button type="button" variant="outline" onClick={() => setReponse("non")}>
                Refuser
              </Button>
            </div>
          </>
        ) : (
          <>
            <p role="status">
              {reponse === "oui"
                ? "Le rendez-vous de Claire est confirmé."
                : "La demande est annulée et le créneau de 10:00 redevient libre pour les autres clients."}
            </p>
            <Button type="button" variant="ghost" size="sm" onClick={() => setReponse(null)}>
              Revoir l'exemple
            </Button>
          </>
        )}
      </div>
      {manuelle && (
        <p className="mt-3 text-sm text-muted-foreground">
          Répondez vite : sans réponse, le créneau reste bloqué. Si vous demandez un acompte, c'est
          le paiement qui confirme le rendez-vous.
        </p>
      )}
    </Ecran>
  );
}

export function EtapeAnnulation({
  salonId,
  suivant,
  precedent,
  parametres,
}: PropsEtape & { parametres: Parametres | null }) {
  const queryClient = useQueryClient();
  const [delai, setDelai] = useState(parametres?.delai_annulation_h ?? 24);
  const choix = DELAIS.some((d) => d.h === delai)
    ? DELAIS
    : [{ h: delai, titre: `${delai} heures avant` }, ...DELAIS];
  return (
    <Ecran
      question="Jusqu'à quand un client peut-il annuler en ligne ?"
      aide="Passé ce délai, il doit vous appeler."
      suivant={suivant}
      precedent={precedent}
      onSuivant={async () => {
        const { error } = await supabase
          .from("parametres_salon")
          .upsert({ salon_id: salonId, delai_annulation_h: delai });
        if (error) throw error;
        await queryClient.invalidateQueries({ queryKey: ["contexte"] });
      }}
    >
      <div className="grid gap-2 sm:grid-cols-2">
        {choix.map((d) => (
          <Choix key={d.h} titre={d.titre} actif={delai === d.h} onClick={() => setDelai(d.h)} />
        ))}
      </div>
    </Ecran>
  );
}

export function EtapeAcompte({
  salonId,
  suivant,
  precedent,
  parametres,
  prestations,
}: PropsEtape & { parametres: Parametres | null; prestations: Prestation[] }) {
  const queryClient = useQueryClient();
  const { data: droits } = useQuery({
    queryKey: ["droits"],
    queryFn: () => etatDroitsFn(),
    staleTime: 30_000,
  });
  const { data: banque } = useQuery({
    queryKey: ["coordonnees-bancaires", salonId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("coordonnees_bancaires")
        .select("iban, bic, titulaire_compte")
        .eq("salon_id", salonId)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
  });
  const [actif, setActif] = useState(!!parametres?.acompte_actif);
  const [type, setType] = useState(parametres?.acompte_type ?? "pourcentage");
  const [valeur, setValeur] = useState(() => String(Number(parametres?.acompte_valeur) || 30));
  const [modifierBanque, setModifierBanque] = useState(false);
  const [titulaire, setTitulaire] = useState("");
  const [iban, setIban] = useState("");
  const [bic, setBic] = useState("");

  const reserve = !!droits && !droits.accesComplet;
  const saisirBanque = !banque || modifierBanque;
  const montant = Number(valeur.replace(",", "."));
  const exemple = prestations[0];
  const acompteExemple = exemple
    ? Math.min(
        type === "pourcentage" ? (Number(exemple.prix) * montant) / 100 : montant,
        Number(exemple.prix),
      )
    : 0;

  return (
    <Ecran
      question="Demandez-vous un acompte à la réservation ?"
      aide="Le client paie une partie par carte pour bloquer son créneau, et vous réglez le reste sur place. C'est le meilleur moyen de limiter les absences."
      suivant={suivant}
      precedent={precedent}
      onSuivant={async () => {
        if (actif) {
          if (!Number.isFinite(montant) || montant < 1)
            throw new Error("Indiquez un acompte d'au moins 1.");
          if (type === "pourcentage" && montant > 100)
            throw new Error("Le pourcentage ne peut pas dépasser 100.");
          if (saisirBanque) {
            if (!titulaire.trim()) throw new Error("Indiquez le titulaire du compte.");
            if (!ibanValide(iban)) throw new Error("IBAN invalide. Vérifiez la saisie.");
            if (!bicValide(bic)) throw new Error("BIC invalide (8 ou 11 caractères).");
            const { error } = await supabase.from("coordonnees_bancaires").upsert({
              salon_id: salonId,
              iban: normaliserIban(iban),
              bic: normaliserIban(bic),
              titulaire_compte: titulaire.trim(),
            });
            if (error) throw error;
            await queryClient.invalidateQueries({ queryKey: ["coordonnees-bancaires"] });
          }
        }
        const { error } = await supabase.from("parametres_salon").upsert({
          salon_id: salonId,
          acompte_actif: actif,
          ...(actif ? { acompte_type: type, acompte_valeur: montant } : {}),
        });
        if (error) throw error;
        await queryClient.invalidateQueries({ queryKey: ["contexte"] });
      }}
    >
      <div className="grid grid-cols-2 gap-2">
        <Choix
          titre="Non"
          detail="Réservation confirmée aussitôt"
          actif={!actif}
          onClick={() => setActif(false)}
        />
        <Choix
          titre="Oui"
          detail={reserve ? "Avec l'abonnement complet" : "Payé par carte en ligne"}
          actif={actif}
          onClick={() => {
            if (reserve)
              toast.message(
                "L'acompte s'active avec l'abonnement complet, depuis l'onglet Abonnement.",
              );
            else setActif(true);
          }}
        />
      </div>

      {actif && (
        <div className="mt-6 space-y-6">
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label htmlFor="a-type">Calculé en</Label>
              <select
                id="a-type"
                value={type}
                onChange={(e) => setType(e.target.value as typeof type)}
                className="h-12 w-full rounded-md border border-input bg-transparent px-3 text-base"
              >
                <option value="pourcentage">% du prix</option>
                <option value="montant">Montant fixe</option>
              </select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="a-valeur">
                {type === "pourcentage" ? "Acompte (%)" : "Acompte (€)"}
              </Label>
              <Input
                id="a-valeur"
                className="h-12"
                inputMode="decimal"
                value={valeur}
                onChange={(e) => setValeur(e.target.value)}
              />
            </div>
          </div>
          {exemple && Number.isFinite(acompteExemple) && acompteExemple > 0 && (
            <p className="text-sm text-muted-foreground">
              Exemple : pour « {exemple.nom} » à {euro(Number(exemple.prix))}, votre client paie{" "}
              {euro(acompteExemple)} en ligne.
            </p>
          )}
          <div className="space-y-4 rounded-xl border border-border bg-card p-4">
            <div>
              <h2 className="font-semibold">Où vous reverser les acomptes ?</h2>
              <p className="text-sm text-muted-foreground">
                HairTrack encaisse l'acompte, puis vous le reverse par virement. Ces informations ne
                sont jamais montrées à vos clients.
              </p>
            </div>
            {banque && !modifierBanque ? (
              <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                <span>
                  {banque.titulaire_compte}, {ibanMasque(banque.iban)}
                </span>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setTitulaire(banque.titulaire_compte);
                    setIban(ibanFormate(banque.iban));
                    setBic(banque.bic);
                    setModifierBanque(true);
                  }}
                >
                  Modifier
                </Button>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="space-y-2">
                  <Label htmlFor="b-tit">Titulaire du compte</Label>
                  <Input
                    id="b-tit"
                    className="h-12"
                    value={titulaire}
                    onChange={(e) => setTitulaire(e.target.value)}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="b-iban">IBAN</Label>
                  <Input
                    id="b-iban"
                    className="h-12"
                    autoComplete="off"
                    value={iban}
                    onChange={(e) => setIban(e.target.value.toUpperCase())}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="b-bic">BIC</Label>
                  <Input
                    id="b-bic"
                    className="h-12"
                    autoComplete="off"
                    value={bic}
                    onChange={(e) => setBic(e.target.value.toUpperCase())}
                  />
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </Ecran>
  );
}

export function EtapeNotifications({ suivant, precedent }: PropsEtape) {
  return (
    <Ecran
      question="Recevoir une alerte à chaque réservation ?"
      aide="Votre téléphone vous affiche le nom du client, la prestation et l'heure, même quand HairTrack est fermé. Faites-le sur le téléphone que vous avez sur vous."
      suivant={suivant}
      precedent={precedent}
    >
      <NotificationsReservations />
    </Ecran>
  );
}

export function EtapeLien({ salonId, suivant, precedent, salon }: PropsEtape & { salon: Salon }) {
  const queryClient = useQueryClient();
  const [lien, setLien] = useState(salon.slug || normaliserLien(salon.nom));
  const propre = normaliserLien(lien);
  const change = !!salon.slug && propre !== salon.slug;
  return (
    <Ecran
      surtitre="Vos règles sont en place."
      question="Quelle adresse pour votre page de réservation ?"
      aide="C'est le lien que vous donnerez à vos clients. Court et proche de votre nom, c'est l'idéal."
      suivant={suivant}
      precedent={precedent}
      onSuivant={async () => {
        if (propre.length < 3) throw new Error("L'adresse doit contenir au moins 3 caractères.");
        if (propre !== salon.slug) {
          const { error } = await supabase
            .from("salons")
            .update({
              slug: propre,
              // Première adresse : la page ne s'ouvre aux clients qu'à l'étape suivante.
              ...(salon.slug ? {} : { reservation_en_ligne: false }),
            })
            .eq("id", salonId);
          if (error)
            throw new Error(
              error.code === "23505"
                ? "Cette adresse est déjà prise. Ajoutez votre ville, par exemple."
                : error.message,
            );
          await queryClient.invalidateQueries({ queryKey: ["contexte"] });
        }
      }}
    >
      <Label htmlFor="l-slug" className="sr-only">
        Adresse de la page
      </Label>
      <div className="flex items-center overflow-hidden rounded-xl border border-input bg-card focus-within:ring-2 focus-within:ring-ring">
        <span className="shrink-0 pl-4 text-sm text-muted-foreground">hairtrack.fr/reserver/</span>
        <input
          id="l-slug"
          value={lien}
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          onChange={(e) => setLien(e.target.value)}
          onBlur={() => setLien(propre)}
          className="h-14 min-w-0 flex-1 bg-transparent pr-4 pl-0.5 text-base font-medium outline-none"
        />
      </div>
      {change && (
        <p role="alert" className="mt-3 rounded-xl bg-destructive/10 p-4 text-sm">
          Votre lien actuel se termine par « {salon.slug} ». Si vous le changez, l'ancien ne
          fonctionnera plus : remplacez-le partout où vous l'avez partagé.
        </p>
      )}
    </Ecran>
  );
}

const quand = (iso: string) =>
  new Date(iso).toLocaleString("fr-FR", {
    weekday: "long",
    day: "numeric",
    month: "long",
    hour: "2-digit",
    minute: "2-digit",
  });

/** Contrôle réel : on interroge le même calcul de créneaux que la page cliente. */
export function EtapeOuverture({
  salonId,
  suivant,
  precedent,
  aller,
  salon,
  prestations,
  employes,
}: PropsEtape & {
  aller: (etape: "adresse" | "horaires" | "prestations" | "lien") => void;
  salon: Salon;
  prestations: Prestation[];
  employes: Employe[];
}) {
  const queryClient = useQueryClient();
  const ouvert = salon.reservation_en_ligne && !!salon.slug;
  const actives = prestations.filter((p) => p.actif);
  // La plus longue est la plus difficile à placer : si elle passe, les autres aussi.
  const longue = [...actives].sort((a, b) => b.duree_min - a.duree_min)[0];
  const controles = [
    { ok: !!salon.adresse && !!salon.ville, texte: "Adresse et téléphone", etape: "adresse" },
    {
      ok: actives.length > 0,
      texte: actives.length > 1 ? `${actives.length} prestations` : `${actives.length} prestation`,
      etape: "prestations",
    },
    { ok: !!salon.slug, texte: "Adresse de la page", etape: "lien" },
  ] as const;
  const essentiel = actives.length > 0 && !!salon.slug;

  const {
    data: premier,
    isFetching,
    isError,
    refetch,
  } = useQuery({
    queryKey: ["controle-creneaux", salon.slug, longue?.id, longue?.duree_min],
    enabled: ouvert && !!longue,
    staleTime: 0,
    queryFn: async () => {
      const jours = await creneauxFn({
        data: {
          slug: salon.slug!,
          prestationId: longue!.id,
          employeId: null,
          depart: dateISO(new Date()),
          jours: 14,
        },
      });
      return jours.flatMap((j) => j.creneaux)[0]?.debut ?? null;
    },
  });

  return (
    <Ecran
      question={ouvert ? "Votre page est ouverte" : "On ouvre les réservations ?"}
      aide={
        ouvert
          ? "Vos clients peuvent réserver dès maintenant."
          : "Vérifiez la liste, puis ouvrez votre page. Vous pourrez la fermer à tout moment dans Admin, Réservation."
      }
      suivant={suivant}
      precedent={precedent}
      bloque={!essentiel || (ouvert && isFetching)}
      libelle={ouvert ? "Continuer" : "Ouvrir les réservations"}
      onSuivant={async () => {
        if (ouvert) return true;
        const { error } = await supabase
          .from("salons")
          .update({ reservation_en_ligne: true })
          .eq("id", salonId);
        if (error) throw error;
        await queryClient.invalidateQueries({ queryKey: ["contexte"] });
        return false; // on reste ici le temps de montrer le contrôle des créneaux
      }}
    >
      <ul className="divide-y divide-border rounded-xl border border-border bg-card">
        {controles.map((c) => (
          <li key={c.etape} className="flex min-h-14 items-center gap-3 px-4 py-2">
            {c.ok ? (
              <Check className="h-5 w-5 shrink-0 text-gold" />
            ) : (
              <TriangleAlert className="h-5 w-5 shrink-0 text-destructive" />
            )}
            <span className="flex-1">{c.texte}</span>
            <Button type="button" variant="ghost" size="sm" onClick={() => aller(c.etape)}>
              {c.ok ? "Revoir" : "Compléter"}
            </Button>
          </li>
        ))}
        <li className="flex min-h-14 items-center gap-3 px-4 py-2">
          <Check className="h-5 w-5 shrink-0 text-gold" />
          <span className="flex-1">
            {employes.length > 1 ? `Équipe de ${employes.length} personnes` : "En solo"}
          </span>
        </li>
      </ul>

      {ouvert && longue && (
        <div className="mt-4 rounded-xl bg-gold-soft p-4" aria-live="polite">
          {isFetching ? (
            <p className="flex items-center gap-2 text-sm">
              <Loader2 className="h-4 w-4 animate-spin" /> Nous vérifions vos créneaux…
            </p>
          ) : isError ? (
            <div className="space-y-2 text-sm">
              <p>La vérification des créneaux n'a pas abouti.</p>
              <Button type="button" size="sm" variant="outline" onClick={() => void refetch()}>
                Réessayer
              </Button>
            </div>
          ) : premier ? (
            <>
              <p className="text-sm">
                Premier créneau proposé pour « {longue.nom} » ({dureeFR(longue.duree_min)})
              </p>
              <p className="mt-1 text-lg font-semibold first-letter:uppercase">{quand(premier)}</p>
            </>
          ) : (
            <div className="space-y-2 text-sm">
              <p className="font-medium">
                Aucun créneau libre sur 14 jours pour « {longue.nom} » ({dureeFR(longue.duree_min)}
                ).
              </p>
              <p>Vos journées sont peut-être trop courtes pour cette durée, ou déjà complètes.</p>
              <Button type="button" size="sm" variant="outline" onClick={() => aller("horaires")}>
                Revoir mes horaires
              </Button>
            </div>
          )}
        </div>
      )}
    </Ecran>
  );
}

/** Lien prêt à partager. */
export function BlocLien({ salon }: { salon: Salon }) {
  const lien = `${window.location.origin}/reserver/${salon.slug ?? ""}`;
  const partageable = typeof navigator !== "undefined" && "share" in navigator;
  if (!salon.slug) return null;
  return (
    <div className="space-y-3 rounded-xl border border-border bg-card p-4">
      <p className="break-all font-medium">{lien.replace(/^https?:\/\//, "")}</p>
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          onClick={() =>
            navigator.clipboard
              .writeText(lien)
              .then(() => toast.success("Lien copié"))
              .catch(() => toast.error("Copie impossible : appuyez longuement sur le lien."))
          }
        >
          <Copy className="mr-2 h-4 w-4" /> Copier le lien
        </Button>
        {partageable && (
          <Button
            type="button"
            variant="outline"
            onClick={() =>
              void navigator
                .share({ title: `Réserver chez ${salon.nom}`, url: lien })
                .catch(() => undefined)
            }
          >
            <Share2 className="mr-2 h-4 w-4" /> Partager
          </Button>
        )}
        <Button type="button" variant="outline" asChild>
          <a href={`/reserver/${salon.slug}`}>
            <ExternalLink className="mr-2 h-4 w-4" /> Voir ma page
          </a>
        </Button>
      </div>
    </div>
  );
}

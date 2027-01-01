import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { Check, ExternalLink, Loader2 } from "lucide-react";
import logo from "@/assets/logo-light.png";
import { PLANS, planPar, prixLisible, STATUTS_ABONNEMENT, type PlanId } from "@/lib/plans";
import {
  creerCheckoutAbonnementFn,
  creerPortailAbonnementFn,
  etatAbonnementFn,
} from "@/lib/abonnement.functions";
import { getStripeEnvironment, paiementConfigure } from "@/lib/stripe";
import { useContexte, useEtatEssai } from "@/components/AppShell";
import { COMPARATIF, INCLUS_PARTOUT } from "@/lib/droits";
import { usePrestations } from "@/lib/queries";
import { X } from "lucide-react";

/** Cellule du comparatif : coche, croix ou valeur textuelle. */
function Valeur({ valeur, accent }: { valeur: string | boolean; accent?: boolean }) {
  if (valeur === true)
    return (
      <Check className={`mx-auto h-4 w-4 ${accent ? "text-gold-foreground" : "text-foreground"}`} />
    );
  if (valeur === false) return <X className="mx-auto h-4 w-4 text-muted-foreground" />;
  return <span>{valeur}</span>;
}

export const Route = createFileRoute("/_authenticated/abonnement")({
  validateSearch: (search: Record<string, unknown>): { checkout?: "succes" | "annule" } =>
    search["checkout"] === "succes" || search["checkout"] === "annule"
      ? { checkout: search["checkout"] }
      : {},
  head: () => ({
    meta: [
      { title: "Mon abonnement — HairTrack" },
      {
        name: "description",
        content:
          "Choisissez la formule HairTrack adaptée à votre salon et gérez votre abonnement mensuel en toute autonomie.",
      },
      { property: "og:title", content: "Mon abonnement — HairTrack" },
      {
        property: "og:description",
        content: "Formules Essentiel et Premium pour gérer votre salon avec HairTrack.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: PageAbonnement,
});

const dateFR = (iso: string) =>
  new Date(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });

export function useEtatAbonnement() {
  return useQuery({
    queryKey: ["abonnement"],
    queryFn: () => etatAbonnementFn(),
    staleTime: 30_000,
  });
}

const CLE_PAIEMENT = "hairtrack-paiement-ouvert";

/** Mémorise la formule en cours de paiement, au cas où la page serait rechargée au retour. */
function noterPaiementOuvert(plan: PlanId | null) {
  try {
    if (plan) sessionStorage.setItem(CLE_PAIEMENT, plan);
    else sessionStorage.removeItem(CLE_PAIEMENT);
  } catch {
    // Stockage indisponible : le message d'abandon repose alors sur la page restaurée.
  }
}
function lirePaiementOuvert(): PlanId | null {
  try {
    return planPar(sessionStorage.getItem(CLE_PAIEMENT))?.id ?? null;
  } catch {
    return null;
  }
}

function PageAbonnement() {
  const { data: abo, isLoading } = useEtatAbonnement();
  const { data: essai } = useEtatEssai();
  const queryClient = useQueryClient();
  const [enCours, setEnCours] = useState<PlanId | "portail" | null>(null);

  const planActuel = planPar(abo?.plan);
  const actif = abo?.statut === "active" || abo?.statut === "trialing";
  const enEchec = abo?.statut === "past_due" || abo?.statut === "unpaid";

  const navigate = useNavigate();
  const { checkout } = Route.useSearch();
  const [abandon, setAbandon] = useState(checkout === "annule");
  const [attente, setAttente] = useState(checkout === "succes");
  // Formule dont la page de paiement vient d'être ouverte, tant qu'on n'en est pas revenu.
  const ouverte = useRef<PlanId | null>(null);
  const ouverteLe = useRef(0);
  const portailOuvert = useRef(false);
  const [derniere, setDerniere] = useState<PlanId>("premium");

  const verifier = useCallback(async () => {
    await queryClient.invalidateQueries({ queryKey: ["abonnement"] });
    const maj = await queryClient.fetchQuery({
      queryKey: ["abonnement"],
      queryFn: () => etatAbonnementFn(),
      staleTime: 0,
    });
    return maj.statut === "active" || maj.statut === "trialing";
  }, [queryClient]);

  // Le client ferme Stripe sans payer : selon l'appareil, la page est restaurée telle
  // quelle (« retour ») ou simplement remise au premier plan (application installée).
  useEffect(() => {
    async function revenu() {
      if (portailOuvert.current && document.visibilityState === "visible") {
        // Retour de l'espace Stripe : le bouton se libère et la formule est relue.
        portailOuvert.current = false;
        setEnCours(null);
        void queryClient.invalidateQueries();
        return;
      }
      const plan = ouverte.current ?? lirePaiementOuvert();
      if (!plan || document.visibilityState !== "visible") return;
      ouverte.current = null;
      noterPaiementOuvert(null);
      setDerniere(plan);
      setEnCours(null);
      const paye = await verifier().catch(() => false);
      if (paye) void queryClient.invalidateQueries();
      else setAbandon(true);
    }
    const restauree = (e: PageTransitionEvent) => {
      if (e.persisted) void revenu();
    };
    const visible = () => void revenu();
    // Page rechargée par « retour », ou application qui n'a signalé aucun changement.
    if (!checkout && lirePaiementOuvert()) void revenu();
    const secours = window.setInterval(() => {
      if ((ouverte.current || portailOuvert.current) && Date.now() - ouverteLe.current > 12_000)
        void revenu();
    }, 2000);
    window.addEventListener("pageshow", restauree);
    window.addEventListener("focus", visible);
    document.addEventListener("visibilitychange", visible);
    return () => {
      window.clearInterval(secours);
      window.removeEventListener("pageshow", restauree);
      window.removeEventListener("focus", visible);
      document.removeEventListener("visibilitychange", visible);
    };
    // `checkout` n'est lu qu'à l'arrivée sur la page.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [queryClient, verifier]);

  // Paiement réussi : Stripe prévient HairTrack quelques secondes plus tard.
  useEffect(() => {
    if (!attente) return;
    let arrete = false;
    void (async () => {
      for (let i = 0; i < 10 && !arrete; i++) {
        if (await verifier().catch(() => false)) {
          if (arrete) return;
          await queryClient.invalidateQueries();
          toast.success("Votre abonnement est actif. Merci !");
          break;
        }
        await new Promise((ok) => setTimeout(ok, 2000));
      }
      if (!arrete) setAttente(false);
    })();
    return () => {
      arrete = true;
    };
  }, [attente, queryClient, verifier]);

  // L'adresse est nettoyée pour qu'un rechargement ne réaffiche pas le message.
  useEffect(() => {
    if (checkout) noterPaiementOuvert(null);
    if (checkout) void navigate({ to: "/abonnement", search: {}, replace: true });
  }, [checkout, navigate]);

  async function souscrire(plan: PlanId) {
    if (!paiementConfigure()) {
      toast.error("Le paiement en ligne n'est pas encore configuré sur cette version.");
      return;
    }
    setAbandon(false);
    setDerniere(plan);
    setEnCours(plan);
    try {
      const res = await creerCheckoutAbonnementFn({
        data: { plan, environment: getStripeEnvironment(), origine: window.location.origin },
      });
      if ("error" in res) throw new Error(res.error);
      ouverte.current = plan;
      ouverteLe.current = Date.now();
      noterPaiementOuvert(plan);
      window.location.href = res.url;
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Impossible d'ouvrir le paiement.");
      setEnCours(null);
    }
  }

  async function ouvrirPortail() {
    setEnCours("portail");
    try {
      const res = await creerPortailAbonnementFn({
        data: { environment: getStripeEnvironment(), origine: window.location.origin },
      });
      if ("error" in res) throw new Error(res.error);
      // Même onglet : Safari sur iPhone bloque les nouveaux onglets ouverts après un délai.
      portailOuvert.current = true;
      ouverteLe.current = Date.now();
      window.location.href = res.url;
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Impossible d'ouvrir la gestion d'abonnement.");
      setEnCours(null);
    }
  }

  return (
    <div className="min-h-screen bg-background px-4 py-8">
      <div className="mx-auto max-w-4xl">
        <div className="mb-8 flex items-center justify-between gap-3">
          <img src={logo} alt="HairTrack" className="h-8 w-auto" />
          <Button variant="ghost" asChild>
            <Link to="/agenda">Retour à mon espace</Link>
          </Button>
        </div>

        {enEchec && (
          <div className="mb-6 rounded-xl border border-destructive/30 bg-destructive/10 p-4 text-sm">
            Le dernier prélèvement a échoué. Mettez à jour votre carte bancaire depuis la gestion
            d'abonnement pour conserver votre accès.
          </div>
        )}

        {attente && (
          <div className="mb-6 flex items-center gap-3 rounded-xl bg-gold-soft p-4 text-sm text-gold-foreground">
            <Loader2 className="h-4 w-4 shrink-0 animate-spin" />
            Paiement reçu, nous activons votre abonnement…
          </div>
        )}

        {abandon && !actif && !attente && (
          <div
            role="alert"
            className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-gold bg-card p-4"
          >
            <div>
              <p className="font-semibold">Vous n'êtes pas allé au bout de votre abonnement</p>
              <p className="text-sm text-muted-foreground">
                Rien n'a été prélevé. Vous pouvez reprendre quand vous voulez.
              </p>
            </div>
            <div className="flex gap-2">
              <Button onClick={() => souscrire(derniere)} disabled={enCours !== null}>
                Reprendre
              </Button>
              <Button variant="ghost" onClick={() => setAbandon(false)}>
                Plus tard
              </Button>
            </div>
          </div>
        )}

        {isLoading ? (
          <p className="text-sm text-muted-foreground">Chargement…</p>
        ) : actif && planActuel ? (
          <section className="card-soft mb-8 p-6">
            <h1 className="text-2xl font-semibold">Mon abonnement</h1>
            <dl className="mt-4 grid gap-4 sm:grid-cols-3">
              <div>
                <dt className="text-xs uppercase tracking-wide text-muted-foreground">Formule</dt>
                <dd className="mt-1 font-medium">
                  {planActuel.nom} — {prixLisible(planActuel.prixCentimes)}/mois
                </dd>
              </div>
              <div>
                <dt className="text-xs uppercase tracking-wide text-muted-foreground">Statut</dt>
                <dd className="mt-1 font-medium">
                  {STATUTS_ABONNEMENT[abo?.statut ?? ""] ?? abo?.statut}
                </dd>
              </div>
              <div>
                <dt className="text-xs uppercase tracking-wide text-muted-foreground">
                  {abo?.resiliationProgrammee ? "Fin d'accès" : "Prochain prélèvement"}
                </dt>
                <dd className="mt-1 font-medium">
                  {abo?.prochainPrelevement ? dateFR(abo.prochainPrelevement) : "—"}
                </dd>
              </div>
            </dl>
            {abo?.resiliationProgrammee && (
              <p className="mt-3 text-sm text-muted-foreground">
                Votre abonnement est résilié à la fin de la période en cours.
              </p>
            )}
            <div className="mt-5">
              <Button onClick={ouvrirPortail} disabled={enCours === "portail"}>
                {enCours === "portail" ? (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                ) : (
                  <ExternalLink className="mr-2 h-4 w-4" />
                )}
                Gérer mon abonnement
              </Button>
              <p className="mt-2 text-xs text-muted-foreground">
                Changer de formule, mettre à jour la carte, télécharger les factures ou résilier.
              </p>
            </div>
          </section>
        ) : (
          <ChoixFormule
            essai={essai ?? null}
            offert={!!essai?.abonnement}
            enCours={enCours}
            bloque={enCours !== null || attente || abo?.gerant === false}
            souscrire={souscrire}
          />
        )}

        {actif && planActuel?.id === "essentiel" && (
          <section className="mb-8 rounded-2xl bg-foreground p-6 text-background">
            <h2 className="text-xl font-semibold">Envie d'aller plus loin ?</h2>
            <p className="mt-2 max-w-xl text-sm opacity-80">
              Premium ajoute l'acompte à la réservation, le suivi mensuel détaillé et une équipe
              sans limite, pour {prixLisible(PLANS[1]!.prixCentimes - PLANS[0]!.prixCentimes)} de
              plus par mois.
            </p>
            <Button
              className="mt-4 bg-gold text-gold-foreground hover:bg-gold/90"
              onClick={ouvrirPortail}
              disabled={enCours !== null}
            >
              Changer de formule
            </Button>
          </section>
        )}

        {abo?.gerant === false && (
          <p className="mt-4 text-center text-sm text-muted-foreground">
            Seul le gérant du salon peut souscrire ou modifier l'abonnement.
          </p>
        )}
        <p className="mt-6 text-center text-xs text-muted-foreground">
          Tarifs TTC. Paiement sécurisé par Stripe. Une question ? contact.txmproduction@gmail.com
        </p>
      </div>
    </div>
  );
}

/** Premium d'abord, avec ce qu'il rapporte ; puis ce qui change vraiment entre les formules. */
function ChoixFormule({
  essai,
  offert,
  enCours,
  bloque,
  souscrire,
}: {
  essai: { actif: boolean; expire: boolean; joursRestants: number } | null;
  offert: boolean;
  enCours: PlanId | "portail" | null;
  bloque: boolean;
  souscrire: (plan: PlanId) => void;
}) {
  const { data: ctx } = useContexte();
  const { data: prestations = [] } = usePrestations(ctx?.salon?.id);
  const essentiel = PLANS[0]!;
  const premium = PLANS[1]!;
  const ecart = (premium.prixCentimes - essentiel.prixCentimes) / 100;
  const prix = prestations.map((p) => Number(p.prix)).filter((p) => p > 0);
  const moyen = prix.length ? prix.reduce((a, b) => a + b, 0) / prix.length : 0;
  const sauves = moyen ? Math.ceil(ecart / moyen) : 0;

  if (offert)
    return (
      <section className="card-soft mb-8 p-6">
        <h1 className="text-2xl font-semibold">Votre accès complet est actif</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          HairTrack vous a ouvert toutes les fonctionnalités. Vous n'avez rien à payer ici.
        </p>
      </section>
    );

  return (
    <>
      <h1 className="text-balance text-2xl font-semibold sm:text-3xl">
        {essai?.expire ? "Votre essai gratuit est terminé" : "Choisissez votre formule"}
      </h1>
      <p className="mt-2 text-muted-foreground">
        {essai?.actif && !essai.expire
          ? `Il vous reste ${essai.joursRestants} jour${essai.joursRestants > 1 ? "s" : ""} d'essai. `
          : "Vos données sont conservées. "}
        Sans engagement, vous arrêtez quand vous voulez.
      </p>

      <div className="mt-6 grid items-start gap-4 md:grid-cols-2">
        <section className="rounded-2xl bg-foreground p-6 text-background shadow-card">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-xl font-semibold">{premium.nom}</h2>
            <span className="rounded-full bg-gold px-3 py-1 text-xs font-semibold text-gold-foreground">
              Recommandé
            </span>
          </div>
          <p className="mt-3 text-4xl font-semibold">
            {prixLisible(premium.prixCentimes)}
            <span className="text-base font-normal opacity-70"> par mois</span>
          </p>
          <p className="mt-2 text-sm opacity-80">{premium.accroche}</p>
          {sauves > 0 && sauves <= 5 && (
            <p className="mt-4 rounded-xl bg-background/10 p-4 text-sm">
              Vos prestations coûtent {prixLisible(Math.round(moyen) * 100)} en moyenne :{" "}
              <strong>
                {sauves === 1
                  ? "un seul rendez-vous manqué évité dans le mois"
                  : `${sauves} rendez-vous manqués évités dans le mois`}
              </strong>{" "}
              et la différence avec Essentiel est payée.
            </p>
          )}
          <ul className="mt-5 space-y-3 text-sm">
            {premium.fonctionnalites.map((f) => (
              <li key={f} className="flex gap-2">
                <Check className="mt-0.5 h-4 w-4 shrink-0 text-gold" />
                <span>{f}</span>
              </li>
            ))}
          </ul>
          <Button
            size="lg"
            className="mt-6 w-full bg-gold text-gold-foreground hover:bg-gold/90"
            onClick={() => souscrire("premium")}
            disabled={bloque}
          >
            {enCours === "premium" && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Passer à Premium
          </Button>
        </section>

        <section className="card-soft p-6">
          <h2 className="text-xl font-semibold">{essentiel.nom}</h2>
          <p className="mt-3 text-3xl font-semibold">
            {prixLisible(essentiel.prixCentimes)}
            <span className="text-base font-normal text-muted-foreground"> par mois</span>
          </p>
          <p className="mt-2 text-sm text-muted-foreground">{essentiel.accroche}</p>
          <ul className="mt-5 space-y-3 text-sm">
            {essentiel.fonctionnalites.map((f) => (
              <li key={f} className="flex gap-2">
                <Check className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{f}</span>
              </li>
            ))}
            {["Pas d'acompte à la réservation", "Pas de suivi mensuel détaillé"].map((f) => (
              <li key={f} className="flex gap-2 text-muted-foreground">
                <X className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{f}</span>
              </li>
            ))}
          </ul>
          <Button
            variant="outline"
            className="mt-6 w-full"
            onClick={() => souscrire("essentiel")}
            disabled={bloque}
          >
            {enCours === "essentiel" && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Choisir Essentiel
          </Button>
        </section>
      </div>

      <h2 className="mt-10 text-lg font-semibold">Ce qui change</h2>
      <div className="mt-3 overflow-hidden rounded-xl border border-border bg-card">
        <table className="w-full table-fixed text-sm">
          <thead>
            <tr className="text-center">
              <th className="w-[34%] px-3 py-3 text-left font-medium">
                <span className="sr-only">Fonctionnalité</span>
              </th>
              <th className="px-1 py-3 font-medium text-muted-foreground">Essai</th>
              <th className="px-1 py-3 font-medium">Essentiel</th>
              <th className="bg-gold-soft px-1 py-3 font-semibold text-gold-foreground">Premium</th>
            </tr>
          </thead>
          <tbody>
            {COMPARATIF.map((l) => (
              <tr key={l.libelle} className="border-t border-border text-center">
                <th scope="row" className="px-3 py-3 text-left font-normal">
                  {l.libelle}
                </th>
                <td className="px-1 py-3 text-muted-foreground">
                  <Valeur valeur={l.essai} />
                </td>
                <td className="px-1 py-3">
                  <Valeur valeur={l.essentiel} />
                </td>
                <td className="bg-gold-soft px-1 py-3 font-semibold text-gold-foreground">
                  <Valeur valeur={l.premium} accent />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mb-8 mt-4 text-sm text-muted-foreground">
        Dans toutes les formules : {INCLUS_PARTOUT.join(", ").toLowerCase()}.
      </p>
    </>
  );
}

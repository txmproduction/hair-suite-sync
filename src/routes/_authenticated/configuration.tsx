import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import logo from "@/assets/logo-light.png";
import { useContexte, useEtatEssai } from "@/components/AppShell";
import { ApercuClient } from "@/components/configuration/ApercuClient";
import { Ecran } from "@/components/configuration/Ecran";
import { EtapeEquipe, EtapePrestations } from "@/components/configuration/EtapesActivite";
import {
  EtapeAdresse,
  EtapeHoraires,
  EtapeLogo,
  EtapeMetier,
  EtapePhotos,
} from "@/components/configuration/EtapesEspace";
import {
  BlocLien,
  EtapeAcompte,
  EtapeAnnulation,
  EtapeDelai,
  EtapeLien,
  EtapeNotifications,
  EtapeOuverture,
  EtapeValidation,
} from "@/components/configuration/EtapesReservation";
import { VisiteGuidee } from "@/components/configuration/VisiteGuidee";
import { Button } from "@/components/ui/button";
import { CHAPITRES, estEtape, ETAPES, type EtapeId } from "@/lib/configuration";
import { useEmployes, useHorairesSalon, usePrestations } from "@/lib/queries";

export const Route = createFileRoute("/_authenticated/configuration")({
  validateSearch: (search: Record<string, unknown>): { etape?: EtapeId; retour?: true } =>
    estEtape(search["etape"])
      ? { etape: search["etape"], ...(search["retour"] ? { retour: true } : {}) }
      : {},
  head: () => ({ meta: [{ title: "Configurer mon espace | HairTrack" }] }),
  component: Configuration,
});

/** Dernière étape atteinte sur cet appareil ; simple confort, jamais indispensable. */
const cleReprise = (salonId: string) => `hairtrack-configuration-${salonId}`;
function lireReprise(salonId: string): EtapeId | null {
  try {
    const v = localStorage.getItem(cleReprise(salonId));
    return estEtape(v) && v !== "accueil" && v !== "fin" ? v : null;
  } catch {
    return null;
  }
}

function Configuration() {
  const navigate = useNavigate();
  const { etape = "accueil", retour = false } = Route.useSearch();
  const { data: ctx } = useContexte();
  const { data: essai } = useEtatEssai();
  const salon = ctx?.salon;
  const moi = ctx?.employe;
  const salonId = salon?.id;
  const { data: horaires } = useHorairesSalon(salonId);
  const { data: prestations } = usePrestations(salonId, true);
  const { data: employes } = useEmployes(salonId);

  // Réservé au gérant d'un salon dont l'accès est en règle ; l'agenda affiche le motif sinon.
  const interdit =
    (!!ctx && (!moi || moi.role !== "gerant")) || !!essai?.expire || !!essai?.suspendu;
  useEffect(() => {
    if (interdit) void navigate({ to: "/agenda", replace: true });
  }, [interdit, navigate]);

  useEffect(() => {
    window.scrollTo(0, 0);
    toast.dismiss(); // un message de l'étape précédente n'a plus de sens ici
    if (!salonId || etape === "accueil") return;
    try {
      localStorage.setItem(cleReprise(salonId), etape);
    } catch {
      // Stockage indisponible : la reprise n'est pas proposée, rien d'autre ne change.
    }
  }, [etape, salonId]);

  const pret = !interdit && salon && moi && horaires && prestations && employes;
  const index = ETAPES.findIndex((e) => e.id === etape);
  const chapitre = ETAPES[index]?.chapitre ?? 0;
  const aller = (id: EtapeId) => void navigate({ to: "/configuration", search: { etape: id } });
  const suivant = () => aller(ETAPES[Math.min(index + 1, ETAPES.length - 1)]!.id);
  const precedent = () => {
    const id = ETAPES[Math.max(index - 1, 0)]!.id;
    void navigate({
      to: "/configuration",
      search: { etape: id, ...(id === "visite" ? { retour: true } : {}) },
    });
  };

  function contenu() {
    if (!salon || !moi || !horaires || !prestations || !employes) return null;
    const commun = { salonId: salon.id, suivant, precedent };
    switch (etape) {
      case "accueil": {
        const reprise = lireReprise(salon.id);
        return (
          <Ecran
            question={`Bienvenue sur HairTrack, ${moi.nom.split(" ")[0]}`}
            aide="Configurons ensemble votre espace professionnel. Une question à la fois, et chaque réponse est enregistrée au fur et à mesure."
            suivant={suivant}
            libelle="Commencer"
          >
            <ol className="space-y-3">
              {CHAPITRES.map((c, i) => (
                <li key={c} className="flex items-center gap-4">
                  <span className="flex h-9 w-9 items-center justify-center rounded-full bg-gold-soft font-semibold text-gold-foreground">
                    {i + 1}
                  </span>
                  <span className="text-lg">{c}</span>
                </li>
              ))}
            </ol>
            <p className="mt-6 text-sm text-muted-foreground">
              Gardez sous la main votre logo, quelques photos et la liste de vos prix. Ce que vous
              avez déjà renseigné est conservé.
            </p>
            {reprise && (
              <Button
                type="button"
                variant="outline"
                className="mt-4"
                onClick={() => aller(reprise)}
              >
                Reprendre à la dernière étape
              </Button>
            )}
          </Ecran>
        );
      }
      case "logo":
        return <EtapeLogo {...commun} />;
      case "metier":
        return <EtapeMetier {...commun} salon={salon} />;
      case "adresse":
        return <EtapeAdresse {...commun} salon={salon} />;
      case "horaires":
        return <EtapeHoraires {...commun} horaires={horaires} />;
      case "photos":
        return <EtapePhotos {...commun} salon={salon} />;
      case "prestations":
        return (
          <EtapePrestations
            {...commun}
            categorie={salon.categorie}
            prestations={prestations.filter((p) => p.actif)}
          />
        );
      case "equipe":
        return <EtapeEquipe {...commun} moi={moi} employes={employes} />;
      case "delai":
        return <EtapeDelai {...commun} parametres={ctx?.parametres ?? null} />;
      case "validation":
        return <EtapeValidation {...commun} parametres={ctx?.parametres ?? null} />;
      case "annulation":
        return <EtapeAnnulation {...commun} parametres={ctx?.parametres ?? null} />;
      case "acompte":
        return (
          <EtapeAcompte
            {...commun}
            parametres={ctx?.parametres ?? null}
            prestations={prestations.filter((p) => p.actif)}
          />
        );
      case "notifications":
        return <EtapeNotifications {...commun} />;
      case "lien":
        return <EtapeLien {...commun} salon={salon} />;
      case "ouverture":
        return (
          <EtapeOuverture
            {...commun}
            aller={aller}
            salon={salon}
            prestations={prestations}
            employes={employes}
          />
        );
      case "visite":
        return (
          <VisiteGuidee
            suivant={suivant}
            precedent={precedent}
            prestations={prestations.filter((p) => p.actif)}
            solo={employes.length < 2}
            depuisLaFin={retour}
          />
        );
      case "fin":
        return (
          <Ecran
            question="Votre espace est prêt"
            aide={
              salon.reservation_en_ligne
                ? "Il ne reste qu'à partager votre lien."
                : "Votre page n'est pas encore ouverte aux clients. Ouvrez-la quand vous voulez."
            }
            suivant={() => void navigate({ to: "/agenda" })}
            precedent={precedent}
            libelle="Ouvrir mon agenda"
          >
            {salon.reservation_en_ligne && salon.slug ? (
              <div className="space-y-6">
                <BlocLien salon={salon} />
                <div>
                  <h2 className="font-semibold">Où mettre ce lien</h2>
                  <ul className="mt-2 list-disc space-y-1 pl-5 text-muted-foreground">
                    <li>Dans la bio Instagram et TikTok</li>
                    <li>Sur le bouton « Réserver » de votre site</li>
                    <li>Sur votre fiche Google, rubrique rendez-vous</li>
                    <li>Dans votre message d'accueil WhatsApp</li>
                  </ul>
                </div>
                <p className="text-sm text-muted-foreground">
                  Avant de le partager, faites une réservation d'essai sur votre page : vous la
                  verrez arriver dans l'agenda, puis vous l'annulerez.
                </p>
              </div>
            ) : (
              <Button type="button" variant="outline" onClick={() => aller("ouverture")}>
                Ouvrir mes réservations
              </Button>
            )}
          </Ecran>
        );
    }
  }

  return (
    <div className="min-h-screen bg-background">
      <header className="sticky top-0 z-20 border-b border-border bg-card/95 pt-[env(safe-area-inset-top)] backdrop-blur">
        <div className="mx-auto flex max-w-5xl items-center gap-4 px-4 py-3">
          <img src={logo} alt="HairTrack" className="h-6 w-auto" />
          <Link
            to="/agenda"
            className="ml-auto flex min-h-9 items-center text-sm text-muted-foreground hover:text-foreground"
          >
            Finir plus tard
          </Link>
        </div>
        <div className="mx-auto max-w-5xl px-4 pb-3">
          <div className="flex gap-1.5">
            {CHAPITRES.map((c, i) => {
              const du = ETAPES.filter((e) => e.chapitre === i);
              const faits = du.filter((e) => ETAPES.indexOf(e) < index).length;
              const part = i < chapitre ? 100 : i > chapitre ? 0 : (faits / du.length) * 100;
              return (
                <div key={c} className="h-1.5 flex-1 overflow-hidden rounded-full bg-secondary">
                  <div
                    className="h-full rounded-full bg-gold transition-[width] duration-500 motion-reduce:transition-none"
                    style={{ width: `${part}%` }}
                  />
                </div>
              );
            })}
          </div>
          <p className="mt-2 text-sm text-muted-foreground">
            {CHAPITRES[chapitre]}, étape {index + 1} sur {ETAPES.length}
          </p>
        </div>
      </header>

      <main className="mx-auto grid max-w-5xl gap-12 px-4 pt-8 pb-36 lg:grid-cols-[minmax(0,1fr)_18rem]">
        {pret ? (
          <>
            <div key={etape} className="min-w-0 max-w-2xl">
              {contenu()}
            </div>
            <div className="hidden lg:block">
              <ApercuClient salon={salon} prestations={prestations.filter((p) => p.actif)} />
            </div>
          </>
        ) : (
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        )}
      </main>
    </div>
  );
}

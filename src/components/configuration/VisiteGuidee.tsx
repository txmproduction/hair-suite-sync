import { useState } from "react";
import { BarChart3, Bell, CalendarDays, Check, CreditCard, Settings, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { dureeFR } from "@/lib/configuration";
import { euro, MOYENS, type Prestation } from "@/lib/hairtrack";
import { Ecran } from "./Ecran";

type Exemple = { nom: string; duree_min: number; prix: number; couleur: string };
const HEURES = ["09:00", "10:00", "11:00", "12:00"];

/** Mini-agenda de démonstration : rien n'est écrit en base. */
function MiniAgenda({
  rdv,
  cible,
  onCreneau,
  onRdv,
}: {
  rdv: { heure: number; client: string; enLigne?: boolean; exemple: Exemple } | null;
  cible?: number;
  onCreneau?: (i: number) => void;
  onRdv?: () => void;
}) {
  return (
    <div className="overflow-hidden rounded-xl border border-border bg-card">
      <p className="border-b border-border px-4 py-2 text-sm font-medium">Agenda d'exemple</p>
      {HEURES.map((h, i) => {
        const occupe = rdv?.heure === i;
        return (
          <div key={h} className="flex min-h-16 border-b border-border last:border-0">
            <span className="w-16 shrink-0 py-2 pl-4 text-xs text-muted-foreground">{h}</span>
            {occupe && rdv ? (
              <button
                type="button"
                disabled={!onRdv}
                onClick={onRdv}
                style={{
                  borderLeft: `4px solid ${rdv.exemple.couleur}`,
                  backgroundColor: `${rdv.exemple.couleur}22`,
                }}
                className={`m-1 flex-1 animate-in zoom-in-95 rounded-md px-3 py-2 text-left duration-300 motion-reduce:animate-none ${
                  onRdv ? "ring-2 ring-gold" : ""
                }`}
              >
                <span className="block font-medium">{rdv.client}</span>
                <span className="block text-sm text-muted-foreground">{rdv.exemple.nom}</span>
                {rdv.enLigne && (
                  <span className="mt-1 inline-block rounded-full bg-gold-soft px-2 text-xs font-medium text-gold-foreground">
                    En ligne
                  </span>
                )}
              </button>
            ) : (
              <button
                type="button"
                disabled={!onCreneau}
                aria-label={`Créneau de ${h}`}
                onClick={() => onCreneau?.(i)}
                className={`m-1 flex-1 rounded-md text-left text-sm text-gold-foreground ${
                  cible === i ? "bg-gold-soft px-3 ring-2 ring-gold" : ""
                }`}
              >
                {cible === i ? "Touchez ici" : ""}
              </button>
            )}
          </div>
        );
      })}
    </div>
  );
}

function Reussi({ children }: { children: string }) {
  return (
    <p
      role="status"
      className="mt-4 flex gap-3 rounded-xl bg-gold-soft p-4 text-sm text-gold-foreground"
    >
      <Check className="h-5 w-5 shrink-0" />
      <span>{children}</span>
    </p>
  );
}

const RUBRIQUES = [
  {
    icone: CalendarDays,
    nom: "Agenda",
    texte:
      "Votre journée et votre semaine. Touchez un créneau libre pour ajouter un rendez-vous, touchez un rendez-vous pour le modifier, l'annuler ou l'encaisser.",
  },
  {
    icone: CreditCard,
    nom: "Caisse",
    texte: "Encaissez une vente sans rendez-vous et retrouvez les encaissements du jour.",
  },
  {
    icone: Users,
    nom: "Clients",
    texte:
      "Chaque personne qui réserve a sa fiche : coordonnées, historique et vos notes. Elle se crée toute seule.",
  },
  {
    icone: BarChart3,
    nom: "Statistiques",
    texte: "Votre chiffre d'affaires par prestation, par personne et par moyen de paiement.",
  },
  {
    icone: Settings,
    nom: "Admin",
    texte:
      "Tout ce que vous venez de régler : horaires, prestations, prix, photos, acompte. Changez-les quand vous voulez, votre page suit aussitôt.",
  },
];

type Pas = { scene: number; phase: number };
/** Dernière phase de chaque scène : l'exercice est alors réussi. */
const DERNIERE_PHASE = [2, 1, 3, 0];
const PARCOURS: Pas[] = DERNIERE_PHASE.flatMap((max, scene) =>
  Array.from({ length: max + 1 }, (_, phase) => ({ scene, phase })),
);

export function VisiteGuidee({
  suivant,
  precedent,
  prestations,
  solo,
  depuisLaFin,
}: {
  suivant: () => void;
  precedent: () => void;
  prestations: Prestation[];
  solo: boolean;
  /** Retour depuis l'écran final : on rouvre la dernière scène, pas la première. */
  depuisLaFin: boolean;
}) {
  const p = prestations[0];
  const exemple: Exemple = p
    ? { nom: p.nom, duree_min: p.duree_min, prix: Number(p.prix), couleur: p.couleur }
    : { nom: "Votre prestation", duree_min: 60, prix: 60, couleur: "#C9A227" };

  // Chaque appui est un pas : « Retour » défait le dernier, jamais toute la visite.
  const [pas, setPas] = useState<Pas[]>(() => (depuisLaFin ? PARCOURS : [{ scene: 0, phase: 0 }]));
  const { scene, phase } = pas[pas.length - 1] ?? { scene: 0, phase: 0 };
  const fait = phase >= (DERNIERE_PHASE[scene] ?? 0);
  const setPhase = (n: number) => setPas((l) => [...l, { scene, phase: n }]);
  const [vues, setVues] = useState<string[]>([]);
  const [rubrique, setRubrique] = useState<string | null>(null);

  const commun = {
    suivant: () => (scene < 3 ? setPas((l) => [...l, { scene: scene + 1, phase: 0 }]) : suivant()),
    precedent: () => (pas.length > 1 ? setPas((l) => l.slice(0, -1)) : precedent()),
    bloque: !fait,
    passer: fait ? undefined : "Passer",
  };
  const surtitre = (n: number) => `Prise en main, ${n} sur 4`;

  if (scene === 0)
    return (
      <Ecran
        key="s0"
        {...commun}
        surtitre={surtitre(1)}
        question="Un client vous appelle : ajoutez son rendez-vous"
        aide={
          phase === 0
            ? "Dans l'agenda, touchez le créneau de 10:00. C'est un exemple, rien n'est enregistré."
            : phase === 1
              ? "Choisissez le client et la prestation, puis enregistrez."
              : undefined
        }
      >
        {phase === 1 ? (
          <div className="space-y-4 rounded-xl border border-border bg-card p-4">
            <h2 className="font-semibold">Nouveau rendez-vous, 10:00</h2>
            <dl className="space-y-3 text-sm">
              <div className="flex justify-between gap-4">
                <dt className="text-muted-foreground">Client</dt>
                <dd className="text-right font-medium">Julie Martin</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-muted-foreground">Prestation</dt>
                <dd className="text-right font-medium">{exemple.nom}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-muted-foreground">Durée bloquée</dt>
                <dd className="text-right font-medium">{dureeFR(exemple.duree_min)}</dd>
              </div>
            </dl>
            <Button
              type="button"
              className="w-full ring-2 ring-gold ring-offset-2"
              onClick={() => {
                setPhase(2);
              }}
            >
              Enregistrer le rendez-vous
            </Button>
          </div>
        ) : (
          <MiniAgenda
            rdv={phase === 2 ? { heure: 1, client: "Julie Martin", exemple } : null}
            {...(phase === 0 ? { cible: 1, onCreneau: (i: number) => i === 1 && setPhase(1) } : {})}
          />
        )}
        {fait && (
          <Reussi>
            {solo
              ? "Le créneau est bloqué : plus personne ne peut le réserver en ligne. La couleur est celle de la prestation."
              : "Le créneau est bloqué : plus personne ne peut le réserver en ligne. En vue Jour, la couleur est celle de la personne ; en vue Semaine, celle de la prestation."}
          </Reussi>
        )}
      </Ecran>
    );

  if (scene === 1)
    return (
      <Ecran
        key="s1"
        {...commun}
        surtitre={surtitre(2)}
        question="Un client réserve depuis votre lien"
        aide="Vous n'avez rien à faire : le rendez-vous se place tout seul dans l'agenda."
      >
        {phase === 0 ? (
          <Button
            type="button"
            size="lg"
            className="mb-4 w-full ring-2 ring-gold ring-offset-2"
            onClick={() => {
              setPhase(1);
            }}
          >
            Simuler une réservation
          </Button>
        ) : (
          <div className="mb-4 flex animate-in slide-in-from-top-4 gap-3 rounded-xl bg-foreground p-4 text-background duration-300 motion-reduce:animate-none">
            <Bell className="h-5 w-5 shrink-0" />
            <div className="text-sm">
              <p className="font-semibold">Nouveau rendez-vous en ligne</p>
              <p className="opacity-80">Sarah Blanc, {exemple.nom}, 11:00</p>
            </div>
          </div>
        )}
        <MiniAgenda
          rdv={phase ? { heure: 2, client: "Sarah Blanc", enLigne: true, exemple } : null}
        />
        {fait && (
          <Reussi>
            Les réservations prises sur votre page portent la mention « En ligne ». La fiche du
            client est créée avec son téléphone.
          </Reussi>
        )}
      </Ecran>
    );

  if (scene === 2)
    return (
      <Ecran
        key="s2"
        {...commun}
        surtitre={surtitre(3)}
        question="Le rendez-vous est terminé : encaissez"
        aide={
          phase === 0
            ? "Touchez le rendez-vous de Sarah."
            : phase === 1
              ? "Touchez « Terminer et encaisser »."
              : phase === 2
                ? "Comment a-t-elle payé ?"
                : undefined
        }
      >
        {phase === 0 ? (
          <MiniAgenda
            rdv={{ heure: 2, client: "Sarah Blanc", enLigne: true, exemple }}
            onRdv={() => setPhase(1)}
          />
        ) : (
          <div className="space-y-4 rounded-xl border border-border bg-card p-4">
            <div className="flex justify-between gap-4">
              <div>
                <p className="font-semibold">Sarah Blanc</p>
                <p className="text-sm text-muted-foreground">{exemple.nom}</p>
              </div>
              <p className="font-semibold">{euro(exemple.prix)}</p>
            </div>
            {phase === 1 && (
              <Button
                type="button"
                className="h-12 w-full ring-2 ring-gold ring-offset-2"
                onClick={() => setPhase(2)}
              >
                Terminer et encaisser
              </Button>
            )}
            {phase === 2 && (
              <div className="grid grid-cols-2 gap-2">
                {MOYENS.map((m) => (
                  <Button
                    key={m.value}
                    type="button"
                    variant="outline"
                    className="h-12"
                    onClick={() => {
                      setPhase(3);
                    }}
                  >
                    {m.label}
                  </Button>
                ))}
              </div>
            )}
            {phase === 3 && <p className="font-medium">Encaissé {euro(exemple.prix)}</p>}
          </div>
        )}
        {fait && (
          <Reussi>
            Votre chiffre d'affaires est à jour. HairTrack note le moyen de paiement ; le règlement
            se fait avec votre terminal ou en espèces, comme d'habitude.
          </Reussi>
        )}
      </Ecran>
    );

  const active = RUBRIQUES.find((r) => r.nom === rubrique);
  return (
    <Ecran
      key="s3"
      {...commun}
      bloque={vues.length === 0 && !depuisLaFin}
      passer={vues.length || depuisLaFin ? undefined : "Passer"}
      surtitre={surtitre(4)}
      question="Où trouver quoi ?"
      aide="Touchez une rubrique du menu pour savoir à quoi elle sert."
    >
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {RUBRIQUES.map((r) => (
          <button
            key={r.nom}
            type="button"
            aria-pressed={rubrique === r.nom}
            onClick={() => {
              setRubrique(r.nom);
              setVues((v) => (v.includes(r.nom) ? v : [...v, r.nom]));
            }}
            className={`flex min-h-14 items-center gap-3 rounded-xl border bg-card px-4 text-left font-medium ${
              rubrique === r.nom ? "border-gold bg-gold-soft ring-1 ring-gold" : "border-border"
            }`}
          >
            <r.icone className="h-5 w-5 shrink-0" />
            {r.nom}
            {vues.includes(r.nom) && rubrique !== r.nom && (
              <Check className="ml-auto h-4 w-4 text-muted-foreground" />
            )}
          </button>
        ))}
      </div>
      <p aria-live="polite" className="mt-4 min-h-20 rounded-xl bg-secondary p-4">
        {active?.texte ??
          "Agenda, Caisse, Clients, Statistiques et Admin sont dans le menu du haut."}
      </p>
    </Ecran>
  );
}

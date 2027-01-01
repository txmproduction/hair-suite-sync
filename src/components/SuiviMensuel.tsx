import { useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, Download, Loader2, Lock } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { etatDroitsFn } from "@/lib/droits.functions";
import { euro } from "@/lib/hairtrack";
import { calculerIndicateurs, evolution, type Indicateurs } from "@/lib/indicateurs";

const PAGE = 1000;

/** La base renvoie 1 000 lignes au plus : on lit page par page pour ne rien oublier. */
async function toutLire<T>(
  lire: (de: number, a: number) => PromiseLike<{ data: T[] | null; error: Error | null }>,
): Promise<T[]> {
  const lignes: T[] = [];
  for (let de = 0; ; de += PAGE) {
    const { data, error } = await lire(de, de + PAGE - 1);
    if (error) throw error;
    lignes.push(...(data ?? []));
    if ((data?.length ?? 0) < PAGE) return lignes;
  }
}

async function chargerMois(salonId: string, debut: Date, fin: Date) {
  const de = debut.toISOString();
  const a = fin.toISOString();
  const [rdvs, encaissements, clients] = await Promise.all([
    toutLire((x, y) =>
      supabase
        .from("rdv")
        .select("debut, statut, origine")
        .eq("salon_id", salonId)
        .gte("debut", de)
        .lt("debut", a)
        .order("id")
        .range(x, y),
    ),
    toutLire((x, y) =>
      supabase
        .from("encaissements")
        .select("created_at, montant")
        .eq("salon_id", salonId)
        .gte("created_at", de)
        .lt("created_at", a)
        .order("id")
        .range(x, y),
    ),
    toutLire((x, y) =>
      supabase
        .from("clients")
        .select("created_at, rdv(created_at, origine)")
        .eq("salon_id", salonId)
        .gte("created_at", de)
        .lt("created_at", a)
        .order("id")
        .range(x, y),
    ),
  ]);
  return { rdvs, encaissements, clients };
}

const nomMois = (d: Date) => d.toLocaleDateString("fr-FR", { month: "long", year: "numeric" });
const pourcent = (n: number | null) =>
  n === null ? "–" : `${n.toLocaleString("fr-FR", { maximumFractionDigits: 1 })} %`;

export function SuiviMensuel({ salonId }: { salonId: string }) {
  const [decalage, setDecalage] = useState(0);
  const { data: droits } = useQuery({
    queryKey: ["droits"],
    queryFn: () => etatDroitsFn(),
    staleTime: 30_000,
  });
  const ouvert = !!droits?.suiviDetaille;

  const [debut, fin, debutPrec, finPrec, enCours] = useMemo(() => {
    const n = new Date();
    const d = new Date(n.getFullYear(), n.getMonth() + decalage, 1);
    const f = new Date(n.getFullYear(), n.getMonth() + decalage + 1, 1);
    const dp = new Date(n.getFullYear(), n.getMonth() + decalage - 1, 1);
    // Mois en cours : on le compare au même nombre de jours du mois précédent.
    const memeJour = new Date(dp.getFullYear(), dp.getMonth(), n.getDate() + 1);
    const fp = decalage === 0 && memeJour < d ? memeJour : d;
    return [d, f, dp, fp, decalage === 0] as const;
  }, [decalage]);

  const actuel = useQuery({
    queryKey: ["suivi", salonId, debut.toISOString()],
    enabled: ouvert,
    queryFn: () => chargerMois(salonId, debut, fin),
  });
  const avant = useQuery({
    queryKey: ["suivi", salonId, debutPrec.toISOString(), finPrec.toISOString()],
    enabled: ouvert,
    queryFn: () => chargerMois(salonId, debutPrec, finPrec),
  });
  const i = useMemo(
    () => (actuel.data ? calculerIndicateurs(debut, actuel.data) : null),
    [actuel.data, debut],
  );
  const p = useMemo(
    () => (avant.data ? calculerIndicateurs(debutPrec, avant.data) : null),
    [avant.data, debutPrec],
  );

  if (!droits)
    return (
      <Loader2
        className="my-10 h-5 w-5 animate-spin text-muted-foreground"
        aria-label="Chargement"
      />
    );

  if (!ouvert)
    return (
      <div className="rounded-2xl bg-foreground p-6 text-background">
        <p className="flex items-center gap-2 font-semibold">
          <Lock className="h-4 w-4 text-gold" /> Suivi mensuel détaillé
        </p>
        <p className="mt-2 max-w-xl text-sm opacity-80">
          Combien de clients viennent d'internet, combien sont nouveaux, combien ne sont pas venus :
          Premium vous le montre mois par mois.
        </p>
        <Button asChild className="mt-4 bg-gold text-gold-foreground hover:bg-gold/90">
          <Link to="/abonnement">Découvrir Premium</Link>
        </Button>
      </div>
    );

  const repere = enCours ? "la même période du mois dernier" : nomMois(debutPrec);

  function exporter(x: Indicateurs) {
    const lignes: (string | number)[][] = [
      ["Indicateur", nomMois(debut)],
      ["Rendez-vous", x.rdv],
      ["Rendez-vous en ligne", x.enLigne],
      ["Part en ligne", pourcent(x.tauxEnLigne)],
      ["Nouveaux clients en ligne", x.nouveauxEnLigne],
      ["Nouveaux clients au salon", x.nouveauxSalon],
      ["Absences", x.absences],
      ["Annulations", x.annulations],
      ["Chiffre d'affaires", x.ca.toFixed(2).replace(".", ",")],
      ["Panier moyen", (x.panierMoyen ?? 0).toFixed(2).replace(".", ",")],
      [],
      ["Jour", "RDV en ligne", "RDV au salon", "Chiffre d'affaires"],
      ...x.jours.map((j) => [j.jour, j.enLigne, j.salon, j.ca.toFixed(2).replace(".", ",")]),
    ];
    const csv = lignes.map((l) => l.map((c) => `"${c}"`).join(";")).join("\n");
    const url = URL.createObjectURL(new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `suivi-${debut.getFullYear()}-${String(debut.getMonth() + 1).padStart(2, "0")}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <Button
          variant="outline"
          size="icon"
          aria-label="Mois précédent"
          onClick={() => setDecalage((n) => n - 1)}
        >
          <ChevronLeft className="h-4 w-4" />
        </Button>
        <span className="min-w-36 text-center font-medium first-letter:uppercase">
          {nomMois(debut)}
        </span>
        <Button
          variant="outline"
          size="icon"
          aria-label="Mois suivant"
          disabled={enCours}
          onClick={() => setDecalage((n) => n + 1)}
        >
          <ChevronRight className="h-4 w-4" />
        </Button>
        {i && (
          <Button variant="ghost" className="ml-auto" onClick={() => exporter(i)}>
            <Download className="mr-2 h-4 w-4" /> Exporter
          </Button>
        )}
      </div>

      {actuel.isError ? (
        <div className="card-soft p-5 text-sm">
          <p>Les chiffres n'ont pas pu être chargés.</p>
          <Button
            size="sm"
            variant="outline"
            className="mt-3"
            onClick={() => void actuel.refetch()}
          >
            Réessayer
          </Button>
        </div>
      ) : !i ? (
        <Loader2
          className="my-10 h-5 w-5 animate-spin text-muted-foreground"
          aria-label="Chargement"
        />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Tuile
              titre="Rendez-vous"
              valeur={String(i.rdv)}
              detail={i.aVenir ? `dont ${i.aVenir} à venir` : undefined}
              // Le mois en cours contient déjà les rendez-vous à venir : comparer fausserait tout.
              evol={!enCours && p ? evolution(i.rdv, p.rdv) : null}
              repere={repere}
            />
            <Tuile
              titre="Pris en ligne"
              valeur={pourcent(i.tauxEnLigne)}
              detail={`${i.enLigne} sur ${i.rdv}`}
            />
            <Tuile
              titre="Nouveaux clients"
              valeur={String(i.nouveauxEnLigne + i.nouveauxSalon)}
              detail={`${i.nouveauxEnLigne} en ligne, ${i.nouveauxSalon} au salon`}
              evol={
                p
                  ? evolution(
                      i.nouveauxEnLigne + i.nouveauxSalon,
                      p.nouveauxEnLigne + p.nouveauxSalon,
                    )
                  : null
              }
              repere={repere}
            />
            <Tuile
              titre="Absences"
              valeur={String(i.absences)}
              detail={
                i.tauxAbsence === null
                  ? "aucun rendez-vous passé"
                  : `${pourcent(i.tauxAbsence)} des rendez-vous passés`
              }
            />
            <Tuile
              titre="Chiffre d'affaires"
              valeur={euro(i.ca)}
              evol={p ? evolution(i.ca, p.ca) : null}
              repere={repere}
            />
            <Tuile
              titre="Panier moyen"
              valeur={i.panierMoyen === null ? "–" : euro(i.panierMoyen)}
              detail={`${i.encaissements} encaissement${i.encaissements > 1 ? "s" : ""}`}
            />
          </div>

          <Graphique
            titre="Rendez-vous par jour"
            jours={i.jours.map((j) => ({ jour: j.jour, valeurs: [j.salon, j.enLigne] }))}
            series={[
              { nom: "Au salon", classe: "fill-foreground", pastille: "bg-foreground" },
              { nom: "En ligne", classe: "fill-gold", pastille: "bg-gold" },
            ]}
            format={(n) => String(n)}
            vide="Aucun rendez-vous ce mois-ci."
          />
          <Graphique
            titre="Chiffre d'affaires par jour"
            jours={i.jours.map((j) => ({ jour: j.jour, valeurs: [j.ca] }))}
            series={[{ nom: "Encaissé", classe: "fill-gold", pastille: "bg-gold" }]}
            format={euro}
            vide="Aucun encaissement ce mois-ci. Encaissez vos rendez-vous depuis l'agenda pour voir cette courbe."
          />
        </>
      )}
    </div>
  );
}

function Tuile({
  titre,
  valeur,
  detail,
  evol = null,
  repere,
}: {
  titre: string;
  valeur: string;
  detail?: string | undefined;
  evol?: number | null;
  repere?: string;
}) {
  return (
    <div className="card-soft p-4">
      <p className="text-sm text-muted-foreground">{titre}</p>
      <p className="mt-1 text-2xl font-semibold">{valeur}</p>
      {detail && <p className="mt-1 text-xs text-muted-foreground">{detail}</p>}
      {evol !== null && (
        <p className="mt-1 text-xs font-medium">
          {evol >= 0 ? "+" : ""}
          {Math.round(evol)} %{" "}
          <span className="font-normal text-muted-foreground">par rapport à {repere}</span>
        </p>
      )}
    </div>
  );
}

/** Barres empilées par jour ; toucher un jour affiche ses valeurs. */
function Graphique({
  titre,
  jours,
  series,
  format,
  vide,
}: {
  titre: string;
  jours: { jour: number; valeurs: number[] }[];
  series: { nom: string; classe: string; pastille: string }[];
  format: (n: number) => string;
  vide: string;
}) {
  const [choisi, setChoisi] = useState<number | null>(null);
  const total = (v: number[]) => v.reduce((a, b) => a + b, 0);
  const max = Math.max(...jours.map((j) => total(j.valeurs)));
  const jour = jours.find((j) => j.jour === choisi);
  const H = 120;
  const L = 10;

  return (
    <section className="card-soft p-5">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <h2 className="font-semibold">{titre}</h2>
        {series.length > 1 && (
          <ul className="flex gap-4 text-xs text-muted-foreground">
            {series.map((s) => (
              <li key={s.nom} className="flex items-center gap-1.5">
                <span className={`h-2.5 w-2.5 rounded-sm ${s.pastille}`} /> {s.nom}
              </li>
            ))}
          </ul>
        )}
      </div>
      {max === 0 ? (
        <p className="mt-3 text-sm text-muted-foreground">{vide}</p>
      ) : (
        <>
          <p className="mt-2 min-h-5 text-sm" aria-live="polite">
            {jour ? (
              <>
                <span className="font-medium">Le {jour.jour} :</span>{" "}
                {series
                  .map((s, k) => `${format(jour.valeurs[k] ?? 0)} ${s.nom.toLowerCase()}`)
                  .join(", ")}
              </>
            ) : (
              <span className="text-muted-foreground">
                Meilleur jour : {format(max)}. Touchez une barre pour le détail.
              </span>
            )}
          </p>
          <svg
            viewBox={`0 0 ${jours.length * L} ${H}`}
            preserveAspectRatio="none"
            className="mt-3 h-40 w-full"
            role="img"
            aria-label={`${titre}, meilleur jour ${format(max)}`}
          >
            <line
              x1="0"
              x2={jours.length * L}
              y1={H - 0.5}
              y2={H - 0.5}
              className="stroke-border"
            />
            {jours.map((j, x) => {
              let bas = H;
              return (
                <g
                  key={j.jour}
                  onClick={() => setChoisi(j.jour)}
                  className={`cursor-pointer ${choisi && choisi !== j.jour ? "opacity-40" : ""}`}
                >
                  <rect x={x * L} y="0" width={L} height={H} fill="transparent" />
                  {j.valeurs.map((v, k) => {
                    const h = (v / max) * (H - 4);
                    bas -= h;
                    return (
                      <rect
                        key={k}
                        x={x * L + 1.5}
                        y={bas}
                        width={L - 3}
                        height={h}
                        className={series[k]?.classe}
                      />
                    );
                  })}
                </g>
              );
            })}
          </svg>
          <div className="mt-1 flex justify-between text-xs text-muted-foreground" aria-hidden>
            {[1, 8, 15, 22, jours.length].map((n) => (
              <span key={n}>{n}</span>
            ))}
          </div>
        </>
      )}
    </section>
  );
}

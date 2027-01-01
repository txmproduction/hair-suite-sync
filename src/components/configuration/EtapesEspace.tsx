import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { ChampLogo } from "@/components/ChampLogo";
import { GestionPhotos } from "@/components/GestionPhotos";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { CATEGORIES, type CategorieSalon } from "@/lib/categories";
import {
  composerAdresse,
  decouperAdresse,
  erreurHoraires,
  semaineComplete,
  type Horaire,
} from "@/lib/configuration";
import type { Salon } from "@/lib/hairtrack";
import { JOURS } from "@/lib/jours";
import { localiserMonSalonFn } from "@/lib/salon.functions";
import { Choix, Ecran, type PropsEtape } from "./Ecran";

type PropsSalon = PropsEtape & { salon: Salon };

export function EtapeLogo({ salonId, suivant, precedent }: PropsEtape) {
  return (
    <Ecran
      question="Pour commencer, quel est votre logo ?"
      aide="Il s'affiche en haut de votre page de réservation. Pas encore de logo ? Continuez, vous l'ajouterez plus tard."
      suivant={suivant}
      precedent={precedent}
    >
      <ChampLogo salonId={salonId} />
    </Ecran>
  );
}

export function EtapeMetier({ salon, salonId, suivant, precedent }: PropsSalon) {
  const queryClient = useQueryClient();
  const [nom, setNom] = useState(salon.nom);
  const [categorie, setCategorie] = useState<CategorieSalon>(salon.categorie);

  return (
    <Ecran
      question="Quel est votre métier ?"
      aide="C'est sous ce métier que les clients vous trouvent dans la recherche HairTrack."
      suivant={suivant}
      precedent={precedent}
      onSuivant={async () => {
        if (nom.trim().length < 2) throw new Error("Indiquez le nom de votre établissement.");
        const { error } = await supabase
          .from("salons")
          .update({ nom: nom.trim(), categorie })
          .eq("id", salonId);
        if (error) throw error;
        await queryClient.invalidateQueries({ queryKey: ["contexte"] });
      }}
    >
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {CATEGORIES.map((c) => (
          <Choix
            key={c.value}
            titre={c.label}
            actif={categorie === c.value}
            onClick={() => setCategorie(c.value)}
          />
        ))}
      </div>
      <div className="mt-6 space-y-2">
        <Label htmlFor="c-nom">Nom affiché à vos clients</Label>
        <Input
          id="c-nom"
          className="h-12"
          value={nom}
          maxLength={160}
          onChange={(e) => setNom(e.target.value)}
        />
      </div>
    </Ecran>
  );
}

export function EtapeAdresse({ salon, salonId, suivant, precedent }: PropsSalon) {
  const queryClient = useQueryClient();
  const [adresse, setAdresse] = useState(() => decouperAdresse(salon.adresse));
  const [telephone, setTelephone] = useState(salon.telephone ?? "");
  const [nonReconnue, setNonReconnue] = useState(false);

  const maj = (v: Partial<typeof adresse>) => {
    setAdresse((a) => ({ ...a, ...v }));
    setNonReconnue(false);
  };

  return (
    <Ecran
      question="Confirmez votre adresse"
      aide="Vos clients voient cette adresse et ce téléphone sur votre page. Vérifiez-les bien."
      suivant={suivant}
      precedent={precedent}
      libelle={nonReconnue ? "Continuer quand même" : "C'est la bonne adresse"}
      onSuivant={async () => {
        if (nonReconnue) return true;
        if (adresse.rue.trim().length < 3) throw new Error("Indiquez le numéro et la rue.");
        if (!/^\d{4,5}$/.test(adresse.codePostal.trim()))
          throw new Error("Le code postal doit contenir 5 chiffres (4 en Suisse).");
        if (adresse.ville.trim().length < 2) throw new Error("Indiquez la ville.");
        if (telephone.replace(/\D/g, "").length < 9)
          throw new Error("Indiquez un numéro de téléphone complet.");
        const { error } = await supabase
          .from("salons")
          .update({ adresse: composerAdresse(adresse), telephone: telephone.trim() })
          .eq("id", salonId);
        if (error) throw error;
        const lieu = await localiserMonSalonFn().catch(() => null);
        await queryClient.invalidateQueries({ queryKey: ["contexte"] });
        if (!lieu?.ok || !lieu.ville) {
          setNonReconnue(true);
          return false;
        }
        return true;
      }}
    >
      <div className="space-y-4">
        <div className="space-y-2">
          <Label htmlFor="c-rue">Numéro et rue</Label>
          <Input
            id="c-rue"
            className="h-12"
            autoComplete="street-address"
            value={adresse.rue}
            onChange={(e) => maj({ rue: e.target.value })}
          />
        </div>
        <div className="grid grid-cols-[7rem_1fr] gap-3">
          <div className="space-y-2">
            <Label htmlFor="c-cp">Code postal</Label>
            <Input
              id="c-cp"
              className="h-12"
              inputMode="numeric"
              autoComplete="postal-code"
              maxLength={5}
              value={adresse.codePostal}
              onChange={(e) => maj({ codePostal: e.target.value })}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="c-ville">Ville</Label>
            <Input
              id="c-ville"
              className="h-12"
              autoComplete="address-level2"
              value={adresse.ville}
              onChange={(e) => maj({ ville: e.target.value })}
            />
          </div>
        </div>
        <div className="space-y-2">
          <Label htmlFor="c-tel">Téléphone</Label>
          <Input
            id="c-tel"
            type="tel"
            className="h-12"
            autoComplete="tel"
            value={telephone}
            onChange={(e) => setTelephone(e.target.value)}
          />
        </div>
        {nonReconnue && (
          <p role="alert" className="rounded-xl bg-destructive/10 p-4 text-sm">
            L'adresse est enregistrée, mais nous n'avons pas pu la situer sur la carte. Vérifiez la
            rue et le code postal, ou continuez si tout est juste.
          </p>
        )}
      </div>
    </Ecran>
  );
}

export function EtapeHoraires({
  salonId,
  suivant,
  precedent,
  horaires,
}: PropsEtape & { horaires: Horaire[] }) {
  const queryClient = useQueryClient();
  const [semaine, setSemaine] = useState(() => semaineComplete(horaires));
  const maj = (jour: number, v: Partial<Horaire>) =>
    setSemaine((s) => s.map((h) => (h.jour === jour ? { ...h, ...v } : h)));
  const modele = semaine.find((h) => !h.ferme);

  return (
    <Ecran
      question="Quels sont vos horaires de travail ?"
      aide="Vos clients ne peuvent réserver que dans ces horaires. Un rendez-vous ne dépasse jamais l'heure de fin."
      suivant={suivant}
      precedent={precedent}
      onSuivant={async () => {
        const erreur = erreurHoraires(semaine, JOURS);
        if (erreur) throw new Error(erreur);
        const { error } = await supabase.from("horaires_salon").upsert(
          semaine.map((h) => ({ ...h, salon_id: salonId })),
          { onConflict: "salon_id,jour" },
        );
        if (error) throw error;
        await queryClient.invalidateQueries({ queryKey: ["horaires_salon"] });
      }}
    >
      <ul className="divide-y divide-border rounded-xl border border-border bg-card">
        {semaine.map((h) => (
          <li
            key={h.jour}
            className="flex min-h-16 flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3"
          >
            <Switch
              checked={!h.ferme}
              onCheckedChange={(v) => maj(h.jour, { ferme: !v })}
              aria-label={`Ouvert le ${JOURS[h.jour]}`}
            />
            <span className="w-20 font-medium">{JOURS[h.jour]}</span>
            {h.ferme ? (
              <span className="text-sm text-muted-foreground">Fermé</span>
            ) : (
              <span className="flex items-center gap-2">
                <Input
                  type="time"
                  step={300}
                  aria-label={`${JOURS[h.jour]}, début`}
                  className="h-11 w-[6.5rem] sm:w-32"
                  value={h.ouverture}
                  onChange={(e) => maj(h.jour, { ouverture: e.target.value })}
                />
                <span className="text-muted-foreground">à</span>
                <Input
                  type="time"
                  step={300}
                  aria-label={`${JOURS[h.jour]}, fin`}
                  className="h-11 w-[6.5rem] sm:w-32"
                  value={h.fermeture}
                  onChange={(e) => maj(h.jour, { fermeture: e.target.value })}
                />
              </span>
            )}
          </li>
        ))}
      </ul>
      {modele && (
        <Button
          type="button"
          variant="outline"
          className="mt-3"
          onClick={() =>
            setSemaine((s) =>
              s.map((h) =>
                h.ferme ? h : { ...h, ouverture: modele.ouverture, fermeture: modele.fermeture },
              ),
            )
          }
        >
          Mettre les heures du {JOURS[modele.jour]?.toLowerCase()} partout
        </Button>
      )}
    </Ecran>
  );
}

export function EtapePhotos({ salon, salonId, suivant, precedent }: PropsSalon) {
  const queryClient = useQueryClient();
  const [description, setDescription] = useState(salon.description ?? "");
  return (
    <Ecran
      question="Montrez votre lieu et présentez-vous"
      aide="Deux ou trois photos lumineuses suffisent. La première sert de couverture."
      suivant={suivant}
      precedent={precedent}
      onSuivant={async () => {
        const { error } = await supabase
          .from("salons")
          .update({ description: description.trim() || null })
          .eq("id", salonId);
        if (error) throw error;
        await queryClient.invalidateQueries({ queryKey: ["contexte"] });
      }}
    >
      <GestionPhotos salonId={salonId} />
      <div className="mt-6 space-y-2">
        <Label htmlFor="c-desc">Votre présentation (facultatif)</Label>
        <Textarea
          id="c-desc"
          rows={4}
          maxLength={600}
          placeholder="Votre parcours, votre spécialité, ce que vos clients viennent chercher chez vous."
          value={description}
          onChange={(e) => setDescription(e.target.value)}
        />
      </div>
    </Ecran>
  );
}

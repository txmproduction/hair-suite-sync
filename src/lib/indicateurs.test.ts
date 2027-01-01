import { test } from "node:test";
import { strict as assert } from "node:assert";
import { calculerIndicateurs, evolution } from "./indicateurs";

const d = (jour: number, h = 10) => new Date(2026, 11, jour, h).toISOString();

test("indicateurs : compte les vrais rendez-vous, par jour et par origine", () => {
  const i = calculerIndicateurs(
    new Date(2026, 11, 1),
    {
      rdvs: [
        { debut: d(2), statut: "venu", origine: "en_ligne" },
        { debut: d(2, 12), statut: "venu", origine: "salon" },
        { debut: d(3), statut: "no_show", origine: "en_ligne" },
        { debut: d(4), statut: "annule", origine: "en_ligne" },
        { debut: d(4), statut: "en_attente_paiement", origine: "en_ligne" },
        { debut: d(31, 18), statut: "a_venir", origine: "salon" },
      ],
      encaissements: [
        { created_at: d(2), montant: "55.50" },
        { created_at: d(2, 13), montant: 44.5 },
      ],
      clients: [
        {
          created_at: d(1),
          rdv: [
            { created_at: d(9), origine: "salon" },
            { created_at: d(1), origine: "en_ligne" },
          ],
        },
        { created_at: d(2), rdv: [] },
      ],
    },
    new Date(2026, 11, 20),
  );
  assert.equal(i.rdv, 4);
  assert.equal(i.enLigne, 2);
  assert.equal(i.tauxEnLigne, 50);
  assert.equal(i.aVenir, 1);
  assert.equal(i.absences, 1);
  assert.equal(Math.round(i.tauxAbsence ?? 0), 33);
  assert.equal(i.annulations, 1);
  assert.deepEqual([i.nouveauxEnLigne, i.nouveauxSalon], [1, 1]);
  assert.deepEqual([i.ca, i.panierMoyen], [100, 50]);
  assert.equal(i.jours.length, 31);
  assert.deepEqual(i.jours[1], { jour: 2, enLigne: 1, salon: 1, ca: 100 });
});

test("indicateurs : un mois vide n'affiche pas de faux pourcentage", () => {
  const i = calculerIndicateurs(new Date(2026, 1, 1), { rdvs: [], encaissements: [], clients: [] });
  assert.deepEqual([i.tauxEnLigne, i.panierMoyen, i.tauxAbsence], [null, null, null]);
  assert.equal(i.jours.length, 28);
  assert.equal(evolution(10, 0), null);
  assert.equal(evolution(150, 100), 50);
});

import { describe, test } from "node:test";
import { strict as assert } from "node:assert";
import {
  COULEURS,
  composerAdresse,
  couleurSuivante,
  decouperAdresse,
  dureeFR,
  erreurHoraires,
  lirePrix,
  premierInstantReservable,
  normaliserLien,
  semaineComplete,
  suggestionsPrestations,
} from "./configuration";
import { extraireVilleCodePostal } from "./adresse";
import { JOURS } from "./jours";

describe("assistant de configuration", () => {
  test("découpe puis recompose une adresse reconnue par la recherche", () => {
    const a = decouperAdresse("512 rue des peupliers 74460 Marnaz");
    assert.deepEqual(a, { rue: "512 rue des peupliers", codePostal: "74460", ville: "Marnaz" });
    assert.equal(composerAdresse(a), "512 rue des peupliers, 74460 Marnaz");
    assert.deepEqual(extraireVilleCodePostal(composerAdresse(a)), {
      codePostal: "74460",
      ville: "Marnaz",
    });
    const ch = { rue: "Rue de Neuchâtel 4", codePostal: "1201", ville: "Genève" };
    assert.deepEqual(decouperAdresse(composerAdresse(ch)), ch);
    assert.deepEqual(decouperAdresse("rue sans ville"), {
      rue: "rue sans ville",
      codePostal: "",
      ville: "",
    });
  });

  test("attribue une couleur différente à chaque prestation", () => {
    const prises: string[] = [];
    for (let i = 0; i < COULEURS.length; i++) prises.push(couleurSuivante(prises));
    assert.equal(new Set(prises).size, COULEURS.length);
    assert.equal(couleurSuivante(prises), COULEURS[0]);
  });

  test("lit les prix et affiche les durées à la française", () => {
    assert.equal(lirePrix("45,50 €"), 45.5);
    assert.equal(lirePrix("0"), 0);
    for (const v of ["", "abc", "-5", "1,234"]) assert.equal(lirePrix(v), null);
    assert.equal(dureeFR(45), "45 min");
    assert.equal(dureeFR(90), "1 h 30");
    assert.equal(dureeFR(65), "1 h 05");
    assert.equal(dureeFR(120), "2 h");
  });

  test("refuse les horaires impossibles", () => {
    const s = semaineComplete([]);
    assert.equal(s.length, 7);
    assert.equal(erreurHoraires(s, JOURS), null);
    assert.ok(
      erreurHoraires(
        s.map((h) => ({ ...h, ferme: true })),
        JOURS,
      ),
    );
    assert.match(
      erreurHoraires(
        s.map((h) => (h.jour === 1 ? { ...h, fermeture: "08:00" } : h)),
        JOURS,
      ) ?? "",
      /Mardi/,
    );
  });

  test("propose un lien propre et des idées du métier", () => {
    assert.equal(normaliserLien("  Corps en Lumière ! "), "corps-en-lumiere");
    const idees = suggestionsPrestations("massage", ["drainage lymphatique"]);
    assert.ok(idees.includes("Massage relaxant"));
    assert.ok(!idees.includes("Drainage lymphatique"));
  });

  test("calcule le premier créneau possible selon le préavis", () => {
    const t = new Date("2027-01-01T20:59:10Z");
    assert.equal(premierInstantReservable(t, 0).toISOString(), "2027-01-01T21:00:00.000Z");
    assert.equal(premierInstantReservable(t, 1440).toISOString(), "2027-01-02T21:00:00.000Z");
  });
});

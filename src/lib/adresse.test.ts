import { describe, test } from "node:test";
import { strict as assert } from "node:assert";
import { correspond, extraireVilleCodePostal, motifRecherche } from "./adresse";

describe("adresse et recherche", () => {
  test("retrouve le code postal et la ville en fin d'adresse", () => {
    assert.deepEqual(extraireVilleCodePostal("512 rue des peupliers 74460 Marnaz"), {
      codePostal: "74460",
      ville: "Marnaz",
    });
    assert.deepEqual(extraireVilleCodePostal("Rue du Lac 3, 1200 Genève "), {
      codePostal: "1200",
      ville: "Genève",
    });
    assert.equal(extraireVilleCodePostal("10 rue du moulin"), null);
  });

  test("ne confond pas un numéro de rue rural avec un code postal", () => {
    assert.equal(extraireVilleCodePostal("1450 route de Thonon"), null);
    assert.equal(extraireVilleCodePostal("1450 chemin des Peupliers"), null);
  });

  test("un nom de salon se retrouve sans accents ni majuscules", () => {
    assert.equal(correspond("Corps en lumière ", "corps en lumiere"), true);
    assert.equal(correspond("Corps en lumière", "LUMIÈRE"), true);
    assert.equal(correspond("Txm barber", "lumiere"), false);
  });

  test("le motif envoyé à la base ne contient aucun caractère réservé", () => {
    assert.equal(motifRecherche(' L\'Atelier (bio), "x" '), "*l__t_l__r _b____ _x_*");
  });
});

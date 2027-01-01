import { test } from "node:test";
import { strict as assert } from "node:assert";
import { heureConvenable, merite } from "./rappels.server";

test("rappels : jamais la nuit, heure de Paris été comme hiver", () => {
  assert.equal(heureConvenable(new Date("2027-01-05T07:59:00Z")), false);
  assert.equal(heureConvenable(new Date("2027-01-05T08:00:00Z")), true);
  assert.equal(heureConvenable(new Date("2027-01-05T19:00:00Z")), false);
  assert.equal(heureConvenable(new Date("2027-07-05T07:00:00Z")), true);
});

test("rappels : pas de doublon pour un rendez-vous pris au dernier moment", () => {
  const debut = "2027-01-05T10:00:00Z";
  assert.equal(merite({ debut, created_at: "2027-01-04T12:00:00Z" }), false);
  assert.equal(merite({ debut, created_at: "2027-01-02T12:00:00Z" }), true);
});

import { test } from "node:test";
import { strict as assert } from "node:assert";
import { rechercherSalons } from "./annuaire.server";

test("la recherche par prestation conserve plus de 150 salons et filtre leur visibilité", async () => {
  const originalFetch = globalThis.fetch;
  const originalUrl = process.env["SUPABASE_URL"];
  const originalKey = process.env["SUPABASE_SERVICE_ROLE_KEY"];
  // Client factice : aucun appel réseau ni accès à des données réelles.
  process.env["SUPABASE_URL"] = "https://search-test.invalid";
  process.env["SUPABASE_SERVICE_ROLE_KEY"] = "sb_secret_test_fixture";
  let salonsQuery: URL | undefined;
  globalThis.fetch = async (input) => {
    const url = new URL(input instanceof Request ? input.url : String(input));
    assert.equal(url.hostname, "search-test.invalid");
    if (url.pathname.endsWith("/salons")) {
      salonsQuery = url;
      return Response.json(Array.from({ length: 180 }, (_, i) => ({
        id: String(i), slug: `salon-${i}`, nom: `Salon ${i}`, ville: "Marnaz",
        code_postal: "74460", categorie: "coiffeur", description: null,
        statut: "reclame", note_moyenne: null, nb_avis: 0, note_google: null,
        nb_avis_google: 0, photo_couverture_url: null, lien_externe: null,
        latitude: null, longitude: null, prestations: [{ nom: "Soin test rare" }],
      })));
    }
    return Response.json([]);
  };
  try {
    const salons = await rechercherSalons({ categorie: null, ville: null, q: "Soin test rare", noteMin: null });
    assert.equal(salons.length, 180);
    assert.ok(salonsQuery);
    assert.equal(salonsQuery.searchParams.get("prestations.actif"), "eq.true");
    assert.ok(salonsQuery.searchParams.get("prestations.nom")?.startsWith("ilike."));
    const conditions = salonsQuery.searchParams.getAll("or");
    assert.equal(conditions.length, 1);
    assert.ok(conditions[0]?.includes("prestations.not.is.null"));
    assert.ok(conditions[0]?.includes("and(or(reservation_en_ligne.eq.true,statut.eq.non_reclame)"));
    assert.ok(!conditions[0]?.includes("id.in."));
  } finally {
    globalThis.fetch = originalFetch;
    if (originalUrl === undefined) delete process.env["SUPABASE_URL"];
    else process.env["SUPABASE_URL"] = originalUrl;
    if (originalKey === undefined) delete process.env["SUPABASE_SERVICE_ROLE_KEY"];
    else process.env["SUPABASE_SERVICE_ROLE_KEY"] = originalKey;
  }
});
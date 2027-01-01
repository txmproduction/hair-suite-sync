import { afterEach, describe, test } from "node:test";
import { strict as assert } from "node:assert";
import { composerMessage, mobileInternational, prevenirClient } from "./messages.server";

const infos = {
  clientNom: "Claire <b>",
  email: "claire@example.com",
  telephone: "06 12 34 56 78",
  salon: "Corps en lumière",
  adresse: "512 rue des peupliers, 74460 Marnaz",
  telephoneSalon: "0630330862",
  prestation: "Drainage",
  debut: "2027-01-05T09:00:00Z",
  token: "799f63e7-93a5-45d5-9538-bd3fd6b310fa",
};
const fetchReel = globalThis.fetch;

describe("messages aux clients", () => {
  afterEach(() => {
    globalThis.fetch = fetchReel;
    for (const k of ["BREVO_API_KEY", "BREVO_EMAIL_EXPEDITEUR", "BREVO_SMS_EXPEDITEUR"])
      delete process.env[k];
  });

  test("ne reconnaît que les mobiles français et suisses", () => {
    for (const v of ["0612345678", "+33 6 12 34 56 78", "0033612345678", "+33 (0)6 12 34 56 78"])
      assert.equal(mobileInternational(v), "33612345678");
    assert.equal(mobileInternational("+41 79 123 45 67"), "41791234567");
    for (const v of ["0450123456", "+1 900 555 0100", "123", null])
      assert.equal(mobileInternational(v), null);
  });

  test("échappe le HTML, garde l'heure de Paris et un SMS sans accents", () => {
    const m = composerMessage("confirme", infos);
    assert.ok(m.html.includes("Claire &lt;b&gt;") && !m.html.includes("<b>"));
    assert.match(m.html, /10:00/);
    assert.match(m.sms, /^RDV confirme chez Corps en lumiere/);
    assert.ok(m.sms.includes(`/reservation/${infos.token}`));
    assert.ok(m.sms.length <= 160, `${m.sms.length} caractères`);
  });

  test("reste muet sans clé, puis envoie mail et SMS", async () => {
    const appels: { url: string; corps: Record<string, unknown> }[] = [];
    globalThis.fetch = (async (url: string, init: RequestInit) => {
      appels.push({ url, corps: JSON.parse(String(init.body)) });
      return new Response("{}", { status: 201 });
    }) as unknown as typeof fetch;
    await prevenirClient("confirme", infos);
    assert.equal(appels.length, 0);
    process.env["BREVO_API_KEY"] = "test";
    process.env["BREVO_EMAIL_EXPEDITEUR"] = "contact@example.com";
    assert.deepEqual(await prevenirClient("confirme", infos), { email: true, sms: false });
    process.env["BREVO_SMS_EXPEDITEUR"] = "HairTrack";
    assert.deepEqual(await prevenirClient("confirme", infos), { email: true, sms: true });
    assert.equal(
      appels.at(-1)?.corps["recipient"] ?? appels.at(-2)?.corps["recipient"],
      "33612345678",
    );
  });

  test("une panne de Brevo ne fait rien échouer", async () => {
    process.env["BREVO_API_KEY"] = "test";
    process.env["BREVO_EMAIL_EXPEDITEUR"] = "contact@example.com";
    globalThis.fetch = (async () => {
      throw new Error("réseau");
    }) as unknown as typeof fetch;
    assert.deepEqual(await prevenirClient("confirme", infos), { email: false, sms: false });
  });
});

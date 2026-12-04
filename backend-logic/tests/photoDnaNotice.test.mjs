// PhotoDNA switch-on Part 2 (owner brief, 11 Nov 2026): the licence-bound public notice is served by the API's public
// legal catalog ONLY while PhotoDNA is configured (all three variables set and valid). It is never in
// shared/legal/catalog.json, which every client build bundles (the phone builds are frozen at 2.2.13).
import { expect, onTestFinished, test, vi } from "vitest";
import crypto from "node:crypto";
import fs from "node:fs";

process.env.SUPABASE_URL ||= "http://127.0.0.1:9";
process.env.SUPABASE_SERVICE_ROLE_KEY ||= "fixture-key";
vi.mock("../shared/logger.js", () => ({ logger: { info() {}, warn() {}, error() {}, debug() {} } }));

const notice = await import("../mediaArch/knownContent/photoDnaNotice.js");
const catalog = JSON.parse(fs.readFileSync(new URL("../../shared/legal/catalog.json", import.meta.url), "utf8"));

// The sentence drafted in docs/reports/platform-sweep-2026-10/server/legal-226.md (Microsoft's licence, s.8), verbatim.
const SENTENCE = "Rora uses PhotoDNA technology licensed by Microsoft at no cost. When an image is uploaded, only a non-reversible hash of it, never the image, is sent to Microsoft to check it against lists of known child sexual abuse material.";
const ON = { PHOTODNA_SUBSCRIPTION_KEY: "fixture-key-never-shown", PHOTODNA_ENDPOINT: "https://photodna.example.invalid/photodna/v1.0",
  PHOTODNA_RUNTIME_PINS: `hasher.mjs=${"a".repeat(64)},selfcheck.jpg=${"b".repeat(64)}` };

test("the notice is exactly the licence-bound sentence, shaped like the catalog's interim notices", () => {
  const n = notice.PHOTODNA_NOTICE;
  expect(n.paragraphs).toEqual([SENTENCE]);
  expect(n.sha256).toBe(crypto.createHash("sha256").update(n.paragraphs.join("\n\n"), "utf8").digest("hex"));
  expect(n).toMatchObject({ id: "photodna-hash-check", kind: "privacy", acceptance: "none" });
  expect(Object.keys(n).sort()).toEqual(Object.keys(catalog.interimNotices["cloudflare-edge-check"]).sort());
  // The current policy (in force until 2 December), r11, r12 (release 2.2.16), r13 (release 2.2.17a), r14 (release
  // 2.2.19), r15 (release 2.2.19g) and (release 2.2.19k) r16, the policy in force from then: the served notice row names
  // r15 until the owner's step L16 repoints it to r16. Release 2.2.19q (List 01 S6): r17 follows r16 the same way (step
  // L17), and release 2.2.19u (List 03 part 4) r18 follows r17 (step L18), and release 2.2.19z.3 (owner O7) r19 follows r18 (step L19), and release 2.2.19z.5 (#2780) r20 follows r19 (step L20). None names Microsoft.
  expect(n.appliesTo).toEqual([catalog.current.privacy, "privacy:2026-11-10.r11:d28d9ff3fd6170fe", "privacy:2026-11-12.r12:f93cf4653bf70133", "privacy:2026-11-13.r13:8ab24fac9a24518a", "privacy:2026-11-14.r14:6ce9a23332a3b49e", "privacy:2026-11-16.r15:4bb7f029bb1569cf", "privacy:2026-11-19.r16:852be77135ca3afa", "privacy:2026-11-21.r17:1f7635730ad0538c", "privacy:2026-11-22.r18:16df9baed99b52cd", "privacy:2026-11-24.r19:4dc0b774ac8195d3", catalog.upcoming.privacy]);
  for (const id of n.appliesTo) expect(catalog.documents[id]?.kind).toBe("privacy");
  // Nothing in a document or a bundled notice names Microsoft or PhotoDNA (the frozen builds stay as they are).
  expect(JSON.stringify(catalog)).not.toMatch(/PhotoDNA|Microsoft/);
});

test("served only while PhotoDNA is configured: off, partial and malformed configurations serve nothing", () => {
  expect(notice.conditionalInterimNotices({})).toEqual({});
  expect(notice.conditionalInterimNotices({ PHOTODNA_SUBSCRIPTION_KEY: ON.PHOTODNA_SUBSCRIPTION_KEY, PHOTODNA_ENDPOINT: ON.PHOTODNA_ENDPOINT })).toEqual({});
  expect(notice.conditionalInterimNotices({ ...ON, PHOTODNA_ENDPOINT: "http://photodna.example.invalid" })).toEqual({});
  expect(notice.conditionalInterimNotices({ ...ON, PHOTODNA_RUNTIME_PINS: "broken" })).toEqual({});
  expect(notice.conditionalInterimNotices(ON)).toEqual({ "photodna-hash-check": notice.PHOTODNA_NOTICE });
  expect(JSON.stringify(notice.conditionalInterimNotices(ON))).not.toContain(ON.PHOTODNA_SUBSCRIPTION_KEY);
});

test("GET /rora/main/legal/catalog: the catalog's own notices and the AI setup notice always, the PhotoDNA notice only while configured", async () => {
  // #2956: read on the day before the bundled release takes effect (2 Dec 2026), when the bundled `current` is the one
  // served; from that date the API serves the activated pair (legalReleaseBoundary), which made this fail by the clock.
  vi.useFakeTimers({ now: new Date("2026-12-01T12:00:00Z"), toFake: ["Date"] });
  onTestFinished(() => vi.useRealTimers());
  const { AI_SETUP_NOTICE } = await import("../roraArch/services/aiSetupNotice.js");
  const { PRIVATE_SPACES_NOTICES } = await import("../roraArch/services/privateSpacesNotice.js");
  const { COUNTRIES_NOTICES } = await import("../roraArch/services/countriesNotice.js");
  vi.resetModules();
  vi.doMock("../shared/db.js", () => ({ supabase: { from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: null, error: null }) }) }) }) } }));
  const { getPublicLegalCatalog } = await import("../roraArch/services/legalConsentService.js");
  const call = async (env) => {
    const saved = Object.fromEntries(Object.keys(ON).map((k) => [k, process.env[k]]));
    for (const k of Object.keys(ON)) { if (env[k] === undefined) delete process.env[k]; else process.env[k] = env[k]; }
    let body = null;
    const res = { set() { return res; }, json(b) { body = b; return res; } };
    try { await getPublicLegalCatalog({}, res); } finally { for (const [k, v] of Object.entries(saved)) { if (v === undefined) delete process.env[k]; else process.env[k] = v; } }
    return body;
  };
  const off = await call({});
  // Release 2.2.19z.8 (#2828): the AI setup notice is always served (aiSetupNotice.js); 2.2.19z.9 (#2840): the two
  // private-spaces notices too (privateSpacesNotice.js); 2.2.19z.12 (#2861): the two countries notices (countriesNotice.js).
  expect(off.interimNotices).toEqual({ ...catalog.interimNotices, "ai-setup-interim": AI_SETUP_NOTICE, ...PRIVATE_SPACES_NOTICES, ...COUNTRIES_NOTICES });
  expect(off.documents).toEqual(catalog.documents);
  const on = await call(ON);
  expect(on.interimNotices).toEqual({ ...catalog.interimNotices, "photodna-hash-check": notice.PHOTODNA_NOTICE, "ai-setup-interim": AI_SETUP_NOTICE,
    ...PRIVATE_SPACES_NOTICES, ...COUNTRIES_NOTICES });
  expect(on.documents).toEqual(catalog.documents);
  expect(on.current).toEqual(catalog.current);
  expect(JSON.stringify(on)).not.toContain(ON.PHOTODNA_SUBSCRIPTION_KEY);
  vi.doUnmock("../shared/db.js");
});

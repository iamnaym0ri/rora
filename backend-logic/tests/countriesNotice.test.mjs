// Release 2.2.19z.12 (owner, 26 Nov 2026, #2861): the countries notice on Terms r13 and Privacy r20 is the owner's
// sentence word for word; served by the API only (never bundled); the 2 December switch is untouched.
//
//   npx vitest run tests/countriesNotice.test.mjs
import { expect, test } from "vitest";
import crypto from "node:crypto";
import fs from "node:fs";

const { COUNTRIES_NOTICES, COUNTRIES_TERMS_NOTICE: T, COUNTRIES_PRIVACY_NOTICE: P } = await import("../roraArch/services/countriesNotice.js");
const { publicInterimNotices } = await import("../mediaArch/knownContent/photoDnaNotice.js");
const { signupRegions } = await import("../roraArch/contracts/signupRegions.js");
const read = (rel) => JSON.parse(fs.readFileSync(new URL(rel, import.meta.url), "utf8"));
const catalog = read("../../shared/legal/catalog.json");
const release = read("../../shared/legal/release.json");
const WORDING = "Since 26 November 2026, new accounts can also be created from the Philippines, and from Malaysia by people aged 18 or older.";
// 2.2.19z.13 (owner, 27 Nov 2026, #2870): the approved Kenya sentence, after the PH/MY one.
const WORDING_KE = "Since 27 November 2026, new accounts can also be created from Kenya by people aged 18 or older.";
const T13 = "terms:2026-11-24.r13:83469c3a9122a890", R20 = "privacy:2026-11-24.r20:11fe6c6431bf82a6";

test("the owner's two sentences, word for word and in order (PH/MY, then KE), titled \"Where Rora is available\"", () => {
  for (const n of [T, P]) {
    expect([...n.paragraphs]).toEqual([WORDING, WORDING_KE]);
    expect(n.title).toBe("Where Rora is available");
    expect(n.acceptance).toBe("none");
    expect(n.sha256).toBe(crypto.createHash("sha256").update(n.paragraphs.join("\n\n"), "utf8").digest("hex"));
    expect(Object.keys(n).sort()).toEqual(Object.keys(catalog.interimNotices["deletion-interim"]).sort());
  }
  expect(T.note).toMatch(/section t22/);
  expect(P.note).toMatch(/p1 bullet and section p19/);
});

test("on Terms r13 and Privacy r20 only (the upcoming pair, in force from 2 December), which carry the 12-country list", () => {
  expect([T.id, T.kind, [...T.appliesTo]]).toEqual(["countries-terms", "terms", [T13]]);
  expect([P.id, P.kind, [...P.appliesTo]]).toEqual(["countries-privacy", "privacy", [R20]]);
  expect(catalog.upcoming).toEqual({ terms: T13, privacy: R20 });
  const section = (id, s) => catalog.documents[id].content.sections.find((x) => x.id === s).paragraphs.join("\n");
  expect(section(T13, "t22")).toMatch(/only from these 12 countries/);
  expect(section(R20, "p19")).toMatch(/only from these 12 countries/);
  expect(section(R20, "p1")).toMatch(/only from 12 countries/);
  // The sentence matches the data: PH open, MY open to adults only.
  expect(signupRegions.countries).toEqual(expect.arrayContaining(["PH", "MY", "KE"]));
  expect(signupRegions.adultOnlyCountries).toEqual(["MY", "KE"]);
});

test("served by the API, never bundled, never replacing a catalog notice; the frozen reader accepts them", () => {
  for (const id of Object.keys(COUNTRIES_NOTICES)) expect(Object.hasOwn(catalog.interimNotices, id)).toBe(false);
  const served = publicInterimNotices(catalog.interimNotices, {});
  expect(served["countries-terms"]).toBe(T);
  expect(served["countries-privacy"]).toBe(P);
  for (const [id, notice] of Object.entries(catalog.interimNotices)) expect(served[id]).toBe(notice);
  // rora-frontend/src/pages/legal/CurrentPolicy.jsx servedInterimNotices: id shape, kind, <= 20 paragraphs of <= 4000
  // characters, and at most 10 notices the bundle lacks (with PhotoDNA configured as well).
  const unbundled = Object.values(served).filter((n) => !Object.hasOwn(catalog.interimNotices, n.id));
  expect(unbundled.length + 1 /* the PhotoDNA notice, while configured */).toBeLessThanOrEqual(10);
  for (const n of [T, P]) {
    expect(n.id).toMatch(/^[a-z0-9][a-z0-9-]{0,79}$/);
    expect(n.title.length).toBeLessThanOrEqual(200);
    expect(n.paragraphs.length).toBe(2);
  }
});

test("the 2 December switch is untouched", () => {
  expect(release.intendedSelection).toMatchObject({ terms: T13, privacy: R20 });
  expect(release.effectiveDate).toBe("2026-12-02");
  expect(release.documentHashes).toEqual({ terms: catalog.documents[T13].sha256, privacy: catalog.documents[R20].sha256 });
});

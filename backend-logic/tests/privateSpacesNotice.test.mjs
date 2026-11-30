// Release 2.2.19z.9 (owner, 25 Nov 2026, #2840: "Yes go ahead with the wording"): the two private-spaces notices are
// the approved drafts (docs/reports/refine-2834-text-policy-2026-11-25/draft-notices.json) word for word, with
// [release date] = 25 November 2026; served by the API only (never bundled); the 2 December switch is untouched.
import { expect, test } from "vitest";
import crypto from "node:crypto";
import fs from "node:fs";

const { PRIVATE_SPACES_NOTICES, PRIVATE_SPACES_PRIVACY_NOTICE: P, PRIVATE_SPACES_TERMS_NOTICE: T, PRIVATE_SPACES_RELEASE_DATE }
  = await import("../roraArch/services/privateSpacesNotice.js");
const { publicInterimNotices } = await import("../mediaArch/knownContent/photoDnaNotice.js");
const read = (rel) => JSON.parse(fs.readFileSync(new URL(rel, import.meta.url), "utf8"));
const catalog = read("../../shared/legal/catalog.json");
const release = read("../../shared/legal/release.json");
const drafts = read("../../docs/reports/refine-2834-text-policy-2026-11-25/draft-notices.json").notices;

test("word for word the approved drafts, [release date] filled with the release's date", () => {
  expect(PRIVATE_SPACES_RELEASE_DATE).toBe("25 November 2026");
  for (const [notice, draft] of [[P, drafts[0]], [T, drafts[1]]]) {
    expect(notice.id).toBe(draft.id);
    expect(notice.kind).toBe(draft.kind);
    expect(notice.title).toBe(draft.title);
    expect([...notice.appliesTo]).toEqual(draft.appliesTo);
    expect([...notice.paragraphs]).toEqual(draft.paragraphs.map((p) => p.replace("[release date]", "25 November 2026")));
    expect(notice.paragraphs.join("\n")).not.toMatch(/\[release date\]/);
    expect(notice.acceptance).toBe("none");
    expect(notice.sha256).toBe(crypto.createHash("sha256").update(notice.paragraphs.join("\n\n"), "utf8").digest("hex"));
    expect(Object.keys(notice).sort()).toEqual(Object.keys(catalog.interimNotices["deletion-interim"]).sort());
  }
});

test("on the right documents only: privacy in force + r20; Terms r13 (the Terms in force say nothing about checks)", () => {
  expect([...P.appliesTo]).toEqual([catalog.current.privacy, catalog.upcoming.privacy]);
  expect([...T.appliesTo]).toEqual([catalog.upcoming.terms]);
  expect(T.appliesTo).not.toContain(catalog.current.terms);
  for (const id of [...P.appliesTo, ...T.appliesTo]) expect(Object.hasOwn(catalog.documents, id), id).toBe(true);
});

test("served by the API, never bundled, and never replacing a catalog notice; the reader accepts them", () => {
  for (const id of Object.keys(PRIVATE_SPACES_NOTICES)) expect(Object.hasOwn(catalog.interimNotices, id)).toBe(false);
  const served = publicInterimNotices(catalog.interimNotices, {});
  expect(served["private-spaces-interim"]).toBe(P);
  expect(served["private-spaces-terms"]).toBe(T);
  for (const [id, notice] of Object.entries(catalog.interimNotices)) expect(served[id]).toBe(notice);
  // rora-frontend/src/pages/legal/CurrentPolicy.jsx servedInterimNotices: id shape, kind, <= 20 paragraphs of <= 4000
  // characters, and at most 10 notices the bundle lacks (with PhotoDNA configured as well).
  const unbundled = Object.values(publicInterimNotices(catalog.interimNotices, {}))
    .filter((n) => !Object.hasOwn(catalog.interimNotices, n.id));
  expect(unbundled.length + 1 /* the PhotoDNA notice, while configured */).toBeLessThanOrEqual(10);
  for (const n of [P, T]) {
    expect(n.id).toMatch(/^[a-z0-9][a-z0-9-]{0,79}$/);
    expect(n.title.length).toBeLessThanOrEqual(200);
    expect(n.paragraphs.length).toBeGreaterThan(0);
    expect(n.paragraphs.length).toBeLessThanOrEqual(20);
    for (const p of n.paragraphs) expect(p.length).toBeLessThanOrEqual(4000);
  }
});

test("the 2 December switch is untouched", () => {
  expect(release.intendedSelection).toMatchObject({ terms: "terms:2026-11-24.r13:83469c3a9122a890", privacy: "privacy:2026-11-24.r20:11fe6c6431bf82a6" });
  expect(release.effectiveDate).toBe("2026-12-02");
  expect(release.activationAllowed).toBe(true);
  expect(Object.values(release.requirements).every((v) => v === true)).toBe(true);
});

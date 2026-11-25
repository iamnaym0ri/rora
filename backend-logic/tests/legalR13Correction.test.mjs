// Release 2.2.17a (owner, 13 Nov 2026: "approve the wording, lets do it properly, everything but sending a notice"):
// Privacy Policy r13 is r12 with ONE sentence of "Age eligibility and younger people" replaced and ONE appended
// changelog line. A store's "verification required" gives no age, so the self-declared birthday now decides until the
// store shares one (it used to keep minor mode on). Like r10-r12 it keeps the 2 December 2026 effective date and does
// not restart the notice. The terms stay r10 (they never described this case). This pins all of it mechanically, and
// pins the new claim to the code that does it.
import fs from "node:fs";
import crypto from "node:crypto";
import { describe, expect, test } from "vitest";
import { effectiveAgeStatus } from "../roraArch/contracts/storeAgeSignal.js";

const read = (p) => fs.readFileSync(new URL(`../../${p}`, import.meta.url), "utf8");
const catalog = JSON.parse(read("shared/legal/catalog.json"));
const release = JSON.parse(read("shared/legal/release.json"));
const wording = JSON.parse(read("docs/reports/release-2217a-2026-11-13/legal/r13-wording.json"));
const sha = (text) => crypto.createHash("sha256").update(text, "utf8").digest("hex");

const R12 = { id: "privacy:2026-11-12.r12:f93cf4653bf70133", sha256: "f93cf4653bf70133102611cfc0e9ee38c37659c8608d098d4587c698935c1fc8" };
const R13 = "privacy:2026-11-13.r13:8ab24fac9a24518a";
const TERMS = "terms:2026-11-07.r10:061447ce159b0e4f";
const BEFORE = "Where a store asks for further verification, minor-mode protections stay on until the store shares an age.";
// Owner-approved (13 Nov 2026), verbatim.
const AFTER = "If a store says it still needs to verify your age, it hasn't given us an age, so the birthday you gave decides until the store shares one.";
const CHANGELOG = "13 November 2026: one change to the version of 12 November 2026, with the same 2 December 2026 effective date. When an app store says it still needs to verify your age, it hasn't given us an age, so the birthday you gave now decides until the store shares one (see \"Age eligibility and younger people\"); the earlier text said minor-mode protections stay on until the store shares an age. Nothing else changed.";
const sectionsOf = (id) => JSON.parse(catalog.documents[id].contentText).sections;

describe("legal r13: r12 plus only the store-verification sentence", () => {
  test("the noticed r12 privacy bytes are unchanged", () => {
    const doc = catalog.documents[R12.id];
    expect(doc.sha256).toBe(R12.sha256);
    expect(sha(doc.contentText)).toBe(R12.sha256);
  });

  test("r13 is intact, has r12's effective date and its text equals its structured content", () => {
    const doc = catalog.documents[R13];
    expect(doc.kind).toBe("privacy");
    expect(doc.version).toBe("2026-11-13.r13");
    expect(sha(doc.contentText)).toBe(doc.sha256);
    expect(R13).toBe(`privacy:${doc.version}:${doc.sha256.slice(0, 16)}`);
    expect(doc.contentText).toBe(JSON.stringify(doc.content));
    expect(doc.effectiveDate).toBe(catalog.documents[R12.id].effectiveDate);
    expect(doc.effectiveDate).toBe("2026-12-02");
  });

  test("the wording file is the approved text", () => {
    expect(wording.changes).toEqual([{ section: "p13", index: 2, sentenceBefore: BEFORE, sentenceAfter: AFTER }]);
    expect(wording.changelog).toBe(CHANGELOG);
  });

  test("every section and paragraph equals r12 except the one sentence and one appended changelog line", () => {
    const before = sectionsOf(R12.id);
    const after = sectionsOf(R13);
    expect(after.length).toBe(before.length);
    let changed = 0;
    before.forEach((section, i) => {
      const next = after[i];
      expect(next.id).toBe(section.id);
      expect(next.title).toBe(section.title);
      expect(Object.keys(next).sort()).toEqual(Object.keys(section).sort());
      if (section.id === "changes") {
        expect(next.paragraphs.slice(0, section.paragraphs.length)).toEqual(section.paragraphs);
        expect(next.paragraphs.length).toBe(section.paragraphs.length + 1);
        expect(next.paragraphs.at(-1)).toBe(CHANGELOG);
        return;
      }
      expect(next.paragraphs.length).toBe(section.paragraphs.length);
      section.paragraphs.forEach((p, j) => {
        if (section.id === "p13" && j === 2) {
          expect(p.split(BEFORE)).toHaveLength(2);
          expect(next.paragraphs[j]).toBe(p.replace(BEFORE, AFTER));
          changed += 1;
        } else expect(next.paragraphs[j]).toBe(p);
      });
    });
    expect(changed).toBe(1);
    expect(catalog.documents[R13].contentText).not.toContain(BEFORE);
    expect(CHANGELOG).toMatch(/^13 November 2026: one change to the version of 12 November 2026, with the same 2 December 2026 effective date\./);
    expect(CHANGELOG).toMatch(/Nothing else changed\.$/);
  });

  test("the new sentence matches the code: verification-required over an adult birthday is not minor mode; unknown stays protected", () => {
    const vr = [{ source: "google_play_age_signals", status: "verification_required" }];
    expect(effectiveAgeStatus({ birthdayStatus: { known: true, valid: true, isMinor: false }, signals: vr })).toMatchObject({ band: "adult", minorMode: false });
    expect(effectiveAgeStatus({ birthdayStatus: null, signals: vr })).toMatchObject({ band: "unknown", minorMode: true });
    // "The lowest age wins" still holds for a store age: a shared 16-17 beats the adult birthday.
    expect(effectiveAgeStatus({ birthdayStatus: { known: true, valid: true, isMinor: false }, signals: [...vr, { source: "apple_declared_age_range", status: "shared", lowerBound: 16, upperBound: 17 }] }))
      .toMatchObject({ band: "16_17", minorMode: true });
    // The parent link (r13 p14: "judged by its birthday and any store age signal") still refuses verification-required.
    expect(read("backend-logic/roraArch/services/parentLinkService.js")).toMatch(/status\.band !== AGE_BANDS\.ADULT \|\| status\.verificationRequired/);
  });

  test("the release selects r13 privacy and r10 terms (not activated); the catalog announces them as upcoming", () => {
    // Release 2.2.19: restated to the successor pair (r11 terms + r14 privacy; legalR14Correction.test.mjs).
    // Release 2.2.19k: restated to the successor pair (r11 terms + r16 privacy; legalR16Correction.test.mjs).
    // Release 2.2.19q (List 01 S6): restated to the successor pair (r11 terms + r17 privacy; legalR17Correction.test.mjs).
    // Release 2.2.19u (List 03 part 4): restated to the successor pair (r11 terms + r18 privacy; legalR18Correction.test.mjs).
    // Release 2.2.19z.3 (owner O7, 24 Nov) and 2.2.19z.5 (#2780): restated to the successor pair (r13 terms + r20 privacy; legalR20Correction.test.mjs).
    expect(release.intendedSelection).toEqual({ terms: "terms:2026-11-24.r13:83469c3a9122a890", privacy: "privacy:2026-11-24.r20:11fe6c6431bf82a6" });
    expect(release.documentHashes).toEqual({ terms: catalog.documents["terms:2026-11-24.r13:83469c3a9122a890"].sha256, privacy: catalog.documents["privacy:2026-11-24.r20:11fe6c6431bf82a6"].sha256 });
    expect(release.effectiveDate).toBe("2026-12-02");
    expect(release.activationAllowed).toBe(true); // armed by 2.2.19z.6 (#2807): the job switches at 00:00 UTC on 2 Dec, not before
    expect(release.requirements.reviewedFinalDocuments).toBe(true);
    expect(catalog.upcoming).toEqual({ terms: "terms:2026-11-24.r13:83469c3a9122a890", privacy: "privacy:2026-11-24.r20:11fe6c6431bf82a6" });
  });

  test("the three privacy notices that cover r9-r12 also cover r13; the current-only notices are unchanged", () => {
    for (const key of ["backups-interim", "provider-gifs-privacy", "cloudflare-edge-check"]) {
      const list = catalog.interimNotices[key].appliesTo;
      expect(list.indexOf(R13)).toBe(list.indexOf(R12.id) + 1);
    }
    for (const key of ["safety-checks-interim", "release-2-interim", "deletion-interim"]) {
      expect(catalog.interimNotices[key].appliesTo).toEqual([catalog.current.privacy]);
    }
  });
});

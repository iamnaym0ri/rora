// PLATFORM-SWEEP round 2.2.6 S-07: the r10 legal revision is the noticed r9 plus ONE factual correction (account
// erasure runs automatically after the deadline, then the operator is alerted to verify it), with a visible changelog.
// Coordinator route: the noticed r9 bytes are never edited, r10 keeps r9's effective date, and r10 is the revision
// that activates. This pins all of it mechanically, so a later edit to either revision fails here.
import fs from "node:fs";
import crypto from "node:crypto";
import { describe, expect, test } from "vitest";

const read = (p) => fs.readFileSync(new URL(`../../${p}`, import.meta.url), "utf8");
const catalog = JSON.parse(read("shared/legal/catalog.json"));
const release = JSON.parse(read("shared/legal/release.json"));
const sha = (text) => crypto.createHash("sha256").update(text, "utf8").digest("hex");

const R9 = {
  privacy: { id: "privacy:2026-10-31.r9:9540fa379d3d13ba", sha256: "9540fa379d3d13ba430544e5d46c7b8a8b9435596ae044f4b81399cf160b7991" },
  terms: { id: "terms:2026-10-31.r9:55c1b023719c72cc", sha256: "55c1b023719c72cc48b66c4f732b8864122568460f85055a71325142a0ad8ab5" },
};
const R10 = { privacy: "privacy:2026-11-07.r10:d9d31006a4682a3d", terms: "terms:2026-11-07.r10:061447ce159b0e4f" };
// The one corrected paragraph per document: [section id, paragraph index].
const CORRECTED = { privacy: ["p10", 5], terms: ["t16", 2] };
const sectionsOf = (id) => JSON.parse(catalog.documents[id].contentText).sections;

describe("legal r10: r9 plus only the deletion correction", () => {
  for (const kind of ["privacy", "terms"]) {
    test(`${kind}: the noticed r9 bytes are unchanged (the hash noticed on 31 October)`, () => {
      const doc = catalog.documents[R9[kind].id];
      expect(doc.sha256).toBe(R9[kind].sha256);
      expect(sha(doc.contentText)).toBe(R9[kind].sha256);
    });

    test(`${kind}: r10 is intact, has r9's effective date and its text equals its structured content`, () => {
      const doc = catalog.documents[R10[kind]];
      expect(doc.kind).toBe(kind);
      expect(doc.version).toBe("2026-11-07.r10");
      expect(sha(doc.contentText)).toBe(doc.sha256);
      expect(R10[kind]).toBe(`${kind}:${doc.version}:${doc.sha256.slice(0, 16)}`);
      expect(doc.contentText).toBe(JSON.stringify(doc.content));
      expect(doc.effectiveDate).toBe(catalog.documents[R9[kind].id].effectiveDate);
      expect(doc.effectiveDate).toBe("2026-12-02");
    });

    test(`${kind}: every section and paragraph equals r9 except the corrected paragraph and the appended changelog`, () => {
      const before = sectionsOf(R9[kind].id);
      const after = sectionsOf(R10[kind]);
      expect(after.length).toBe(before.length + 1);
      const [sectionId, index] = CORRECTED[kind];
      let corrected = 0;
      before.forEach((section, i) => {
        const next = after[i];
        expect(next.id).toBe(section.id);
        expect(next.title).toBe(section.title);
        expect(Object.keys(next).sort()).toEqual(Object.keys(section).sort());
        expect(next.paragraphs.length).toBe(section.paragraphs.length);
        section.paragraphs.forEach((p, j) => {
          if (section.id === sectionId && j === index) { expect(next.paragraphs[j]).not.toBe(p); corrected += 1; }
          else expect(next.paragraphs[j]).toBe(p);
        });
      });
      expect(corrected).toBe(1);
      const changes = after[after.length - 1];
      expect(changes.id).toBe("changes");
      expect(changes.title).toBe("Changes in this version");
      expect(changes.paragraphs).toHaveLength(1);
      expect(changes.paragraphs[0]).toMatch(/^7 November 2026: one correction to the version published on 31 October 2026, with the same 2 December 2026 effective date\./);
      expect(changes.paragraphs[0]).toMatch(/reduces none of your rights\. Nothing else changed\.$/);
    });

    test(`${kind}: the corrected paragraph states automatic erasure and the operator alert, not a manual check first`, () => {
      const [sectionId, index] = CORRECTED[kind];
      const text = sectionsOf(R10[kind]).find((s) => s.id === sectionId).paragraphs[index];
      expect(text).toMatch(/erased automatically within 30 days after the deadline|erased automatically, within 30 days after the deadline/);
      expect(text).toMatch(/operator is alerted to verify/);
      expect(text).not.toMatch(/operator checks/);
      expect(text).not.toMatch(/manual/i);
      // No new timetable: the 30-day window after the deadline is the one r9 noticed.
      const old = sectionsOf(R9[kind].id).find((s) => s.id === sectionId).paragraphs[index];
      expect(old).toMatch(/within 30 days after the deadline/);
    });
  }

  // Release 2.2.13: the privacy selection moved on to r11 (r10 plus the NCMEC-report correction; pinned in
  // legalR11Correction.test.mjs). The r10 terms stay selected, and both r10 documents stay in the catalog.
  // Release 2.2.19: restated. r14 privacy and r11 terms (r13 and r10 plus the owner-directed learning sentences,
  // legalR14Correction.test.mjs) superseded them as the selected upcoming pair, same 2 December date.
  test("the release selects the r11 terms (r10's successor; not activated), and the catalog announces them as upcoming", () => {
    // Release 2.2.19z.3 (owner O7, 24 Nov) and 2.2.19z.5 (#2780): restated to the successor pair (r13 terms + r20 privacy; legalR20Correction.test.mjs).
    const T11 = "terms:2026-11-24.r13:83469c3a9122a890";
    expect(catalog.documents[R10.terms]).toBeTruthy();
    expect(release.intendedSelection.terms).toBe(T11);
    expect(release.documentHashes.terms).toBe(catalog.documents[T11].sha256);
    expect(release.effectiveDate).toBe("2026-12-02");
    expect(release.activationAllowed).toBe(true); // armed by 2.2.19z.6 (#2807): the job switches at 00:00 UTC on 2 Dec, not before
    expect(catalog.upcoming.terms).toBe(T11);
    expect(catalog.documents[R10.privacy].sha256).toBe("d9d31006a4682a3df91cfb4901c726cbd1bb7f00582099f0becc8829cfe4b222");
  });
});

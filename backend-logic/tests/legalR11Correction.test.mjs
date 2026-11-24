// PLATFORM-SWEEP release 2.2.13 (board #2366 C, owner-approved 10 Nov): Privacy Policy r11 is the noticed r10 privacy
// text plus ONE factual correction (the paragraph "What a report to NCMEC contains." now says known-material matches
// are reported automatically, with the matched file sent only to NCMEC) and ONE appended changelog line. Like r10 it
// keeps the 2 December 2026 effective date and does not restart the notice. The terms stay r10. This pins all of it
// mechanically, and pins each sentence of the new paragraph to the reporter that does the work.
import fs from "node:fs";
import crypto from "node:crypto";
import { describe, expect, test } from "vitest";

const read = (p) => fs.readFileSync(new URL(`../../${p}`, import.meta.url), "utf8");
const catalog = JSON.parse(read("shared/legal/catalog.json"));
const release = JSON.parse(read("shared/legal/release.json"));
const sha = (text) => crypto.createHash("sha256").update(text, "utf8").digest("hex");

const R10 = { id: "privacy:2026-11-07.r10:d9d31006a4682a3d", sha256: "d9d31006a4682a3df91cfb4901c726cbd1bb7f00582099f0becc8829cfe4b222" };
const R10_TERMS = "terms:2026-11-07.r10:061447ce159b0e4f";
const R11 = "privacy:2026-11-10.r11:d28d9ff3fd6170fe";
const CORRECTED = ["p16", 7];
// Owner-approved text (#2366 C), verbatim.
const OWNER_TEXT = "What a report to NCMEC contains. A match with known child sexual abuse material is reported automatically through NCMEC's CyberTipline reporting service; any other report is filed by the operator. An automatic report contains the uploader's account ID and username, the IP address and time of the upload, the file's original name, and the matched file itself, which is sent only to NCMEC and is not viewed by anyone at Rora. A report the operator files can also include the display name, email and age band (never your full birthday); how and when the account was created and when it last signed in; where the file was shared (a post, direct message, profile or community); and the file's fingerprints and the type of match. A report the operator files does not include the file.";
const sectionsOf = (id) => JSON.parse(catalog.documents[id].contentText).sections;

describe("legal r11: r10 plus only the NCMEC-report correction", () => {
  test("the noticed r10 privacy bytes are unchanged", () => {
    const doc = catalog.documents[R10.id];
    expect(doc.sha256).toBe(R10.sha256);
    expect(sha(doc.contentText)).toBe(R10.sha256);
  });

  test("r11 is intact, has r10's effective date and its text equals its structured content", () => {
    const doc = catalog.documents[R11];
    expect(doc.kind).toBe("privacy");
    expect(doc.version).toBe("2026-11-10.r11");
    expect(sha(doc.contentText)).toBe(doc.sha256);
    expect(R11).toBe(`privacy:${doc.version}:${doc.sha256.slice(0, 16)}`);
    expect(doc.contentText).toBe(JSON.stringify(doc.content));
    expect(doc.effectiveDate).toBe(catalog.documents[R10.id].effectiveDate);
    expect(doc.effectiveDate).toBe("2026-12-02");
  });

  test("every section and paragraph equals r10 except the corrected paragraph and one appended changelog line", () => {
    const before = sectionsOf(R10.id);
    const after = sectionsOf(R11);
    expect(after.length).toBe(before.length);
    let corrected = 0;
    before.forEach((section, i) => {
      const next = after[i];
      expect(next.id).toBe(section.id);
      expect(next.title).toBe(section.title);
      expect(Object.keys(next).sort()).toEqual(Object.keys(section).sort());
      if (section.id === "changes") {
        expect(next.paragraphs.slice(0, section.paragraphs.length)).toEqual(section.paragraphs);
        expect(next.paragraphs.length).toBe(section.paragraphs.length + 1);
        return;
      }
      expect(next.paragraphs.length).toBe(section.paragraphs.length);
      section.paragraphs.forEach((p, j) => {
        if (section.id === CORRECTED[0] && j === CORRECTED[1]) { expect(next.paragraphs[j]).not.toBe(p); corrected += 1; }
        else expect(next.paragraphs[j]).toBe(p);
      });
    });
    expect(corrected).toBe(1);
    const line = after.at(-1).paragraphs.at(-1);
    expect(line).toMatch(/^10 November 2026: one correction to the version of 7 November 2026, with the same 2 December 2026 effective date\./);
    expect(line).toMatch(/the earlier text said the operator files each report and that the file is not sent with it\./);
    expect(line).toMatch(/Nothing else changed\.$/);
  });

  test("the corrected paragraph is exactly the owner-approved text and replaces the operator-files statement", () => {
    const [sectionId, index] = CORRECTED;
    expect(sectionsOf(R11).find((s) => s.id === sectionId).paragraphs[index]).toBe(OWNER_TEXT);
    const old = sectionsOf(R10.id).find((s) => s.id === sectionId).paragraphs[index];
    expect(old).toMatch(/^What a report to NCMEC contains\. The operator files each report to the CyberTipline\./);
    expect(old).toMatch(/The file itself is not opened or sent with the report\.$/);
    expect(catalog.documents[R11].contentText).not.toContain("The operator files each report to the CyberTipline.");
  });

  test("each claim of the paragraph matches the automated reporter (fields, the file upload, NCMEC only)", () => {
    const reporter = read("backend-logic/mediaArch/knownContent/reporters/ncmecCyberTipline.js");
    // "the matched file itself, which is sent only to NCMEC": the reporter uploads the file to the report.
    expect(reporter).toMatch(/return call\("\/upload", \{ body: data, operation: "upload", reportId \}\);/);
    // "the file's original name": fileDetails carries originalFileName from the upload's facts.
    expect(reporter).toMatch(/buildFileDetailsXml\(\{ reportId, fileId, originalFileName: facts\.originalName \|\| null,/);
    // "the uploader's account ID and username": espIdentifier = the uploader's id, screenName = the username.
    expect(reporter).toMatch(/espIdentifier: caseRecord\.uploaderUserId != null \? String\(caseRecord\.uploaderUserId\) : null, screenName,/);
    expect(reporter).toMatch(/return \{ screenName: data\?\.username \|\| null \};/);
    // "the IP address and time of the upload": one ipCaptureEvent, event Upload, from the upload context.
    expect(reporter).toMatch(/el\("eventName", "Upload"\)/);
    expect(reporter).toMatch(/ipAddress: caseRecord\.uploadContext\?\.ip \|\| null, ipDateTime: caseRecord\.uploadContext\?\.receivedAt/);
  });

  // Release 2.2.16: restated. r12 (r11 plus the owner-approved provider sign-up correction, legalR12Correction.test.mjs)
  // superseded r11 as the selected upcoming privacy policy with the same 2 December date; r11's own bytes stay pinned above.
  // Release 2.2.17a: r13 (r12's successor) is the selected upcoming privacy policy now (legalR13Correction.test.mjs).
  test("the release selects r13 (r11's successor's successor) privacy and r10 terms (not activated); the catalog announces them as upcoming", () => {
    const R12 = "privacy:2026-11-13.r13:8ab24fac9a24518a";
    // Release 2.2.19: restated to the successor pair (r11 terms + r14 privacy; legalR14Correction.test.mjs).
    // Release 2.2.19k: restated to the successor pair (r11 terms + r16 privacy; legalR16Correction.test.mjs).
    // Release 2.2.19q (List 01 S6): restated to the successor pair (r11 terms + r17 privacy; legalR17Correction.test.mjs).
    // Release 2.2.19u (List 03 part 4): restated to the successor pair (r11 terms + r18 privacy; legalR18Correction.test.mjs).
    // Release 2.2.19z.3 (owner O7, 24 Nov) and 2.2.19z.5 (#2780): restated to the successor pair (r13 terms + r20 privacy; legalR20Correction.test.mjs).
    expect(release.intendedSelection).toEqual({ terms: "terms:2026-11-24.r13:83469c3a9122a890", privacy: "privacy:2026-11-24.r20:11fe6c6431bf82a6" });
    expect(release.documentHashes).toEqual({ terms: catalog.documents["terms:2026-11-24.r13:83469c3a9122a890"].sha256, privacy: catalog.documents["privacy:2026-11-24.r20:11fe6c6431bf82a6"].sha256 });
    expect(release.effectiveDate).toBe("2026-12-02");
    expect(release.activationAllowed).toBe(true); // armed by 2.2.19z.6 (#2807): the job switches at 00:00 UTC on 2 Dec, not before
    // The owner confirmed the full r11 text, changelog line included, on 10 Nov (coordinator note on server-assemble
    // server-mwa0b9dn-jfxnp), as the r10 confirmation did (16d75ba3). Activation itself stays off until the seal.
    expect(release.requirements.reviewedFinalDocuments).toBe(true);
    expect(catalog.upcoming).toEqual({ terms: "terms:2026-11-24.r13:83469c3a9122a890", privacy: "privacy:2026-11-24.r20:11fe6c6431bf82a6" });
  });

  test("the three privacy notices that cover r9 and r10 also cover r11; the current-only notices are unchanged", () => {
    for (const key of ["backups-interim", "provider-gifs-privacy", "cloudflare-edge-check"]) {
      const list = catalog.interimNotices[key].appliesTo;
      expect(list).toContain(R10.id);
      expect(list.indexOf(R11)).toBe(list.indexOf(R10.id) + 1);
    }
    for (const key of ["safety-checks-interim", "release-2-interim", "deletion-interim"]) {
      expect(catalog.interimNotices[key].appliesTo).toEqual([catalog.current.privacy]);
    }
  });
});

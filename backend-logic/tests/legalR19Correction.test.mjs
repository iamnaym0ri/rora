// Release 2.2.19z.3 (owner, 24 Nov 2026, coordinator #2750: "Approve for the switch, no notice."): the 2 December texts
// as approved. Privacy Policy r19 is r18 and Terms r12 is r11, each with exactly the approved passages changed and ONE
// appended changelog line: Texas, Utah and Louisiana 18+ in the five paragraphs (O7 §4b) and the unchecked-image
// sentence (O7 §4a). Like r10-r18 they keep the 2 December 2026 effective date, ask for no acceptance and send no
// notice (step L19 repoints the record). This pins all of it mechanically, pins the claims to the code that makes them
// true, and pins the owner-confirmed activation flags (12 of 14 since O5, #2766; activation stays off).
import fs from "node:fs";
import crypto from "node:crypto";
import { describe, expect, test } from "vitest";

process.env.SUPABASE_URL ||= "http://127.0.0.1:9";
process.env.SUPABASE_SERVICE_ROLE_KEY ||= "x";
const { PHOTODNA_NOTICE } = await import("../mediaArch/knownContent/photoDnaNotice.js");

const read = (p) => fs.readFileSync(new URL(`../../${p}`, import.meta.url), "utf8");
const DIR = "docs/reports/release-2219z3-2026-11-24/legal";
const catalog = JSON.parse(read("shared/legal/catalog.json"));
const release = JSON.parse(read("shared/legal/release.json"));
const wording = { privacy: JSON.parse(read(`${DIR}/r19-wording.json`)), terms: JSON.parse(read(`${DIR}/r12-wording.json`)) };
const sha = (text) => crypto.createHash("sha256").update(text, "utf8").digest("hex");

const BASE = {
  privacy: { id: "privacy:2026-11-22.r18:16df9baed99b52cd", sha256: "16df9baed99b52cd367af9c0c74b448855b4a2ddb1d3ec58c728f9db0cebb607" },
  terms: { id: "terms:2026-11-14.r11:b2559880b4ee2b0c", sha256: "b2559880b4ee2b0cb2b61dcde7c056a51b571f0420f3f6be682164cc6389efc5" },
};
const NEXT = { privacy: "privacy:2026-11-24.r19:4dc0b774ac8195d3", terms: "terms:2026-11-24.r12:bcec3e71092667af" };
const VERSION = { privacy: "2026-11-24.r19", terms: "2026-11-24.r12" };
const IN_FORCE = { terms: "terms:2026-03-12:0fd2e027afe65b6a", privacy: "privacy:2026-09-05:067c5d437baa43d7" };
const STATES = "Mississippi, Tennessee, Texas, Utah and Louisiana";
const sectionsOf = (id) => JSON.parse(catalog.documents[id].contentText).sections;
const paragraph = (id, section, index) => sectionsOf(id).find((s) => s.id === section).paragraphs[index];

// The approved passages (activation report §4a/§4b, approved 24 Nov), as they read in r19 and r12.
const APPROVED = {
  privacy: [
    ["p1", 6, `• You must be at least 16 to use Rora, and at least 18 in ${STATES}. New accounts can be created only from 12 countries (see "Where Rora is available").`],
    ["p13", 0, `Minimum age. You must be at least 16 to create or use a Rora account, and at least 18 in ${STATES} (see "Where Rora is available").`],
    ["p15", 8, "Posts and other uploads are shown to other people only after the checks have passed. If Google gives no answer for an image or video, the nudity check counts as passed once the known-material check has passed, and the result is recorded as unchecked."],
    ["p19", 1, `US states. In ${STATES}, state law requires parental consent for under-18 accounts or app use, so Rora is available there only to people aged 18 or older. A 16–17 sign-up from those states is refused`],
  ],
  terms: [
    ["t2", 0, `Minimum age. You must be at least 16 to create or use a Rora account. In ${STATES}, where state law requires parental consent for under-18 accounts or app use, you must be at least 18. You must also meet`],
    ["t22", 1, `In ${STATES}, Rora is available only to people aged 18 or older: a 16–17 sign-up from those states is refused`],
  ],
};
const CHANGELOG = {
  privacy: "24 November 2026: one change to the version of 22 November 2026, with the same 2 December 2026 effective date. Sign-up in Texas, Utah and Louisiana is now for people aged 18 or older, as in Mississippi and Tennessee; and \"Safety checks on uploads and messages\" now says that an image or video Google gives no answer for is shown once the known-material check has passed. Nothing else changed.",
  terms: "24 November 2026: one change to the version of 14 November 2026, with the same 2 December 2026 effective date. In Texas, Utah and Louisiana, as in Mississippi and Tennessee, Rora is available only to people aged 18 or older. Nothing else changed.",
};

describe("legal r19 / terms r12: r18 and r11 plus only the approved passages (owner, 24 Nov)", () => {
  test("the base bytes are unchanged and the documents in force are untouched", () => {
    for (const kind of ["privacy", "terms"]) {
      expect(catalog.documents[BASE[kind].id].sha256).toBe(BASE[kind].sha256);
      expect(sha(catalog.documents[BASE[kind].id].contentText)).toBe(BASE[kind].sha256);
    }
    expect(catalog.current).toEqual(IN_FORCE);
  });

  test("r19 and r12 are intact, keep the 2 December 2026 date, and their text equals their structured content", () => {
    for (const kind of ["privacy", "terms"]) {
      const doc = catalog.documents[NEXT[kind]];
      expect(doc.kind).toBe(kind);
      expect(doc.version).toBe(VERSION[kind]);
      expect(sha(doc.contentText)).toBe(doc.sha256);
      expect(NEXT[kind]).toBe(`${kind}:${doc.version}:${doc.sha256.slice(0, 16)}`);
      expect(doc.contentText).toBe(JSON.stringify(doc.content));
      expect(doc.effectiveDate).toBe("2026-12-02");
    }
  });

  test("the wording files carry the approved changelog lines verbatim, dated 24 November", () => {
    for (const kind of ["privacy", "terms"]) {
      expect(wording[kind].base).toBe(BASE[kind].id);
      expect(wording[kind].version).toBe(VERSION[kind]);
      expect(wording[kind].effectiveDate).toBe("2026-12-02");
      expect(wording[kind].changelog).toBe(CHANGELOG[kind]);
      expect(wording[kind].approval).toMatch(/"Approve for the switch, no notice\."/);
    }
    expect(wording.privacy.changes.map((c) => `${c.section}:${c.index}`)).toEqual(["p1:6", "p13:0", "p15:8", "p19:1"]);
    expect(wording.terms.changes.map((c) => `${c.section}:${c.index}`)).toEqual(["t2:0", "t22:1"]);
  });

  test("every section and paragraph equals the base except the approved ones and one appended changelog line", () => {
    for (const kind of ["privacy", "terms"]) {
      const before = sectionsOf(BASE[kind].id), after = sectionsOf(NEXT[kind]);
      const approved = new Map(APPROVED[kind].map(([s, i, text]) => [`${s}:${i}`, text]));
      expect(after.length).toBe(before.length);
      let changed = 0;
      before.forEach((section, i) => {
        const next = after[i];
        expect([next.id, next.title]).toEqual([section.id, section.title]);
        if (section.id === "changes") {
          expect(next.paragraphs.slice(0, -1)).toEqual(section.paragraphs);
          expect(next.paragraphs.at(-1)).toBe(CHANGELOG[kind]);
          return;
        }
        expect(next.paragraphs.length).toBe(section.paragraphs.length);
        section.paragraphs.forEach((p, j) => {
          const text = approved.get(`${section.id}:${j}`);
          if (text) {
            expect(next.paragraphs[j]).not.toBe(p);
            expect(next.paragraphs[j]).toContain(text);
            changed += 1;
          } else expect(next.paragraphs[j]).toBe(p);
        });
      });
      expect(changed).toBe(APPROVED[kind].length);
    }
    expect(sectionsOf(NEXT.privacy).find((s) => s.id === "p15").title).toBe("Safety checks on uploads and messages");
  });

  test("outside the changelog, no paragraph of r19 or r12 still names only Mississippi and Tennessee", () => {
    for (const id of Object.values(NEXT)) {
      const body = sectionsOf(id).filter((s) => s.id !== "changes").flatMap((s) => s.paragraphs).join("\n");
      expect(body).not.toMatch(/Mississippi and Tennessee/);
      expect(body.split(STATES).length - 1).toBe(id === NEXT.privacy ? 3 : 2);
    }
  });

  test("the claims hold in the code: the five gated states, and the unchecked rule", () => {
    const regions = JSON.parse(read("backend-logic/roraArch/contracts/signupRegions.json"));
    expect([...regions.gatedUsStates].sort()).toEqual(["LA", "MS", "TN", "TX", "UT"]);
    const policy = read("embed-worker/media_policy.py");
    expect(policy).toMatch(/recorded as `unchecked`/);
    expect(read("embed-worker/media_assessment.py")).toMatch(/def apply_unchecked_rule\(/);
  });

  test("the release selects the successor pair of r12 terms and r19 privacy (not activated); the catalog announces it as upcoming", () => {
    // Release 2.2.19z.5 (#2780): restated to the successor pair (r13 terms + r20 privacy; legalR20Correction.test.mjs).
    const T13 = "terms:2026-11-24.r13:83469c3a9122a890", R20 = "privacy:2026-11-24.r20:11fe6c6431bf82a6";
    expect(release.intendedSelection).toEqual({ terms: T13, privacy: R20 });
    expect(release.documentHashes).toEqual({ terms: catalog.documents[T13].sha256, privacy: catalog.documents[R20].sha256 });
    expect(release.effectiveDate).toBe("2026-12-02");
    expect(catalog.upcoming).toEqual({ terms: T13, privacy: R20 });
  });

  test("the owner's 24 Nov confirmations are recorded (12 of 14 then; 13 since #2780, 14 since #2804, legalR20Correction); armed since 2.2.19z.6 (#2807)", () => {
    // O1 contact_and_market_scope, O4 provider_configuration, O6 absence_and_removal (with F1, #2749), O7 age_and_regions,
    // and reviewedFinalDocuments (the owner confirmed the r19/r12 wording): "Approve for the switch, no notice."
    // O5 mailbox_delivery (#2766/#2767): an outside address emailed rora-contact@, the owner replied from that inbox and
    // the reply arrived outside; reported by the owner at about 19:26Z on 24 Nov.
    for (const key of ["contact_and_market_scope", "provider_configuration", "absence_and_removal", "age_and_regions", "reviewedFinalDocuments", "mailbox_delivery"]) {
      expect(release.requirements[key]).toBe(true);
    }
    expect(Object.entries(release.requirements).filter(([, v]) => v !== true).map(([k]) => k))
      .toEqual([]); // 2.2.19z.5 (#2780): retained_copies closed on the system check; #2804: O8 admin_data_handling.
    expect(release.activationAllowed).toBe(true); // armed by 2.2.19z.6 (#2807): the job switches at 00:00 UTC on 2 Dec, not before
  });

  test("the notices that cover r18 also cover r19, the Terms notice covers r12 after r11; current-only notices keep their lists; PhotoDNA covers r19", () => {
    for (const key of ["backups-interim", "provider-gifs-privacy", "cloudflare-edge-check"]) {
      const list = catalog.interimNotices[key].appliesTo;
      expect(list.indexOf(NEXT.privacy)).toBe(list.indexOf(BASE.privacy.id) + 1);
      expect(list.at(-1)).toBe("privacy:2026-11-24.r20:11fe6c6431bf82a6"); // Release 2.2.19z.5: r20 follows r19 (legalR20Correction.test.mjs).
    }
    const terms = catalog.interimNotices["provider-gifs-terms"].appliesTo;
    expect(terms.indexOf(NEXT.terms)).toBe(terms.indexOf(BASE.terms.id) + 1);
    expect(terms.at(-1)).toBe("terms:2026-11-24.r13:83469c3a9122a890"); // Release 2.2.19z.5: terms r13 follows r12.
    for (const key of ["safety-checks-interim", "release-2-interim", "deletion-interim"]) {
      expect(catalog.interimNotices[key].appliesTo).toEqual([catalog.current.privacy]);
    }
    expect(PHOTODNA_NOTICE.appliesTo.indexOf(NEXT.privacy)).toBe(PHOTODNA_NOTICE.appliesTo.indexOf(BASE.privacy.id) + 1);
  });

  test("the generated step L19 moves the record r11 + r18 -> r12 + r19 and back, and nothing else", () => {
    const forward = read(`${DIR}/legal-r19-notice.sql`), rollback = read(`${DIR}/legal-r19-notice.rollback.sql`);
    expect(forward).toContain(`UPDATE public.legal_upcoming_notice SET terms_id='${NEXT.terms}',privacy_id='${NEXT.privacy}',updated_at=clock_timestamp() WHERE singleton;`);
    expect(rollback).toContain(`UPDATE public.legal_upcoming_notice SET terms_id='${BASE.terms.id}',privacy_id='${BASE.privacy.id}',updated_at=clock_timestamp() WHERE singleton;`);
    expect(forward.match(/^UPDATE /gm)).toHaveLength(1);
    expect(rollback.match(/^UPDATE /gm)).toHaveLength(1);
    expect(forward.match(/^INSERT INTO public\.legal_documents/gm)).toHaveLength(2);
    expect(read(`${DIR}/legal-r19-notice.verify.sql`)).toMatch(/^ROLLBACK;$/m);
  });
});

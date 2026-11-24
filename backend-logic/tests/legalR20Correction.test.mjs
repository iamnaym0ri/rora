// Release 2.2.19z.5 (owner, 24 Nov 2026, coordinator #2780: "let's go with the recommendation for the three
// decisions"): the 2 December texts say what the system now does. Privacy Policy r20 is r19 and Terms r13 is r12, each
// with exactly ONE approved sentence changed (an automatic check verifies each completed erasure and the copies held
// elsewhere, alerting the operator to anything it finds or cannot confirm; legal-text-diff.md of 2.2.19z.4) and ONE
// appended changelog line. Like r10-r19 they keep the 2 December 2026 effective date, ask for no acceptance and send no
// notice (step L20 repoints the record). This pins it mechanically, pins the claim to the code that makes it true, and
// pins the activation flags (14 of 14 since O8, #2804: the owner decided TD-93R7XSP9EZ; armed by 2.2.19z.6, #2807: the job
// switches at 00:00 UTC on 2 December 2026, not before).
import fs from "node:fs";
import crypto from "node:crypto";
import { describe, expect, test } from "vitest";

process.env.SUPABASE_URL ||= "http://127.0.0.1:9";
process.env.SUPABASE_SERVICE_ROLE_KEY ||= "x";
const { PHOTODNA_NOTICE } = await import("../mediaArch/knownContent/photoDnaNotice.js");

const read = (p) => fs.readFileSync(new URL(`../../${p}`, import.meta.url), "utf8");
const DIR = "docs/reports/release-2219z5-2026-11-24/legal";
const catalog = JSON.parse(read("shared/legal/catalog.json"));
const release = JSON.parse(read("shared/legal/release.json"));
const wording = { privacy: JSON.parse(read(`${DIR}/r20-wording.json`)), terms: JSON.parse(read(`${DIR}/r13-wording.json`)) };
const sha = (text) => crypto.createHash("sha256").update(text, "utf8").digest("hex");

const BASE = {
  privacy: { id: "privacy:2026-11-24.r19:4dc0b774ac8195d3", sha256: "4dc0b774ac8195d3133c5aa42699a00be449c62895c88f74c9b6eaab84c0bdc6" },
  terms: { id: "terms:2026-11-24.r12:bcec3e71092667af", sha256: "bcec3e71092667af2f1653d95b96f7f2c4f35ca3724f733ffd3242606a549375" },
};
const NEXT = { privacy: "privacy:2026-11-24.r20:11fe6c6431bf82a6", terms: "terms:2026-11-24.r13:83469c3a9122a890" };
const VERSION = { privacy: "2026-11-24.r20", terms: "2026-11-24.r13" };
const IN_FORCE = { terms: "terms:2026-03-12:0fd2e027afe65b6a", privacy: "privacy:2026-09-05:067c5d437baa43d7" };
const sectionsOf = (id) => JSON.parse(catalog.documents[id].contentText).sections;

// The approved sentences (legal-text-diff.md of 2.2.19z.4, "Proposed"), as they read in r20 and r13.
const APPROVED = {
  privacy: [["p10", 5, "The account is then erased automatically, within 30 days after the deadline: the records that mention you are handled by fixed rules, and an automatic check then verifies the completed erasure and copies held elsewhere, alerting the operator to anything it finds or cannot confirm."]],
  terms: [["t16", 2, "After the deadline, restoration is no longer available: the account is erased automatically within 30 days after the deadline, and an automatic check verifies the erasure and related copies, alerting the operator to anything it finds or cannot confirm."]],
};
const LINE = "An automatic check now verifies each completed erasure and the copies held elsewhere; the operator is alerted only to what it finds or cannot confirm";
const CHANGELOG = {
  privacy: `24 November 2026: one change to the earlier version of 24 November 2026, with the same 2 December 2026 effective date. ${LINE} (see "Retention, deletion and remaining copies"). Nothing else changed.`,
  terms: `24 November 2026: one change to the earlier version of 24 November 2026, with the same 2 December 2026 effective date. ${LINE} (see "Leaving, deletion and continuing works"). Nothing else changed.`,
};

describe("legal r20 / terms r13: r19 and r12 plus only the approved sentence (owner, 24 Nov, #2780)", () => {
  test("the base bytes are unchanged and the documents in force are untouched", () => {
    for (const kind of ["privacy", "terms"]) {
      expect(catalog.documents[BASE[kind].id].sha256).toBe(BASE[kind].sha256);
      expect(sha(catalog.documents[BASE[kind].id].contentText)).toBe(BASE[kind].sha256);
    }
    expect(catalog.current).toEqual(IN_FORCE);
  });

  test("r20 and r13 are intact, keep the 2 December 2026 date, and their text equals their structured content", () => {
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

  test("the wording files carry the approved sentence and changelog line verbatim, dated 24 November", () => {
    for (const kind of ["privacy", "terms"]) {
      expect(wording[kind].base).toBe(BASE[kind].id);
      expect(wording[kind].version).toBe(VERSION[kind]);
      expect(wording[kind].effectiveDate).toBe("2026-12-02");
      expect(wording[kind].changelog).toBe(CHANGELOG[kind]);
      expect(wording[kind].approval).toMatch(/"let's go with the recommendation for the three decisions"/);
      expect(wording[kind].changes.map((c) => [c.section, c.index, c.sentenceAfter])).toEqual(APPROVED[kind]);
    }
  });

  test("every section and paragraph equals the base except the approved one and one appended changelog line", () => {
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
      expect(changed).toBe(1);
    }
    expect(sectionsOf(NEXT.privacy).find((s) => s.id === "p10").title).toBe("Retention, deletion and remaining copies");
    expect(sectionsOf(NEXT.terms).find((s) => s.id === "t16").title).toBe("Leaving, deletion and continuing works");
  });

  test("outside the changelog, neither text still says the operator is alerted to verify each erasure", () => {
    for (const id of Object.values(NEXT)) {
      const body = sectionsOf(id).filter((s) => s.id !== "changes").flatMap((s) => s.paragraphs).join("\n");
      expect(body).not.toMatch(/operator is alerted to verify/);
      expect(body).toMatch(/alerting the operator to anything it finds or cannot confirm/);
    }
  });

  test("the claim holds in the code: the system verifies, and only exceptions reach the operator", () => {
    const check = read("backend-logic/roraArch/services/deletionSystemCheck.js");
    expect(check).toMatch(/record_system_deletion_verification_v1/);
    expect(check).toMatch(/record_system_deletion_recheck_v1/);
    const job = read("backend-logic/roraArch/services/accountDeletionVerification.js");
    expect(job).toMatch(/EXCEPTION_FILTER = 'state\.eq\.copies_found,and\(state\.eq\.pending,system_outcome\.eq\.exception\)'/);
  });

  test("the release selects r13 terms and r20 privacy (not activated); the catalog announces them as upcoming", () => {
    expect(release.intendedSelection).toEqual({ terms: NEXT.terms, privacy: NEXT.privacy });
    expect(release.documentHashes).toEqual({ terms: catalog.documents[NEXT.terms].sha256, privacy: catalog.documents[NEXT.privacy].sha256 });
    expect(release.effectiveDate).toBe("2026-12-02");
    expect(catalog.upcoming).toEqual({ terms: NEXT.terms, privacy: NEXT.privacy });
  });

  test("14 of 14 recorded: retained_copies closed on the system check (#2780 item 2), O8 by the owner's TAKE IT DOWN decision (#2804); armed (2.2.19z.6, #2807)", () => {
    // O8 admin_data_handling: TD-93R7XSP9EZ came in through the website intake (24 Nov 03:25:36Z, owner alerted at once) and
    // the owner decided it in the admin portal at 23:11:32Z (removed; note recorded; removal record complete; audited).
    for (const key of ["retained_copies", "mailbox_delivery", "reviewedFinalDocuments", "admin_data_handling"]) expect(release.requirements[key]).toBe(true);
    expect(Object.entries(release.requirements).filter(([, v]) => v !== true).map(([k]) => k)).toEqual([]);
    expect(release.activationAllowed).toBe(true); // the arming release 2.2.19z.6 (#2807)
    expect(release.effectiveDate).toBe("2026-12-02"); // unchanged: nothing takes effect early
  });

  test("the notices that cover r19 also cover r20, the Terms notice covers r13 after r12; current-only notices keep their lists; PhotoDNA covers r20", () => {
    for (const key of ["backups-interim", "provider-gifs-privacy", "cloudflare-edge-check"]) {
      const list = catalog.interimNotices[key].appliesTo;
      expect(list.indexOf(NEXT.privacy)).toBe(list.indexOf(BASE.privacy.id) + 1);
      expect(list.at(-1)).toBe(NEXT.privacy);
    }
    const terms = catalog.interimNotices["provider-gifs-terms"].appliesTo;
    expect(terms.indexOf(NEXT.terms)).toBe(terms.indexOf(BASE.terms.id) + 1);
    expect(terms.at(-1)).toBe(NEXT.terms);
    for (const key of ["safety-checks-interim", "release-2-interim", "deletion-interim"]) {
      expect(catalog.interimNotices[key].appliesTo).toEqual([catalog.current.privacy]);
    }
    expect(PHOTODNA_NOTICE.appliesTo.indexOf(NEXT.privacy)).toBe(PHOTODNA_NOTICE.appliesTo.indexOf(BASE.privacy.id) + 1);
    expect(PHOTODNA_NOTICE.appliesTo.at(-1)).toBe(NEXT.privacy);
  });

  test("the generated step L20 moves the record r12 + r19 -> r13 + r20 and back, and nothing else", () => {
    const forward = read(`${DIR}/legal-r20-notice.sql`), rollback = read(`${DIR}/legal-r20-notice.rollback.sql`);
    expect(forward).toContain(`UPDATE public.legal_upcoming_notice SET terms_id='${NEXT.terms}',privacy_id='${NEXT.privacy}',updated_at=clock_timestamp() WHERE singleton;`);
    expect(rollback).toContain(`UPDATE public.legal_upcoming_notice SET terms_id='${BASE.terms.id}',privacy_id='${BASE.privacy.id}',updated_at=clock_timestamp() WHERE singleton;`);
    expect(forward.match(/^UPDATE /gm)).toHaveLength(1);
    expect(rollback.match(/^UPDATE /gm)).toHaveLength(1);
    expect(forward.match(/^INSERT INTO public\.legal_documents/gm)).toHaveLength(2);
    expect(read(`${DIR}/legal-r20-notice.verify.sql`)).toMatch(/^ROLLBACK;$/m);
  });
});

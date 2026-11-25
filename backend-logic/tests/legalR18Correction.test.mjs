// REFINEMENT List 03 part 4 (coordinator #2555, 22 Nov 2026; release 2.2.19u): the Privacy Policy says that Rora keeps
// copies of recent conversations and opened media on the device. Privacy Policy r18 is r17 with exactly the one
// owner-approved sentence added after "...feature caches." in "Cookies, browser storage and device choices" and ONE
// appended changelog line. Like r10-r17 it keeps the 2 December 2026 effective date, asks for no acceptance and sends
// no notice (step L18 repoints the record). This pins all of it mechanically and pins the claims to the code that
// makes them true where that code is on this branch (the media store, 2.2.19t); the conversation copy is android's
// List 03 work, merged in the same release.
import fs from "node:fs";
import crypto from "node:crypto";
import { describe, expect, test } from "vitest";

process.env.SUPABASE_URL ||= "http://127.0.0.1:9";
process.env.SUPABASE_SERVICE_ROLE_KEY ||= "x";
const { PHOTODNA_NOTICE } = await import("../mediaArch/knownContent/photoDnaNotice.js");

const read = (p) => fs.readFileSync(new URL(`../../${p}`, import.meta.url), "utf8");
const catalog = JSON.parse(read("shared/legal/catalog.json"));
const release = JSON.parse(read("shared/legal/release.json"));
const wording = JSON.parse(read("docs/reports/release-2219u-2026-11-22/legal/r18-wording.json"));
const sha = (text) => crypto.createHash("sha256").update(text, "utf8").digest("hex");

const R17 = { id: "privacy:2026-11-21.r17:1f7635730ad0538c", sha256: "1f7635730ad0538ce22daad13f4424f4851d291f8e07b447812dd2f5d1a5ca4d" };
const R18 = "privacy:2026-11-22.r18:16df9baed99b52cd";
const T11 = "terms:2026-11-14.r11:b2559880b4ee2b0c";
const IN_FORCE = { terms: "terms:2026-03-12:0fd2e027afe65b6a", privacy: "privacy:2026-09-05:067c5d437baa43d7" };
const sectionsOf = (id) => JSON.parse(catalog.documents[id].contentText).sections;

// The owner-approved sentence (#2554 draft, approved in #2555), verbatim.
const SENTENCE = "Rora can also keep, on your device, a copy of your recent conversations (the newest 50 messages of your 30 most recent ones) and of pictures and videos you have opened, so they show quickly and without a connection; these copies are kept separately for each account and removed when you sign out of that account there.";
const ANCHOR = "Browser storage can also keep interface preferences, navigation state, your selected Verse or persona, drafts, recent searches, interaction state and feature caches.";

describe("legal r18: r17 plus only the approved sentence on device copies", () => {
  test("the r17 bytes are unchanged and the documents in force are untouched", () => {
    expect(catalog.documents[R17.id].sha256).toBe(R17.sha256);
    expect(sha(catalog.documents[R17.id].contentText)).toBe(R17.sha256);
    expect(catalog.current).toEqual(IN_FORCE);
  });

  test("r18 is intact, keeps the 2 December 2026 date, and its text equals its structured content", () => {
    const doc = catalog.documents[R18];
    expect(doc.kind).toBe("privacy");
    expect(doc.version).toBe("2026-11-22.r18");
    expect(sha(doc.contentText)).toBe(doc.sha256);
    expect(R18).toBe(`privacy:${doc.version}:${doc.sha256.slice(0, 16)}`);
    expect(doc.contentText).toBe(JSON.stringify(doc.content));
    expect(doc.effectiveDate).toBe("2026-12-02");
  });

  test("the wording file adds exactly the approved sentence after \"...feature caches.\" in p9, verbatim", () => {
    expect(wording.base).toBe(R17.id);
    expect(wording.version).toBe("2026-11-22.r18");
    expect(wording.effectiveDate).toBe("2026-12-02");
    expect(wording.changes).toEqual([{ section: "p9", index: 0, sentenceBefore: ANCHOR, sentenceAfter: `${ANCHOR} ${SENTENCE}` }]);
    expect(wording.changelog).toMatch(/^22 November 2026: one change to the version of 21 November 2026, with the same 2 December 2026 effective date\./);
    expect(wording.changelog).toMatch(/Nothing else changed\.$/);
  });

  test("every section and paragraph equals r17 except that one paragraph and one appended changelog line", () => {
    const before = sectionsOf(R17.id), after = sectionsOf(R18);
    expect(after.length).toBe(before.length);
    let changed = 0;
    before.forEach((section, i) => {
      const next = after[i];
      expect([next.id, next.title]).toEqual([section.id, section.title]);
      if (section.id === "changes") {
        expect(next.paragraphs.slice(0, -1)).toEqual(section.paragraphs);
        expect(next.paragraphs.at(-1)).toBe(wording.changelog);
        return;
      }
      expect(next.paragraphs.length).toBe(section.paragraphs.length);
      section.paragraphs.forEach((p, j) => {
        if (section.id === "p9" && j === 0) {
          expect(next.paragraphs[j]).toBe(p.replace(ANCHOR, `${ANCHOR} ${SENTENCE}`));
          expect(next.paragraphs[j].split(SENTENCE)).toHaveLength(2);
          changed += 1;
        } else expect(next.paragraphs[j]).toBe(p);
      });
    });
    expect(changed).toBe(1);
    expect(sectionsOf(R18).find((s) => s.id === "p9").title).toBe("Cookies, browser storage and device choices");
  });

  test("the claim holds in the code on this branch: the media store is per account and cleared at sign-out", () => {
    const store = read("rora-frontend/src/platform/persistentMediaCache.js");
    expect(store).toMatch(/scoped per account/);
    expect(store).toMatch(/const FORGET_REASONS = new Set\(\['logout', 'account_missing', 'restricted'\]\);/);
  });

  test("the release selects the successor pair of r11 terms and r18 privacy (not activated); the catalog announces it as upcoming", () => {
    // Release 2.2.19z.3 (owner O7, 24 Nov) and 2.2.19z.5 (#2780): restated to the successor pair (r13 terms + r20 privacy; legalR20Correction.test.mjs).
    const T12 = "terms:2026-11-24.r13:83469c3a9122a890", R19 = "privacy:2026-11-24.r20:11fe6c6431bf82a6";
    expect(release.intendedSelection).toEqual({ terms: T12, privacy: R19 });
    expect(release.documentHashes).toEqual({ terms: catalog.documents[T12].sha256, privacy: catalog.documents[R19].sha256 });
    expect(release.effectiveDate).toBe("2026-12-02");
    expect(release.activationAllowed).toBe(true); // armed by 2.2.19z.6 (#2807): the job switches at 00:00 UTC on 2 Dec, not before
    expect(catalog.upcoming).toEqual({ terms: T12, privacy: R19 });
  });

  test("the notices that cover r17 also cover r18; the Terms notice and the current-only notices keep their lists; PhotoDNA covers r18", () => {
    for (const key of ["backups-interim", "provider-gifs-privacy", "cloudflare-edge-check"]) {
      const list = catalog.interimNotices[key].appliesTo;
      expect(list.indexOf(R18)).toBe(list.indexOf(R17.id) + 1);
      // Release 2.2.19z.3: r19 follows r18 and terms r12 follows r11; 2.2.19z.5: r20 and r13 follow them (legalR20Correction.test.mjs).
      expect(list.at(-1)).toBe("privacy:2026-11-24.r20:11fe6c6431bf82a6");
    }
    expect(catalog.interimNotices["provider-gifs-terms"].appliesTo.at(-1)).toBe("terms:2026-11-24.r13:83469c3a9122a890"); // Release 2.2.19z.3: r19 follows r18 and terms r12 follows r11; 2.2.19z.5: r20 and r13 follow them (legalR20Correction.test.mjs).
    for (const key of ["safety-checks-interim", "release-2-interim", "deletion-interim"]) {
      expect(catalog.interimNotices[key].appliesTo).toEqual([catalog.current.privacy]);
    }
    expect(PHOTODNA_NOTICE.appliesTo.indexOf(R18)).toBe(PHOTODNA_NOTICE.appliesTo.indexOf(R17.id) + 1);
  });

  test("the generated step L18 moves the record r17 -> r18 and back, and nothing else", () => {
    const forward = read("docs/reports/release-2219u-2026-11-22/legal/legal-r18-notice.sql");
    const rollback = read("docs/reports/release-2219u-2026-11-22/legal/legal-r18-notice.rollback.sql");
    expect(forward).toMatch(/UPDATE public\.legal_upcoming_notice SET terms_id='terms:2026-11-14\.r11:b2559880b4ee2b0c',privacy_id='privacy:2026-11-22\.r18:16df9baed99b52cd',updated_at=clock_timestamp\(\) WHERE singleton;/);
    expect(rollback).toMatch(/privacy_id='privacy:2026-11-21\.r17:1f7635730ad0538c',updated_at=clock_timestamp\(\) WHERE singleton;/);
    expect(forward.match(/^UPDATE /gm)).toHaveLength(1);
    expect(rollback.match(/^UPDATE /gm)).toHaveLength(1);
  });
});

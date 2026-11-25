// Release 2.2.19k (owner, 19 Nov 2026: "turn on the feature and add changes to the privacy as needed but do NOT email
// nobody, no notice"; "acc switch wont ever be tunrned off"): Privacy Policy r16 is r15 with exactly four directed
// sentences extended for the account switch (S3) and ONE appended changelog line. Like r10-r15 it keeps the
// 2 December 2026 effective date and does not restart the notice (step L16 repoints the record). This pins all of it
// mechanically, and pins each new claim to the code that makes it true.
import fs from "node:fs";
import crypto from "node:crypto";
import { describe, expect, test } from "vitest";

process.env.SUPABASE_URL ||= "http://127.0.0.1:9";
process.env.SUPABASE_SERVICE_ROLE_KEY ||= "x";
const { PHOTODNA_NOTICE } = await import("../mediaArch/knownContent/photoDnaNotice.js");

const read = (p) => fs.readFileSync(new URL(`../../${p}`, import.meta.url), "utf8");
const catalog = JSON.parse(read("shared/legal/catalog.json"));
const release = JSON.parse(read("shared/legal/release.json"));
const wording = JSON.parse(read("docs/reports/release-2219k-2026-11-19/legal/r16-wording.json"));
const sha = (text) => crypto.createHash("sha256").update(text, "utf8").digest("hex");

const R15 = { id: "privacy:2026-11-16.r15:4bb7f029bb1569cf", sha256: "4bb7f029bb1569cf75341581a88781330b75ecd6d99baa95a771677f7df13485" };
const R16 = "privacy:2026-11-19.r16:852be77135ca3afa";
const T11 = "terms:2026-11-14.r11:b2559880b4ee2b0c";
const IN_FORCE = { terms: "terms:2026-03-12:0fd2e027afe65b6a", privacy: "privacy:2026-09-05:067c5d437baa43d7" };
const sectionsOf = (id) => JSON.parse(catalog.documents[id].contentText).sections;
const bodyOf = (id) => sectionsOf(id).filter((s) => s.id !== "changes").flatMap((s) => s.paragraphs || []).join(" ");

// The four anchors (r15, verbatim) and what r16 adds after each.
const ANCHORS = [
  ["p3", 1, "When you sign in, your session record keeps a shortened form of your IP address (the network part, not the full address), a device label such as \"Chrome on Android\" and the sign-in time, for as long as the session lasts."],
  ["p3", 4, "If you allow notifications, we store a push token for each device, together with the device's time zone, which the app sends each time it registers."],
  ["p9", 0, "Rora uses session and security cookies to keep you signed in and protect requests."],
  ["p10", 14, "• Sessions: the shortened network address, device label and sign-in time, for the life of the session."],
];

function expectOnly(baseId, nextId, changes, changelog) {
  const before = sectionsOf(baseId);
  const after = sectionsOf(nextId);
  expect(after.length).toBe(before.length);
  const approved = new Map(changes.map((c) => [`${c.section}:${c.index}`, c]));
  let changed = 0;
  before.forEach((section, i) => {
    const next = after[i];
    expect(next.id).toBe(section.id);
    expect(next.title).toBe(section.title);
    expect(Object.keys(next).sort()).toEqual(Object.keys(section).sort());
    if (section.id === "changes") {
      expect(next.paragraphs.slice(0, section.paragraphs.length)).toEqual(section.paragraphs);
      expect(next.paragraphs.length).toBe(section.paragraphs.length + 1);
      expect(next.paragraphs.at(-1)).toBe(changelog);
      return;
    }
    expect(next.paragraphs.length).toBe(section.paragraphs.length);
    section.paragraphs.forEach((p, j) => {
      const change = approved.get(`${section.id}:${j}`);
      if (change) {
        expect(p.split(change.sentenceBefore)).toHaveLength(2);
        expect(next.paragraphs[j]).toBe(p.replace(change.sentenceBefore, change.sentenceAfter));
        changed += 1;
      } else expect(next.paragraphs[j]).toBe(p);
    });
  });
  expect(changed).toBe(changes.length);
}

describe("legal r16: r15 plus only the directed account-switch sentences", () => {
  test("the r15 bytes are unchanged and the documents in force are untouched", () => {
    expect(catalog.documents[R15.id].sha256).toBe(R15.sha256);
    expect(sha(catalog.documents[R15.id].contentText)).toBe(R15.sha256);
    expect(catalog.current).toEqual(IN_FORCE);
  });

  test("r16 is intact, keeps the 2 December 2026 date, and its text equals its structured content", () => {
    const doc = catalog.documents[R16];
    expect(doc.kind).toBe("privacy");
    expect(doc.version).toBe("2026-11-19.r16");
    expect(sha(doc.contentText)).toBe(doc.sha256);
    expect(R16).toBe(`privacy:${doc.version}:${doc.sha256.slice(0, 16)}`);
    expect(doc.contentText).toBe(JSON.stringify(doc.content));
    expect(doc.effectiveDate).toBe("2026-12-02");
  });

  test("the wording file extends exactly the four anchors, each kept word for word", () => {
    expect(wording.base).toBe(R15.id);
    expect(wording.version).toBe("2026-11-19.r16");
    expect(wording.effectiveDate).toBe("2026-12-02");
    expect(wording.changes.map((c) => [c.section, c.index, c.sentenceBefore])).toEqual(ANCHORS);
    for (const c of wording.changes) {
      expect(c.sentenceAfter.startsWith(`${c.sentenceBefore} `)).toBe(true);
      expect(c.sentenceAfter.length).toBeGreaterThan(c.sentenceBefore.length + 40);
    }
    expect(wording.changelog).toMatch(/^19 November 2026: one change to the version of 16 November 2026, with the same 2 December 2026 effective date\./);
    expect(wording.changelog).toMatch(/Nothing else changed\.$/);
  });

  test("every section and paragraph equals r15 except the directed sentences and one appended changelog line", () => {
    expectOnly(R15.id, R16, wording.changes, wording.changelog);
    const body = bodyOf(R16);
    for (const phrase of ["a device cookie remembers which accounts were signed in there", "up to 400 days from its last use",
      "we keep a record that links those accounts to that device", "It is deleted when you remove an account from the device or sign out of it there",
      "notifications for each of them arrive there", "what the lock screen shows doesn't name the account"]) expect(body).toContain(phrase);
    // The Terms stay r11.
    expect(bodyOf(T11)).not.toMatch(/switch between (them|accounts)/);
  });

  test("each new claim holds in the code: the cookie's 400 days, deletion on sign-out and removal, the 400-day prune", () => {
    const devices = read("backend-logic/roraArch/services/accountDevices.js");
    expect(devices).toMatch(/export const DEVICE_COOKIE_MAX_AGE_MS = 400 \* 24 \* 60 \* 60 \* 1000;/);
    expect(devices).not.toMatch(/RORA_ACCOUNT_SWITCH|accountSwitchEnabled/); // always on (owner)
    const m64 = read("backend-logic/scripts/sql/PLATFORM_SWEEP_2026-11-19_64_account_device_links.sql");
    expect(m64).toMatch(/CREATE FUNCTION public\.account_device_prune_v1/);
    expect(m64).toMatch(/interval '400 days'/);
    expect(m64).toMatch(/DELETE FROM public\.account_device_links/);
    // Logout and removal are no longer kept as revoked rows.
    expect(m64).not.toMatch(/'logout', 'removed', 'security_changed'/);
    expect(read("backend-logic/scripts/runPushDispatcher.mjs")).toMatch(/account_device_prune_v1|pruneAccountDevices/);
  });

  test("the release selects r11 terms and the successor of r16 (not activated); the catalog announces them as upcoming", () => {
    // Release 2.2.19q (List 01 S6): restated to the successor pair (r11 terms + r17 privacy; legalR17Correction.test.mjs).
    // Release 2.2.19u (List 03 part 4): restated to the successor pair (r11 terms + r18 privacy; legalR18Correction.test.mjs).
    // Release 2.2.19z.3 (owner O7, 24 Nov) and 2.2.19z.5 (#2780): restated to the successor pair (r13 terms + r20 privacy; legalR20Correction.test.mjs).
    const R17 = "privacy:2026-11-24.r20:11fe6c6431bf82a6";
    const T12 = "terms:2026-11-24.r13:83469c3a9122a890";
    expect(release.intendedSelection).toEqual({ terms: T12, privacy: R17 });
    expect(release.documentHashes).toEqual({ terms: catalog.documents[T12].sha256, privacy: catalog.documents[R17].sha256 });
    expect(release.effectiveDate).toBe("2026-12-02");
    expect(release.activationAllowed).toBe(true); // armed by 2.2.19z.6 (#2807): the job switches at 00:00 UTC on 2 Dec, not before
    expect(catalog.upcoming).toEqual({ terms: T12, privacy: R17 });
  });

  test("the notices that cover r15 also cover r16; the Terms notice and the current-only notices are unchanged; PhotoDNA covers r16", () => {
    for (const key of ["backups-interim", "provider-gifs-privacy", "cloudflare-edge-check"]) {
      const list = catalog.interimNotices[key].appliesTo;
      expect(list.indexOf(R16)).toBe(list.indexOf(R15.id) + 1);
      // Release 2.2.19q: r17 follows r16 (legalR17Correction.test.mjs).
      // Release 2.2.19u: r18 follows r17 (legalR18Correction.test.mjs).
      // Release 2.2.19z.3: r19 follows r18 and terms r12 follows r11; 2.2.19z.5: r20 and r13 follow them (legalR20Correction.test.mjs).
      expect(list.at(-1)).toBe("privacy:2026-11-24.r20:11fe6c6431bf82a6");
    }
    expect(catalog.interimNotices["provider-gifs-terms"].appliesTo.at(-1)).toBe("terms:2026-11-24.r13:83469c3a9122a890"); // Release 2.2.19z.3: r19 follows r18 and terms r12 follows r11; 2.2.19z.5: r20 and r13 follow them (legalR20Correction.test.mjs).
    for (const key of ["safety-checks-interim", "release-2-interim", "deletion-interim"]) {
      expect(catalog.interimNotices[key].appliesTo).toEqual([catalog.current.privacy]);
    }
    expect(PHOTODNA_NOTICE.appliesTo.indexOf(R16)).toBe(PHOTODNA_NOTICE.appliesTo.indexOf(R15.id) + 1);
  });
});

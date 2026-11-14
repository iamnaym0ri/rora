// Release 2.2.19 (owner item 19, 14 Nov 2026: "allow taste learning for all accounts", "also no notice"): Privacy
// Policy r14 is r13, and Terms r11 is r10, each with exactly the owner-directed sentences changed and ONE appended
// changelog line. Learning is available on every account, minor mode included; minor mode keeps its feed rule. Like
// r10-r13 they keep the 2 December 2026 effective date and do not restart the notice (step L14 repoints the record).
// This pins all of it mechanically, and pins each new claim to the code that makes it true.
import fs from "node:fs";
import crypto from "node:crypto";
import { describe, expect, test } from "vitest";

process.env.SUPABASE_URL ||= "http://127.0.0.1:9";
process.env.SUPABASE_SERVICE_ROLE_KEY ||= "x";
const { rulesFrom, clampSettings, clampForOrdering, settingLimits, feedModeFor, ADULT_RULES } = await import("../roraArch/services/minorModeRules.js");
const { applyAgePrivacyDefaults } = await import("../roraArch/contracts/agePrivacyDefaults.js");
const { CONTROLS } = await import("../roraArch/services/parentControlsService.js");
const { PHOTODNA_NOTICE } = await import("../mediaArch/knownContent/photoDnaNotice.js");

const read = (p) => fs.readFileSync(new URL(`../../${p}`, import.meta.url), "utf8");
const catalog = JSON.parse(read("shared/legal/catalog.json"));
const release = JSON.parse(read("shared/legal/release.json"));
const wording = JSON.parse(read("docs/reports/release-2219-2026-11-14/legal/r14-wording.json"));
const sha = (text) => crypto.createHash("sha256").update(text, "utf8").digest("hex");

const R13 = { id: "privacy:2026-11-13.r13:8ab24fac9a24518a", sha256: "8ab24fac9a24518a8a9f4ad86d291e008749ac25fc418476838d177299db1968" };
const T10 = { id: "terms:2026-11-07.r10:061447ce159b0e4f", sha256: catalog.documents["terms:2026-11-07.r10:061447ce159b0e4f"].sha256 };
const R14 = "privacy:2026-11-14.r14:ac71fb433b5e8a59";
const T11 = "terms:2026-11-14.r11:b2559880b4ee2b0c";
const sectionsOf = (id) => JSON.parse(catalog.documents[id].contentText).sections;

// The owner-directed wording, verbatim (14 Nov 2026).
const PRIVACY_CHANGES = [
  ["p3", 7, "Learning is off for accounts in minor mode.",
    "Learning is available on every account, minor mode included, and starts on: you can turn it off in Verse Settings › Data & Learning, and a linked parent can turn it off for a teen in parent tools. What taste learning learns stays inside Rora: it is not sold or shared, and it is never used for advertising."],
  ["p7", 1, "Accounts in minor mode get no personalised feed or recommendations and no taste learning: feeds are chronological or based on who you follow.",
    "Accounts in minor mode get no personalised feed or recommendations: feeds are chronological or based on who you follow."],
  ["p18", 4, "• No personalised feed or recommendations, and no taste learning.", "• No personalised feed or recommendations."],
  ["p18", 8, "Turning 18 does not publish anything or turn on learning automatically.", "Turning 18 does not publish anything automatically."],
];
const TERMS_CHANGES = [["t23", 2, "• no personalised feed or recommendations, and no taste learning;", "• no personalised feed or recommendations;"]];

function expectOnly(baseId, nextId, changes, changelog) {
  const before = sectionsOf(baseId);
  const after = sectionsOf(nextId);
  expect(after.length).toBe(before.length);
  const approved = new Map(changes.map(([s, i, a, b]) => [`${s}:${i}`, [a, b]]));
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
        expect(p.split(change[0])).toHaveLength(2);
        expect(next.paragraphs[j]).toBe(p.replace(change[0], change[1]));
        changed += 1;
      } else expect(next.paragraphs[j]).toBe(p);
    });
  });
  expect(changed).toBe(changes.length);
}

describe("legal r14 / terms r11: the bases plus only the owner-directed learning sentences", () => {
  test("the noticed r13 privacy and r10 terms bytes are unchanged", () => {
    expect(catalog.documents[R13.id].sha256).toBe(R13.sha256);
    expect(sha(catalog.documents[R13.id].contentText)).toBe(R13.sha256);
    expect(sha(catalog.documents[T10.id].contentText)).toBe(T10.sha256);
  });

  test("r14 and r11 are intact, keep the 2 December 2026 date, and their text equals their structured content", () => {
    for (const [id, kind, version] of [[R14, "privacy", "2026-11-14.r14"], [T11, "terms", "2026-11-14.r11"]]) {
      const doc = catalog.documents[id];
      expect(doc.kind).toBe(kind);
      expect(doc.version).toBe(version);
      expect(sha(doc.contentText)).toBe(doc.sha256);
      expect(id).toBe(`${kind}:${doc.version}:${doc.sha256.slice(0, 16)}`);
      expect(doc.contentText).toBe(JSON.stringify(doc.content));
      expect(doc.effectiveDate).toBe("2026-12-02");
    }
  });

  test("the wording file is the owner-directed text", () => {
    expect(wording.privacy.changes.map((c) => [c.section, c.index, c.sentenceBefore, c.sentenceAfter])).toEqual(PRIVACY_CHANGES);
    expect(wording.terms.changes.map((c) => [c.section, c.index, c.sentenceBefore, c.sentenceAfter])).toEqual(TERMS_CHANGES);
    expect(wording.privacy.changelog).toMatch(/^14 November 2026: changes to the version of 13 November 2026, with the same 2 December 2026 effective date\./);
    expect(wording.terms.changelog).toMatch(/^14 November 2026: one change to the version of 7 November 2026, with the same 2 December 2026 effective date\./);
    for (const line of [wording.privacy.changelog, wording.terms.changelog]) expect(line).toMatch(/Nothing else changed\.$/);
  });

  test("every section and paragraph equals the base except the directed sentences and one appended changelog line", () => {
    expectOnly(R13.id, R14, PRIVACY_CHANGES, wording.privacy.changelog);
    expectOnly(T10.id, T11, TERMS_CHANGES, wording.terms.changelog);
    for (const id of [R14, T11]) {
      const body = sectionsOf(id).filter((s) => s.id !== "changes").flatMap((s) => s.paragraphs || []).join(" ");
      expect(body).not.toMatch(/no taste learning|Learning is off for accounts in minor mode|turn on learning automatically/);
    }
  });

  test("the new sentences match the code: learning at every age, a parent may turn it off; minor mode still gets no personalised feed", () => {
    const minor = rulesFrom({ minorMode: true, band: "16_17" }, {});
    expect(minor).toMatchObject({ minorMode: true, personalization: false, tasteLearning: true, cooccurrenceLearning: true });
    expect(rulesFrom({ minorMode: true }, { "verseSystem.data.allowTasteLearning": false }).tasteLearning).toBe(false);
    expect(settingLimits(minor)).toEqual({ "privacy.directMessagePolicy": ["friends", "none"] });
    const stored = { verseSystem: { data: { allowPersonalization: true, allowTasteLearning: true, allowCooccurrenceLearning: true } } };
    expect(clampSettings(stored, minor).verseSystem.data).toEqual(stored.verseSystem.data);
    expect(clampForOrdering(stored, minor).verseSystem.data).toEqual({ allowPersonalization: false, allowTasteLearning: false, allowCooccurrenceLearning: false });
    expect(clampForOrdering(stored, ADULT_RULES)).toBe(stored);
    expect(feedModeFor("for_you", minor)).toEqual({ mode: "latest", personalizationOff: true });
    const protectedDefaults = applyAgePrivacyDefaults({ privacy: {}, verseSystem: { data: { allowTasteLearning: true } } }, { is_minor: true });
    expect(protectedDefaults.verseSystem.data.allowTasteLearning).toBe(true);
    expect(protectedDefaults.privacy).toMatchObject({ profileVisibility: "friends", linkedAccountsVisibility: "self" });
    expect(CONTROLS["verseSystem.data.allowTasteLearning"].minorDefault).toBe(true);
    expect(CONTROLS["verseSystem.data.allowCooccurrenceLearning"].minorDefault).toBe(true);
    expect(CONTROLS["verseSystem.data.allowPersonalization"].minorDefault).toBe(false);
    const m55 = read("backend-logic/scripts/sql/PLATFORM_SWEEP_2026-11-14_55_learning_for_every_account.sql");
    expect(m55).toMatch(/FOREACH p IN ARRAY ARRAY\['privacy\.profileVisibility','privacy\.linkedAccountsVisibility','privacy\.directMessagePolicy','privacy\.friendRequestPolicy'\] LOOP/);
  });

  test("the release selects r11 terms and r14 privacy (not activated); the catalog announces them as upcoming", () => {
    expect(release.intendedSelection).toEqual({ terms: T11, privacy: R14 });
    expect(release.documentHashes).toEqual({ terms: catalog.documents[T11].sha256, privacy: catalog.documents[R14].sha256 });
    expect(release.effectiveDate).toBe("2026-12-02");
    expect(release.activationAllowed).toBe(false);
    expect(catalog.upcoming).toEqual({ terms: T11, privacy: R14 });
  });

  test("the notices that cover r13 (or r10 terms) also cover r14 (or r11); PhotoDNA's licence notice covers r14", () => {
    for (const key of ["backups-interim", "provider-gifs-privacy", "cloudflare-edge-check"]) {
      const list = catalog.interimNotices[key].appliesTo;
      expect(list.indexOf(R14)).toBe(list.indexOf(R13.id) + 1);
    }
    const terms = catalog.interimNotices["provider-gifs-terms"].appliesTo;
    expect(terms.indexOf(T11)).toBe(terms.indexOf(T10.id) + 1);
    for (const key of ["safety-checks-interim", "release-2-interim", "deletion-interim"]) {
      expect(catalog.interimNotices[key].appliesTo).toEqual([catalog.current.privacy]);
    }
    expect(PHOTODNA_NOTICE.appliesTo).toContain(R14);
  });
});

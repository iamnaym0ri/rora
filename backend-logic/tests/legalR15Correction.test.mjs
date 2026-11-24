// Release 2.2.19g (owner, 16 Nov 2026: "switch verse creation to claude api intead of chatgot"; server brief B8, owner-
// approved: no notice, r15 replaces the upcoming 2 December revision, Terms stay r11): Privacy Policy r15 is r14 with
// exactly the three directed passages of p8 "Service providers and other recipients" replaced and ONE appended changelog
// line. AI-assisted Verse setup goes to Anthropic (Claude models); OpenAI is named only as the former setup recipient.
// Like r10-r14 it keeps the 2 December 2026 effective date and does not restart the notice (step L15 repoints the
// record). This pins all of it mechanically, and pins each new claim to the code that makes it true.
import fs from "node:fs";
import crypto from "node:crypto";
import { describe, expect, test } from "vitest";

import { assertLegalInputBoundary, assertLegalProviderBoundary } from "../intelligenceArch/contract/legalInputBoundary.mjs";
import { rolesFor } from "../intelligenceArch/contract/workloads.mjs";
import { MODEL_POLICY_KEY } from "../intelligenceArch/policy/modelPolicy.mjs";
import { resolveRoute } from "../intelligenceArch/policy/routingPolicy.mjs";
import { listModels } from "../intelligenceArch/registry/models.mjs";

process.env.SUPABASE_URL ||= "http://127.0.0.1:9";
process.env.SUPABASE_SERVICE_ROLE_KEY ||= "x";
const { PHOTODNA_NOTICE } = await import("../mediaArch/knownContent/photoDnaNotice.js");

const read = (p) => fs.readFileSync(new URL(`../../${p}`, import.meta.url), "utf8");
const catalog = JSON.parse(read("shared/legal/catalog.json"));
const release = JSON.parse(read("shared/legal/release.json"));
const wording = JSON.parse(read("docs/reports/release-2219g-2026-11-16/legal/r15-wording.json"));
const sha = (text) => crypto.createHash("sha256").update(text, "utf8").digest("hex");

const R14 = { id: "privacy:2026-11-14.r14:6ce9a23332a3b49e", sha256: "6ce9a23332a3b49ed4a8c232c09f5a9f3686b7e654118d9f7dfd7c4a29105974" };
const R15 = "privacy:2026-11-16.r15:4bb7f029bb1569cf";
const T11 = "terms:2026-11-14.r11:b2559880b4ee2b0c";
const IN_FORCE = { terms: "terms:2026-03-12:0fd2e027afe65b6a", privacy: "privacy:2026-09-05:067c5d437baa43d7" };
const sectionsOf = (id) => JSON.parse(catalog.documents[id].contentText).sections;
const bodyOf = (id) => sectionsOf(id).filter((s) => s.id !== "changes").flatMap((s) => s.paragraphs || []).join(" ");

// Create Verse's About AI setup (rora-frontend/src/pages/VerseGenerateFlow.jsx, 2.2.19g) and r15 say this verbatim.
const ABOUT_AI_SETUP_RETENTION = "Anthropic doesn't use this to train its models, and it deletes it within 30 days unless it has to keep it longer to enforce its usage rules or because the law requires it.";

// The directed wording, verbatim (server brief B8, owner-approved 16 Nov 2026).
const PRIVACY_CHANGES = [
  ["p8", 13,
    "• OpenAI receives the description and setup drafts you submit when you ask Rora to plan a Verse (AI-assisted setup). By default, OpenAI doesn't use API data to train its models; it may keep it for up to 30 days for abuse monitoring.",
    "• Anthropic receives the description and setup drafts you submit when you ask Rora to plan a Verse (AI-assisted setup, using Anthropic's Claude models). " + ABOUT_AI_SETUP_RETENTION + " If its safety systems flag a request under those rules, it can keep the request and the reply for up to 2 years."],
  ["p8", 14,
    "• Anthropic is integrated as a model provider and was used by earlier workloads. It doesn't train on API data and deletes inputs and outputs within 30 days, unless they are flagged for abuse.",
    "• OpenAI received the description and setup drafts for AI-assisted setup until November 2026, when setup moved to Anthropic. Rora sends OpenAI nothing now. By default, OpenAI doesn't use API data to train its models; it may keep that data for up to 30 days for abuse monitoring, or longer if the law requires it."],
  ["p8", 17,
    "The Assemble action explains that your creative description and generated setup drafts go to OpenAI to plan a Verse.",
    "About AI setup, in Create Verse, explains that your creative description and generated setup drafts go to Anthropic to plan a Verse."],
];

// Anthropic's Covered Models (support.claude.com "Covered Models", read 16 Nov 2026): Claude Mythos 5, 5.1 and 5.2 and
// Claude Fable 5, 5.1 and 5.2. Their prompts and completions are kept for at least 30 days, so r15's "deletes it within
// 30 days" holds only while Verse setup never runs on one of them. Claude Opus 5.5 and Sonnet 5.5 are not covered.
const COVERED_MODEL = /fable|mythos/i;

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

describe("legal r15: r14 plus only the directed AI-setup provider passages (Anthropic replaces OpenAI)", () => {
  test("the r14 bytes are unchanged and the documents in force are untouched", () => {
    expect(catalog.documents[R14.id].sha256).toBe(R14.sha256);
    expect(sha(catalog.documents[R14.id].contentText)).toBe(R14.sha256);
    expect(catalog.current).toEqual(IN_FORCE);
  });

  test("r15 is intact, keeps the 2 December 2026 date, and its text equals its structured content", () => {
    const doc = catalog.documents[R15];
    expect(doc.kind).toBe("privacy");
    expect(doc.version).toBe("2026-11-16.r15");
    expect(sha(doc.contentText)).toBe(doc.sha256);
    expect(R15).toBe(`privacy:${doc.version}:${doc.sha256.slice(0, 16)}`);
    expect(doc.contentText).toBe(JSON.stringify(doc.content));
    expect(doc.effectiveDate).toBe("2026-12-02");
  });

  test("the wording file is the directed text", () => {
    expect(wording.base).toBe(R14.id);
    expect(wording.version).toBe("2026-11-16.r15");
    expect(wording.effectiveDate).toBe("2026-12-02");
    expect(wording.changes.map((c) => [c.section, c.index, c.sentenceBefore, c.sentenceAfter])).toEqual(PRIVACY_CHANGES);
    expect(wording.changelog).toMatch(/^16 November 2026: one change to the version of 14 November 2026, with the same 2 December 2026 effective date\./);
    expect(wording.changelog).toMatch(/Nothing else changed\.$/);
  });

  test("every section and paragraph equals r14 except the directed passages and one appended changelog line", () => {
    expectOnly(R14.id, R15, PRIVACY_CHANGES, wording.changelog);
    const body = bodyOf(R15);
    expect(body).not.toMatch(/go to OpenAI to plan a Verse|OpenAI receives the description|Anthropic is integrated as a model provider/);
    expect(body).toContain("Optional aesthetic image naming, new AI trend discovery and AI analysis of operational incident text are paused.");
    // The Terms stay r11, which name no AI provider at all ("Feature notices and the Privacy Policy explain ... the providers").
    expect(bodyOf(T11)).not.toMatch(/OpenAI|Anthropic/);
  });

  test("the new sentences match the code: only Anthropic may receive setup text; OpenAI and the paused workloads receive nothing", () => {
    expect(() => assertLegalProviderBoundary("translation", "anthropic")).not.toThrow();
    expect(() => assertLegalProviderBoundary("translation", "openai")).toThrow(/notice/);
    // "Rora sends OpenAI nothing now": the only other OpenAI route (aesthetic naming) and the Anthropic observability
    // route are refused before any request, image parts are refused for every workload, and both producers are off.
    for (const workload of ["aesthetic_naming", "observability"]) expect(() => assertLegalInputBoundary({ workload })).toThrow();
    expect(() => assertLegalInputBoundary({ workload: "translation", content: [{ type: "image_url" }] })).toThrow();
    expect(read("backend-logic/verseArch/aestheticNaming/aestheticNamingService.js")).toMatch(/^const AESTHETIC_IMAGE_NAMING_RELEASED = false;$/m);
    expect(read("aestheticBuilder/discoverEmergentSeeds.js")).toMatch(/^const EMERGENT_SAMPLING_RELEASED = false;$/m);
    // r15 and Create Verse's About AI setup say the same thing about Anthropic.
    expect(bodyOf(R15)).toContain(ABOUT_AI_SETUP_RETENTION);
    const flow = read("rora-frontend/src/pages/VerseGenerateFlow.jsx").replaceAll("&apos;", "'");
    expect(flow).toContain(ABOUT_AI_SETUP_RETENTION);
    expect(flow).toContain("it uses Claude, an AI made by Anthropic, to plan your Verse");
  });

  test("Covered Models guard: Verse setup can never resolve to a model whose prompts are kept at least 30 days", () => {
    // Under an activated revision every translation call resolves through the policy tiers (legacy env overrides are
    // retired, so a Covered Model named in the environment cannot reach setup); every tier must be outside the list.
    const env = { ANTHROPIC_API_KEY: "k", TRANSLATION_MODEL: "claude-fable-5", TRANSLATION_MODEL_FRAMING: "claude-mythos-5" };
    for (const policyKey of Object.values(MODEL_POLICY_KEY)) {
      const revision = { revision_seq: 99, rules: [
        { workload: "translation", call_role: null, provider_id: "anthropic", model_policy_key: policyKey, enabled: true },
      ] };
      for (const callRole of rolesFor("translation")) {
        const route = resolveRoute({ workload: "translation", callRole, revision, env });
        expect(route.provider).toBe("anthropic");
        expect(route.model).not.toMatch(COVERED_MODEL);
      }
    }
    // Nor is a Covered Model registered for Anthropic at all.
    const anthropic = listModels().filter((m) => m.provider === "anthropic").map((m) => m.id);
    expect(anthropic).toContain("claude-opus-5-5");
    for (const id of anthropic) expect(id).not.toMatch(COVERED_MODEL);
  });

  test("the release selects r11 terms and the successor of r15 (not activated); the catalog announces them as upcoming", () => {
    // Release 2.2.19k: restated to the successor pair (r11 terms + r16 privacy; legalR16Correction.test.mjs).
    // Release 2.2.19q (List 01 S6): restated to the successor pair (r11 terms + r17 privacy; legalR17Correction.test.mjs).
    // Release 2.2.19u (List 03 part 4): restated to the successor pair (r11 terms + r18 privacy; legalR18Correction.test.mjs).
    // Release 2.2.19z.3 (owner O7, 24 Nov) and 2.2.19z.5 (#2780): restated to the successor pair (r13 terms + r20 privacy; legalR20Correction.test.mjs).
    const R16 = "privacy:2026-11-24.r20:11fe6c6431bf82a6";
    const T12 = "terms:2026-11-24.r13:83469c3a9122a890";
    expect(release.intendedSelection).toEqual({ terms: T12, privacy: R16 });
    expect(release.documentHashes).toEqual({ terms: catalog.documents[T12].sha256, privacy: catalog.documents[R16].sha256 });
    expect(release.effectiveDate).toBe("2026-12-02");
    expect(release.activationAllowed).toBe(true); // armed by 2.2.19z.6 (#2807): the job switches at 00:00 UTC on 2 Dec, not before
    expect(catalog.upcoming).toEqual({ terms: T12, privacy: R16 });
  });

  test("the notices that cover r14 also cover r15; the Terms notice and the current-only notices are unchanged; PhotoDNA covers r15", () => {
    for (const key of ["backups-interim", "provider-gifs-privacy", "cloudflare-edge-check"]) {
      const list = catalog.interimNotices[key].appliesTo;
      expect(list.indexOf(R15)).toBe(list.indexOf(R14.id) + 1);
      // Release 2.2.19k: r16 follows r15 (legalR16Correction.test.mjs).
      // Release 2.2.19q: r17 follows r16 (legalR17Correction.test.mjs).
      // Release 2.2.19u: r18 follows r17 (legalR18Correction.test.mjs).
      // Release 2.2.19z.3: r19 follows r18 and terms r12 follows r11; 2.2.19z.5: r20 and r13 follow them (legalR20Correction.test.mjs).
      expect(list.at(-1)).toBe("privacy:2026-11-24.r20:11fe6c6431bf82a6");
    }
    expect(catalog.interimNotices["provider-gifs-terms"].appliesTo.at(-1)).toBe("terms:2026-11-24.r13:83469c3a9122a890"); // Release 2.2.19z.3: r19 follows r18 and terms r12 follows r11; 2.2.19z.5: r20 and r13 follow them (legalR20Correction.test.mjs).
    for (const key of ["safety-checks-interim", "release-2-interim", "deletion-interim"]) {
      expect(catalog.interimNotices[key].appliesTo).toEqual([catalog.current.privacy]);
    }
    expect(PHOTODNA_NOTICE.appliesTo.indexOf(R15)).toBe(PHOTODNA_NOTICE.appliesTo.indexOf(R14.id) + 1);
  });
});

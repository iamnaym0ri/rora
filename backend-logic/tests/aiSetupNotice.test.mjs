// Release 2.2.19z.8 (owner, 25 Nov 2026, #2828: "Add note then"): the AI setup interim notice on the Privacy Policy in
// force until 2 December. It is privacy r20's own sentences, word for word; it lists only the current policy; it is
// served by the API (never bundled), and it changes nothing about the 2 December switch.
import { expect, test } from "vitest";
import crypto from "node:crypto";
import fs from "node:fs";

const { AI_SETUP_NOTICE, SERVED_INTERIM_NOTICES } = await import("../roraArch/services/aiSetupNotice.js");
const catalog = JSON.parse(fs.readFileSync(new URL("../../shared/legal/catalog.json", import.meta.url), "utf8"));
const release = JSON.parse(fs.readFileSync(new URL("../../shared/legal/release.json", import.meta.url), "utf8"));
const CURRENT = "privacy:2026-09-05:067c5d437baa43d7";
const R20 = "privacy:2026-11-24.r20:11fe6c6431bf82a6";
const sectionsOf = (id) => {
  const content = catalog.documents[id].content;
  return (typeof content === "string" ? JSON.parse(content) : content).sections;
};

test("the paragraphs are r20 p8's own sentences, word for word and in r20's order", () => {
  const p8 = sectionsOf(R20).find((s) => s.id === "p8").paragraphs;
  const at = AI_SETUP_NOTICE.paragraphs.map((p) => p8.indexOf(p));
  expect(at.every((i) => i >= 0)).toBe(true);
  expect([...at].sort((a, b) => a - b)).toEqual(at);
  expect(AI_SETUP_NOTICE.paragraphs[0]).toMatch(/^• Anthropic receives the description and setup drafts you submit when you ask Rora to plan a Verse .* for up to 2 years\.$/);
  expect(AI_SETUP_NOTICE.paragraphs[1]).toMatch(/^• OpenAI received the description and setup drafts for AI-assisted setup until November 2026, .* or longer if the law requires it\.$/);
  expect(AI_SETUP_NOTICE.paragraphs[2]).toMatch(/^AI-assisted Verse setup\. About AI setup, in Create Verse, explains .* advertising use of your work\.$/);
});

test("shaped like the catalog's interim notices; lists only the policy in force, which says nothing about AI today", () => {
  const n = AI_SETUP_NOTICE;
  expect(n).toMatchObject({ id: "ai-setup-interim", kind: "privacy", title: "AI-assisted Verse setup", acceptance: "none" });
  expect(Object.keys(n).sort()).toEqual(Object.keys(catalog.interimNotices["deletion-interim"]).sort());
  expect(n.sha256).toBe(crypto.createHash("sha256").update(n.paragraphs.join("\n\n"), "utf8").digest("hex"));
  expect(n.appliesTo).toEqual([CURRENT]);
  expect(catalog.current.privacy).toBe(CURRENT);
  expect(JSON.stringify(catalog.documents[CURRENT])).not.toMatch(/Anthropic|OpenAI/);
  expect(SERVED_INTERIM_NOTICES).toEqual({ "ai-setup-interim": n });
  // What the legal reader accepts from the API (rora-frontend/src/pages/legal/CurrentPolicy.jsx, servedInterimNotices).
  expect(n.id).toMatch(/^[a-z0-9][a-z0-9-]{0,79}$/);
  expect(n.title.length).toBeLessThanOrEqual(200);
  expect(n.paragraphs.length).toBeGreaterThan(0);
  expect(n.paragraphs.length).toBeLessThanOrEqual(20);
  for (const p of n.paragraphs) expect(p.length).toBeLessThanOrEqual(4000);
});

test("never bundled, and the 2 December switch is untouched", () => {
  // Every client build bundles catalog.json; the notice is served by the API only.
  expect(Object.hasOwn(catalog.interimNotices, "ai-setup-interim")).toBe(false);
  // r20 (in force from 2 December) carries the same sentences, so the notice retires itself then.
  expect(release.intendedSelection.privacy).toBe(R20);
  expect(release.effectiveDate).toBe("2026-12-02");
  expect(release.activationAllowed).toBe(true);
  expect(Object.values(release.requirements).filter((v) => v === true).length).toBe(Object.keys(release.requirements).length);
});

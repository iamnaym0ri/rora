// Release 2.2.19e (owner brief B3.1): a creation that failed AFTER its Verse row existed must not leave the address
// held. Production 15 Nov: createVerseInstance failed on the owner persona (media_is_being_removed) after inserting
// verses 315 and 316, and answered without their id, so the resolver reported `verseId: null`, discarded nothing, and
// both addresses stayed held. Now the failure names the row, the resolver discards it (A4), then frees its address.
// The real resolver runs; only createVerseInstance is a double.
//   npx vitest run tests/release2219eResolverRelease.test.mjs
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => {
  process.env.DOTENV_CONFIG_PATH = "/nonexistent/release-2219e.env";
  process.env.SUPABASE_URL ||= "http://127.0.0.1:9";
  process.env.SUPABASE_SERVICE_ROLE_KEY ||= "fixture";
  return { create: null };
});
vi.mock("../verseArch/verseService.js", () => ({ createVerseInstance: (req, res) => h.create(req, res) }));
vi.mock("../shared/logger.js", () => ({ logger: { info() {}, warn() {}, error() {}, debug() {} } }));

const { resolvePlan } = await import("../verseArch/translation/core/resolver.mjs");
const { validatePlan } = await import("../verseArch/translation/core/planValidator.mjs");
const { default: readerAdapter, buildReaderChoiceSpace } = await import("../verseArch/translation/recipes/reader/index.mjs");
const { GATE_PLANS, bindGatePlan } = await import("../verseArch/translation/recipes/reader/gatePlans.mjs");

const choiceSpace = buildReaderChoiceSpace();
const plan = (() => {
  const result = validatePlan(bindGatePlan(GATE_PLANS[0], choiceSpace.contract.contractHash), choiceSpace);
  if (!result.ok) throw new Error(JSON.stringify(result.errors));
  return result.plan;
})();
const ACTOR = { id: 900041 };
const IDENTITY = { name: "Ethereal", slug: "ethereal", privacy: "public" };

let calls;
const discard = async (input) => { calls.push(["discard", input.verseId, input.origin]); return { ok: true }; };
const releaseAddress = async (verseId, opts) => { calls.push(["release", verseId, opts.actorUserId]); return { ok: true, free: true, released: true }; };
const run = (extra = {}) => resolvePlan({ plan, identity: IDENTITY, actor: ACTOR, adapter: readerAdapter, choiceSpace, discard, releaseAddress, ...extra });

beforeEach(() => { calls = []; });

describe("a creation that failed after its row existed", () => {
  it("names the row; the resolver discards it and frees its address", async () => {
    h.create = (_req, res) => res.status(500).json({ error: "Failed to create verse", verseId: 315, discarded: true, addressReleased: true });
    const result = await run();
    expect(result).toMatchObject({ ok: false, step: "create", code: "create_failed", verseId: 315, discarded: true, addressReleased: true });
    expect(calls).toEqual([["discard", 315, "generation_failure"], ["release", 315, 900041]]);
  });

  it("the finalizer's refusal (503) names its hidden row the same way", async () => {
    h.create = (_req, res) => res.status(503).json({ error: "Verse creation could not be completed.", code: "verse_provisioning_failed", verseId: 316, discarded: true, addressReleased: true });
    const result = await run();
    expect(result).toMatchObject({ ok: false, code: "create_failed", verseId: 316, discarded: true, addressReleased: true });
    expect(calls.map((c) => c[0])).toEqual(["discard", "release"]);
  });

  it("no row named (nothing was created): nothing is discarded or released, as before", async () => {
    h.create = (_req, res) => res.status(500).json({ error: "Failed to create verse" });
    const result = await run();
    expect(result).toMatchObject({ ok: false, code: "create_failed", verseId: null, discarded: false, addressReleased: false });
    expect(calls).toEqual([]);
  });

  it("a discard that fails never releases: the address of a row that is not discarded stays", async () => {
    h.create = (_req, res) => res.status(500).json({ error: "Failed to create verse", verseId: 315 });
    const result = await run({ discard: async () => ({ ok: false, code: "lifecycle_write_failed" }) });
    expect(result).toMatchObject({ verseId: 315, discarded: false, addressReleased: false });
    expect(calls).toEqual([]);
  });

  it("an outreach draft (no releaseAddress) is discarded but its reserved address is left to the draft service", async () => {
    h.create = (_req, res) => res.status(500).json({ error: "Failed to create verse", verseId: 317 });
    const result = await run({ releaseAddress: null });
    expect(result).toMatchObject({ verseId: 317, discarded: true, addressReleased: false });
    expect(calls).toEqual([["discard", 317, "generation_failure"]]);
  });

  it("a taken address is still a typed refusal that names no row", async () => {
    h.create = (_req, res) => res.status(409).json({ error: "This slug is already taken", code: "SLUG_TAKEN" });
    const result = await run();
    expect(result).toMatchObject({ ok: false, code: "slug_taken", verseId: null, discarded: false, addressReleased: false });
    expect(calls).toEqual([]);
  });
});

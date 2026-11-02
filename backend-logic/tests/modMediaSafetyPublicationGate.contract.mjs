// PUBLICATION GATE — media-safety M04 changes.
//
//   SUPABASE_URL=http://gate.invalid SUPABASE_SERVICE_ROLE_KEY=not-a-key REDIS_URL= \
//     node tests/modMediaSafetyPublicationGate.contract.mjs
//
// What changed, and is proved here with the gate's injection seams (policy and
// stage resolver) — no database, no network, no .env:
//   1. D-005: `mediaScanning: false` in policy no longer approves media; media
//      is always a required check, and a disabled one holds.
//   2. Classification by the AUTHORITATIVE stage MIME, not the URL extension:
//      an extension-less `/media/owned/<uuid>` video is a video.
//   3. The verdict is bound to the exact object digests and the active policy
//      version id (contract §3).
//   4. Outside URLs never bypass admission (held for a person, not
//      auto-releasable); audio/PDF/text are an unsupported class for a person.
//   5. Resource images count as gated media; a refused one holds.
//   6. `holdStageOf` mirrors the SQL auto-release predicate (checking vs human).

import assert from "node:assert/strict";

process.env.SUPABASE_URL ||= "http://gate.invalid";
process.env.SUPABASE_SERVICE_ROLE_KEY ||= "gate-tests-not-a-key";

const gate = await import("../moderationArch/moderation/publicationGate.js");

const ACTIVE = { id: "11111111-2222-4333-8444-555555555555", version: "1.1.0", is_active: true };
function policy(overrides = {}) {
  return {
    classifiers: { textPatternMatching: true, mediaScanning: true, ...(overrides.classifiers || {}) },
    async getActivePolicy() { return overrides.active === undefined ? ACTIVE : overrides.active; },
    async getAutoRemovePatterns() { return []; },
    async getTextBlocklist() { return []; },
    async isClassifierEnabled(name) { return this.classifiers[name] === true; },
  };
}

const SHA = (c) => c.repeat(64);
const OWNED_VIDEO = "https://api.invalid/media/owned/aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";
const OWNED_IMAGE = "https://api.invalid/media/owned/bbbbbbbb-bbbb-4ccc-8ddd-eeeeeeeeeeee";
const OWNED_PDF = "https://api.invalid/media/owned/cccccccc-bbbb-4ccc-8ddd-eeeeeeeeeeee";
const EXTERNAL = "https://giphy.invalid/media/abc/giphy.gif";

// A stage resolver standing in for media_upload_stages: owned ids resolve to
// their verified MIME and digest; anything else is external.
const STAGES = {
  [OWNED_VIDEO]: { objectId: "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee", sha256: SHA("a"), mime: "video/quicktime", class: "video", bytes: 548036 },
  [OWNED_IMAGE]: { objectId: "bbbbbbbb-bbbb-4ccc-8ddd-eeeeeeeeeeee", sha256: SHA("b"), mime: "image/jpeg", class: "image", bytes: 2048 },
  [OWNED_PDF]: { objectId: "cccccccc-bbbb-4ccc-8ddd-eeeeeeeeeeee", sha256: SHA("c"), mime: "application/pdf", class: "pdf", bytes: 4096 },
};
const resolver = async (items) => items.map((item) => {
  const url = typeof item === "string" ? item : item.url;
  return STAGES[url] ? { url, internal: true, object: STAGES[url] } : { url, internal: !/^https?:/.test(url), object: null };
});

const withEnv = async (vars, fn) => {
  const saved = {};
  for (const [k, v] of Object.entries(vars)) { saved[k] = process.env[k]; if (v == null) delete process.env[k]; else process.env[k] = v; }
  try { return await fn(); } finally { for (const [k, v] of Object.entries(saved)) { if (v == null) delete process.env[k]; else process.env[k] = v; } }
};
const PROVIDER = { GOOGLE_VISION_API_KEY: "k", EMBED_WORKER_URL: "https://worker.invalid", RORA_PUBLICATION_GATE: null };
const NO_PROVIDER = { GOOGLE_VISION_API_KEY: null, EMBED_WORKER_URL: null, RORA_EMBED_WORKER_URL: null, RORA_PUBLICATION_GATE: null };

let checks = 0;
const ok = (fn, label) => fn().then(() => { checks += 1; console.log(`  PASS  ${label}`); });

await ok(async () => withEnv(PROVIDER, async () => {
  for (const env of [PROVIDER, NO_PROVIDER]) {
    await withEnv(env, async () => {
      const result = await gate.screenForPublication({ mediaUrls: [OWNED_IMAGE], policy: policy({ classifiers: { mediaScanning: false } }), resolveMedia: resolver });
      assert.equal(result.outcome, gate.GATE_OUTCOMES.HELD);
      assert.equal(result.holdReason, gate.HOLD_REASONS.PROVIDER_UNAVAILABLE);
      assert.equal(result.operationalError, "required_capability_unavailable");
      assert.equal(result.checks.media.required, true);
      assert.equal(gate.holdStageOf(gate.gateBlockFor(result)), "human", "nothing will screen it: a person decides");
    });
  }
}), "D-005: disabling media scanning holds media; it never approves it unscreened");

await ok(async () => withEnv(PROVIDER, async () => {
  const result = await gate.screenForPublication({ mediaUrls: [OWNED_VIDEO], policy: policy(), resolveMedia: resolver, ownerUserId: 7 });
  assert.equal(result.checks.media.videos, 1, "classified as video from the stage MIME, not the extension-less URL");
  assert.equal(result.checks.media.unknown, 0);
  assert.equal(result.holdReason, gate.HOLD_REASONS.UNCERTAIN_RESULT, "a dispatchable video check is 'checking'");
  assert.equal(gate.holdStageOf(gate.gateBlockFor(result)), "automated");
}), "authoritative MIME: an extension-less owned QuickTime upload is a video awaiting its check");

await ok(async () => withEnv({ ...PROVIDER, EMBED_WORKER_URL: null }, async () => {
  const result = await gate.screenForPublication({ mediaUrls: [OWNED_VIDEO], policy: policy(), resolveMedia: resolver });
  assert.equal(result.holdReason, gate.HOLD_REASONS.PROVIDER_UNAVAILABLE);
  assert.equal(result.operationalError, "video_screening_unconfigured");
}), "no worker to run the video check: held as provider unavailable, never a pass");

await ok(async () => withEnv(PROVIDER, async () => {
  const result = await gate.screenForPublication({ mediaUrls: [OWNED_IMAGE, OWNED_VIDEO], policy: policy(), resolveMedia: resolver });
  assert.deepEqual(result.checks.media.digests, [SHA("b"), SHA("a")], "ordered digests of the exact bytes");
  assert.equal(result.checks.policy.versionId, ACTIVE.id);
  assert.equal(result.checks.policy.version, ACTIVE.version);
  assert.equal(result.checks.policy.active, true);
  const block = gate.gateBlockFor(result);
  assert.deepEqual(block.checks.media.digests, result.checks.media.digests, "the stored gate block carries the binding the worker compares");
  assert.equal(block.checks.policy.versionId, ACTIVE.id);
  assert.ok(block.checks.media.objects.every((object) => !("objectKey" in object) && !("bucket" in object)), "no storage location in the block");
}), "binding: digests and the active policy version id are recorded on the block");

await ok(async () => withEnv(PROVIDER, async () => {
  const a = await gate.screenForPublication({ mediaUrls: [OWNED_IMAGE], policy: policy(), resolveMedia: resolver });
  const swapped = async (items) => (await resolver(items)).map((entry) => ({ ...entry, object: { ...entry.object, sha256: SHA("f") } }));
  const b = await gate.screenForPublication({ mediaUrls: [OWNED_IMAGE], policy: policy(), resolveMedia: swapped });
  assert.equal(a.checks.sourceRevision, b.checks.sourceRevision, "the legacy revision is URL-based and unchanged (worker compatibility)");
  assert.notDeepEqual(a.checks.media.digests, b.checks.media.digests, "but the digest binding differs, so an edited object cannot inherit the pass");
}), "edited bytes behind the same URL produce a different digest binding");

await ok(async () => withEnv(PROVIDER, async () => {
  const result = await gate.screenForPublication({ mediaUrls: [EXTERNAL], policy: policy(), resolveMedia: resolver });
  assert.equal(result.outcome, gate.GATE_OUTCOMES.HELD);
  assert.deepEqual(result.reasonCodes, ["external_media_unverified"]);
  assert.equal(result.holdReason, gate.HOLD_REASONS.AWAITING_HUMAN_REVIEW);
  assert.equal(gate.holdStageOf(gate.gateBlockFor(result)), "human", "reason codes make it non-auto-releasable");
}), "an outside URL never bypasses admission: held for a person");

await ok(async () => withEnv(PROVIDER, async () => {
  const result = await gate.screenForPublication({ mediaUrls: [OWNED_PDF], policy: policy(), resolveMedia: resolver });
  assert.deepEqual(result.reasonCodes, ["unsupported_media_class"]);
  assert.equal(gate.holdStageOf(gate.gateBlockFor(result)), "human");
}), "audio/PDF/text: declared unsupported, held for a person, never auto-released");

await ok(async () => withEnv(PROVIDER, async () => {
  const clean = await gate.screenForPublication({ text: "a reading list", policy: policy(), resolveMedia: resolver,
    resources: [{ id: "r1", moderationStatus: "clean" }, { id: "r2", moderationStatus: "pending" }] });
  assert.equal(clean.outcome, gate.GATE_OUTCOMES.APPROVED, "text plus admitted/pending Resources publishes; pending bytes stay unserved");
  assert.deepEqual(clean.checks.resources, { total: 2, clean: 1, pending: 1, refused: 0 });
  const refused = await gate.screenForPublication({ text: "a reading list", policy: policy(), resolveMedia: resolver,
    resources: [{ id: "r3", moderationStatus: "removed" }] });
  assert.equal(refused.outcome, gate.GATE_OUTCOMES.HELD);
  assert.equal(refused.holdReason, gate.HOLD_REASONS.AWAITING_HUMAN_REVIEW);
}), "Resource images count as gated media; naming a refused one holds the submission");

await ok(async () => withEnv(PROVIDER, async () => {
  const result = await gate.screenForPublication({ mediaUrls: [OWNED_IMAGE], policy: policy(), resolveMedia: async () => { throw new Error("db down"); } });
  assert.equal(result.outcome, gate.GATE_OUTCOMES.HELD, "an unavailable stage lookup still holds");
  assert.equal(result.checks.media.resolver, "unavailable");
}), "a failed stage lookup falls back to the legacy rule, which can only hold");

await ok(async () => withEnv(PROVIDER, async () => {
  const result = await gate.screenForPublication({
    mediaUrls: [OWNED_IMAGE], policy: policy(), resolveMedia: async (items) => items.map(() => ({ internal: false, object: null })),
    mediaObjects: [{ objectId: "x", sha256: SHA("d"), mime: "image/png", class: "image" }],
  });
  assert.equal(result.checks.media.images, 1, "server-staged objects are authoritative");
  assert.deepEqual(result.checks.media.digests, [SHA("d")]);
}), "objects the server staged for this submission take precedence over a lookup");

for (const [block, stage] of [
  [{ hold: true, holdReason: "uncertain_result", reasonCodes: [] }, "automated"],
  [{ hold: true, holdReason: "provider_unavailable", reasonCodes: [] }, "automated"],
  [{ hold: true, holdReason: "unsupported_format", reasonCodes: [] }, "automated"],
  [{ hold: true, holdReason: "awaiting_human_review", reasonCodes: [] }, "human"],
  [{ hold: true, holdReason: "uncertain_result", reasonCodes: ["targeted_harassment"] }, "human"],
  [{ hold: true, holdReason: "uncertain_result", operationalError: "gate_error" }, "human"],
  // PS-FUNC-ADMIN-069 (release 2.2.3): a pure files hold is checking (27's rule releases it), not a person's queue,
  // and it is still NOT a worker auto-release reason.
  [{ hold: true, holdReason: "awaiting_attached_file", reasonCodes: [] }, "automated"],
  [{ hold: true, holdReason: "awaiting_attached_file" }, "automated"],
  [{ hold: true, holdReason: "awaiting_attached_file", reasonCodes: ["targeted_harassment"] }, "human"],
  [{ hold: true, holdReason: "awaiting_attached_file", operationalError: "gate_error" }, "human"],
  [null, "human"],
]) {
  assert.equal(gate.holdStageOf(block), stage, JSON.stringify(block));
}
assert.equal(gate.AUTOMATED_HOLD_REASONS.includes("awaiting_attached_file"), false, "the worker never auto-releases a files hold");
checks += 1;
console.log("  PASS  holdStageOf mirrors rora_publication_gate_auto_releasable_v1");

console.log(`\n${checks}/${checks} publication-gate media-safety checks passed`);

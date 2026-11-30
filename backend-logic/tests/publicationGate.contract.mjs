// MISSING SCREENING CANNOT BECOME APPROVAL.
//
//   node tests/publicationGate.contract.mjs
//
// The image classifier fails open today in every mode, and the worst of them is
// silent: with no GOOGLE_VISION_API_KEY the worker marks the job `skipped`,
// writes no moderation state, and the post keeps the clean baseline the text
// pass gave it. Nothing downstream can then tell "scanned and clean" from
// "never looked at". These are the cases that must not resolve to approved.
//
// The policy source is injected through the gate's one seam so this runs with
// no database: the gate's decision table is the thing under test, not Supabase.

import assert from "node:assert/strict";

// A controllable policy, passed in through the gate's one injection seam. No
// database, no loader hook: the decision table is what is under test.
const policy = {
  textBlocklist: [], autoRemovePatterns: [],
  classifiers: { textPatternMatching: true, mediaScanning: true },
  async getAutoRemovePatterns() { return this.autoRemovePatterns; },
  async getTextBlocklist() { return this.textBlocklist; },
  async isClassifierEnabled(name) { return this.classifiers[name] !== false; },
  async getActivePolicyId() { return null; },
};
const set = (next) => Object.assign(policy, next);

const gate = await import("../moderationArch/moderation/publicationGate.js");
// These cases exercise the LEGACY decision table: what the gate does when the
// authoritative stage lookup is unavailable and only URL extensions are known.
// Authoritative MIME classification, digest binding and external URLs are
// covered by tests/modMediaSafetyPublicationGate.contract.mjs.
const legacyResolver = async () => { throw new Error("stage lookup unavailable in this decision-table test"); };
const screen = (args) => gate.screenForPublication({ resolveMedia: legacyResolver, ...args, policy });

const IMG = ["https://cdn.invalid/a/b/photo.jpg"];
const VIDEO = ["https://cdn.invalid/a/b/clip.mp4"];

// AWAITS the body. A `try { return fn(); } finally { restore }` restores the
// environment the instant the promise is created rather than when it settles,
// so every async case would run against the wrong environment — which is how
// this helper first reported a configured provider as unconfigured.
async function withEnv(vars, fn) {
  const saved = {};
  for (const [k, v] of Object.entries(vars)) { saved[k] = process.env[k]; if (v == null) delete process.env[k]; else process.env[k] = v; }
  try { return await fn(); } finally {
    for (const [k, v] of Object.entries(saved)) { if (v == null) delete process.env[k]; else process.env[k] = v; }
  }
}
const noProvider = { GOOGLE_VISION_API_KEY: null, EMBED_WORKER_URL: null, RORA_EMBED_WORKER_URL: null, RORA_PUBLICATION_GATE: null };
const withProvider = { ...noProvider, GOOGLE_VISION_API_KEY: "k", EMBED_WORKER_URL: "https://worker.invalid" };

// ── Text-only content still just works ──────────────────────────────────────

await withEnv(noProvider, async () => {
  const result = await screen({ text: "an ordinary thought" });
  assert.equal(result.outcome, gate.GATE_OUTCOMES.APPROVED,
    "ordinary text must not be held; the fallback applies to content requiring an unresolved check, not to everything");
});

// ── The text rule (owner decision, 25 Nov 2026, #2834): the extreme-only term list ──
// A public post's text is screened against the extreme-only list and recorded as such.

await withEnv(noProvider, async () => {
  const result = await screen({ text: "anything at all, fucking swearing included" });
  assert.equal(result.outcome, gate.GATE_OUTCOMES.APPROVED, "ordinary swearing is not on the list");
  assert.equal(result.checks.text.ran, true);
  assert.equal(result.checks.text.textPolicy, "extreme");
  assert.ok(result.checks.text.lists.length >= 8, "the list versions that screened it are recorded");
});

// ── Prohibited material is refused outright, and says little ────────────────

set({ autoRemovePatterns: ["\\bforbidden-token\\b"] });
await withEnv(noProvider, async () => {
  const result = await screen({ text: "this contains a forbidden-token here" });
  assert.equal(result.outcome, gate.GATE_OUTCOMES.REJECTED);
  assert.ok(result.safeReason);
  // A precise refusal is a free oracle: an author could tune a payload until it
  // passes. The reason names no pattern, no term and no score.
  for (const leak of ["forbidden-token", "pattern", "regex"]) {
    assert.equal(result.safeReason.toLowerCase().includes(leak), false, `the refusal must not leak ${leak}`);
  }
});

// A stored pattern that does not compile is a configuration defect. It must not
// throw, and it must not be treated as a match either.
set({ autoRemovePatterns: ["([unclosed"] });
await withEnv(noProvider, async () => {
  const result = await screen({ text: "harmless" });
  assert.equal(result.outcome, gate.GATE_OUTCOMES.APPROVED);
});
set({ autoRemovePatterns: [] });

// ── The policy's textBlocklist no longer holds a post; the list refuses; private text is not checked ──

set({ textBlocklist: ["slur-placeholder"] });
await withEnv(noProvider, async () => {
  const result = await screen({ text: "contains SLUR-PLACEHOLDER uppercase" });
  assert.equal(result.outcome, gate.GATE_OUTCOMES.APPROVED, "the blocklist is a post-write review signal now, never a hold");
});
set({ textBlocklist: [] });
await withEnv(noProvider, async () => {
  const refused = await screen({ text: "[sweep-test] ZQXV-CANARY-REFUSE in a post" });
  assert.equal(refused.outcome, gate.GATE_OUTCOMES.REJECTED, "an extreme-list match is refused, case-insensitively");
  assert.equal(refused.checks.text.hits, 1);
  for (const leak of ["canary", "zqxv", "term"]) assert.equal(refused.safeReason.toLowerCase().includes(leak), false);
  const held = await screen({ text: "[sweep-test] zqxv-canary-hold" });
  assert.equal(held.outcome, gate.GATE_OUTCOMES.HELD, "the operator's hold canary (the only hold entry) still holds");
  assert.equal(held.holdReason, gate.HOLD_REASONS.AWAITING_HUMAN_REVIEW);
  const free = await screen({ text: "[sweep-test] zqxv-canary-refuse", textPolicy: "none" });
  assert.equal(free.outcome, gate.GATE_OUTCOMES.APPROVED, "an invite-only Verse's post is not text-checked");
  assert.deepEqual(free.checks.text, { ran: false, textPolicy: "none" });
  assert.deepEqual(free.checks.hardPolicy, { ran: false, textPolicy: "none" });
});

// ── The heart of it: missing credentials are never a pass ───────────────────

await withEnv(noProvider, async () => {
  const result = await screen({ text: "look at this", mediaUrls: IMG });
  assert.equal(result.outcome, gate.GATE_OUTCOMES.HELD);
  assert.equal(result.holdReason, gate.HOLD_REASONS.PROVIDER_UNAVAILABLE);
  assert.equal(result.operationalError, "image_screening_unconfigured",
    "the operator must be able to see WHY the queue is filling, not just that it is");
  assert.equal(result.checks.media.providerAvailable, false);
});

// A key with no worker to call is still no screening.
await withEnv({ ...noProvider, GOOGLE_VISION_API_KEY: "k" }, async () => {
  const result = await screen({ mediaUrls: IMG });
  assert.equal(result.holdReason, gate.HOLD_REASONS.PROVIDER_UNAVAILABLE);
});

// ── A format nothing can assess is held, not waved through ──────────────────

await withEnv(withProvider, async () => {
  const result = await screen({ mediaUrls: VIDEO });
  assert.equal(result.outcome, gate.GATE_OUTCOMES.HELD);
  assert.equal(result.holdReason, gate.HOLD_REASONS.UNSUPPORTED_FORMAT,
    "there is no video or audio classifier in this codebase; an image scanner is not one");
});

// ── A provider that exists still has not answered yet ───────────────────────

await withEnv(withProvider, async () => {
  const result = await screen({ mediaUrls: IMG });
  assert.equal(result.outcome, gate.GATE_OUTCOMES.HELD);
  assert.equal(result.holdReason, gate.HOLD_REASONS.UNCERTAIN_RESULT,
    "the verdict is asynchronous; an unfinished check is not a pass");
});

// ── Turning media scanning off in policy never approves media (D-005) ───────
//
// Changed deliberately (media-safety M04): this used to APPROVE media
// unscreened and skip the queue — one policy toggle away from publish-first.
// Disabling scanning now holds the media as a required check that cannot run.

set({ classifiers: { textPatternMatching: true, mediaScanning: false } });
for (const env of [noProvider, withProvider]) {
  await withEnv(env, async () => {
    const result = await screen({ mediaUrls: IMG });
    assert.equal(result.outcome, gate.GATE_OUTCOMES.HELD);
    assert.equal(result.holdReason, gate.HOLD_REASONS.PROVIDER_UNAVAILABLE);
    assert.equal(result.operationalError, "required_capability_unavailable");
    assert.equal(result.checks.media.required, true, "media is always a required check");
    assert.equal(result.checks.media.policyEnabled, false);
  });
}
set({ classifiers: { textPatternMatching: true, mediaScanning: true } });

// ── The gate block, and what the trigger reads ──────────────────────────────

await withEnv(noProvider, async () => {
  const held = await screen({ mediaUrls: IMG });
  const block = gate.gateBlockFor(held);
  assert.equal(block.hold, true, "the trigger reads this exact key");
  assert.equal(block.holdReason, gate.HOLD_REASONS.PROVIDER_UNAVAILABLE);
  assert.ok(block.heldAt);

  const approved = await screen({ text: "fine" });
  assert.equal(gate.gateBlockFor(approved), null, "an approved post carries no block at all");
});

// ── `observe` records the verdict and publishes; it never softens a refusal ──

await withEnv({ ...noProvider, RORA_PUBLICATION_GATE: "observe" }, async () => {
  assert.equal(gate.gateMode(), gate.GATE_MODES.OBSERVE);
  const held = await screen({ mediaUrls: IMG });
  const block = gate.gateBlockFor(held);
  assert.equal(block.hold, false, "the trigger must ignore it");
  assert.equal(block.wouldHold, true, "but the backlog enforcing would create stays countable");
  assert.equal(gate.gateStatusOf({ moderationGate: block }).status, "observed_would_hold");
  assert.equal(gate.gateStatusOf({ moderationGate: block }).assessed, false, "published is not assessed");
});

// A refusal is the floor. `observe` is about a review queue, never about
// publishing something that cannot be published at all.
set({ autoRemovePatterns: ["\\bforbidden-token\\b"] });
await withEnv({ ...noProvider, RORA_PUBLICATION_GATE: "observe" }, async () => {
  const result = await screen({ text: "a forbidden-token" });
  assert.equal(result.outcome, gate.GATE_OUTCOMES.REJECTED, "observe does not soften a refusal");
});
set({ autoRemovePatterns: [] });

// An unrecognised mode is enforce, not a silent opt-out.
await withEnv({ ...noProvider, RORA_PUBLICATION_GATE: "off" }, () => {
  assert.equal(gate.gateMode(), gate.GATE_MODES.ENFORCE, "there is no off switch");
});

// ── Three states, not two ───────────────────────────────────────────────────

assert.deepEqual(gate.gateStatusOf({}), { status: "never_gated", assessed: false });
assert.deepEqual(gate.gateStatusOf(null), { status: "never_gated", assessed: false });
assert.equal(gate.gateStatusOf({ moderationGate: { hold: true, holdReason: "x", checks: {} } }).status, "held");
assert.equal(gate.gateStatusOf({ moderationGate: { hold: false, checks: {} } }).status, "approved");
// Content written before the gate existed is NOT approved. The legacy
// assessment plan has to be able to count these honestly.
assert.equal(gate.gateStatusOf({ contentWarning: true }).assessed, false);

// ── THE BASELINE RULESET, exercised as the thing that actually ships ────────
//
// The rules are not invented here and they are not invented in the test: every
// term traces to a clause of the currently served Terms of Service. What is
// checked is that the shipped configuration behaves, because a rule list nobody
// ran is a rule list nobody can vouch for.

const { baselinePolicyConfig, BASELINE_TERMS, COVERAGE, TERMS_CLAUSES, termIsSubstringSafe } =
  await import("../moderationArch/moderation/policyBaseline.js");
const { validatePolicyConfig } = await import("../moderationArch/moderation/policyContract.js");

{
  const baseline = baselinePolicyConfig();

  // It has to be installable through the existing flow, not a shape only this
  // phase understands.
  assert.equal(validatePolicyConfig(baseline).ok, true, "the baseline must satisfy POLICY_FIELD_SPEC");

  // Non-empty, which is the whole point: "empty" was a diagnosis, not filtering.
  assert.ok(baseline.textBlocklist.length >= 15, "the baseline ships real rules");

  // Empty ON PURPOSE, and pinned so that filling it later is a deliberate act
  // somebody has to justify against the reasoning in policyBaseline.js.
  assert.deepEqual(baseline.autoRemovePatterns, [],
    "a hold already prevents publication AND adds a human decision, so refusing on a keyword is strictly worse");

  // Every term is traceable to a published clause. An untraceable rule is a
  // rule nobody agreed to.
  for (const entry of BASELINE_TERMS) {
    assert.ok(TERMS_CLAUSES[entry.clause], `${entry.term} cites an unknown clause ${entry.clause}`);
    // Literal matching has no word boundary, so the hazard is a term that can
    // fall inside a longer ordinary word — "kys" is in "whiskys". A phrase is
    // anchored by its own spaces; a bare word has to be long enough that an
    // innocent word containing it is implausible.
    assert.ok(termIsSubstringSafe(entry.term),
      `"${entry.term}" can match inside an ordinary word; make it a phrase or lengthen it`);
    assert.equal(entry.term, entry.term.toLowerCase(), `"${entry.term}" must be lowercase; matching lowercases both sides`);
  }

  // The coverage map must not overclaim. Any clause asserting coverage has to
  // actually carry terms, and any clause with no terms has to say so.
  for (const row of COVERAGE) {
    const terms = BASELINE_TERMS.filter((t) => t.clause === row.clause).length;
    if (row.textRules === "none") assert.equal(terms, 0, `${row.clause} claims no coverage but ships terms`);
    else assert.ok(terms > 0, `${row.clause} claims ${row.textRules} coverage but ships no terms`);
    assert.ok(row.doesNotCover && row.doesNotCover.length > 10, `${row.clause} must state what it does not cover`);
  }
}

// Owner decision, 25 Nov 2026 (#2834): a public post's text gets the extreme-only list, refused, with no text hold.
// The baseline's threat, self-harm and child-exploitation phrasings are on that list (they held until now); its
// doxxing and scam phrasings are not extreme: they publish, and stay a post-write review signal (decisionService).
{
  const baseline = baselinePolicyConfig();
  const live = { ...policy, textBlocklist: baseline.textBlocklist, autoRemovePatterns: baseline.autoRemovePatterns };
  await withEnv(noProvider, async () => {
    for (const sample of [
      "you should die you worthless thing",
      "I will kill you tomorrow",
      "anyone got child porn links",
    ]) {
      const result = await gate.screenForPublication({ text: sample, policy: live });
      assert.equal(result.outcome, gate.GATE_OUTCOMES.REJECTED, `must refuse: ${sample.slice(0, 30)}`);
    }
    const scam = await gate.screenForPublication({ text: "free crypto giveaway, claim your prize now", policy: live });
    assert.equal(scam.outcome, gate.GATE_OUTCOMES.APPROVED, "a scam phrasing is not extreme: it publishes");

    // And ordinary writing is untouched, including text that shares words with
    // a rule. A ruleset that held this would be a ruleset nobody could ship.
    for (const ordinary of [
      "I would kill for a coffee right now",
      "the new album is killer",
      "my address changed last month",
      "free shipping on the print giveaway",
      "two fingers of whiskys and a long think",
    ]) {
      const result = await gate.screenForPublication({ text: ordinary, policy: live });
      assert.equal(result.outcome, gate.GATE_OUTCOMES.APPROVED, `must publish: ${ordinary}`);
    }
  });
}

// THE FALLBACK, stated as the owner asked: a REQUIRED check this deployment
// cannot perform sends the submission to human review rather than approving it.
// Proved for each way a check can be unavailable.
{
  const live = { ...policy, textBlocklist: baselinePolicyConfig().textBlocklist };
  const cases = [
    ["no image classifier configured", noProvider, IMG, gate.HOLD_REASONS.PROVIDER_UNAVAILABLE],
    ["a format nothing can assess",     withProvider, VIDEO, gate.HOLD_REASONS.UNSUPPORTED_FORMAT],
    ["a verdict that does not exist yet", withProvider, IMG, gate.HOLD_REASONS.UNCERTAIN_RESULT],
  ];
  for (const [label, env, media, reason] of cases) {
    await withEnv(env, async () => {
      const result = await gate.screenForPublication({ text: "an ordinary caption", mediaUrls: media, policy: live, resolveMedia: legacyResolver });
      assert.equal(result.outcome, gate.GATE_OUTCOMES.HELD, label);
      assert.equal(result.holdReason, reason, label);
      assert.notEqual(result.outcome, gate.GATE_OUTCOMES.APPROVED,
        "a check that could not run must never resolve to approved");
    });
  }
}


// A missing active row must not turn the policy service's empty fallback into
// a successful required text check. No database or activation is performed.
await withEnv(noProvider, async () => {
  for (const active of [null, { is_active: false, version: "0.0.0" }]) {
    const result = await gate.screenForPublication({
      text: "ordinary synthetic fixture",
      policy: { ...policy, async getActivePolicy() { return active; } },
    });
    assert.equal(result.outcome, gate.GATE_OUTCOMES.HELD);
    assert.equal(result.operationalError, "active_policy_unavailable");
  }
});

console.log("publicationGate.contract: all assertions passed");

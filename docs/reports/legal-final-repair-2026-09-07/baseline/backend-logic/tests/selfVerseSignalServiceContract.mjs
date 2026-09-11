// Self-Verse Signals — Phase 4A service contract.
// ----------------------------------------------------------------------------
// Behavioral tests of selfVerseSignalService against an in-memory model:
// validation, server-owned weights, clamping, metadata sanitization, profile
// folding, target stats, suppression semantics, safety (report) semantics,
// fail-closed target access, graceful missing-table degradation, and — the
// MANDATORY Phase 4A gate — cross-verse / cross-recipe / cross-viewer
// isolation. No database is touched.

import {
  SELF_VERSE_SIGNAL_EVENT_TYPES,
  SELF_VERSE_SIGNAL_TARGET_TYPES,
  SELF_VERSE_SIGNAL_SUPPORTED_RECIPES,
  SELF_VERSE_SIGNAL_WEIGHTS,
  SELF_VERSE_SIGNAL_META_ALLOWLIST,
  isSelfVerseSignalSupportedRecipe,
  normalizeSelfVerseSignalPayload,
  validateSelfVerseSignalTarget,
  sanitizeSelfVerseSignalMetadata,
  computeSelfVerseSignalWeight,
  extractDiscoveryLoopSignalTraits,
  foldSelfVerseInterestProfile,
  foldSelfVerseTargetSignalStats,
  buildSelfVerseSignalSummary,
  resolveSelfVerseSignalTargetAccess,
  recordSelfVerseSignal,
  suppressSelfVerseTargetForViewer,
  getSelfVerseViewerSuppressions,
  getSelfVerseViewerProfile,
  getSelfVerseTargetSignalStats,
  selfVerseSignalTargetKey,
  SIGNAL_STORE_ABSENT,
} from "../verseArch/selfVerseSignals/selfVerseSignalService.js";

let passed = 0;
let failed = 0;
const failures = [];

function assert(label, cond) {
  if (cond) passed += 1;
  else { failed += 1; failures.push(`✗ ${label}`); }
}
async function asyncCheck(label, fn) {
  try {
    await fn();
    passed += 1;
  } catch (err) {
    failed += 1;
    failures.push(`✗ ${label} — ${err.message}`);
  }
}
function expect(cond, msg) {
  if (!cond) throw new Error(msg || "expectation failed");
}

// ─── In-memory model (mirrors the real model's envelopes + keying) ──────────
function makeFakeModel() {
  const events = [];
  const profiles = new Map();
  const stats = new Map();
  const pKey = (v, r, s) => `${v}|${r}|${s}`;
  const tKey = (v, r, tt, ti) => `${v}|${r}|${tt}|${ti}`;
  return {
    events, profiles, stats,
    async insertSignalEvent(row) {
      events.push(row);
      return { ok: true, event: { id: `e${events.length}`, created_at: row.created_at } };
    },
    async getInterestProfile({ verseId, recipeKey, viewerSubaccountId }) {
      return { ok: true, profile: profiles.get(pKey(verseId, recipeKey, viewerSubaccountId)) || null };
    },
    async upsertInterestProfile(row) {
      profiles.set(pKey(row.verse_id, row.recipe_key, row.viewer_subaccount_id), row);
      return { ok: true, profile: row };
    },
    async getTargetSignalStats({ verseId, recipeKey, targetType, targetId }) {
      return { ok: true, stats: stats.get(tKey(verseId, recipeKey, targetType, targetId)) || null };
    },
    async upsertTargetSignalStats(row) {
      stats.set(tKey(row.verse_id, row.recipe_key, row.target_type, row.target_id), row);
      return { ok: true, stats: row };
    },
  };
}

const RECIPE = "discovery_loop";
const viewerA = { viewerUserId: 7, viewerSubaccountId: 70 };
const viewerB = { viewerUserId: 8, viewerSubaccountId: 80 };

// ─── Taxonomy / weights ──────────────────────────────────────────────────────
assert("event taxonomy is frozen and complete",
  Object.isFrozen(SELF_VERSE_SIGNAL_EVENT_TYPES) &&
  ["impression","view","open_detail","dwell","tag_filter","prompt_open","like","comment","save","share","resource_open","hide","not_interested","unhide","skip","report"].every((t) => SELF_VERSE_SIGNAL_EVENT_TYPES.includes(t)));
assert("target taxonomy is frozen",
  Object.isFrozen(SELF_VERSE_SIGNAL_TARGET_TYPES) &&
  ["post","resource","tag","prompt","lane","loop"].every((t) => SELF_VERSE_SIGNAL_TARGET_TYPES.includes(t)));
assert("discovery_loop is a supported recipe", isSelfVerseSignalSupportedRecipe(RECIPE));
assert("unknown recipe unsupported", !isSelfVerseSignalSupportedRecipe("reader") && !isSelfVerseSignalSupportedRecipe(""));
assert("weights are frozen + server-owned", Object.isFrozen(SELF_VERSE_SIGNAL_WEIGHTS));
assert("hide/not_interested are negative", SELF_VERSE_SIGNAL_WEIGHTS.hide < 0 && SELF_VERSE_SIGNAL_WEIGHTS.not_interested < 0);
assert("report carries no taste weight", SELF_VERSE_SIGNAL_WEIGHTS.report === 0);
assert("save outweighs view", SELF_VERSE_SIGNAL_WEIGHTS.save > SELF_VERSE_SIGNAL_WEIGHTS.view);

// ─── Normalization / validation / clamps ────────────────────────────────────
{
  const bad = normalizeSelfVerseSignalPayload({ eventType: "teleport", targetType: "post", targetId: "1" });
  assert("rejects invalid event type", bad.ok === false);

  const badTarget = normalizeSelfVerseSignalPayload({ eventType: "view", targetType: "spaceship", targetId: "1" });
  assert("rejects invalid target type", badTarget.ok === false);

  const missingTarget = normalizeSelfVerseSignalPayload({ eventType: "view", targetType: "post" });
  assert("rejects missing target id", missingTarget.ok === false);

  const nonNumericPost = normalizeSelfVerseSignalPayload({ eventType: "view", targetType: "post", targetId: "abc" });
  assert("rejects non-numeric post id", nonNumericPost.ok === false);

  const numericCoerce = validateSelfVerseSignalTarget({ targetType: "post", targetId: 123 });
  assert("coerces numeric post id to string", numericCoerce.ok && numericCoerce.targetId === "123");

  const tagSlug = validateSelfVerseSignalTarget({ targetType: "tag", targetId: "  Neon Glow!! " });
  assert("slug-normalizes tag targets", tagSlug.ok && tagSlug.targetId === "neon-glow");

  const loop = validateSelfVerseSignalTarget({ targetType: "loop", targetId: "whatever" });
  assert("loop target canonicalizes to 'loop'", loop.ok && loop.targetId === "loop");

  const dwellNo = normalizeSelfVerseSignalPayload({ eventType: "dwell", targetType: "post", targetId: "1" });
  assert("dwell requires dwellMs", dwellNo.ok === false);

  const dwellBig = normalizeSelfVerseSignalPayload({ eventType: "dwell", targetType: "post", targetId: "1", dwellMs: 999999999 });
  assert("dwell clamps to 300000 ms", dwellBig.ok && dwellBig.value.dwellMs === 300000);

  const evClamp = normalizeSelfVerseSignalPayload({ eventType: "view", targetType: "post", targetId: "1", eventValue: 5000 });
  assert("eventValue clamped", evClamp.ok && evClamp.value.eventValue === 5);

  const sess = normalizeSelfVerseSignalPayload({ eventType: "view", targetType: "post", targetId: "1", sessionId: "s".repeat(500) });
  assert("sessionId bounded", sess.ok && sess.value.sessionId.length === 80);

  const surface = normalizeSelfVerseSignalPayload({ eventType: "view", targetType: "post", targetId: "1", surface: "Media Detail!!" });
  assert("surface slug-normalized", surface.ok && surface.value.surface === "media-detail");
}

// ─── Metadata sanitization (client can never smuggle score/profile state) ───
{
  const meta = sanitizeSelfVerseSignalMetadata({
    lane: "discover", tag: "neon", promptKey: "glow", mediaType: "image", source: "tile",
    weight: 99, score: 1, loopScore: 2, profile: { x: 1 }, vector: [1, 2], tasteVector: [3],
    rank: 5, embedding: "x", hiddenForUsers: ["a"], nested: { deep: true },
  });
  assert("allowlisted metadata keys survive",
    meta.lane === "discover" && meta.tag === "neon" && meta.promptKey === "glow");
  assert("score/profile/vector metadata structurally dropped",
    !("weight" in meta) && !("score" in meta) && !("loopScore" in meta) &&
    !("profile" in meta) && !("vector" in meta) && !("tasteVector" in meta) &&
    !("rank" in meta) && !("embedding" in meta) && !("hiddenForUsers" in meta) && !("nested" in meta));
  assert("allowlist is the only path", Object.keys(meta).every((k) => SELF_VERSE_SIGNAL_META_ALLOWLIST.includes(k)));
}

// ─── Server-owned weight ─────────────────────────────────────────────────────
{
  assert("save weight from map", computeSelfVerseSignalWeight("save", {}) === 1.5);
  assert("dwell floor 0.10", computeSelfVerseSignalWeight("dwell", { dwellMs: 0 }) === 0.1);
  assert("dwell saturates at 1.0", computeSelfVerseSignalWeight("dwell", { dwellMs: 300000 }) === 1);
  const mid = computeSelfVerseSignalWeight("dwell", { dwellMs: 60000 });
  assert("dwell mid-range bounded", mid > 0.1 && mid < 1);
  assert("unknown event weighs 0", computeSelfVerseSignalWeight("nonsense", {}) === 0);
}

// ─── Trait extraction (server-derived, projection-guarded) ──────────────────
{
  const traits = extractDiscoveryLoopSignalTraits({
    verse_subaccount_id: 99,
    metadata: {
      discoveryLoop: {
        kind: "media_post", tags: ["Neon"], interestTags: ["glow"], moodTags: ["Calm"],
        promptKey: "night-drive", mediaType: "image",
        loopScore: 999, tasteVector: [1, 2, 3],
      },
    },
  });
  assert("traits carry tags/prompt/mediaType/creator",
    traits.tags.includes("neon") && traits.tags.includes("glow") && traits.tags.includes("calm") &&
    traits.promptKey === "night-drive" && traits.mediaType === "image" && traits.creatorId === "99");
  assert("traits never carry score/vector fields",
    !("loopScore" in traits) && !("tasteVector" in traits) && !("embedding" in traits));
  const noLoop = extractDiscoveryLoopSignalTraits({ verse_subaccount_id: 5, metadata: {} });
  assert("non-loop post yields empty traits", noLoop.tags.length === 0 && noLoop.promptKey === null);
}

// ─── recordSelfVerseSignal — core behavior ───────────────────────────────────
await asyncCheck("records a valid positive event end-to-end", async () => {
  const model = makeFakeModel();
  const out = await recordSelfVerseSignal({
    verseId: 1, recipeKey: RECIPE, ...viewerA, actorRole: "member",
    payload: { eventType: "save", targetType: "post", targetId: "10", meta: { lane: "discover", weight: 42 } },
    traits: { tags: ["neon"], mediaType: "image", promptKey: "glow", creatorId: "99" },
  }, { model });
  expect(out.ok === true && out.recorded === true, "summary not ok/recorded");
  expect(out.weight === 1.5, "server weight expected 1.5");
  const ev = model.events[0];
  expect(ev.verse_id === 1 && ev.recipe_key === RECIPE, "event scope wrong");
  expect(ev.viewer_user_id === 7 && ev.viewer_subaccount_id === 70, "viewer identity wrong");
  expect(ev.weight === 1.5, "event weight not server-owned");
  expect(!("weight" in ev.metadata) && ev.metadata.lane === "discover", "metadata not sanitized");
  const prof = model.profiles.get("1|discovery_loop|70");
  expect(prof && prof.interest_tags.neon === 1.5, "profile tag affinity missing");
  expect(prof.media_type_weights.image === 1.5, "media type weight missing");
  expect(prof.creator_affinities["99"] === 1.5, "creator affinity missing");
  expect(prof.prompt_affinities.glow === 1.5, "prompt affinity missing");
  const stats = model.stats.get("1|discovery_loop|post|10");
  expect(stats && stats.positive_score === 1.5 && stats.aggregate_signals.save === 1, "target stats missing");
});

await asyncCheck("rejects missing verse id", async () => {
  const out = await recordSelfVerseSignal({
    recipeKey: RECIPE, ...viewerA,
    payload: { eventType: "view", targetType: "post", targetId: "1" },
  }, { model: makeFakeModel() });
  expect(out.ok === false && out.httpStatus === 400, "expected 400 envelope");
});

await asyncCheck("ignores unsupported recipe (never writes)", async () => {
  const model = makeFakeModel();
  const out = await recordSelfVerseSignal({
    verseId: 1, recipeKey: "reader", ...viewerA,
    payload: { eventType: "view", targetType: "post", targetId: "1" },
  }, { model });
  expect(out.ok === true && out.recorded === false && out.reason === "unsupported_recipe", "expected unsupported_recipe");
  expect(model.events.length === 0 && model.profiles.size === 0 && model.stats.size === 0, "unsupported recipe wrote data");
});

await asyncCheck("rejects invalid viewer identity", async () => {
  const out = await recordSelfVerseSignal({
    verseId: 1, recipeKey: RECIPE, viewerUserId: 0, viewerSubaccountId: null,
    payload: { eventType: "view", targetType: "post", targetId: "1" },
  }, { model: makeFakeModel() });
  expect(out.ok === false && out.httpStatus === 400, "expected 400 envelope");
});

await asyncCheck("rejects invalid event type via envelope", async () => {
  const out = await recordSelfVerseSignal({
    verseId: 1, recipeKey: RECIPE, ...viewerA,
    payload: { eventType: "brainwash", targetType: "post", targetId: "1" },
  }, { model: makeFakeModel() });
  expect(out.ok === false && out.httpStatus === 400, "expected 400 envelope");
});

await asyncCheck("missing signal tables degrade honestly (no 500)", async () => {
  const model = makeFakeModel();
  model.insertSignalEvent = async () => ({ ok: false, code: SIGNAL_STORE_ABSENT });
  const out = await recordSelfVerseSignal({
    verseId: 1, recipeKey: RECIPE, ...viewerA,
    payload: { eventType: "view", targetType: "post", targetId: "1" },
  }, { model });
  expect(out.ok === true && out.recorded === false && out.reason === "signal_store_absent", "expected honest absent reason");
});

await asyncCheck("insert failure surfaces as 500 envelope without profile write", async () => {
  const model = makeFakeModel();
  model.insertSignalEvent = async () => ({ ok: false, code: "BOOM" });
  const out = await recordSelfVerseSignal({
    verseId: 1, recipeKey: RECIPE, ...viewerA,
    payload: { eventType: "view", targetType: "post", targetId: "1" },
  }, { model });
  expect(out.ok === false && out.httpStatus === 500, "expected 500 envelope");
  expect(model.profiles.size === 0, "profile written after failed insert");
});

// ─── Safe summary shape (privacy) ────────────────────────────────────────────
await asyncCheck("summary never leaks profile/session internals", async () => {
  const model = makeFakeModel();
  const out = await recordSelfVerseSignal({
    verseId: 1, recipeKey: RECIPE, ...viewerA,
    payload: { eventType: "like", targetType: "post", targetId: "2", sessionId: "secret-session" },
    traits: { tags: ["neon"] },
  }, { model });
  const allowed = new Set(["ok", "recorded", "eventType", "targetType", "targetId", "weight", "suppressed", "reason"]);
  expect(Object.keys(out).every((k) => allowed.has(k)), `summary leaked keys: ${Object.keys(out)}`);
  expect(!JSON.stringify(out).includes("secret-session"), "session id leaked");
  const s = buildSelfVerseSignalSummary({ recorded: false, reason: "x" });
  expect(s.ok === true && s.recorded === false && s.reason === "x", "summary builder wrong");
});

// ─── Negative / suppression / safety semantics ──────────────────────────────
await asyncCheck("hide is negative + durable + viewer-scoped, never positive taste", async () => {
  const model = makeFakeModel();
  await recordSelfVerseSignal({
    verseId: 1, recipeKey: RECIPE, ...viewerA,
    payload: { eventType: "hide", targetType: "post", targetId: "5" },
    traits: { tags: ["neon"], mediaType: "image" }, // even with traits present…
  }, { model });
  const prof = model.profiles.get("1|discovery_loop|70");
  expect(Object.keys(prof.interest_tags).length === 0, "…a negative event must not add positive tag affinity");
  expect(prof.negative_signals["post:5"] === 2, "negative signal magnitude missing");
  expect(prof.suppression_summary.targets["post:5"]?.kind === "hide", "suppression not durable");
  const stats = model.stats.get("1|discovery_loop|post|5");
  expect(stats.negative_score === 2 && stats.positive_score === 0, "aggregate negative wrong");
});

await asyncCheck("suppressSelfVerseTargetForViewer + unhide round-trip", async () => {
  const model = makeFakeModel();
  const sup = await suppressSelfVerseTargetForViewer({
    verseId: 1, recipeKey: RECIPE, ...viewerA,
    targetType: "post", targetId: "6", kind: "not_interested",
  }, { model });
  expect(sup.recorded === true && sup.suppressed === true, "suppress summary wrong");
  let list = await getSelfVerseViewerSuppressions({ verseId: 1, recipeKey: RECIPE, viewerSubaccountId: 70 }, { model });
  expect(list.ok && list.suppressions.length === 1 && list.suppressions[0].kind === "not_interested", "suppression list wrong");
  const un = await suppressSelfVerseTargetForViewer({
    verseId: 1, recipeKey: RECIPE, ...viewerA,
    targetType: "post", targetId: "6", kind: "unhide",
  }, { model });
  expect(un.recorded === true && un.suppressed === false, "unhide summary wrong");
  list = await getSelfVerseViewerSuppressions({ verseId: 1, recipeKey: RECIPE, viewerSubaccountId: 70 }, { model });
  expect(list.suppressions.length === 0, "unhide did not clear suppression");
});

await asyncCheck("report is safety-only: no taste, no suppression, safety_state set", async () => {
  const model = makeFakeModel();
  await recordSelfVerseSignal({
    verseId: 1, recipeKey: RECIPE, ...viewerA,
    payload: { eventType: "report", targetType: "post", targetId: "7" },
    traits: { tags: ["neon"] },
  }, { model });
  const prof = model.profiles.get("1|discovery_loop|70");
  expect(Object.keys(prof.interest_tags).length === 0, "report added taste");
  expect(Object.keys(prof.negative_signals).length === 0, "report added negative taste");
  expect(!prof.suppression_summary.targets["post:7"], "report became suppression");
  expect(prof.profile.counters.safetyEvents === 1, "safety counter missing");
  const stats = model.stats.get("1|discovery_loop|post|7");
  expect(stats.safety_state === "reported", "safety_state not set");
  expect(stats.positive_score === 0 && stats.negative_score === 0, "report carried score");
});

await asyncCheck("skip is weak-negative without suppression", async () => {
  const model = makeFakeModel();
  await recordSelfVerseSignal({
    verseId: 1, recipeKey: RECIPE, ...viewerA,
    payload: { eventType: "skip", targetType: "post", targetId: "8" },
  }, { model });
  const prof = model.profiles.get("1|discovery_loop|70");
  expect(prof.negative_signals["post:8"] === 0.4, "skip magnitude wrong");
  expect(!prof.suppression_summary.targets["post:8"], "skip must not suppress");
});

await asyncCheck("tag_filter / prompt_open fold direct affinities", async () => {
  const model = makeFakeModel();
  await recordSelfVerseSignal({
    verseId: 1, recipeKey: RECIPE, ...viewerA,
    payload: { eventType: "tag_filter", targetType: "tag", targetId: "Neon Glow" },
  }, { model });
  await recordSelfVerseSignal({
    verseId: 1, recipeKey: RECIPE, ...viewerA,
    payload: { eventType: "prompt_open", targetType: "prompt", targetId: "night-drive" },
  }, { model });
  const prof = model.profiles.get("1|discovery_loop|70");
  expect(prof.interest_tags["neon-glow"] === 0.15, "tag affinity missing");
  expect(prof.prompt_affinities["night-drive"] === 0.15, "prompt affinity missing");
});

await asyncCheck("viewer's own posts never inflate own creator affinity", async () => {
  const model = makeFakeModel();
  await recordSelfVerseSignal({
    verseId: 1, recipeKey: RECIPE, ...viewerA,
    payload: { eventType: "like", targetType: "post", targetId: "9" },
    traits: { tags: [], creatorId: String(viewerA.viewerSubaccountId) },
  }, { model });
  const prof = model.profiles.get("1|discovery_loop|70");
  expect(Object.keys(prof.creator_affinities).length === 0, "self-affinity recorded");
});

// ─── MANDATORY isolation tests ───────────────────────────────────────────────
await asyncCheck("ISOLATION: verse A signals never touch verse B", async () => {
  const model = makeFakeModel();
  await recordSelfVerseSignal({
    verseId: 1, recipeKey: RECIPE, ...viewerA,
    payload: { eventType: "save", targetType: "post", targetId: "10" },
    traits: { tags: ["neon"] },
  }, { model });
  await recordSelfVerseSignal({
    verseId: 2, recipeKey: RECIPE, ...viewerA,
    payload: { eventType: "view", targetType: "post", targetId: "10" },
    traits: { tags: ["forest"] },
  }, { model });
  const profA = model.profiles.get("1|discovery_loop|70");
  const profB = model.profiles.get("2|discovery_loop|70");
  expect(profA && profB, "expected two distinct profile rows");
  expect(profA.interest_tags.neon === 1.5 && !("forest" in profA.interest_tags), "verse B leaked into verse A");
  expect(profB.interest_tags.forest === 0.1 && !("neon" in profB.interest_tags), "verse A leaked into verse B");
  // Same post id, two verses → two distinct stat rows.
  expect(model.stats.has("1|discovery_loop|post|10") && model.stats.has("2|discovery_loop|post|10"),
    "target stats not verse-scoped");
  expect(model.stats.get("1|discovery_loop|post|10").positive_score === 1.5, "verse A stats wrong");
  expect(model.stats.get("2|discovery_loop|post|10").positive_score === 0.1, "verse B stats wrong");
});

await asyncCheck("ISOLATION: recipe keying separates rows (fold-level)", async () => {
  const a = foldSelfVerseInterestProfile(null, {
    verseId: 1, recipeKey: "discovery_loop", ...viewerA,
    eventType: "save", weight: 1.5, targetType: "post", targetId: "1",
    traits: { tags: ["neon"] }, nowIso: "2026-07-08T00:00:00.000Z",
  });
  const b = foldSelfVerseInterestProfile(null, {
    verseId: 1, recipeKey: "future_recipe", ...viewerA,
    eventType: "save", weight: 1.5, targetType: "post", targetId: "1",
    traits: { tags: ["neon"] }, nowIso: "2026-07-08T00:00:00.000Z",
  });
  expect(a.recipe_key === "discovery_loop" && b.recipe_key === "future_recipe",
    "fold does not preserve recipe scope");
  const sa = foldSelfVerseTargetSignalStats(null, {
    verseId: 1, recipeKey: "discovery_loop", targetType: "post", targetId: "1",
    eventType: "save", weight: 1.5, nowIso: "2026-07-08T00:00:00.000Z",
  });
  expect(sa.recipe_key === "discovery_loop", "stats fold loses recipe scope");
});

await asyncCheck("ISOLATION: viewer A profile/suppression never affects viewer B", async () => {
  const model = makeFakeModel();
  await recordSelfVerseSignal({
    verseId: 1, recipeKey: RECIPE, ...viewerA,
    payload: { eventType: "hide", targetType: "post", targetId: "11" },
  }, { model });
  await recordSelfVerseSignal({
    verseId: 1, recipeKey: RECIPE, ...viewerB,
    payload: { eventType: "save", targetType: "post", targetId: "11" },
    traits: { tags: ["neon"] },
  }, { model });
  const listA = await getSelfVerseViewerSuppressions({ verseId: 1, recipeKey: RECIPE, viewerSubaccountId: 70 }, { model });
  const listB = await getSelfVerseViewerSuppressions({ verseId: 1, recipeKey: RECIPE, viewerSubaccountId: 80 }, { model });
  expect(listA.suppressions.length === 1, "viewer A suppression missing");
  expect(listB.suppressions.length === 0, "viewer A's hide suppressed the target for viewer B");
  const profA = (await getSelfVerseViewerProfile({ verseId: 1, recipeKey: RECIPE, viewerSubaccountId: 70 }, { model })).profile;
  const profB = (await getSelfVerseViewerProfile({ verseId: 1, recipeKey: RECIPE, viewerSubaccountId: 80 }, { model })).profile;
  expect(Object.keys(profA.interest_tags).length === 0 && profB.interest_tags.neon === 1.5,
    "viewer profiles are not isolated / do not diverge");
});

await asyncCheck("ISOLATION: target stats scoped by verse+recipe+type+id", async () => {
  const model = makeFakeModel();
  await recordSelfVerseSignal({
    verseId: 1, recipeKey: RECIPE, ...viewerA,
    payload: { eventType: "like", targetType: "post", targetId: "12" },
  }, { model });
  await recordSelfVerseSignal({
    verseId: 1, recipeKey: RECIPE, ...viewerA,
    payload: { eventType: "resource_open", targetType: "resource", targetId: "abc-123-def-456" },
  }, { model });
  const st = await getSelfVerseTargetSignalStats({ verseId: 1, recipeKey: RECIPE, targetType: "post", targetId: "12" }, { model });
  expect(st.ok && st.stats.positive_score === 1, "post stats wrong");
  expect(model.stats.has("1|discovery_loop|resource|abc-123-def-456"), "resource stats not separately keyed");
});

// ─── Fail-closed target access resolution ────────────────────────────────────
const basePost = { id: 20, verse_id: "1", visibility: "public", verse_subaccount_id: 99, user_id: 3, metadata: {} };
const accessBase = { verseId: 1, viewerSubaccountId: 70, role: "member", isOwner: false, recipeKey: RECIPE, targetType: "post", targetId: "20" };
const okDeps = (post, mod = null) => ({
  fetchPost: async () => ({ ok: true, post }),
  getModerationState: async () => mod,
  canViewResource: async () => true,
});

await asyncCheck("ACCESS: public visible post allowed with traits", async () => {
  const out = await resolveSelfVerseSignalTargetAccess(accessBase, okDeps(basePost));
  expect(out.allowed === true, "public post rejected");
});

await asyncCheck("ACCESS: missing post skipped", async () => {
  const out = await resolveSelfVerseSignalTargetAccess(accessBase, okDeps(null));
  expect(out.allowed === false && out.reason === "target_not_found", "missing post not skipped");
});

await asyncCheck("ACCESS: cross-verse post reads as not found (no leak)", async () => {
  const out = await resolveSelfVerseSignalTargetAccess(accessBase, okDeps({ ...basePost, verse_id: "999" }));
  expect(out.allowed === false && out.reason === "target_not_found", "cross-verse post not skipped");
});

await asyncCheck("ACCESS: removed/quarantined post never records", async () => {
  for (const state of ["removed", "quarantined", "hidden"]) {
    const out = await resolveSelfVerseSignalTargetAccess(accessBase, okDeps(basePost, { visibility_state: state }));
    expect(out.allowed === false && out.reason === "content_moderated", `moderated (${state}) post not skipped`);
  }
  const visible = await resolveSelfVerseSignalTargetAccess(accessBase, okDeps(basePost, { visibility_state: "visible" }));
  expect(visible.allowed === true, "visible moderation state blocked");
});

await asyncCheck("ACCESS: moderation lookup failure fails CLOSED", async () => {
  const out = await resolveSelfVerseSignalTargetAccess(accessBase, {
    fetchPost: async () => ({ ok: true, post: basePost }),
    getModerationState: async () => { throw new Error("db down"); },
  });
  expect(out.allowed === false && out.reason === "moderation_unavailable", "moderation failure not fail-closed");
});

await asyncCheck("ACCESS: private/members post skipped for plain member", async () => {
  for (const vis of ["private", "followers"]) {
    const out = await resolveSelfVerseSignalTargetAccess(accessBase, okDeps({ ...basePost, visibility: vis }));
    expect(out.allowed === false && out.reason === "target_not_accessible", `${vis} post not skipped for member`);
  }
});

await asyncCheck("ACCESS: author + manager may signal their non-public posts", async () => {
  const author = await resolveSelfVerseSignalTargetAccess(
    { ...accessBase, viewerSubaccountId: 99 },
    okDeps({ ...basePost, visibility: "private" })
  );
  expect(author.allowed === true, "author blocked on own private post");
  const owner = await resolveSelfVerseSignalTargetAccess(
    { ...accessBase, isOwner: true },
    okDeps({ ...basePost, visibility: "followers" })
  );
  expect(owner.allowed === true, "owner blocked on followers post");
});

await asyncCheck("ACCESS: resource gate rides canViewResource, fail-closed", async () => {
  const allowed = await resolveSelfVerseSignalTargetAccess(
    { ...accessBase, targetType: "resource", targetId: "res-1" },
    { canViewResource: async () => true }
  );
  expect(allowed.allowed === true, "viewable resource rejected");
  const denied = await resolveSelfVerseSignalTargetAccess(
    { ...accessBase, targetType: "resource", targetId: "res-1" },
    { canViewResource: async () => false }
  );
  expect(denied.allowed === false && denied.reason === "target_not_accessible", "denied resource not skipped");
  const broken = await resolveSelfVerseSignalTargetAccess(
    { ...accessBase, targetType: "resource", targetId: "res-1" },
    { canViewResource: async () => { throw new Error("boom"); } }
  );
  expect(broken.allowed === false, "resource gate failure not fail-closed");
});

// ─── Affinity/suppression caps ───────────────────────────────────────────────
await asyncCheck("affinity maps stay bounded", async () => {
  let row = null;
  for (let i = 0; i < 100; i += 1) {
    row = foldSelfVerseInterestProfile(row, {
      verseId: 1, recipeKey: RECIPE, ...viewerA,
      eventType: "like", weight: 1, targetType: "post", targetId: String(i),
      traits: { tags: [`tag-${i}`] }, nowIso: "2026-07-08T00:00:00.000Z",
    });
  }
  expect(Object.keys(row.interest_tags).length <= 64, "interest tag map unbounded");
});

// ─── Report ─────────────────────────────────────────────────────────────────
if (failed > 0) {
  console.log(`Self-verse signal service contract — ${passed} passed, ${failed} failed`);
  for (const f of failures) console.log(f);
  process.exit(1);
}
console.log(`Self-verse signal service contract — ${passed}/${passed} passed`);

import { TRACKER_CONFIG } from "./aestheticTrackerConfig.js";

const DEFAULT_TIME_ZONE = TRACKER_CONFIG?.v2?.time?.defaultTimeZone || "UTC";

function clamp01(n) {
  const v = Number(n);
  if (!Number.isFinite(v)) return 0;
  if (v < 0) return 0;
  if (v > 1) return 1;
  return v;
}

function toNum(n, fallback = 0) {
  const v = Number(n);
  return Number.isFinite(v) ? v : fallback;
}

function msFromDateInput(input) {
  if (!input) return NaN;
  const ms = input instanceof Date ? input.getTime() : Date.parse(String(input));
  return Number.isFinite(ms) ? ms : NaN;
}

function pctLabel(v) {
  return `${Math.round(clamp01(v) * 100)}%`;
}

export function normalizeTrackerTimeZone(raw, fallback = DEFAULT_TIME_ZONE) {
  const next = String(raw || "").trim();
  if (!next) return fallback;

  try {
    Intl.DateTimeFormat("en-US", { timeZone: next }).format(new Date());
    return next;
  } catch (_) {
    return fallback;
  }
}

export function toDayKeyInTimeZone(input, timeZone = DEFAULT_TIME_ZONE) {
  const tz = normalizeTrackerTimeZone(timeZone, DEFAULT_TIME_ZONE);
  const ms = msFromDateInput(input);
  const d = Number.isFinite(ms) ? new Date(ms) : new Date();

  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: tz,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(d);

  const map = {};
  for (const part of parts) {
    if (part?.type && part?.value) map[part.type] = part.value;
  }

  const year = map.year || "0000";
  const month = map.month || "01";
  const day = map.day || "01";
  return `${year}-${month}-${day}`;
}

export function normalizeTasteVec(vec = {}) {
  const out = {};
  let sum = 0;

  for (const [k, vRaw] of Object.entries(vec || {})) {
    const v = Math.max(0, toNum(vRaw, 0));
    if (v > 0) out[k] = v;
    sum += v;
  }

  if (sum <= 0) return {};
  for (const k of Object.keys(out)) out[k] = out[k] / sum;
  return out;
}

export function rankedTasteEntries(vec = {}, limit = TRACKER_CONFIG.identity.topN) {
  return Object.entries(normalizeTasteVec(vec))
    .map(([id, score]) => ({ id, score: clamp01(score) }))
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, Math.max(1, Number(limit) || 1));
}

export function getAestheticMeta(aesthetics = [], id) {
  const row = (aesthetics || []).find((x) => String(x.id) === String(id));
  return row
    ? {
        id: String(row.id),
        label: String(row.title || row.id || "").trim() || String(id || ""),
        subtitle: String(row.subtitle || "").trim(),
        image: row.image || null,
      }
    : {
        id: String(id || ""),
        label: String(id || "")
          .replace(/[_-]+/g, " ")
          .replace(/\b\w/g, (m) => m.toUpperCase()),
        subtitle: "",
        image: null,
      };
}

function identityRulesForLayer(layer = "core") {
  const common = TRACKER_CONFIG.identity || {};
  const tuned = TRACKER_CONFIG?.v2?.[layer] || {};
  return {
    topN: toNum(common.topN, 4),
    blendMaxItems: toNum(common.blendMaxItems, 3),
    blendMinShare: toNum(common.blendMinShare, 0.18),
    blendMaxGapFromPrimary: toNum(common.blendMaxGapFromPrimary, 0.16),
    confidencePrimaryWeight: toNum(common.confidencePrimaryWeight, 0.72),
    confidenceMarginWeight: toNum(common.confidenceMarginWeight, 0.48),
    minReadyInteractions: toNum(
      tuned.minReadyInteractions,
      layer === "core" ? TRACKER_CONFIG.minReadyInteractions : 4
    ),
    minReadyTasteKeys: toNum(
      tuned.minReadyTasteKeys,
      layer === "core" ? TRACKER_CONFIG.minReadyTasteKeys : 1
    ),
    minReadyConfidence: toNum(
      tuned.minReadyConfidence,
      layer === "core" ? TRACKER_CONFIG.minReadyConfidence : 0.2
    ),
    // 2.2.18 item 2: the confidence a READY layer must keep to stay ready (defaults to the entry gate, so the lately
    // layer, which declares none, behaves exactly as before).
    stayReadyConfidence: toNum(
      tuned.stayReadyConfidence,
      toNum(tuned.minReadyConfidence, layer === "core" ? TRACKER_CONFIG.minReadyConfidence : 0.2)
    ),
    // 2.2.18a (owner: the core takes hours of data to form): distinct active clock hours and days the evidence spans.
    // Only the core declares them; a layer without them (lately) needs none.
    minReadyActiveHours: toNum(tuned.minReadyActiveHours, 0),
    minReadyActiveDays: toNum(tuned.minReadyActiveDays, 0),
  };
}

function blendEntries(entries = [], aesthetics = []) {
  return entries.map((x) => {
    const meta = getAestheticMeta(aesthetics, x.id);
    return {
      id: meta.id,
      label: meta.label,
      share: clamp01(x.score),
      subtitle: meta.subtitle || "",
      image: meta.image || null,
    };
  });
}

/**
 * How strongly does this taste vector point at ONE aesthetic?
 *
 * The original formula was `primary.score * 0.72 + clarity * 0.48` — the top
 * aesthetic's raw share of the vector. That is not comparable across vocabulary
 * sizes, and it broke outright when the canonical set went from 6 to 100.
 *
 * A user spread over 99 aesthetics with 15% on their favourite scored 0.152,
 * while a user who had seen only 2 aesthetics scored 0.676. Measured against the
 * live corpus, ALL 14 real users fell under the 0.34 readiness gate and every one
 * reported "forming / low confidence" permanently — while the formula rewarded
 * the least developed profile on the platform. Raw share falls as 1/N, so it
 * penalises exactly the exploration that makes a profile worth trusting.
 *
 * Replaced with a normalised inverse-Simpson concentration, which is scale-free:
 *
 *     effectiveKeys = 1 / SUM(share^2)        "how many aesthetics is this really?"
 *     concentration = 1 - (effectiveKeys - 1) / (keys - 1)
 *
 * 1.0 means a single aesthetic holds everything; 0.0 means taste is spread evenly
 * across every aesthetic the user has touched. Because it measures concentration
 * RELATIVE to the user's own breadth, it neither inflates as the vocabulary grows
 * nor collapses as a user explores. On the same 14 users it spreads 0.25 to 0.80,
 * placing the 2-key profile lowest and the broad-but-focused one highest.
 *
 * `clarity` (the primary-to-runner-up gap) is folded in as a smaller term: it is
 * the signal for "is the TOP pick decisive", where concentration answers "is
 * there a shape here at all". Both matter, and they fail independently.
 */
function identityConfidence(tasteVec, primary, clarity, rules) {
  const shares = Object.values(normalizeTasteVec(tasteVec)).filter((x) => x > 0);
  const k = shares.length;
  if (!k) return 0;
  if (k === 1) return 1;

  const sumSq = shares.reduce((s, x) => s + x * x, 0);
  if (sumSq <= 0) return 0;
  const effectiveKeys = 1 / sumSq;
  const concentration = clamp01(1 - (effectiveKeys - 1) / (k - 1));

  // Clarity is already a share difference, so it shrinks with vocabulary size the
  // same way the old formula did. Scale it against the primary's own share so it
  // reads as "how far ahead is the leader, in its own terms" instead of an
  // absolute gap that 100 aesthetics makes unreachable.
  const relativeClarity = primary?.score > 0 ? clamp01(clarity / primary.score) : 0;

  return clamp01(
    concentration * toNum(rules.confidencePrimaryWeight, 0.72) +
      relativeClarity * toNum(rules.confidenceMarginWeight, 0.48) * 0.5
  );
}

function deriveIdentityLayer({
  tasteVec = {},
  aesthetics = [],
  interactionCount = 0,
  rules = identityRulesForLayer("core"),
  // 2.2.18 item 2. `wasReady`: the layer was ready on the previous snapshot, so it stays ready down to
  // rules.stayReadyConfidence. `holdPrimaryId`: the committed core the hysteresis keeps while a challenger has not yet
  // confirmed its lead; the identity is then presented around it (label, clarity, blend), while confidence and
  // readiness stay the vector's own (computed from its natural leader), so holding never changes readiness.
  wasReady = false,
  holdPrimaryId = null,
  // 2.2.18a: { activeHours, activeDays } behind this layer's vector (the core's long-term state); absent = not gated.
  evidence = null,
}) {
  const natural = rankedTasteEntries(tasteVec, rules.topN);
  const naturalPrimary = natural[0] || null;
  const nonZeroCount = Object.keys(normalizeTasteVec(tasteVec)).length;
  const naturalClarity = naturalPrimary ? clamp01((naturalPrimary.score || 0) - (natural[1]?.score || 0)) : 0;
  const confidence = naturalPrimary ? identityConfidence(tasteVec, naturalPrimary, naturalClarity, rules) : 0;

  let ranked = natural;
  const heldShare = holdPrimaryId ? toNum(normalizeTasteVec(tasteVec)[holdPrimaryId], 0) : 0;
  if (holdPrimaryId && heldShare > 0 && naturalPrimary?.id !== holdPrimaryId) {
    ranked = [{ id: String(holdPrimaryId), score: clamp01(heldShare) }, ...natural.filter((x) => x.id !== holdPrimaryId)]
      .slice(0, Math.max(1, Number(rules.topN) || 1));
  }
  const primary = ranked[0] || null;
  const secondary = ranked[1] || null;
  const clarity = primary ? clamp01((primary.score || 0) - (secondary?.score || 0)) : 0;

  const blendCandidates = ranked.filter((entry, idx) => {
    if (idx === 0) return true;
    if (idx >= rules.blendMaxItems) return false;
    if (entry.score < rules.blendMinShare) return false;
    return Math.abs((primary?.score || 0) - entry.score) <= rules.blendMaxGapFromPrimary;
  });

  const blend = blendEntries(
    blendCandidates.length ? blendCandidates : ranked.slice(0, 1),
    aesthetics
  );
  const primaryMeta = primary ? getAestheticMeta(aesthetics, primary.id) : null;
  const confidenceGate = wasReady ? toNum(rules.stayReadyConfidence, rules.minReadyConfidence) : rules.minReadyConfidence;
  const needHours = toNum(rules.minReadyActiveHours, 0);
  const needDays = toNum(rules.minReadyActiveDays, 0);
  const enoughTime = !(needHours > 0 || needDays > 0)
    || (toNum(evidence?.activeHours, 0) >= needHours && toNum(evidence?.activeDays, 0) >= needDays);
  const isReady =
    !!primary &&
    interactionCount >= rules.minReadyInteractions &&
    enoughTime &&
    nonZeroCount >= rules.minReadyTasteKeys &&
    confidence >= confidenceGate;

  return {
    status: isReady ? "ready" : "forming",
    primaryAestheticId: primaryMeta?.id || null,
    label: primaryMeta?.label || null,
    subtitle: primaryMeta?.subtitle || "",
    image: primaryMeta?.image || null,
    confidence,
    clarity,
    blend,
    isBlend: blend.length > 1,
    nonZeroCount,
    ranking: natural,
    formingReason: isReady
      ? null
      : interactionCount < rules.minReadyInteractions
      ? "not_enough_interactions"
      : !enoughTime
      ? "not_enough_time"
      : nonZeroCount < rules.minReadyTasteKeys
      ? "not_enough_signal_diversity"
      : "low_confidence",
  };
}

/**
 * Release 2.2.18 (owner item 2, "tracker core logic too sensitive to change"): the core's hysteresis.
 *
 * The core used to be whichever aesthetic led the taste vector at that moment. The taste embedding moves up to 35%
 * per interaction (verseService blendEmb), so between two close aesthetics the leader swapped back and forth, and
 * every swap of a ready core was reported as "changed" (the core_changed inbox item, the "Core shift" widget, the
 * timeline). Now a ready core is COMMITTED and kept:
 *   - while it is still in the taste vector, a challenger must lead it by at least v2.core.driftFlipGuardClarity
 *     (share), at a confidence of at least driftFlipGuardConfidence, on flipConfirmRecomputes consecutive recomputes
 *     spanning at least flipConfirmMinHours; any recompute that misses the guard resets the count;
 *   - a core that has left the taste vector entirely is replaced at once (nothing is left to hold);
 *   - a core that is not ready has nothing committed: the leader is shown as it forms (no inbox item is sent then).
 * The challenger is stored on the snapshot as layers.core.pendingCore { id, count, since }, so the count survives
 * between recomputes, and the committed core as layers.core.committedCore { id, label, since }, which a forming dip
 * carries (committedCoreOf). Pure; returns { holdId, pendingCore, decision }.
 */
export function committedCoreOf(previousCore = null) {
  if (previousCore?.status === "ready" && previousCore?.identity?.primaryAestheticId) {
    return {
      id: String(previousCore.identity.primaryAestheticId),
      label: previousCore.identity.label || null,
      since: previousCore?.committedCore?.id === previousCore.identity.primaryAestheticId ? previousCore.committedCore.since || null : null,
    };
  }
  const carried = previousCore?.committedCore;
  return carried?.id ? { id: String(carried.id), label: carried.label || null, since: carried.since || null } : null;
}

export function resolveCoreHysteresis({
  natural,
  tasteVec = {},
  previousCore = null,
  nowIso = new Date().toISOString(),
} = {}) {
  const guards = TRACKER_CONFIG?.v2?.core || {};
  // The committed core: the previous ready core, or the one carried through a forming dip (layers.core.committedCore),
  // so a core that dips to forming and comes back with another leader still needs the confirmation below.
  const committedId = committedCoreOf(previousCore)?.id || null;
  const leaderId = natural?.primaryAestheticId || null;
  if (!committedId || natural?.status !== "ready" || !leaderId) return { holdId: null, pendingCore: null, decision: "none" };
  if (leaderId === committedId) return { holdId: null, pendingCore: null, decision: "steady" };

  const shares = normalizeTasteVec(tasteVec);
  const committedShare = toNum(shares[committedId], 0);
  if (!(committedShare > 0)) return { holdId: null, pendingCore: null, decision: "commit_unranked" };

  const lead = toNum(shares[leaderId], 0) - committedShare;
  const guarded =
    lead >= toNum(guards.driftFlipGuardClarity, 0.07) &&
    toNum(natural?.confidence, 0) >= toNum(guards.driftFlipGuardConfidence, 0.35);
  if (!guarded) return { holdId: committedId, pendingCore: null, decision: "hold_below_guard" };

  const prior = previousCore?.pendingCore;
  const continuing = prior && prior.id === leaderId && Number.isFinite(Date.parse(prior.since || ""));
  const count = continuing ? Math.max(1, Math.floor(toNum(prior.count, 0))) + 1 : 1;
  const since = continuing ? prior.since : nowIso;
  const heldMs = msFromDateInput(nowIso) - msFromDateInput(since);
  const needCount = Math.max(1, Math.floor(toNum(guards.flipConfirmRecomputes, 3)));
  const needMs = Math.max(0, toNum(guards.flipConfirmMinHours, 24)) * 3_600_000;
  if (count >= needCount && Number.isFinite(heldMs) && heldMs >= needMs) {
    return { holdId: null, pendingCore: null, decision: "commit" };
  }
  return { holdId: committedId, pendingCore: { id: leaderId, count, since }, decision: "hold_pending" };
}

/**
 * Release 2.2.17 (owner item 12): the three readiness requirements with what the layer has, the reason it is still
 * forming (null when ready), and `progress`: the least-met requirement's share (1 when ready, at most 0.99 while
 * forming). Numbers only; the client words them.
 */
export function layerReadiness(identity, interactionCount, rules = identityRulesForLayer("core"), evidence = null) {
  const have = {
    interactions: Math.max(0, Math.floor(toNum(interactionCount, 0))),
    tasteKeys: Math.max(0, Math.floor(toNum(identity?.nonZeroCount, 0))),
    confidence: Number(clamp01(toNum(identity?.confidence, 0)).toFixed(4)),
    activeHours: Math.max(0, Math.floor(toNum(evidence?.activeHours, 0))),
    activeDays: Math.max(0, Math.floor(toNum(evidence?.activeDays, 0))),
  };
  const need = {
    interactions: toNum(rules.minReadyInteractions, 18),
    tasteKeys: toNum(rules.minReadyTasteKeys, 2),
    confidence: toNum(rules.minReadyConfidence, 0.34),
    activeHours: toNum(rules.minReadyActiveHours, 0),
    activeDays: toNum(rules.minReadyActiveDays, 0),
  };
  const ratio = (key) => (need[key] > 0 ? clamp01(have[key] / need[key]) : 1);
  const ready = identity?.status === "ready";
  const progress = ready ? 1 : Math.min(0.99, ratio("interactions"), ratio("tasteKeys"), ratio("confidence"), ratio("activeHours"), ratio("activeDays"));
  return {
    interactions: { have: have.interactions, need: need.interactions },
    tasteKeys: { have: have.tasteKeys, need: need.tasteKeys },
    confidence: { have: have.confidence, need: need.confidence },
    // 2.2.18a: the time the core's evidence spans (only when the layer asks for it).
    ...(need.activeHours > 0 ? { activeHours: { have: have.activeHours, need: need.activeHours } } : {}),
    ...(need.activeDays > 0 ? { activeDays: { have: have.activeDays, need: need.activeDays } } : {}),
    reason: ready ? null : (identity?.formingReason || null),
    progress: Number(progress.toFixed(4)),
  };
}

export function deriveIdentity({
  tasteVec = {},
  aesthetics = [],
  interactionCount = 0,
  evidence = null,
}) {
  return deriveIdentityLayer({
    tasteVec,
    aesthetics,
    interactionCount,
    rules: identityRulesForLayer("core"),
    evidence,
  });
}

function cosineVec(a = {}, b = {}) {
  const keys = new Set([...Object.keys(a || {}), ...Object.keys(b || {})]);
  if (!keys.size) return 0;
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (const k of keys) {
    const av = toNum(a[k], 0);
    const bv = toNum(b[k], 0);
    dot += av * bv;
    na += av * av;
    nb += bv * bv;
  }
  if (na <= 0 || nb <= 0) return 0;
  return dot / (Math.sqrt(na) * Math.sqrt(nb));
}

export function deriveDistinctiveness({
  tasteVec = {},
  population = [],
}) {
  const mine = normalizeTasteVec(tasteVec);
  const sims = (population || [])
    .map((row) => cosineVec(mine, normalizeTasteVec(row?.taste_vec || row?.tasteVec || {})))
    .filter((v) => Number.isFinite(v))
    .sort((a, b) => b - a);

  if (!sims.length) {
    return {
      score: 0.5,
      source: "fallback_no_population",
      nearestMean: null,
    };
  }

  const k = Math.max(1, Math.min(TRACKER_CONFIG.distinctiveness.nearestNeighborK, sims.length));
  const top = sims.slice(0, k);
  const nearestMean = top.reduce((s, v) => s + v, 0) / k;

  return {
    score: clamp01(1 - nearestMean),
    source: "population_knn",
    nearestMean: clamp01(nearestMean),
  };
}

function vectorDeltaL1(a = {}, b = {}) {
  const keys = new Set([...Object.keys(a || {}), ...Object.keys(b || {})]);
  if (!keys.size) return 0;
  let s = 0;
  for (const k of keys) s += Math.abs(toNum(a[k], 0) - toNum(b[k], 0));
  return s * 0.5;
}

export function deriveEvolution({
  tasteVec = {},
  previousTasteVec = {},
  stableDelta = TRACKER_CONFIG.evolution.stableDelta,
  changingDelta = TRACKER_CONFIG.evolution.changingDelta,
}) {
  const cur = normalizeTasteVec(tasteVec);
  const prev = normalizeTasteVec(previousTasteVec);
  const delta = clamp01(vectorDeltaL1(cur, prev));

  const status =
    delta <= stableDelta
      ? "stable"
      : delta >= changingDelta
      ? "changing"
      : "evolving";

  return {
    status,
    delta,
    stability: clamp01(1 - delta),
  };
}

export function isTrackerSnapshotStale(snapshot = null, nowMs = Date.now()) {
  const computedAt = snapshot?.computedAt ? Date.parse(snapshot.computedAt) : NaN;
  if (!Number.isFinite(computedAt)) return true;
  return nowMs - computedAt > TRACKER_CONFIG.freshnessMs;
}

export function isTrackerSnapshotSoftStale(snapshot = null, nowMs = Date.now()) {
  const computedAt = snapshot?.computedAt ? Date.parse(snapshot.computedAt) : NaN;
  if (!Number.isFinite(computedAt)) return true;
  return nowMs - computedAt > TRACKER_CONFIG.staleSoftMs;
}

function buildCoreEvolutionStatus({
  coreIdentity,
  coreEvolution,
  relationship,
  previousCoreIdentity,
  driftConfirmed = true,
}) {
  if (coreIdentity.status !== "ready") return "forming";

  const prevPrimary = previousCoreIdentity?.primaryAestheticId || null;
  const nextPrimary = coreIdentity.primaryAestheticId || null;
  if (prevPrimary && nextPrimary && prevPrimary !== nextPrimary) return "changed";

  if (
    driftConfirmed &&
    relationship?.state !== "aligned" &&
    relationship?.driftStrength >= toNum(TRACKER_CONFIG?.v2?.core?.driftHintMin, 0.14)
  ) {
    return "evolving";
  }

  return coreEvolution.status || "evolving";
}

function summarizeRelationship({
  coreIdentity,
  latelyIdentity,
  coreVec,
  latelyVec,
}) {
  const alignedMin = toNum(TRACKER_CONFIG?.v2?.relationship?.alignedMinSimilarity, 0.62);
  const driftingMin = toNum(TRACKER_CONFIG?.v2?.relationship?.driftingMinSimilarity, 0.4);
  const divergingMax = toNum(TRACKER_CONFIG?.v2?.relationship?.divergingMaxSimilarity, 0.28);

  const alignment = clamp01(cosineVec(coreVec, latelyVec));
  const corePrimary = coreIdentity?.primaryAestheticId || null;
  const latelyPrimary = latelyIdentity?.primaryAestheticId || null;
  const samePrimary = !!corePrimary && !!latelyPrimary && corePrimary === latelyPrimary;

  let state = "forming";
  if (coreIdentity?.status === "forming" && latelyIdentity?.status === "forming") {
    state = "forming";
  } else if (samePrimary && alignment >= alignedMin) {
    state = "aligned";
  } else if (alignment <= divergingMax) {
    state = "diverging";
  } else if (alignment <= driftingMin || !samePrimary) {
    state = "drifting";
  } else {
    state = "leaning";
  }

  const driftTargetId = !samePrimary ? latelyPrimary : null;
  const driftStrength = !samePrimary ? clamp01(1 - alignment) : clamp01(1 - alignment) * 0.4;

  return {
    state,
    alignment,
    driftTargetId,
    driftTargetLabel: !samePrimary ? latelyIdentity?.label || null : null,
    driftStrength,
  };
}

function normalizeCoreTimelinePoint(point, aesthetics = []) {
  if (!point) return null;
  const at = point.at || null;
  const dayKey = point.dayKey || toDayKeyInTimeZone(at || Date.now(), DEFAULT_TIME_ZONE);
  const id = point.primaryAestheticId || null;
  const meta = id ? getAestheticMeta(aesthetics, id) : null;

  return {
    at,
    dayKey,
    primaryAestheticId: id,
    label: point.label || meta?.label || null,
    confidence: clamp01(point.confidence || 0),
    stability: clamp01(point.stability || 0),
    status: point.status || "forming",
    driftTargetId: point.driftTargetId || null,
    driftTargetLabel: point.driftTargetLabel || null,
    driftStrength: clamp01(point.driftStrength || 0),
    note: point.note || null,
  };
}

function normalizeLatelyTimelinePoint(point, aesthetics = []) {
  if (!point) return null;
  const at = point.at || null;
  const dayKey = point.dayKey || toDayKeyInTimeZone(at || Date.now(), DEFAULT_TIME_ZONE);
  const id = point.primaryAestheticId || null;
  const meta = id ? getAestheticMeta(aesthetics, id) : null;

  return {
    at,
    dayKey,
    primaryAestheticId: id,
    label: point.label || meta?.label || null,
    confidence: clamp01(point.confidence || 0),
    status: point.status || "forming",
    interactionCount: Math.max(0, Number(point.interactionCount || 0)),
  };
}

function historyToCoreTimeline(history = [], aesthetics = []) {
  return (Array.isArray(history) ? history : [])
    .map((h) =>
      normalizeCoreTimelinePoint(
        {
          at: h?.at || null,
          dayKey: h?.at ? toDayKeyInTimeZone(h.at, DEFAULT_TIME_ZONE) : null,
          primaryAestheticId: h?.primaryAestheticId || null,
          confidence: h?.confidence || 0,
          stability: h?.stability || 0,
          status: h?.status || "forming",
          note: null,
        },
        aesthetics
      )
    )
    .filter(Boolean);
}

function upsertCoreTimelinePoint(prev = [], point, cadenceHours = 48, maxPoints = 32) {
  const list = (Array.isArray(prev) ? prev : []).slice();
  const nextPoint = point || null;
  if (!nextPoint) return list.slice(-maxPoints);

  if (list.length === 0) return [nextPoint];

  const last = list[list.length - 1];
  const lastMs = msFromDateInput(last?.at);
  const nextMs = msFromDateInput(nextPoint?.at);
  const minGapMs = Math.max(1, Number(cadenceHours) || 48) * 60 * 60 * 1000;
  const signalGapMs = 12 * 60 * 60 * 1000;

  const primaryChanged = (last?.primaryAestheticId || null) !== (nextPoint?.primaryAestheticId || null);
  const statusChanged = (last?.status || null) !== (nextPoint?.status || null);
  const canAppendByAge = Number.isFinite(lastMs) && Number.isFinite(nextMs) && (nextMs - lastMs >= minGapMs);
  const canAppendBySignal =
    (primaryChanged || statusChanged) &&
    (
      !Number.isFinite(lastMs) ||
      !Number.isFinite(nextMs) ||
      (nextMs - lastMs >= signalGapMs)
    );

  if (canAppendByAge || canAppendBySignal) {
    list.push(nextPoint);
  } else {
    list[list.length - 1] = nextPoint;
  }

  return list.slice(-maxPoints);
}

function mergeLatelyTimeline(prev = [], incoming = [], currentPoint = null, maxPoints = 18) {
  const byDay = new Map();

  for (const p of Array.isArray(prev) ? prev : []) {
    if (!p?.dayKey) continue;
    byDay.set(p.dayKey, p);
  }

  for (const p of Array.isArray(incoming) ? incoming : []) {
    if (!p?.dayKey) continue;
    byDay.set(p.dayKey, p);
  }

  if (currentPoint?.dayKey) {
    byDay.set(currentPoint.dayKey, currentPoint);
  }

  const rows = Array.from(byDay.values()).sort((a, b) => {
    const am = msFromDateInput(a?.at || `${a?.dayKey}T00:00:00.000Z`);
    const bm = msFromDateInput(b?.at || `${b?.dayKey}T00:00:00.000Z`);
    return am - bm;
  });

  return rows.slice(-maxPoints);
}

function buildCoreExplanation({ coreIdentity, coreSignals, relationship }) {
  if (coreIdentity?.status !== "ready") {
    return {
      headline: "Your core aesthetic is still forming.",
      bullets: [
        "Keep interacting with posts across the verse so your long-term identity can settle.",
      ],
      formingReason: coreIdentity?.formingReason || "not_enough_signal",
    };
  }

  const bullets = [];
  if (coreIdentity?.blend?.length) {
    const top = coreIdentity.blend
      .slice(0, 2)
      .map((b) => `${b.label} ${pctLabel(b.share)}`)
      .join(" + ");
    bullets.push(`Your core signal is anchored by ${top}.`);
  }

  if (coreSignals?.evolutionStatus === "changed") {
    bullets.push("Your core identity recently shifted after sustained short-term drift.");
  } else if (coreSignals?.evolutionStatus === "evolving") {
    bullets.push("Your core identity is evolving gradually from your recent behavior.");
  } else {
    bullets.push("Your core identity is currently stable.");
  }

  if (relationship?.driftTargetLabel) {
    bullets.push(`Recent activity leans toward ${relationship.driftTargetLabel}.`);
  }

  return {
    headline: `Your core aesthetic is ${coreIdentity.label}.`,
    bullets,
    formingReason: null,
  };
}

function buildLatelyExplanation({ latelyIdentity, relationship }) {
  if (latelyIdentity?.status !== "ready") {
    return {
      headline: "Your lately pulse is still forming.",
      bullets: ["Interact with a few more posts so we can map what you are into lately."],
      formingReason: latelyIdentity?.formingReason || "not_enough_recent_signal",
    };
  }

  const bullets = [];
  if (latelyIdentity?.blend?.length) {
    const top = latelyIdentity.blend
      .slice(0, 2)
      .map((b) => `${b.label} ${pctLabel(b.share)}`)
      .join(" + ");
    bullets.push(`Lately, your strongest pull is ${top}.`);
  }
  if (relationship?.state === "aligned") {
    bullets.push("Your short-term behavior matches your core identity.");
  } else if (relationship?.driftTargetLabel) {
    bullets.push(`You are currently drifting toward ${relationship.driftTargetLabel}.`);
  } else {
    bullets.push("Your short-term taste is shifting.");
  }

  return {
    headline: `What you have been into lately: ${latelyIdentity.label}.`,
    bullets,
    formingReason: null,
  };
}

/**
 * Build the one-line widget summary.
 *
 * ─── The balance this used to get wrong ────────────────────────────────────
 *
 * The cascade ran: core milestone -> forming -> lately. A milestone is an EVENT
 * with an 18-hour TTL (core formed, core flipped, core started evolving), so it
 * is rare and brief. Every other moment fell through to lately.
 *
 * The result: once a member's core identity finished forming and no milestone
 * was live, the widget showed their recent mood and nothing else, permanently —
 * the long-term identity the tracker exists to build became invisible at exactly
 * the point it succeeded.
 *
 * `TRACKER_CONFIG.v2.widget.shortTermFocusRatio` looked like the dial for this
 * and was set to 0.99, but nothing ever read it. It has been deleted rather than
 * repurposed: a config value nothing consults is worse than none, because it
 * invites the belief the balance is already tunable.
 *
 * `focus` is the real control. Milestones still win in every mode — a core that
 * just moved is news under any preference.
 */
function buildWidgetSummary({
  core,
  lately,
  coreSignals,
  relationship,
  previousSnapshot = null,
  nowIso,
  focus = "balanced",
  showLately = true,
}) {
  const prevCore = previousSnapshot?.layers?.core || null;
  const prevLately = previousSnapshot?.layers?.lately || null;
  const nowMs = msFromDateInput(nowIso);
  const ttlMs = toNum(TRACKER_CONFIG?.v2?.widget?.coreMilestoneTtlMs, 1000 * 60 * 60 * 18);

  const coreMilestone =
    (prevCore?.status !== "ready" && core?.status === "ready" && core?.identity?.primaryAestheticId) ||
    (!!prevCore?.identity?.primaryAestheticId &&
      !!core?.identity?.primaryAestheticId &&
      prevCore.identity.primaryAestheticId !== core.identity.primaryAestheticId) ||
    ((prevCore?.signals?.evolutionStatus || null) !== (coreSignals?.evolutionStatus || null) &&
      (coreSignals?.evolutionStatus === "evolving" || coreSignals?.evolutionStatus === "changed"));

  if (coreMilestone && TRACKER_CONFIG?.v2?.widget?.prioritizeCoreMilestones) {
    let headline = `Core update: ${core?.identity?.label || "Aesthetic formed"}`;
    let subline = "Your long-term identity just moved.";
    let eventType = "core_milestone";

    if (prevCore?.status !== "ready" && core?.status === "ready") {
      headline = `Your core aesthetic is now ${core?.identity?.label || "ready"}`;
      subline = "You now have a stable long-term anchor.";
      eventType = "core_formed";
    } else if (
      prevCore?.identity?.primaryAestheticId &&
      core?.identity?.primaryAestheticId &&
      prevCore.identity.primaryAestheticId !== core.identity.primaryAestheticId
    ) {
      headline = `Core shift: ${core?.identity?.label || "Updated"}`;
      subline = "Your long-term identity flipped after sustained drift.";
      eventType = "core_changed";
    } else if (coreSignals?.evolutionStatus === "evolving") {
      headline = `Core is evolving toward ${relationship?.driftTargetLabel || "a new direction"}`;
      subline = "Lately behavior is influencing your long-term aesthetic.";
      eventType = "core_evolving";
    }

    return {
      priority: "core",
      eventType,
      expiresAt: Number.isFinite(nowMs) ? new Date(nowMs + ttlMs).toISOString() : null,
      headline,
      subline,
      badges: [`Core ${pctLabel(core?.identity?.confidence)}`],
      cta: "Open Tracker",
    };
  }

  if (core?.status !== "ready") {
    return {
      priority: "forming",
      eventType: "forming",
      expiresAt: null,
      headline: "Your core aesthetic is still forming",
      subline: "Keep interacting with the feed to unlock your long-term identity.",
      badges: ["Core forming"],
      cta: "Open Tracker",
    };
  }

  // `core` and `balanced` lead with the long-term identity once it is ready.
  // `balanced` still yields the headline to a lately SHIFT for one cycle,
  // because a shift is news; a steady lately is not, and letting it hold the
  // headline forever is the bug this replaces.
  const latelyShifted =
    !!prevLately?.identity?.primaryAestheticId &&
    !!lately?.identity?.primaryAestheticId &&
    prevLately.identity.primaryAestheticId !== lately.identity.primaryAestheticId;
  const latelyUsable = showLately && lately?.status === "ready";

  if (focus !== "lately" && core?.status === "ready" && !(focus === "balanced" && latelyShifted && latelyUsable)) {
    const latelyLine = latelyUsable && lately?.identity?.label
      ? (relationship?.state === "aligned"
          ? `Lately you are still in ${lately.identity.label}.`
          : `Lately you have been leaning ${lately.identity.label}.`)
      : "Built from everything you have saved and viewed here.";

    return {
      priority: "core",
      eventType: "core_steady",
      expiresAt: null,
      headline: `Your core aesthetic is ${core?.identity?.label || "forming"}`,
      subline: latelyLine,
      badges: [
        `Core ${pctLabel(core?.identity?.confidence)}`,
        ...(latelyUsable ? [`Lately ${pctLabel(lately?.identity?.confidence)}`] : []),
      ],
      cta: "Open Tracker",
    };
  }

  if (latelyUsable) {
    const shifted =
      prevLately?.identity?.primaryAestheticId &&
      lately?.identity?.primaryAestheticId &&
      prevLately.identity.primaryAestheticId !== lately.identity.primaryAestheticId;

    if (shifted) {
      return {
        priority: "lately",
        eventType: "lately_shift",
        expiresAt: null,
        headline: `Lately shift: ${lately.identity.label}`,
        subline: `You moved away from ${prevLately?.identity?.label || "your previous mood"}.`,
        badges: [`Lately ${pctLabel(lately.identity.confidence)}`],
        cta: "Open Tracker",
      };
    }

    return {
      priority: "lately",
      eventType: "lately_update",
      expiresAt: null,
      headline: `You have been into ${lately.identity.label} lately`,
      subline:
        relationship?.state === "aligned"
          ? "Your short-term vibe matches your core."
          : relationship?.driftTargetLabel
          ? `You are leaning toward ${relationship.driftTargetLabel}.`
          : "Your recent taste is shifting.",
      badges: [
        `Lately ${pctLabel(lately.identity.confidence)}`,
        coreSignals?.evolutionStatus === "stable" ? "Core stable" : "Core evolving",
      ],
      cta: "Open Tracker",
    };
  }

  return {
    priority: "lately",
    eventType: "lately_forming",
    expiresAt: null,
    headline: "Tracking your lately pulse",
    subline: "We need a few more recent interactions to map your current vibe.",
    badges: ["Lately forming"],
    cta: "Open Tracker",
  };
}

export function deriveChatRouting({
  verseType,
  snapshot,
  previousRouting = null,
}) {
  const fallbackKey = `${verseType}-${TRACKER_CONFIG.chatRouting.fallbackSuffix}`;
  const coreLayer = snapshot?.layers?.core || null;
  const coreIdentity = coreLayer?.identity || snapshot?.identity || {};
  const coreStatus = coreLayer?.status || snapshot?.status || "forming";
  const coreConfidence = toNum(coreIdentity?.confidence, 0);
  const coreClarity = toNum(coreIdentity?.clarity, 0);
  const coreInteractionCount = toNum(
    coreLayer?.stats?.interactionCount ?? snapshot?.stats?.interactionCount,
    0
  );
  const corePrimary = coreIdentity?.primaryAestheticId || null;

  const canAssignCore =
    coreStatus === "ready" &&
    !!corePrimary &&
    coreConfidence >= TRACKER_CONFIG.chatRouting.minConfidence &&
    coreInteractionCount >= TRACKER_CONFIG.chatRouting.minInteractions;

  let chosen = null;
  let source = "fallback";
  let reason = "forming_or_low_confidence";
  let confidence = 0;
  let clarity = 0;
  let interactionCount = 0;

  if (canAssignCore) {
    chosen = corePrimary;
    source = "assigned_core";
    reason = "assigned_primary_core";
    confidence = coreConfidence;
    clarity = coreClarity;
    interactionCount = coreInteractionCount;
  } else if (TRACKER_CONFIG.chatRouting.allowLatelyFallback) {
    const latelyLayer = snapshot?.layers?.lately || null;
    const latelyIdentity = latelyLayer?.identity || null;
    const latelyStatus = latelyLayer?.status || "forming";
    const latelyPrimary = latelyIdentity?.primaryAestheticId || null;
    const latelyConfidence = toNum(latelyIdentity?.confidence, 0);
    const latelyClarity = toNum(latelyIdentity?.clarity, 0);
    const latelyInteractions = toNum(
      latelyLayer?.stats?.interactionCount ?? snapshot?.stats?.latelyInteractionCount,
      0
    );

    const canAssignLately =
      latelyStatus === "ready" &&
      !!latelyPrimary &&
      latelyConfidence >= toNum(TRACKER_CONFIG.chatRouting.latelyMinConfidence, 0.44) &&
      latelyInteractions >= toNum(TRACKER_CONFIG.chatRouting.latelyMinInteractions, 8);

    if (canAssignLately) {
      chosen = latelyPrimary;
      source = "assigned_lately";
      reason = "core_forming_lately_assigned";
      confidence = latelyConfidence;
      clarity = latelyClarity;
      interactionCount = latelyInteractions;
    }
  }

  if (!chosen) {
    return {
      channelKey: fallbackKey,
      source: "fallback",
      reason,
      primaryAestheticId: corePrimary || null,
      layer: "fallback",
      confidence: coreConfidence,
      clarity: coreClarity,
      interactionCount: coreInteractionCount,
    };
  }

  const prevPrimary = previousRouting?.primaryAestheticId || null;
  const prevAssigned = String(previousRouting?.source || "").startsWith("assigned");

  if (
    prevAssigned &&
    prevPrimary &&
    prevPrimary !== chosen &&
    (confidence < TRACKER_CONFIG.chatRouting.stickyConfidenceFloor ||
      clarity < TRACKER_CONFIG.chatRouting.minClarityToSwitch)
  ) {
    chosen = prevPrimary;
    reason = "sticky_previous_primary";
  }

  return {
    channelKey: `${verseType}-${chosen}-${TRACKER_CONFIG.chatRouting.assignedSuffix}`,
    source,
    reason,
    primaryAestheticId: chosen,
    layer: source === "assigned_core" ? "core" : source === "assigned_lately" ? "lately" : "fallback",
    confidence: clamp01(confidence),
    clarity: clamp01(clarity),
    interactionCount: Math.max(0, Number(interactionCount || 0)),
  };
}

export function buildTrackerSnapshot({
  verseType,
  tasteVec = {},
  latelyTasteVec = {},
  interactionCount = 0,
  coreInteractionCount = null,
  latelyInteractionCount = 0,
  aesthetics = [],
  previousSnapshot = null,
  previousHistory = [],
  population = [],
  nowIso = new Date().toISOString(),
  timezone = null,
  latelyTimeline = [],
  latelyEventStats = null,
  // Member preference, from tracker.focus / tracker.showLatelyLayer. Defaulted
  // here rather than required so an older caller keeps the balanced behaviour
  // instead of silently falling back to lately-only.
  trackerFocus = "balanced",
  showLatelyLayer = true,
  // 2.2.18a: the core's long-term state (trackerCoreLongTerm.js), stored on layers.core.longTerm, and the evidence it
  // carries ({ activeHours, activeDays }), which the core's readiness reads.
  coreLongTerm = null,
  coreEvidence = null,
}) {
  const resolvedTz = normalizeTrackerTimeZone(
    timezone || previousSnapshot?.timelines?.timezone || previousSnapshot?.timezone || DEFAULT_TIME_ZONE,
    DEFAULT_TIME_ZONE
  );

  const coreVec = normalizeTasteVec(tasteVec);
  const shortVec = normalizeTasteVec(latelyTasteVec);

  const coreInteractions = Math.max(
    0,
    Number(coreInteractionCount ?? interactionCount ?? 0) || 0
  );
  const shortInteractions = Math.max(0, Number(latelyInteractionCount || 0));

  // 2.2.18 item 2: the core is derived with hysteresis against the previous snapshot's committed core
  // (resolveCoreHysteresis); a ready core also stays ready down to v2.core.stayReadyConfidence.
  const coreRules = identityRulesForLayer("core");
  const prevCoreForHysteresis = previousSnapshot?.layers?.core
    || (previousSnapshot?.identity ? { status: previousSnapshot?.status, identity: previousSnapshot.identity } : null);
  const coreWasReady = prevCoreForHysteresis?.status === "ready";
  const naturalCoreIdentity = deriveIdentityLayer({
    tasteVec: coreVec,
    aesthetics,
    interactionCount: coreInteractions,
    rules: coreRules,
    wasReady: coreWasReady,
    evidence: coreEvidence,
  });
  const coreHysteresis = resolveCoreHysteresis({
    natural: naturalCoreIdentity,
    tasteVec: coreVec,
    previousCore: prevCoreForHysteresis,
    nowIso,
  });
  const prevCommittedCore = committedCoreOf(prevCoreForHysteresis);
  const coreIdentity = coreHysteresis.holdId
    ? deriveIdentityLayer({
        tasteVec: coreVec,
        aesthetics,
        interactionCount: coreInteractions,
        rules: coreRules,
        wasReady: coreWasReady,
        holdPrimaryId: coreHysteresis.holdId,
        evidence: coreEvidence,
      })
    : naturalCoreIdentity;

  const shortIdentity = deriveIdentityLayer({
    tasteVec: shortVec,
    aesthetics,
    interactionCount: shortInteractions,
    rules: identityRulesForLayer("lately"),
  });

  const prevCoreVec = normalizeTasteVec(
    previousSnapshot?.layers?.core?.tasteVec || previousSnapshot?.tasteVec || {}
  );
  const prevShortVec = normalizeTasteVec(
    previousSnapshot?.layers?.lately?.tasteVec || previousSnapshot?.latelyTasteVec || {}
  );
  const prevCoreIdentity = previousSnapshot?.layers?.core?.identity || previousSnapshot?.identity || null;

  const coreEvolution = deriveEvolution({
    tasteVec: coreVec,
    previousTasteVec: prevCoreVec,
    stableDelta: toNum(TRACKER_CONFIG?.v2?.core?.stableDelta, TRACKER_CONFIG.evolution.stableDelta),
    changingDelta: toNum(TRACKER_CONFIG?.v2?.core?.changingDelta, TRACKER_CONFIG.evolution.changingDelta),
  });

  const shortEvolution = deriveEvolution({
    tasteVec: shortVec,
    previousTasteVec: prevShortVec,
    stableDelta: toNum(TRACKER_CONFIG?.v2?.lately?.stableDelta, 0.14),
    changingDelta: toNum(TRACKER_CONFIG?.v2?.lately?.changingDelta, 0.34),
  });

  const distinctiveness = deriveDistinctiveness({ tasteVec: coreVec, population });
  const relationship = summarizeRelationship({
    coreIdentity,
    latelyIdentity: shortIdentity,
    coreVec,
    latelyVec: shortVec,
  });

  // 2.2.18a: a drift target counts as drift once it has held for v2.core.driftConfirmHours (layers.core.drift).
  const prevDrift = previousSnapshot?.layers?.core?.drift || null;
  const driftId = relationship?.driftTargetId || null;
  const drift = driftId
    ? { id: driftId, since: prevDrift?.id === driftId && prevDrift?.since ? prevDrift.since : nowIso }
    : null;
  const driftHeldMs = drift ? msFromDateInput(nowIso) - msFromDateInput(drift.since) : 0;
  const driftConfirmed = !drift || driftHeldMs >= toNum(TRACKER_CONFIG?.v2?.core?.driftConfirmHours, 24) * 3_600_000;
  const coreEvolutionStatus = buildCoreEvolutionStatus({
    coreIdentity,
    coreEvolution,
    relationship,
    previousCoreIdentity: prevCoreIdentity,
    driftConfirmed,
  });

  const coreSignals = {
    distinctiveness: distinctiveness.score,
    distinctivenessSource: distinctiveness.source,
    nearestSimilarity: distinctiveness.nearestMean,
    stability: coreEvolution.stability,
    delta: coreEvolution.delta,
    evolutionStatus: coreEvolutionStatus,
    driftTargetId: relationship.driftTargetId,
    driftTargetLabel: relationship.driftTargetLabel,
    driftStrength: relationship.driftStrength,
    alignmentWithLately: relationship.alignment,
  };

  const shortSignals = {
    stability: shortEvolution.stability,
    delta: shortEvolution.delta,
    evolutionStatus: shortIdentity.status === "ready" ? shortEvolution.status : "forming",
    alignmentWithCore: relationship.alignment,
  };

  const coreExplanation = buildCoreExplanation({
    coreIdentity,
    coreSignals,
    relationship,
  });
  const shortExplanation = buildLatelyExplanation({
    latelyIdentity: shortIdentity,
    relationship,
  });

  const coreTimelinePrev =
    Array.isArray(previousSnapshot?.timelines?.core) && previousSnapshot.timelines.core.length
      ? previousSnapshot.timelines.core
      : historyToCoreTimeline(previousHistory, aesthetics);
  const previousCoreStatus = previousSnapshot?.layers?.core?.status || previousSnapshot?.status || "forming";
  // 2.2.18 item 2: a core that comes back from a forming dip as the core it already was has not newly formed.
  const coreFormedNow = previousCoreStatus !== "ready" && coreIdentity?.status === "ready"
    && !(prevCommittedCore?.id && prevCommittedCore.id === coreIdentity.primaryAestheticId);

  const corePoint = normalizeCoreTimelinePoint(
    {
      at: nowIso,
      dayKey: toDayKeyInTimeZone(nowIso, resolvedTz),
      primaryAestheticId: coreIdentity.primaryAestheticId,
      label: coreIdentity.label,
      confidence: coreIdentity.confidence,
      stability: coreSignals.stability,
      status: coreFormedNow ? "formed" : coreSignals.evolutionStatus,
      driftTargetId: relationship.driftTargetId,
      driftTargetLabel: relationship.driftTargetLabel,
      driftStrength: relationship.driftStrength,
      note:
        coreFormedNow
          ? `Core formed as ${coreIdentity.label || "your long-term identity"}.`
          : coreSignals.evolutionStatus === "changed"
          ? `Core shifted to ${coreIdentity.label || "a new aesthetic"}.`
          : relationship.driftTargetLabel
          ? `Leaning toward ${relationship.driftTargetLabel}.`
          : coreSignals.evolutionStatus === "stable"
          ? "Core remains stable."
          : "Core is evolving.",
    },
    aesthetics
  );

  const coreTimeline = upsertCoreTimelinePoint(
    coreTimelinePrev.map((x) => normalizeCoreTimelinePoint(x, aesthetics)).filter(Boolean),
    corePoint,
    toNum(TRACKER_CONFIG?.v2?.time?.coreCadenceHours, 48),
    toNum(TRACKER_CONFIG?.v2?.time?.coreTimelineMaxPoints, 32)
  );

  const normalizedIncomingLately = (Array.isArray(latelyTimeline) ? latelyTimeline : [])
    .map((x) => normalizeLatelyTimelinePoint(x, aesthetics))
    .filter(Boolean);
  const latelyPrev = (Array.isArray(previousSnapshot?.timelines?.lately) ? previousSnapshot.timelines.lately : [])
    .map((x) => normalizeLatelyTimelinePoint(x, aesthetics))
    .filter(Boolean);
  const currentLatelyPoint = normalizeLatelyTimelinePoint(
    {
      at: nowIso,
      dayKey: toDayKeyInTimeZone(nowIso, resolvedTz),
      primaryAestheticId: shortIdentity.primaryAestheticId,
      label: shortIdentity.label,
      confidence: shortIdentity.confidence,
      status: shortSignals.evolutionStatus,
      interactionCount: shortInteractions,
    },
    aesthetics
  );

  const mergedLatelyTimeline = mergeLatelyTimeline(
    latelyPrev,
    normalizedIncomingLately,
    currentLatelyPoint,
    toNum(TRACKER_CONFIG?.v2?.time?.latelyTimelineMaxPoints, 18)
  );

  const legacyHistory = coreTimeline
    .map((h) => ({
      at: h.at,
      status: coreIdentity.status,
      primaryAestheticId: h.primaryAestheticId,
      confidence: h.confidence,
      stability: h.stability,
      blend: (coreIdentity.blend || [])
        .slice(0, 3)
        .map((b) => ({ id: b.id, share: b.share })),
    }))
    .slice(-Math.max(1, Number(TRACKER_CONFIG.historyMaxPoints) || 24));

  const coreLayer = {
    status: coreIdentity.status,
    identity: {
      primaryAestheticId: coreIdentity.primaryAestheticId,
      label: coreIdentity.label,
      subtitle: coreIdentity.subtitle,
      image: coreIdentity.image,
      confidence: coreIdentity.confidence,
      clarity: coreIdentity.clarity,
      blend: coreIdentity.blend,
      isBlend: coreIdentity.isBlend,
    },
    signals: coreSignals,
    explanation: coreExplanation,
    stats: {
      interactionCount: coreInteractions,
      nonZeroTasteKeys: coreIdentity.nonZeroCount,
    },
    // Release 2.2.17 (owner item 12): what "ready" still needs, which the client shows while the core forms.
    readiness: layerReadiness(coreIdentity, coreInteractions, coreRules, coreEvidence),
    // Release 2.2.18 (owner item 2): the challenger the hysteresis is counting (or null), and the committed core,
    // which a forming dip carries so the hysteresis and the inbox still know it.
    pendingCore: coreHysteresis.pendingCore,
    committedCore: coreIdentity.status === "ready" && coreIdentity.primaryAestheticId
      ? {
          id: coreIdentity.primaryAestheticId,
          label: coreIdentity.label || null,
          since: prevCommittedCore?.id === coreIdentity.primaryAestheticId ? (prevCommittedCore.since || nowIso) : nowIso,
        }
      : prevCommittedCore,
    tasteVec: coreVec,
    // 2.2.18a: the long-term state the next recompute advances (its sum is never served: publicTrackerSnapshot), and
    // the drift target with when it began.
    ...(coreLongTerm ? { longTerm: coreLongTerm } : {}),
    drift,
  };

  const latelyLayer = {
    status: shortIdentity.status,
    identity: {
      primaryAestheticId: shortIdentity.primaryAestheticId,
      label: shortIdentity.label,
      subtitle: shortIdentity.subtitle,
      image: shortIdentity.image,
      confidence: shortIdentity.confidence,
      clarity: shortIdentity.clarity,
      blend: shortIdentity.blend,
      isBlend: shortIdentity.isBlend,
    },
    signals: shortSignals,
    explanation: shortExplanation,
    stats: {
      interactionCount: shortInteractions,
      nonZeroTasteKeys: shortIdentity.nonZeroCount,
      windowDays: toNum(TRACKER_CONFIG?.v2?.time?.shortWindowDays, 10),
      eventStats: latelyEventStats || null,
    },
    tasteVec: shortVec,
  };

  const topLevelSnapshot = {
    version: TRACKER_CONFIG.version,
    status: coreIdentity.status,
    computedAt: nowIso,
    identity: coreLayer.identity,
    signals: coreSignals,
    explanation: coreExplanation,
    stats: {
      interactionCount: coreInteractions,
      nonZeroTasteKeys: coreIdentity.nonZeroCount,
      latelyInteractionCount: shortInteractions,
    },
    tasteVec: coreVec,
    latelyTasteVec: shortVec,
    layers: {
      core: coreLayer,
      lately: latelyLayer,
      relationship,
    },
    histories: {
      core: coreTimeline,
      lately: mergedLatelyTimeline,
    },
    timelines: {
      timezone: resolvedTz,
      core: coreTimeline,
      lately: mergedLatelyTimeline,
      generatedAt: nowIso,
    },
    history: legacyHistory,
  };

  const chatRouting = deriveChatRouting({
    verseType,
    snapshot: topLevelSnapshot,
    previousRouting: previousSnapshot?.chatRouting || null,
  });

  const widget = buildWidgetSummary({
    core: coreLayer,
    lately: latelyLayer,
    coreSignals,
    relationship,
    previousSnapshot,
    nowIso,
    focus: trackerFocus,
    showLately: showLatelyLayer,
  });

  return {
    ...topLevelSnapshot,
    chatRouting,
    widget,
  };
}

const CURATED_PALETTES = {
  grunge: { bg: "#151312", border: "#4d3f34", accent: "#d3b08f" },
  y2k: { bg: "#10182d", border: "#3a5c9f", accent: "#94d8ff" },
  softgirl: { bg: "#241a27", border: "#8a6a8f", accent: "#f2b6d6" },
  scene: { bg: "#1a1524", border: "#7c4fe0", accent: "#ff73d1" },
  pink: { bg: "#2a1520", border: "#d3578e", accent: "#ffc0d9" },
  goth: { bg: "#111015", border: "#4a4258", accent: "#b7a8da" },
  neutral: { bg: "#12151a", border: "#3d4757", accent: "#9cb5d8" },
};

function hashToHue(str) {
  let h = 0;
  for (let i = 0; i < str.length; i++) h = ((h << 5) - h + str.charCodeAt(i)) | 0;
  return ((h % 360) + 360) % 360;
}

function hslToHex(h, s, l) {
  s /= 100;
  l /= 100;
  const a = s * Math.min(l, 1 - l);
  const f = (n) => {
    const k = (n + h / 30) % 12;
    const c = l - a * Math.max(Math.min(k - 3, 9 - k, 1), -1);
    return Math.round(255 * c).toString(16).padStart(2, "0");
  };
  return `#${f(0)}${f(8)}${f(4)}`;
}

function generatePalette(id) {
  const hue = hashToHue(id);
  return {
    bg: hslToHex(hue, 15, 8),
    border: hslToHex(hue, 35, 28),
    accent: hslToHex(hue, 65, 72),
  };
}

export function toTrackerTheme(snapshot = null, aesthetics = []) {
  const id = snapshot?.identity?.primaryAestheticId || "neutral";

  if (CURATED_PALETTES[id]) return CURATED_PALETTES[id];

  const meta = (aesthetics || []).find((a) => String(a.id) === String(id))?.meta;
  if (meta?.theme?.bg && meta?.theme?.border && meta?.theme?.accent) {
    return { bg: meta.theme.bg, border: meta.theme.border, accent: meta.theme.accent };
  }

  return generatePalette(id);
}

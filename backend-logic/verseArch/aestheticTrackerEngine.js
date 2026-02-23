import { TRACKER_CONFIG } from "./aestheticTrackerConfig.js";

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

function toBlend(entries = [], aesthetics = []) {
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

export function deriveIdentity({
  tasteVec = {},
  aesthetics = [],
  interactionCount = 0,
}) {
  const ranked = rankedTasteEntries(tasteVec, TRACKER_CONFIG.identity.topN);
  const primary = ranked[0] || null;
  const secondary = ranked[1] || null;
  const nonZeroCount = Object.keys(normalizeTasteVec(tasteVec)).length;
  const clarity = primary ? clamp01((primary.score || 0) - (secondary?.score || 0)) : 0;

  const confidence = primary
    ? clamp01(
        (toNum(primary.score) * TRACKER_CONFIG.identity.confidencePrimaryWeight) +
          (clarity * TRACKER_CONFIG.identity.confidenceMarginWeight)
      )
    : 0;

  const blendCandidates = ranked.filter((entry, idx) => {
    if (idx === 0) return true;
    if (idx >= TRACKER_CONFIG.identity.blendMaxItems) return false;
    if (entry.score < TRACKER_CONFIG.identity.blendMinShare) return false;
    return Math.abs((primary?.score || 0) - entry.score) <= TRACKER_CONFIG.identity.blendMaxGapFromPrimary;
  });

  const blend = toBlend(blendCandidates.length ? blendCandidates : ranked.slice(0, 1), aesthetics);
  const primaryMeta = primary ? getAestheticMeta(aesthetics, primary.id) : null;
  const isReady =
    !!primary &&
    interactionCount >= TRACKER_CONFIG.minReadyInteractions &&
    nonZeroCount >= TRACKER_CONFIG.minReadyTasteKeys &&
    confidence >= TRACKER_CONFIG.minReadyConfidence;

  const status = isReady ? "ready" : "forming";

  return {
    status,
    primaryAestheticId: primaryMeta?.id || null,
    label: primaryMeta?.label || null,
    subtitle: primaryMeta?.subtitle || "",
    image: primaryMeta?.image || null,
    confidence,
    clarity,
    blend,
    isBlend: blend.length > 1,
    nonZeroCount,
    ranking: ranked,
    formingReason: isReady
      ? null
      : interactionCount < TRACKER_CONFIG.minReadyInteractions
      ? "not_enough_interactions"
      : nonZeroCount < TRACKER_CONFIG.minReadyTasteKeys
      ? "not_enough_signal_diversity"
      : "low_confidence",
  };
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
}) {
  const cur = normalizeTasteVec(tasteVec);
  const prev = normalizeTasteVec(previousTasteVec);
  const delta = clamp01(vectorDeltaL1(cur, prev));

  const status =
    delta <= TRACKER_CONFIG.evolution.stableDelta
      ? "stable"
      : delta >= TRACKER_CONFIG.evolution.changingDelta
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

function addHistoryPoint(history = [], point) {
  const list = Array.isArray(history) ? history.slice() : [];
  list.push(point);
  if (list.length > TRACKER_CONFIG.historyMaxPoints) {
    return list.slice(list.length - TRACKER_CONFIG.historyMaxPoints);
  }
  return list;
}

export function deriveChatRouting({
  verseType,
  snapshot,
  previousRouting = null,
}) {
  const fallbackKey = `${verseType}-${TRACKER_CONFIG.chatRouting.fallbackSuffix}`;
  const identity = snapshot?.identity || {};
  const confidence = toNum(identity?.confidence, 0);
  const clarity = toNum(identity?.clarity, 0);
  const interactionCount = toNum(snapshot?.stats?.interactionCount, 0);
  const primary = identity?.primaryAestheticId || null;

  const canAssign =
    snapshot?.status === "ready" &&
    !!primary &&
    confidence >= TRACKER_CONFIG.chatRouting.minConfidence &&
    interactionCount >= TRACKER_CONFIG.chatRouting.minInteractions;

  if (!canAssign) {
    return {
      channelKey: fallbackKey,
      source: "fallback",
      reason: "forming_or_low_confidence",
      primaryAestheticId: primary || null,
    };
  }

  let chosen = primary;
  const prevPrimary = previousRouting?.primaryAestheticId || null;
  const prevAssigned = previousRouting?.source === "assigned";

  if (
    prevAssigned &&
    prevPrimary &&
    prevPrimary !== primary &&
    (confidence < TRACKER_CONFIG.chatRouting.stickyConfidenceFloor || clarity < TRACKER_CONFIG.chatRouting.minClarityToSwitch)
  ) {
    chosen = prevPrimary;
  }

  return {
    channelKey: `${verseType}-${chosen}-${TRACKER_CONFIG.chatRouting.assignedSuffix}`,
    source: "assigned",
    reason: chosen === primary ? "assigned_primary" : "sticky_previous_primary",
    primaryAestheticId: chosen,
  };
}

export function buildTrackerSnapshot({
  verseType,
  tasteVec = {},
  interactionCount = 0,
  aesthetics = [],
  previousSnapshot = null,
  previousHistory = [],
  population = [],
  nowIso = new Date().toISOString(),
}) {
  const identity = deriveIdentity({ tasteVec, aesthetics, interactionCount });
  const previousTasteVec = previousSnapshot?.tasteVec || {};
  const evolution = deriveEvolution({ tasteVec, previousTasteVec });
  const distinctiveness = deriveDistinctiveness({ tasteVec, population });

  const explanationBullets = [];
  if (identity?.blend?.length) {
    const top = identity.blend
      .slice(0, 2)
      .map((b) => `${b.label} ${(b.share * 100).toFixed(0)}%`)
      .join(" + ");
    explanationBullets.push(`Your strongest signals are ${top}.`);
  }
  if (identity.status === "forming") {
    explanationBullets.push("Your profile is still forming. Keep interacting with posts to sharpen your identity.");
  } else if (evolution.status === "stable") {
    explanationBullets.push("Your taste has been stable recently.");
  } else {
    explanationBullets.push("Your taste is evolving from recent interactions.");
  }

  const historyPoint = {
    at: nowIso,
    status: identity.status,
    primaryAestheticId: identity.primaryAestheticId,
    confidence: identity.confidence,
    stability: evolution.stability,
    blend: identity.blend.slice(0, 3).map((b) => ({ id: b.id, share: b.share })),
  };

  const history = addHistoryPoint(previousHistory, historyPoint);
  const chatRouting = deriveChatRouting({
    verseType,
    snapshot: {
      status: identity.status,
      identity,
      stats: { interactionCount },
    },
    previousRouting: previousSnapshot?.chatRouting || null,
  });

  return {
    version: TRACKER_CONFIG.version,
    status: identity.status,
    computedAt: nowIso,
    identity: {
      primaryAestheticId: identity.primaryAestheticId,
      label: identity.label,
      subtitle: identity.subtitle,
      image: identity.image,
      confidence: identity.confidence,
      clarity: identity.clarity,
      blend: identity.blend,
      isBlend: identity.isBlend,
    },
    signals: {
      distinctiveness: distinctiveness.score,
      distinctivenessSource: distinctiveness.source,
      nearestSimilarity: distinctiveness.nearestMean,
      stability: evolution.stability,
      delta: evolution.delta,
      evolutionStatus: evolution.status,
    },
    explanation: {
      headline:
        identity.status === "ready"
          ? identity.isBlend
            ? `Your current blend is ${identity.blend.map((x) => x.label).join(" + ")}.`
            : `Your current aesthetic is ${identity.label}.`
          : "Your aesthetic identity is still forming.",
      bullets: explanationBullets,
      formingReason: identity.formingReason,
    },
    stats: {
      interactionCount: Math.max(0, Number(interactionCount) || 0),
      nonZeroTasteKeys: identity.nonZeroCount,
    },
    tasteVec: normalizeTasteVec(tasteVec),
    chatRouting,
    history,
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

  // 1. Curated palette for original aesthetics
  if (CURATED_PALETTES[id]) return CURATED_PALETTES[id];

  // 2. Custom palette from aesthetic metadata (if stored by builder/admin)
  const meta = (aesthetics || []).find((a) => String(a.id) === String(id))?.meta;
  if (meta?.theme?.bg && meta?.theme?.border && meta?.theme?.accent) {
    return { bg: meta.theme.bg, border: meta.theme.border, accent: meta.theme.accent };
  }

  // 3. Deterministic palette derived from the aesthetic ID
  return generatePalette(id);
}


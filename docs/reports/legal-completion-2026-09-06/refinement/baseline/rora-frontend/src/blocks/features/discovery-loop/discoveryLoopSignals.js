// DISCOVERY LOOP — Phase 4A frontend signal emitter (self-verse signals).
//
// Thin, conservative client for the generic self-verse signal endpoint:
//
//   POST /verses/:verseId/self-verse/signals
//   GET  /verses/:verseId/self-verse/signals/suppressions
//
// Design rules (docs/parking3.md Phase 4A brief):
//   * Signals are INSTRUMENTATION, never product behavior: every emit is
//     fire-and-forget (failures are swallowed), and nothing in the UI reads a
//     score/profile back — the loop stays visually and verbally transparent.
//   * The client never sends a weight/score/profile/rank field. The payload is
//     eventType + target + optional clamped dwell + tiny allowlisted context;
//     weights are server-owned and the server re-clamps everything anyway.
//   * No spam: every (eventType, target) pair is throttled client-side, and
//     dwell is bounded [DWELL_MIN_MS, DWELL_MAX_MS] — sub-threshold dwells are
//     dropped entirely. No render-loop emit, no impression firehose (Phase 4A
//     deliberately does not emit impressions).
//   * Viewer-scoped suppression (hide / not-interested) is durable through the
//     same endpoint; fetchViewerSuppressions returns the viewer's OWN hidden
//     target keys so the mosaic can keep them hidden across reloads.
//
// Pure module (no React / no DOM; axios is injected) so it can be unit-tested
// under plain node (backend-logic/tests/discoveryLoopSignalFrontendContract.mjs).

export const DWELL_MIN_MS = 3000;
export const DWELL_MAX_MS = 300000;

export function signalEndpoint(verseId) {
  return `/verses/${verseId}/self-verse/signals`;
}
export function suppressionsEndpoint(verseId) {
  return `/verses/${verseId}/self-verse/signals/suppressions`;
}

export function suppressionKey(targetType, targetId) {
  return `${targetType}:${targetId}`;
}

// Per-event minimum ms between emits for the SAME (event, target) pair.
// Conservative by design — a re-open of the same detail within the window is
// one signal, not many.
export const SIGNAL_THROTTLE_MS = Object.freeze({
  open_detail: 30000,
  tag_filter: 15000,
  prompt_open: 15000,
  lane_open: 30000,
  share: 5000,
  resource_open: 15000,
  hide: 2000,
  not_interested: 2000,
  unhide: 2000,
  dwell: 0, // naturally bounded by the detail-open lifecycle
});

/** Clamp a dwell duration; null when below the meaningful threshold. */
export function clampDwellMs(ms) {
  const n = Number(ms);
  if (!Number.isFinite(n) || n < DWELL_MIN_MS) return null;
  return Math.min(Math.round(n), DWELL_MAX_MS);
}

/**
 * Create the loop's signal emitter. Returns a no-op emitter when the loop has
 * no self-verse instance id (predefined contexts never emit).
 *
 * @param {{ axios:object, verseId:(number|string|null), verseType?:string,
 *           surface?:string, now?:() => number }} opts
 */
export function createSignalEmitter({ axios, verseId, verseType = "", surface = "feed", now = Date.now } = {}) {
  const enabled = !!axios && verseId != null && verseId !== "";
  const lastSent = new Map(); // `${eventType}|${targetKey}` → ts

  function send(eventType, targetType, targetId, extra = {}) {
    if (!enabled) return false;
    const type = String(eventType || "");
    const tKey = suppressionKey(String(targetType || ""), String(targetId ?? ""));
    if (!type || !targetType || targetId == null || targetId === "") return false;

    const throttle = SIGNAL_THROTTLE_MS[type] ?? 10000;
    const key = `${type}|${tKey}`;
    const ts = now();
    const prev = lastSent.get(key);
    if (throttle > 0 && prev != null && ts - prev < throttle) return false;
    lastSent.set(key, ts);

    const payload = {
      eventType: type,
      targetType: String(targetType),
      targetId: String(targetId),
      surface,
      ...(verseType ? { verseType } : {}),
      ...(extra.dwellMs != null ? { dwellMs: extra.dwellMs } : {}),
      ...(extra.meta ? { meta: extra.meta } : {}),
    };
    // Fire-and-forget: a lost signal must never surface as UX.
    try {
      const p = axios.post(signalEndpoint(verseId), payload);
      if (p && typeof p.catch === "function") p.catch(() => {});
    } catch { /* never throws into the UI */ }
    return true;
  }

  return {
    enabled,
    openDetail(postId, meta) {
      return send("open_detail", "post", postId, meta ? { meta } : {});
    },
    // Emits only when the elapsed time is meaningful; clamped server-side too.
    dwell(postId, elapsedMs) {
      const dwellMs = clampDwellMs(elapsedMs);
      if (dwellMs == null) return false;
      return send("dwell", "post", postId, { dwellMs });
    },
    tagFilter(tag) {
      return send("tag_filter", "tag", tag);
    },
    promptOpen(promptKey) {
      return send("prompt_open", "prompt", promptKey);
    },
    sharePost(postId) {
      return send("share", "post", postId);
    },
    shareLoop() {
      return send("share", "loop", "loop");
    },
    resourceOpen(resourceId, postId) {
      return send("resource_open", "resource", resourceId, postId ? { meta: { source: `post:${postId}` } } : {});
    },
    hide(postId) {
      return send("hide", "post", postId);
    },
    notInterested(postId) {
      return send("not_interested", "post", postId);
    },
    unhide(postId) {
      return send("unhide", "post", postId);
    },
  };
}

/**
 * Fetch the viewer's OWN durable suppression keys ("post:<id>", …) for this
 * verse. Any failure (visitor without membership, tables not applied yet,
 * network) resolves to an empty set — the loop simply shows everything.
 */
export async function fetchViewerSuppressions(axios, verseId) {
  if (!axios || verseId == null || verseId === "") return new Set();
  try {
    const res = await axios.get(suppressionsEndpoint(verseId));
    const list = Array.isArray(res?.data?.suppressions) ? res.data.suppressions : [];
    return new Set(
      list
        .filter((s) => s && s.targetType && s.targetId != null)
        .map((s) => suppressionKey(String(s.targetType), String(s.targetId)))
    );
  } catch {
    return new Set();
  }
}

/**
 * Tracker store — the single frontend authority for a tracker snapshot.
 *
 * Phase 5 of the Aesthetic + Self-Verse data pipeline reconstruction.
 *
 * WHY THIS EXISTS
 *
 * Six surfaces render the tracker — compact card, full overlay, phone tracker,
 * tablet mini, profile tag, change indicator — and each derived its own answers
 * from the same snapshot:
 *
 *   - core-vs-lately priority: the tablet mini led with `lately` while the full
 *     overlay led core-first, so two views of one snapshot disagreed on screen;
 *   - forming-vs-ready: phone and profile tags displayed identity labels while
 *     status was `forming`;
 *   - the headline: the compact card re-derived and rewrote it;
 *   - "trust": raw confidence and the support-adjusted percentage are
 *     materially different numbers, and clients each computed their own.
 *
 * The backend now authors all four (`status`, `priority`, `metrics`, `widget`),
 * using the SAME formulas the compact card was computing locally — relocated,
 * not replaced, so no displayed percentage changes as a result of moving them.
 *
 * WHAT THIS MODULE GUARANTEES
 *
 *   1. One snapshot, one revision, one set of derived values per subaccount.
 *   2. Backend-authored values win. A local fallback exists ONLY for snapshots
 *      written before this contract, and it is reported as such so a surface
 *      can tell "the backend said 62%" from "we guessed 62%".
 *   3. Identity labels are gated on `status === 'ready'` in one place.
 *   4. Endpoint fetches update the shared store, so a component-local fetch
 *      cannot leave the cached-context surfaces showing something else.
 *
 * Deliberately dependency-free (no React import) so it can be unit-tested and
 * used from non-component code; `useTrackerSnapshot` is the thin React binding.
 */

export const TRACKER_STATUS = Object.freeze({
  FORMING: "forming",
  READY: "ready",
  PAUSED: "paused",
});

export const TRACKER_PRIORITY = Object.freeze({
  CORE: "core",
  LATELY: "lately",
  BALANCED: "balanced",
});

/** Where a rendered value came from. A surface may show this in dev builds; the
 *  contract tests assert on it. */
export const METRIC_SOURCE = Object.freeze({
  BACKEND: "backend",
  LEGACY_FALLBACK: "legacy_fallback",
});

const clamp01 = (n) => Math.max(0, Math.min(1, Number(n) || 0));

/**
 * Legacy fallback for snapshots written before the backend authored presentation.
 *
 * This is a COPY of the formula the backend now owns, kept only so an
 * un-migrated snapshot still renders. It is not a second opinion: when the
 * backend supplies `metrics`, this is never consulted. It disappears once every
 * snapshot carries the current engineRevision.
 */
function legacyCoreDisplayed(snapshot) {
  const raw = clamp01(snapshot?.layers?.core?.identity?.confidence);
  const support = clamp01(
    Math.log1p(Math.max(0, Number(snapshot?.stats?.interactionCount || 0))) / Math.log1p(40),
  );
  const evo = String(snapshot?.signals?.evolutionStatus || "forming");
  const stability =
    evo === "stable" ? 1
    : evo === "evolving" ? 0.72
    : (evo === "changed" || evo === "changing") ? 0.52
    : 0.45;

  let display = clamp01(raw * 0.2 + support * 0.45 + stability * 0.35);
  if (snapshot?.status === TRACKER_STATUS.READY && support >= 0.75 && stability >= 0.8) {
    display = Math.max(display, 0.9);
  }
  return { raw, support, displayed: Math.round(display * 100) };
}

function legacyLatelyDisplayed(snapshot) {
  const raw = clamp01(snapshot?.layers?.lately?.identity?.confidence);
  const support = clamp01(
    Math.log1p(Math.max(0, Number(snapshot?.stats?.latelyInteractionCount || 0))) / Math.log1p(18),
  );
  const alignment = clamp01(snapshot?.layers?.relationship?.alignment);
  const evo = String(snapshot?.signals?.evolutionStatus || "forming");
  const stability =
    evo === "stable" ? 1
    : evo === "evolving" ? 0.72
    : (evo === "changed" || evo === "changing") ? 0.52
    : 0.45;

  let display = clamp01(raw * 0.34 + support * 0.42 + alignment * 0.12 + stability * 0.12);
  display = snapshot?.status === TRACKER_STATUS.READY
    ? Math.max(display, support >= 0.45 ? 0.62 : 0.52)
    : Math.max(display, 0.34);
  return { raw, support, displayed: Math.round(display * 100) };
}

/**
 * Project a raw snapshot into the values every surface renders.
 *
 * This is the ONLY place any of these decisions is made. A surface that wants
 * a headline, a priority, a percentage, or permission to show an identity label
 * asks here.
 */
export function projectTrackerSnapshot(snapshot) {
  if (!snapshot || typeof snapshot !== "object") {
    return {
      present: false,
      status: TRACKER_STATUS.FORMING,
      priority: TRACKER_PRIORITY.BALANCED,
      mayDisplayIdentity: false,
      headline: "Still forming",
      metrics: { confidence: 0, support: 0, displayed: 0, core: null, lately: null },
      metricSource: METRIC_SOURCE.LEGACY_FALLBACK,
      revision: null,
      engineRevision: null,
      stale: false,
    };
  }

  const backendMetrics = snapshot.metrics && typeof snapshot.metrics === "object" ? snapshot.metrics : null;
  const backendWidget = snapshot.widget && typeof snapshot.widget === "object" ? snapshot.widget : null;

  const core = backendMetrics?.core || legacyCoreDisplayed(snapshot);
  const lately = backendMetrics?.lately || legacyLatelyDisplayed(snapshot);

  const status = String(snapshot.status || TRACKER_STATUS.FORMING);

  return {
    present: true,

    // Backend-authored, with the legacy derivation only as a bridge.
    status,
    priority: backendWidget?.priority || snapshot.priority || TRACKER_PRIORITY.BALANCED,

    // The single gate. A surface must not re-derive this: phone and profile
    // tags previously showed identity labels while status was `forming`.
    mayDisplayIdentity:
      typeof backendWidget?.mayDisplayIdentity === "boolean"
        ? backendWidget.mayDisplayIdentity
        : status === TRACKER_STATUS.READY,

    // Rendered as-is. Clients must not re-phrase it, and must not parse a
    // percentage back out of it — `metrics.displayed` is for that.
    headline:
      backendWidget?.headline
      || (status === TRACKER_STATUS.PAUSED ? "Tracking paused"
         : status !== TRACKER_STATUS.READY ? "Still forming"
         : (snapshot?.layers?.core?.identity?.primaryAestheticLabel
            || snapshot?.layers?.core?.identity?.primaryAestheticId
            || "Mixed signals")),

    metrics: {
      confidence: backendMetrics?.confidence ?? core.raw ?? 0,
      support: backendMetrics?.support ?? core.support ?? 0,
      displayed: backendMetrics?.displayed ?? core.displayed ?? 0,
      core,
      lately,
    },
    metricSource: backendMetrics ? METRIC_SOURCE.BACKEND : METRIC_SOURCE.LEGACY_FALLBACK,

    revision: snapshot.revision ?? null,
    engineRevision: snapshot.engineRevision ?? null,
    schemaVersion: snapshot.schemaVersion ?? snapshot.version ?? null,
    computedAt: snapshot.computedAt ?? snapshot.generatedAt ?? null,
    stale: Boolean(snapshot.stale),
    raw: snapshot,
  };
}

// ── The store ──────────────────────────────────────────────────────────────
//
// Keyed by subaccount+verseType, because one browser session can hold several.
// Deliberately a module-level singleton: the whole point is that a fetch in one
// component updates what every other component sees, which a per-component
// state cannot do.

const _snapshots = new Map();
const _subscribers = new Set();
const _revisions = new Map();

const keyFor = (subaccountId, verseType) => `${subaccountId ?? "self"}::${verseType || "aesthetics"}`;

function notify() {
  for (const fn of _subscribers) {
    try { fn(); } catch { /* a bad subscriber must not break the others */ }
  }
}

/**
 * Publish a snapshot.
 *
 * A snapshot with an OLDER revision than the one held is ignored. Tracker
 * surfaces fetch independently and their responses can land out of order; the
 * revision is what makes "newest wins" mean something more than "last to
 * arrive wins".
 */
export function setTrackerSnapshot({ subaccountId, verseType, snapshot }) {
  const key = keyFor(subaccountId, verseType);
  const incoming = Number(snapshot?.revision);
  const held = Number(_revisions.get(key));

  if (Number.isFinite(incoming) && Number.isFinite(held) && incoming < held) {
    return { applied: false, reason: "older_revision" };
  }

  _snapshots.set(key, projectTrackerSnapshot(snapshot));
  if (Number.isFinite(incoming)) _revisions.set(key, incoming);
  notify();
  return { applied: true };
}

// One shared "nothing yet" value: useSyncExternalStore (useTrackerSnapshot)
// needs getSnapshot to return the same object until the store changes, or it
// re-renders without end.
const EMPTY_PROJECTION = Object.freeze(projectTrackerSnapshot(null));

export function getTrackerSnapshot({ subaccountId, verseType } = {}) {
  return _snapshots.get(keyFor(subaccountId, verseType)) || EMPTY_PROJECTION;
}

export function subscribeTracker(fn) {
  if (typeof fn !== "function") return () => {};
  _subscribers.add(fn);
  return () => _subscribers.delete(fn);
}

/** Test/teardown helper. Not used by application code. */
export function __resetTrackerStore() {
  _snapshots.clear();
  _revisions.clear();
  _subscribers.clear();
}

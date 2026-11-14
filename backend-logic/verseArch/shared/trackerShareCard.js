/**
 * Release 2.2.19 (owner items 7 and 8): the shared tracker card, taken at send time.
 *
 * "sending the aesthetic shows its still forming in dm chat when it says its stable in the actual tracker … have them
 * completely in sync" — a share now carries the card subset of the snapshot the tracker itself serves, and the app
 * renders it through the tracker's own display (sharedTrackerDisplay → buildTrackerDisplay), so the two cannot differ.
 *
 * `trackerCardSnapshot` is a port of the app's function of the same name (rora-frontend/src/verses/
 * aestheticTrackerDisplay.js) together with the two values it reads through projectTrackerSnapshot (trackerStore.js):
 * the identity gate and the core's displayed percentage. Both are tested against one fixture set
 * (tests/release2219TrackerShareCard.test.mjs). It keeps no taste vector, long-term sum or other learned number beyond
 * what the card shows.
 *
 * Pure: no imports, no I/O.
 */

/** The words every tracker share is sent with: the DM list, the message island and push previews show them. */
export const TRACKER_SHARE_MESSAGE = "Sent their current aesthetic status";

const HEX = /^#[0-9a-f]{6}$/i;
const text = (value) => String(value ?? "").trim();
const clamp01 = (value) => {
  const n = Number(value);
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.min(1, n));
};
const count = (value) => {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
};

// trackerStore.js legacyCoreDisplayed: the core percentage of a snapshot written before the server sent metrics.
function legacyCoreDisplayed(snapshot) {
  const raw = clamp01(snapshot?.layers?.core?.identity?.confidence);
  const support = clamp01(Math.log1p(Math.max(0, Number(snapshot?.stats?.interactionCount || 0))) / Math.log1p(40));
  const evo = String(snapshot?.signals?.evolutionStatus || "forming");
  const stability = evo === "stable" ? 1 : evo === "evolving" ? 0.72 : (evo === "changed" || evo === "changing") ? 0.52 : 0.45;
  let display = clamp01(raw * 0.2 + support * 0.45 + stability * 0.35);
  if (snapshot?.status === "ready" && support >= 0.75 && stability >= 0.8) display = Math.max(display, 0.9);
  return { raw, support, displayed: Math.round(display * 100) };
}

// trackerStore.js projectTrackerSnapshot: the identity gate (the server's widget decides; else ready means shown).
function mayDisplayIdentityOf(snapshot) {
  const widget = snapshot.widget && typeof snapshot.widget === "object" ? snapshot.widget : null;
  if (typeof widget?.mayDisplayIdentity === "boolean") return widget.mayDisplayIdentity;
  return String(snapshot.status || "forming") === "ready";
}

function coreDisplayedOf(snapshot) {
  const metrics = snapshot.metrics && typeof snapshot.metrics === "object" ? snapshot.metrics : null;
  const core = metrics?.core || legacyCoreDisplayed(snapshot);
  const displayed = Number(core?.displayed);
  return Number.isFinite(displayed) ? displayed : null;
}

/** The card subset of a tracker snapshot (null for none). Same shape as the app's trackerCardSnapshot. */
export function trackerCardSnapshot(snapshot) {
  if (!snapshot || typeof snapshot !== "object") return null;
  const core = snapshot?.layers?.core || {};
  const identity = core?.identity || snapshot?.identity || null;
  const readiness = core?.readiness && typeof core.readiness === "object" ? core.readiness : null;
  const pair = (value) => (value && typeof value === "object" ? { have: Number(value.have) || 0, need: Number(value.need) || 0 } : undefined);
  return {
    v: 1,
    revision: Number.isSafeInteger(snapshot?.revision) ? snapshot.revision : null,
    status: text(snapshot?.status) || "forming",
    widget: { mayDisplayIdentity: Boolean(mayDisplayIdentityOf(snapshot)) },
    metrics: { core: { displayed: coreDisplayedOf(snapshot) } },
    theme: { accent: HEX.test(text(snapshot?.theme?.accent)) ? text(snapshot.theme.accent) : null },
    layers: {
      core: {
        status: text(core?.status) || text(snapshot?.status) || "forming",
        identity: identity ? {
          primaryAestheticId: text(identity.primaryAestheticId) || null,
          label: text(identity.label) || null,
          primaryAestheticLabel: text(identity.primaryAestheticLabel) || null,
          confidence: clamp01(identity.confidence),
          blend: Array.isArray(identity.blend) ? identity.blend.slice(0, 2).map((x) => ({ id: text(x?.id) || null, label: text(x?.label) || null })) : undefined,
        } : null,
        signals: {
          evolutionStatus: text(core?.signals?.evolutionStatus || snapshot?.signals?.evolutionStatus) || "forming",
          driftTargetLabel: text(core?.signals?.driftTargetLabel) || null,
        },
        readiness: readiness ? {
          reason: text(readiness.reason) || null,
          interactions: pair(readiness.interactions), tasteKeys: pair(readiness.tasteKeys), confidence: pair(readiness.confidence),
          activeHours: pair(readiness.activeHours), activeDays: pair(readiness.activeDays),
        } : null,
        // An older snapshot keeps its counts at the top level; the card carries them on the core either way.
        stats: {
          interactionCount: count(core?.stats?.interactionCount ?? snapshot?.stats?.interactionCount),
          nonZeroTasteKeys: count(core?.stats?.nonZeroTasteKeys ?? snapshot?.stats?.nonZeroTasteKeys),
        },
      },
      relationship: { driftTargetLabel: text(snapshot?.layers?.relationship?.driftTargetLabel) || null },
    },
  };
}

/**
 * The fields an installed 2.2.18 app reads (it predates trackerCard), derived exactly as before but from the same
 * snapshot as the card: the core label, the evolution word (or the status) and the accent.
 */
export function trackerShareLegacyFields(snapshot) {
  const identity = snapshot?.layers?.core?.identity || snapshot?.identity || null;
  return {
    trackerLabel: identity?.label || identity?.primaryAestheticLabel || identity?.primaryAestheticId || null,
    trackerStatus: snapshot?.layers?.core?.signals?.evolutionStatus || snapshot?.status || "forming",
    accent: snapshot?.theme?.accent || null,
  };
}

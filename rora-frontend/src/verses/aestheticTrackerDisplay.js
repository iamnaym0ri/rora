import { AESTHETIC_THEME_FALLBACK, themeForAesthetic } from "./aestheticThemeMap.js";
import { projectTrackerSnapshot } from "./trackerStore.js";

// Release 2.2.17 (owner items 12 and 14): ONE reading of a tracker snapshot for
// the phone tracker hero, its locked sections, the profile banner tag and the
// Aesthetic inbox. Before this the hero said "core aesthetic is still forming"
// and printed a name anyway, the tag said "Core forming", and both were gold
// whatever the aesthetic was. Every phone surface now asks here.
//
// Dependency-free (no React, no axios) so node tests can pin it.

// Mirrors backend-logic/verseArch/aestheticTrackerConfig.js `v2.core`. Used
// only when the snapshot does not carry its own `layers.core.readiness` block
// (proposed to the server in docs/reports/2217-profile.md).
// Release 2.2.18a: the server's core needs 150 interactions and time (8 active hours over 3 days); these are only the
// fallback when an older server sends no readiness.
export const CORE_READINESS = Object.freeze({ interactions: 150, tasteKeys: 2, confidence: 0.34 });

// Bone: the neutral tracker colour before any aesthetic leads.
export const NEUTRAL_TRACKER_ACCENT = "#efe6d8";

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

export function prettyAestheticLabel(value) {
  return text(value)
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .replace(/\b[a-z]/g, (char) => char.toUpperCase());
}

function primaryName(identity) {
  if (!identity || typeof identity !== "object") return "";
  return text(identity.label || identity.primaryAestheticLabel) || prettyAestheticLabel(identity.primaryAestheticId || identity.id);
}

function blendName(identity) {
  if (!identity || typeof identity !== "object") return "";
  if (Array.isArray(identity.blend) && identity.blend.length > 1) {
    const names = identity.blend.slice(0, 2)
      .map((entry) => text(entry?.label) || prettyAestheticLabel(entry?.id))
      .filter(Boolean);
    if (names.length > 1) return names.join(" + ");
  }
  return primaryName(identity);
}

/**
 * The colour of an aesthetic: the generated per-aesthetic theme first, then the
 * snapshot's own server palette (emergent aesthetics), then neutral bone.
 */
export function trackerAccentFor(aestheticIdOrLabel, snapshotTheme = null) {
  const key = text(aestheticIdOrLabel);
  if (key) {
    const mapped = themeForAesthetic(key);
    if (mapped && mapped !== AESTHETIC_THEME_FALLBACK && HEX.test(mapped.accent || "")) return mapped.accent;
    const server = text(snapshotTheme?.accent);
    if (HEX.test(server)) return server;
  }
  return NEUTRAL_TRACKER_ACCENT;
}

function nonNegative(value, fallback) {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

/**
 * How close the core layer is to "ready". The backend gates readiness on several
 * things at once (aestheticTrackerEngine.js deriveIdentityLayer): enough
 * interactions, enough time (2.2.18a: active hours over days), more than one
 * aesthetic touched, and a clear enough lead. The
 * overall fraction is the weakest of the three, because that is the one
 * actually holding the core back.
 */
export function coreReadiness(snapshot, rules = CORE_READINESS) {
  const core = snapshot?.layers?.core || null;
  const server = core?.readiness && typeof core.readiness === "object" ? core.readiness : null;
  const status = text(core?.status || snapshot?.status).toLowerCase();
  const need = {
    interactions: nonNegative(server?.interactions?.need, rules.interactions),
    tasteKeys: nonNegative(server?.tasteKeys?.need, rules.tasteKeys),
    confidence: nonNegative(server?.confidence?.need, rules.confidence),
  };
  const have = {
    interactions: count(server?.interactions?.have ?? core?.stats?.interactionCount ?? snapshot?.stats?.interactionCount),
    tasteKeys: count(server?.tasteKeys?.have ?? core?.stats?.nonZeroTasteKeys ?? snapshot?.stats?.nonZeroTasteKeys),
    confidence: clamp01(server?.confidence?.have ?? core?.identity?.confidence ?? snapshot?.identity?.confidence),
  };
  // Release 2.2.18a: the time the core's evidence spans (distinct active hours and days), when the server asks for it.
  const time = {
    needHours: count(server?.activeHours?.need), haveHours: count(server?.activeHours?.have),
    needDays: count(server?.activeDays?.need), haveDays: count(server?.activeDays?.have),
  };
  const ratios = {
    interactions: Math.min(1, have.interactions / need.interactions),
    tasteKeys: Math.min(1, have.tasteKeys / need.tasteKeys),
    confidence: Math.min(1, have.confidence / need.confidence),
    time: Math.min(1, time.needHours > 0 ? time.haveHours / time.needHours : 1, time.needDays > 0 ? time.haveDays / time.needDays : 1),
  };
  const ready = status === "ready";
  const serverReason = text(server?.reason);
  const blocker = ready ? null
    : serverReason === "not_enough_interactions" ? "interactions"
    : serverReason === "not_enough_time" ? "time"
    : serverReason === "not_enough_signal_diversity" ? "tasteKeys"
    : serverReason === "low_confidence" ? "confidence"
    : ratios.interactions < 1 ? "interactions"
    : ratios.time < 1 ? "time"
    : ratios.tasteKeys < 1 ? "tasteKeys"
    : ratios.confidence < 1 ? "confidence"
    : "pending";
  const fraction = ready ? 1 : Math.min(ratios.interactions, ratios.tasteKeys, ratios.confidence, ratios.time);
  return {
    ready,
    have,
    need,
    ratios,
    blocker,
    // A core cannot be 100% while it still says forming; the last step is the
    // server's next computation.
    fraction: ready ? 1 : Math.min(0.99, fraction),
    remainingInteractions: Math.max(0, Math.ceil(need.interactions - have.interactions)),
    time,
    remainingHours: Math.max(0, time.needHours - time.haveHours),
    remainingDays: Math.max(0, time.needDays - time.haveDays),
  };
}

const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

export function readinessSentence(readiness) {
  if (!readiness || readiness.ready) return "";
  if (readiness.blocker === "interactions") {
    return `${plural(readiness.remainingInteractions, "more like, save or view", "more likes, saves or views")} to set your core.`;
  }
  if (readiness.blocker === "time") {
    // 2.2.18a: the core is a long-term signal; it forms over hours of exploring on different days.
    const hours = readiness.remainingHours || 0, days = readiness.remainingDays || 0;
    if (hours > 0 && days > 0) return `Your core takes time: about ${plural(hours, "more hour", "more hours")} of exploring, over ${plural(days, "more day", "more days")}.`;
    if (hours > 0) return `About ${plural(hours, "more hour", "more hours")} of exploring to set your core.`;
    // Only distinct days are left (the hours are met): say it as a return visit, not "on N more days".
    if (days > 0) return `Your core settles over a few days. ${days === 1 ? "Come back another day" : `Come back on ${days} different days`} to set it.`;
    return "Your core is almost set. It updates as you keep exploring.";
  }
  if (readiness.blocker === "tasteKeys") return "Explore a few different styles so your core is more than one look.";
  if (readiness.blocker === "confidence") return "Your taste is spread across several aesthetics. Saving what you love sharpens it.";
  return "Your core is almost set. It updates as you keep exploring.";
}

/** Short "how close" label for locked sections and the progress line. */
export function readinessProgressLabel(readiness) {
  if (!readiness || readiness.ready) return "";
  const percent = Math.round(readiness.fraction * 100);
  if (readiness.blocker === "interactions") {
    return `${Math.min(readiness.have.interactions, readiness.need.interactions)} of ${readiness.need.interactions} interactions · ${percent}%`;
  }
  if (readiness.blocker === "tasteKeys") {
    return `${readiness.have.tasteKeys} of ${readiness.need.tasteKeys} styles explored · ${percent}%`;
  }
  if (readiness.blocker === "time") {
    // The count the member still needs: hours while hours are short, then days (never "8 of 8 active hours · 66%").
    const t = readiness.time || {};
    if (t.needHours > 0 && t.haveHours < t.needHours) return `${t.haveHours} of ${t.needHours} active hours · ${percent}%`;
    if (t.needDays > 0 && t.haveDays < t.needDays) return `${t.haveDays} of ${t.needDays} days · ${percent}%`;
  }
  return `${percent}% of the way to your core`;
}

const EVOLUTION_LABELS = { stable: "stable", evolving: "evolving", changing: "changing", changed: "shifted" };

/**
 * The phone's reading of a snapshot. States:
 *   empty   no snapshot yet
 *   forming the backend has not formed a core; `leaningLabel` is the aesthetic
 *           currently in the lead (shown as "Leaning towards …", never as the core)
 *   formed  the backend allows the identity to be shown (`mayDisplayIdentity`)
 *   paused  learning is paused in settings
 */
export function buildTrackerDisplay(snapshot) {
  const projected = projectTrackerSnapshot(snapshot);
  const readiness = coreReadiness(projected.present ? snapshot : null);
  if (!projected.present) {
    return {
      state: "empty",
      eyebrow: "Aesthetic tracker",
      headline: "Your aesthetic is taking shape",
      subline: "Like, save and open posts. Your tracker builds from what you do here.",
      label: "",
      leaningLabel: "",
      accent: NEUTRAL_TRACKER_ACCENT,
      evolution: "forming",
      driftLabel: "",
      readiness,
      coreDisplayed: null,
    };
  }
  const core = snapshot?.layers?.core || null;
  const identity = core?.identity || snapshot?.identity || null;
  const evolution = text(core?.signals?.evolutionStatus || snapshot?.signals?.evolutionStatus || "forming").toLowerCase();
  const driftLabel = text(core?.signals?.driftTargetLabel || snapshot?.layers?.relationship?.driftTargetLabel);
  const label = blendName(identity);
  const formed = projected.mayDisplayIdentity && Boolean(label);
  const leaningLabel = formed ? "" : primaryName(identity);
  const accent = trackerAccentFor(identity?.primaryAestheticId || (formed ? label : leaningLabel), snapshot?.theme);
  const coreDisplayed = Number.isFinite(Number(projected.metrics?.core?.displayed)) ? Number(projected.metrics.core.displayed) : null;
  const base = { label: formed ? label : "", leaningLabel, accent, evolution, driftLabel, readiness, coreDisplayed };

  if (projected.status === "paused") {
    return {
      ...base,
      state: "paused",
      eyebrow: "Tracking paused",
      headline: formed ? label : "Learning is paused",
      subline: "Turn learning back on in Settings, Discovery, to keep your tracker moving.",
    };
  }
  if (formed) {
    const eyebrow = evolution === "changed" ? "Your core just shifted"
      : evolution === "evolving" || evolution === "changing" ? "Your core is evolving"
      : "Your core aesthetic";
    const subline = (evolution === "evolving" || evolution === "changing") && driftLabel && driftLabel !== label
      ? `Drifting toward ${driftLabel}.`
      : evolution === "changed" ? "Your long-term taste moved after a steady drift."
      : "Built from everything you save, like and view here.";
    return { ...base, state: "formed", eyebrow, headline: label, subline };
  }
  return {
    ...base,
    state: "forming",
    eyebrow: "Still forming",
    headline: leaningLabel ? `Leaning towards ${leaningLabel}` : "Your aesthetic is taking shape",
    subline: readinessSentence(readiness),
  };
}

/** The profile banner tag: the same words and colour as the tracker hero. */
export function buildTrackerTagView(snapshot) {
  if (!snapshot || typeof snapshot !== "object") return null;
  const display = buildTrackerDisplay(snapshot);
  if (display.state === "empty") return null;
  if (display.state === "formed") {
    const status = EVOLUTION_LABELS[display.evolution] || "";
    return {
      state: "formed",
      text: display.label,
      statusLabel: status,
      showStatus: Boolean(status) && display.evolution !== "forming",
      accent: display.accent,
    };
  }
  if (display.state === "paused") {
    return { state: "paused", text: display.label || "Tracking paused", statusLabel: display.label ? "paused" : "", showStatus: Boolean(display.label), accent: display.accent };
  }
  return {
    state: "forming",
    text: display.leaningLabel ? `Leaning ${display.leaningLabel}` : "Core forming",
    statusLabel: display.leaningLabel ? "forming" : "",
    showStatus: Boolean(display.leaningLabel),
    accent: display.accent,
  };
}

const SECTION_LOCKS = {
  evolution: "Your timeline unlocks once your core aesthetic forms.",
  people: "Like-minded people unlock once your core aesthetic forms.",
  recommendations: "Recommendations unlock once your core aesthetic forms.",
};

/**
 * Whether a tracker section is open, and if not, what opens it and how close
 * the member is. The backend's `details.sectionAvailability` wins; without
 * details (a snapshot shared from another surface) the backend's own rule
 * applies: everything except "Your aesthetic" waits for a ready core.
 */
export function trackerSectionState(key, { details = null, readiness = null } = {}) {
  const entry = details?.sectionAvailability?.[key];
  const coreReady = Boolean(readiness?.ready);
  const available = typeof entry?.available === "boolean" ? entry.available : key === "yourAesthetic" || coreReady;
  return {
    available,
    reason: available ? "" : text(entry?.lockedReason) || SECTION_LOCKS[key] || "This section unlocks once your core aesthetic forms.",
    hint: available ? "" : text(entry?.lockedHint),
    fraction: readiness ? readiness.fraction : 0,
    progressLabel: available ? "" : readinessProgressLabel(readiness),
  };
}

// ── Aesthetic inbox: tracker updates ────────────────────────────────────────
// The server adds an Aesthetic-inbox item when the tracker changes (shape in
// docs/reports/2217-profile.md, "For the server"). Read defensively: an item
// is only treated as a tracker update when it says so, and its tap always opens
// the viewer's own tracker (never an intent carried in the payload).

export const TRACKER_ACTIVITY_TYPES = Object.freeze(["aesthetic_tracker_update", "tracker_update", "aesthetic_tracker"]);

export function isTrackerActivity(item) {
  const type = text(item?.activity_type || item?.type).toLowerCase();
  if (TRACKER_ACTIVITY_TYPES.includes(type)) return true;
  return text(item?.payload?.kind).toLowerCase() === "aesthetic_tracker"
    || text(item?.object_type).toLowerCase() === "aesthetic_tracker";
}

export function trackerActivityCopy(item) {
  const payload = item?.payload && typeof item.payload === "object" ? item.payload : {};
  const label = text(payload.aestheticLabel) || prettyAestheticLabel(payload.aestheticId);
  const previous = text(payload.previousAestheticLabel) || prettyAestheticLabel(payload.previousAestheticId);
  const drift = text(payload.driftTargetLabel);
  const event = text(payload.eventType).toLowerCase();
  const fallbackTitle = event === "core_formed" && label ? `Your core aesthetic is now ${label}`
    : event === "core_changed" && label ? `Your core shifted to ${label}`
    : event === "core_evolving" ? `Your core is evolving${drift || label ? ` toward ${drift || label}` : ""}`
    : event === "lately_shift" && label ? `Lately you're into ${label}`
    : label ? `Your aesthetic tracker moved toward ${label}`
    : "Your aesthetic tracker updated";
  const title = text(payload.headline).slice(0, 140) || fallbackTitle;
  const fallbackBody = event === "core_changed" && previous ? `It moved on from ${previous}. Open your tracker.` : "Open your tracker to see what changed.";
  const body = text(payload.subline).slice(0, 180) || fallbackBody;
  return { title, body, accent: trackerAccentFor(payload.aestheticId || label) };
}

export function trackerActivityIntent({ verseType = "aesthetics", verseId = null } = {}) {
  return {
    type: "OPEN_AESTHETIC_TRACKER",
    from: "AestheticPhoneActivity",
    payload: { verseType, verseId },
    meta: { source: "phone_activity_tracker_update" },
  };
}

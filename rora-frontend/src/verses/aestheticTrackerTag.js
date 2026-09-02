import { themeForAesthetic } from "./aestheticThemeMap.js";
import { projectTrackerSnapshot } from "./trackerStore.js";

// Shared derivation for the "core aesthetic" banner tag.
//
// The aesthetic profile banner (phone, tablet, desktop) shows a small pill with
// the viewer's CORE aesthetic. This module reads the same cached tracker
// snapshot the tracker card/overlay use (`acc_settings.aesthetic_tracker`) and
// turns it into a display model: a label, an evolution status, an accent color,
// and a per-aesthetic font theme so the tag visually adapts to the identity it
// describes. When the core hasn't formed yet it falls back to "Core forming".
//
// Only the viewer's own snapshot is cached client-side, so callers should only
// render this for self profiles.

export function readTrackerSnapshot(userSubAccount) {
  const acc = userSubAccount?.acc_settings || {};
  return acc.aesthetic_tracker || acc.aestheticTracker || null;
}

function statusDisplayLabel(status) {
  const raw = String(status || "forming").trim().toLowerCase();
  if (!raw) return "forming";
  if (raw === "ready" || raw === "formed") return "stable";
  return raw;
}

function coreIdentityLabel(identity) {
  if (!identity) return "";

  if (Array.isArray(identity.blend) && identity.blend.length > 1) {
    return identity.blend
      .slice(0, 2)
      .map((x) => x?.label || x?.id)
      .filter(Boolean)
      .join(" + ");
  }

  return String(
    identity.label ||
    identity.primaryAestheticLabel ||
    identity.primaryAestheticId ||
    ""
  ).trim();
}

function normalizeAestheticKey(value) {
  return String(value || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

// Per-aesthetic font + color treatment. Mirrors aestheticTitleTheme() in the
// tracker card so the banner tag and the card agree on how an identity "reads".
// The color uses var(--atrk-accent), which the caller sets to the snapshot's
// own accent so the text tints toward the live theme.
export function aestheticTagTheme(identityLabel = "") {
  const key = normalizeAestheticKey(identityLabel);

  // Explicit per-aesthetic theme first. The regex buckets below predate the
  // 100-aesthetic vocabulary and only ever matched 32 of them — `scene`, now the
  // largest aesthetic on the platform, fell through to the generic white default
  // along with 67 others. They are kept as a fallback for labels that are not
  // canonical seed keys (emergent aesthetics, blends, legacy snapshots).
  const mapped = themeForAesthetic(identityLabel);
  if (mapped && mapped.family !== "grotesk") {
    return {
      fontFamily: mapped.font,
      color: `color-mix(in oklab, var(--atrk-accent, ${mapped.accent}) 58%, ${mapped.accent} 42%)`,
      textShadow: `0 0 14px ${mapped.accent}38`,
      emoji: mapped.emoji,
      accent: mapped.accent,
    };
  }

  if (/soft|coquette|cute|fairy|pastel|kawaii/.test(key)) {
    return {
      fontFamily: "\"Segoe Script\", \"Brush Script MT\", cursive",
      color: "color-mix(in oklab, var(--atrk-accent, #9cb5d8) 52%, #ffd9e9 48%)",
      textShadow: "0 0 14px rgba(255, 194, 218, 0.22)",
    };
  }
  if (/goth|dark|alt|noir/.test(key)) {
    return {
      fontFamily: "\"Cinzel Decorative\", \"Georgia\", serif",
      color: "color-mix(in oklab, var(--atrk-accent, #9cb5d8) 45%, #ddd7eb 55%)",
      textShadow: "0 0 14px rgba(216, 210, 233, 0.2)",
    };
  }
  if (/grunge|street|punk/.test(key)) {
    return {
      fontFamily: "\"Trebuchet MS\", \"Franklin Gothic Medium\", sans-serif",
      color: "color-mix(in oklab, var(--atrk-accent, #9cb5d8) 62%, #ffd6b5 38%)",
      textShadow: "0 0 14px rgba(255, 204, 160, 0.2)",
    };
  }
  if (/dream|ethereal|angel|cloud/.test(key)) {
    return {
      fontFamily: "\"Palatino Linotype\", \"Book Antiqua\", serif",
      color: "color-mix(in oklab, var(--atrk-accent, #9cb5d8) 62%, #e6f2ff 38%)",
      textShadow: "0 0 14px rgba(198, 222, 255, 0.22)",
    };
  }
  if (/cottage|nature|forest|vintage|retro/.test(key)) {
    return {
      fontFamily: "\"Cambria\", \"Times New Roman\", serif",
      color: "color-mix(in oklab, var(--atrk-accent, #9cb5d8) 58%, #ebddb8 42%)",
      textShadow: "0 0 14px rgba(232, 217, 177, 0.2)",
    };
  }
  if (/cyber|tech|future|synth|y2k/.test(key)) {
    return {
      fontFamily: "\"Consolas\", \"Lucida Console\", monospace",
      color: "color-mix(in oklab, var(--atrk-accent, #9cb5d8) 74%, #dff4ff 26%)",
      textShadow: "0 0 14px rgba(189, 233, 255, 0.2)",
    };
  }

  // Default / unformed: soft white. The fallback inside the color-mix is what
  // shows when no accent is set (core not formed yet) — keep it neutral white,
  // not blue, so the tag reads soft white until a real aesthetic takes over.
  return {
    fontFamily: "\"Trebuchet MS\", \"Segoe UI\", sans-serif",
    color: "color-mix(in oklab, var(--atrk-accent, #f3f4f7) 80%, #ffffff 20%)",
    textShadow: "0 0 12px rgba(255, 255, 255, 0.16)",
  };
}

const MEANINGFUL_STATUS = new Set(["evolving", "stable", "changing", "changed"]);

// Build the banner tag model from a cached tracker snapshot.
// Returns null when there is no snapshot at all (caller can keep its own
// fallback). When a snapshot exists but the core hasn't formed, returns a
// "Core forming" model so the tag still adapts its accent to the live theme.
export function buildTrackerTagModel(snapshot) {
  if (!snapshot || typeof snapshot !== "object") return null;

  const core = snapshot?.layers?.core || null;
  const identity = core?.identity || snapshot?.identity || null;
  const label = coreIdentityLabel(identity);

  // `formed` decides whether an identity LABEL is shown, and it used to be
  // `Boolean(label)` — i.e. "show it if one exists". That is why phone and
  // profile tags displayed identities while the snapshot's status was still
  // `forming`: a partially-formed snapshot carries a primaryAestheticId long
  // before the backend considers it ready.
  //
  // The gate is now the backend-authored one, projected through the shared
  // store so this tag, the compact card and the overlay cannot disagree about
  // whether an identity may be shown at all. A label is still required — an
  // authorized-but-empty identity has nothing to render.
  const projected = projectTrackerSnapshot(snapshot);
  const formed = Boolean(label) && projected.mayDisplayIdentity;

  const status =
    core?.signals?.evolutionStatus ||
    core?.status ||
    snapshot?.status ||
    "forming";
  const statusKey = String(status || "").trim().toLowerCase();

  // Only adopt the snapshot accent once a real core aesthetic has formed.
  // Before that the backend hands back the neutral theme accent (a blue), which
  // we deliberately ignore so the tag stays soft white until it means something.
  const accent = formed ? (snapshot?.theme?.accent || null) : null;

  return {
    formed,
    label,
    text: formed ? label : "Core forming",
    status: statusKey,
    statusLabel: statusDisplayLabel(status),
    showStatus: formed && MEANINGFUL_STATUS.has(statusKey),
    accent,
    titleTheme: aestheticTagTheme(formed ? label : ""),
  };
}

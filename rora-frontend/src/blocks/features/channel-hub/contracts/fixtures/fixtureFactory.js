// Channel Hub Switchboard — deterministic fixture factory (Phase 4A-R1B).
//
// FIXTURE_ONLY. Every value produced here is synthetic and obviously non-real.
// This module is test/design-evidence only. It must never be imported by the
// production application; nothing under this `fixtures/` path may enter a live
// runtime import chain. See the R1B report for the build-isolation proof.
//
// Determinism law:
// - No Date.now(), Math.random(), ambient locale, network, or environment reads.
// - Every value derives purely from its coordinate seed (scene + kind + index +
//   field), so output cannot depend on call order or wall-clock time.
// - Structural identifiers are index-based (guaranteed unique within a scene and
//   stable across rebuilds); content is hash-derived (varied but reproducible).

export const FIXTURE_ONLY = true;

// A conspicuous, greppable sentinel used to prove these modules never reach the
// production bundle. If this string appears in a production build artifact, a
// fixture import leaked into the live app.
export const FIXTURE_ONLY_MARKER =
  "CHANNEL_HUB_SWITCHBOARD_FIXTURE_ONLY__NOT_PRODUCTION";

export const FIXTURE_WATERMARK = "FIXTURE_ONLY — NOT PRODUCTION UI";

// Fixed deterministic epoch: 2026-01-01T00:00:00.000Z. Date.UTC is a pure
// function of its arguments (no clock/locale read).
export const FIXTURE_EPOCH_MS = Date.UTC(2026, 0, 1, 0, 0, 0, 0);
const FIXTURE_WINDOW_MS = 6 * 24 * 60 * 60 * 1000; // deterministic 6-day window

// ---------------------------------------------------------------------------
// Deterministic hashing / seeded derivation (pure functions of coordinates).
// ---------------------------------------------------------------------------

function fnv1a(input) {
  let h = 0x811c9dc5;
  const str = String(input);
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

function seedKey(parts) {
  return parts.map((part) => String(part)).join("");
}

export function hash32(...parts) {
  return fnv1a(seedKey(parts));
}

export function unitFloat(...parts) {
  return hash32(...parts) / 0x100000000;
}

export function intIn(min, max, ...parts) {
  if (max <= min) return min;
  return min + Math.floor(unitFloat(...parts) * (max - min + 1));
}

export function pick(list, ...parts) {
  if (!Array.isArray(list) || list.length === 0) return null;
  return list[intIn(0, list.length - 1, ...parts)];
}

const HEX = "0123456789abcdef";

function hex8(...parts) {
  const n = hash32(...parts);
  let out = "";
  for (let i = 7; i >= 0; i -= 1) out += HEX[(n >>> (i * 4)) & 0xf];
  return out;
}

// Deterministic RFC-4122-shaped v4 UUID (version nibble 4, variant nibble 8).
// Satisfies both the R1A frontend regex ([1-8] version, [89ab] variant) and the
// backend `z.string().uuid()` validator.
export function stableUuid(...parts) {
  const raw = (hex8("uuid-a", ...parts)
    + hex8("uuid-b", ...parts)
    + hex8("uuid-c", ...parts)
    + hex8("uuid-d", ...parts)).slice(0, 32);
  const p1 = raw.slice(0, 8);
  const p2 = raw.slice(8, 12);
  const p3 = `4${raw.slice(13, 16)}`;
  const p4 = `8${raw.slice(17, 20)}`;
  const p5 = raw.slice(20, 32);
  return `${p1}-${p2}-${p3}-${p4}-${p5}`;
}

// Deterministic ISO-8601 UTC timestamp inside the fixture window. toISOString()
// always emits the same locale-independent `...Z` form.
export function stableTimestamp(...parts) {
  const offset = intIn(0, FIXTURE_WINDOW_MS, "timestamp", ...parts);
  return new Date(FIXTURE_EPOCH_MS + offset).toISOString();
}

// An explicit, monotonic deterministic clock, for callers that prefer sequential
// timestamps over coordinate-derived ones. Pure given its seed and step count.
export function createFixtureClock(seed, stepMs = 60_000) {
  let step = 0;
  const base = FIXTURE_EPOCH_MS + intIn(0, FIXTURE_WINDOW_MS, "clock", seed);
  return {
    next() {
      const iso = new Date(base + step * stepMs).toISOString();
      step += 1;
      return iso;
    },
    reset() {
      step = 0;
    },
  };
}

// Deterministic bounded cursor token (<= 1024 chars).
export function stableCursor(seed, page = 0) {
  return `fixture-cursor:${String(seed)}:p${page}:${hex8("cursor", seed, page)}`;
}

// ---------------------------------------------------------------------------
// Synthetic, obviously-fake content pools. No real names/handles/domains.
// ---------------------------------------------------------------------------

const VERSE_NAMES = [
  "Fixture Verse · Atelier",
  "Fixture Verse · Foundry",
  "Fixture Verse · Commons",
  "Fixture Verse · Observatory",
  "Fixture Verse · Workshop",
  "Fixture Verse · Harbor",
];

const ROOM_NAMES = [
  "Fixture Room — Front",
  "Fixture Room — Studio",
  "Fixture Room — Signal",
  "Fixture Room — Archive",
  "Fixture Room — Backstage",
  "Fixture Room — Field",
];

const CHANNEL_NAMES = [
  "fixture-welcome",
  "fixture-general",
  "fixture-showcase",
  "fixture-questions",
  "fixture-announce",
  "fixture-media",
  "fixture-lounge",
  "fixture-notes",
  "fixture-planning",
  "fixture-offtopic",
];

const CHANNEL_KINDS = ["talk", "announcement", "media", "contribution", "notes"];

const DISPLAY_NAMES = [
  "Fixture Owner",
  "Fixture Moderator",
  "Fixture Member Ay",
  "Fixture Member Bee",
  "Fixture Member Cee",
  "Fixture Member Dee",
  "Fixture Member Ee",
  "Fixture Visitor",
];

const SAFE_LINES = [
  "Synthetic fixture line — not real content.",
  "Deterministic preview text for acceptance only.",
  "Fixture message; no production data present.",
  "Placeholder conversation line for the atlas.",
  "Bounded safe preview — fixture generated.",
];

const TOPICS = [
  "Synthetic fixture topic for acceptance mapping.",
  "Deterministic placeholder purpose line.",
  "Fixture channel purpose — non-production.",
];

const RESOURCE_TITLES = [
  "Fixture Resource — Field Guide",
  "Fixture Resource — Reference Sheet",
  "Fixture Resource — Sample Board",
  "Fixture Resource — Starter Note",
];

const REFERENCE_LABELS = [
  "Fixture Pin — House Rules",
  "Fixture Reference — Getting Started",
  "Fixture Pin — Channel Purpose",
  "Fixture Reference — Policy Note",
];

export function syntheticVerseName(...seed) {
  return pick(VERSE_NAMES, "verse-name", ...seed);
}
export function syntheticRoomName(...seed) {
  return pick(ROOM_NAMES, "room-name", ...seed);
}
export function syntheticChannelName(...seed) {
  return pick(CHANNEL_NAMES, "channel-name", ...seed);
}
export function syntheticChannelKind(...seed) {
  return pick(CHANNEL_KINDS, "channel-kind", ...seed);
}
export function syntheticDisplayName(...seed) {
  return pick(DISPLAY_NAMES, "display-name", ...seed);
}
export function syntheticSafeText(...seed) {
  return pick(SAFE_LINES, "safe-text", ...seed);
}
export function syntheticTopic(...seed) {
  return pick(TOPICS, "topic", ...seed);
}
export function syntheticResourceTitle(...seed) {
  return pick(RESOURCE_TITLES, "resource-title", ...seed);
}
export function syntheticReferenceLabel(...seed) {
  return pick(REFERENCE_LABELS, "reference-label", ...seed);
}

// Deterministic long strings for truncation/wrap acceptance, bounded to `max`.
export function longSyntheticText(label, max, ...seed) {
  const token = `${String(label)}-${hex8("long", ...seed)} `;
  let out = "";
  while (out.length + token.length <= max) out += token;
  return out.trimEnd();
}

// A long channel/name string safely under the 120-char schema cap.
export function longSyntheticName(...seed) {
  return longSyntheticText("fixture-long-name", 110, ...seed);
}
// A long preview string safely under the 500-char safeText cap.
export function longSyntheticPreview(...seed) {
  return longSyntheticText("fixture-long-preview", 480, ...seed);
}
// A long stage-message string safely under the 2000-char cap.
export function longSyntheticMessage(...seed) {
  return longSyntheticText("fixture-long-message", 1900, ...seed);
}

// ---------------------------------------------------------------------------
// Immutability + isolation helpers.
// ---------------------------------------------------------------------------

export function deepFreeze(value) {
  if (value && typeof value === "object" && !Object.isFrozen(value)) {
    Object.keys(value).forEach((key) => deepFreeze(value[key]));
    Object.freeze(value);
  }
  return value;
}

export function deepClone(value) {
  return JSON.parse(JSON.stringify(value));
}

// Test-only action recorder. Handlers are spies: they record an invocation and
// NEVER mutate fixture data or claim a real action succeeded. Recorders are kept
// strictly separate from serializable fixture data payloads.
export function createActionRecorder() {
  const calls = [];
  return {
    calls,
    record(intent, meta = {}) {
      calls.push({ intent, meta, at: calls.length });
      // No effect. A fixture cannot perform a real action.
      return { recorded: true, ok: false, reason: "fixture_recorder_no_effect" };
    },
    reset() {
      calls.length = 0;
    },
  };
}

// Structural id allocator: index-based, guaranteed unique within a scene and
// stable across rebuilds. Namespaced so entity kinds never collide.
export function createIdSpace(verseId) {
  return {
    verseId,
    room: (i) => 5000 + i + 1,
    channel: (roomIndex, channelIndex) => 9000 + roomIndex * 100 + channelIndex + 1,
    subaccount: (i) => 7000 + i + 1,
    resource: (i) => 3000 + i + 1,
    reference: (i) => 6000 + i + 1,
  };
}

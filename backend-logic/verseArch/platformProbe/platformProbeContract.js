// COMMAND PANEL V2 — Phase 7.2 §3. The platform probe's vocabulary.
//
// Pure. No database, no clock of its own, no Verse. Everything a runner or a
// reader needs to agree on lives here so the two cannot drift apart, and so a
// contract test can drive the whole thing with no I/O. Same posture as
// `platformHeartbeatContract.js`, and it deliberately BORROWS that file's slot
// and identity helpers rather than restating them: a probe cycle and a
// heartbeat slot are the same concept, and two implementations of "floor an
// instant to its cadence" is two chances to floor it differently.
//
// ─── THE CLAIM, NAMED ONCE ──────────────────────────────────────────────────
//
// 7.1 chose `at_least_one_instance` for the heartbeat because the stronger
// claim was unanswerable. The same discipline applies here and lands on a
// DIFFERENT limit.
//
// A probe here is PLATFORM-SCOPED. It checks a shared substrate — the database,
// an object-storage bucket — once per cycle, not once per Verse. §3.3 is the
// reason: most dependencies are platform-level, and probing them once per Verse
// is 51 probes answering one question. The measured cost of the alternative is
// in the report; the honest consequence is here:
//
//   A green probe means THE SHARED SUBSTRATE ANSWERED.
//   It does not mean this Verse's own path, content or grants work.
//
// So the token is `shared_substrate_reachable`, `PROBE_CLAIM_TEXT` is the only
// sentence a surface may render for it, and it refuses the stronger reading out
// loud — exactly as `HEARTBEAT_CLAIM_TEXT` does.
//
// ─── AND WHY THERE IS NO WRITE PROBE ────────────────────────────────────────
//
// §3.1: read probes are safe, dependency probes are safe, write probes are not.
// A write probe has to write something, into a real Verse, that a real member
// might see. `PROBE_SUBSTRATE` has no member for it, `SIGNAL_PROBE_BINDING`
// binds every declared `write` signal to the empty set, and the surface says so
// by name rather than letting an owner infer that a green read probe means
// writes work. The design for one is in the report and awaits authorization.

import {
  normalizeWriterId,
  resolveReleaseId,
  resolveWriterIdentity,
  slotFor,
} from "../platformHeartbeat/platformHeartbeatContract.js";

export { normalizeWriterId, resolveReleaseId, resolveWriterIdentity, slotFor };

/** The scheduled interval. Matches the heartbeat so one clock explains both. */
export const PROBE_CADENCE_SECONDS = 300;

/**
 * How long a probe observation is retained.
 *
 * NINETY DAYS, and shorter than the heartbeat's 400 deliberately.
 *
 * 7.1 §H6 established that coverage cannot be retained for less time than the
 * rows it qualifies — a 90-day tick table against 400-day rollups would
 * manufacture a coverage gap out of its own retention. That rule does not bind
 * here, and the difference is worth stating rather than assuming: the heartbeat
 * qualifies a HISTORICAL WINDOW (was every hour of the last 30 days observed?),
 * while a probe attests the FRESHNESS OF ITS LATEST OBSERVATION (has this
 * substrate answered within the last N minutes?). Nothing in this design reads
 * probe history to qualify a 400-day measurement, so nothing is made unknowable
 * by retaining less of it. 90 days matches the raw-event retention and keeps the
 * row count in the same order as the heartbeat's.
 */
export const PROBE_RETENTION_DAYS = 90;

/**
 * The freshness contract — §3.4, "the real prize".
 *
 * THREE CADENCES, not one. An observation is fresh while it is younger than
 * this; older, and it is `stale` BY NAME rather than quietly treated as
 * current. Three cycles tolerates one missed cycle plus scheduler jitter
 * without tolerating an hour of silence.
 *
 * It is declared PER TARGET below so a genuinely slower substrate can widen its
 * own tolerance without widening everyone's, and the number a claim rests on is
 * always the one its own target declared.
 */
export const DEFAULT_MAX_OBSERVATION_AGE_SECONDS = PROBE_CADENCE_SECONDS * 3;

/** How long one probe may take before the runner abandons it. */
export const PROBE_TIMEOUT_MS = 5_000;

export const PROBE_CLAIM = Object.freeze({
  SHARED_SUBSTRATE_REACHABLE: "shared_substrate_reachable",
});

/** The one sentence a surface may render for the claim. Prose lives in the declaration — 5d's rule. */
export const PROBE_CLAIM_TEXT = Object.freeze({
  [PROBE_CLAIM.SHARED_SUBSTRATE_REACHABLE]:
    "A scheduled check confirms that the shared substrate this signal depends on answered. It is not a claim that this Verse's own content, path or permissions were exercised.",
});

/**
 * The outcome of one probe. THREE members, and `degraded` is not a soft
 * `unavailable`: a substrate that answers slowly is a different fact from one
 * that does not answer, and collapsing them would lose the only early warning
 * this surface has.
 */
export const PROBE_OUTCOME = Object.freeze({
  AVAILABLE: "available",
  DEGRADED: "degraded",
  UNAVAILABLE: "unavailable",
});

/** Why a probe did not answer `available`. A closed vocabulary; never a raw driver message. */
export const PROBE_REASON = Object.freeze({
  SLOW: "probe_slow",
  TIMEOUT: "probe_timeout",
  ERROR: "probe_error",
  THREW: "probe_threw",
  NOT_CONFIGURED: "probe_target_not_configured",
});

/**
 * Freshness of the LATEST observation for a signal. FIVE members, and the
 * distinction §8 asks for lives between two of them.
 *
 * `never_ran` and `stale` are both "no usable observation", and they are not
 * the same event: one is a probe that has never reported, the other is a probe
 * that reported and then stopped. 7.1 §H1 is the reason this is spelled out —
 * `new Date(null)` is the epoch, not an invalid date, and an unguarded
 * conversion turns "never" into "1970", which is a very stale but perfectly
 * finite age. Every conversion in this plane guards nullish explicitly.
 */
export const PROBE_FRESHNESS = Object.freeze({
  FRESH: "fresh",
  STALE: "stale",
  NEVER_RAN: "never_ran",
  READ_FAILED: "read_failed",
  /** This signal has no probe by design. The write signals, and only them. */
  NOT_PROBED: "not_probed",
});

export const PROBE_FRESHNESS_REASON = Object.freeze({
  STALE: "probe_observation_stale",
  NEVER_RAN: "probe_never_ran",
  READ_FAILED: "probe_read_failed",
  /** A `write` signal. Not probed BY DESIGN — §3.1's asymmetry. */
  NOT_PROBED: "write_probe_not_authorized",
  /**
   * A non-write signal that `SIGNAL_PROBE_BINDING` does not name.
   *
   * Distinct from the line above, and the distinction is not pedantry: one is a
   * DECISION this phase made and defends, the other is a GAP in the
   * declaration. Collapsing them would let a recipe added later, or a signal
   * renamed later, present as "we deliberately don't check writes" — which is
   * how a declaration silently stops covering the thing it declares. Same
   * fail-closed posture as `isDeclaredCoordinate`: an undeclared thing is not
   * checked, and it says which kind of undeclared it is.
   */
  UNDECLARED: "probe_binding_undeclared",
});

export const PROBE_FRESHNESS_TEXT = Object.freeze({
  [PROBE_FRESHNESS.FRESH]:
    "Every substrate this signal depends on was checked within its declared maximum observation age, so a claim about it is current rather than last-observed.",
  [PROBE_FRESHNESS.STALE]:
    "The latest scheduled check of at least one substrate this signal depends on is older than its declared maximum observation age. Nothing here is current; it is the last thing that was seen.",
  [PROBE_FRESHNESS.NEVER_RAN]:
    "No scheduled check of this signal's substrates has ever been retained. This is not a failed check — it is the absence of one.",
  [PROBE_FRESHNESS.READ_FAILED]:
    "The probe store could not be read, so nothing here can say whether a check ran, succeeded or failed.",
  [PROBE_FRESHNESS.NOT_PROBED]:
    "This signal is not probed. Write health remains traffic-only: a write probe would have to write something into a real Verse that a real member could see, so none was built and none is implied by the checks that were.",
});

/** Prose per REASON where the reason is finer than the token. Chosen by token, never composed. */
export const PROBE_FRESHNESS_REASON_TEXT = Object.freeze({
  [PROBE_FRESHNESS_REASON.NOT_PROBED]: PROBE_FRESHNESS_TEXT[PROBE_FRESHNESS.NOT_PROBED],
  [PROBE_FRESHNESS_REASON.UNDECLARED]:
    "No scheduled check is declared for this signal. That is a gap in the probe declaration rather than a decision about it, and nothing here should be read as evidence that this signal's substrates are fine.",
});

/**
 * The substrates a probe may touch. A CLOSED vocabulary with no `write` member.
 *
 * `substrate` describes what is being checked, not what kind of signal reads it
 * — a read signal and a dependency signal can both rest on the database, and
 * naming the target after the signal would create two targets doing one job.
 */
export const PROBE_SUBSTRATE = Object.freeze({
  DATABASE: "database",
  OBJECT_STORAGE: "object_storage",
});

/**
 * THE DECLARED TARGETS. Four, and the count is the design.
 *
 * §3.3: "most dependencies are platform-level — a storage backend, an embedding
 * service — and probing them once per Verse is 51 probes answering one
 * question." These are the distinct questions. Everything a declared Verse
 * health signal rests on reduces to one of them.
 *
 * `slowMs` is where `degraded` begins. `maxObservationAgeSeconds` is this
 * target's own freshness contract.
 */
export const PROBE_TARGET = Object.freeze([
  Object.freeze({
    key: "database.primary",
    label: "Primary database",
    substrate: PROBE_SUBSTRATE.DATABASE,
    // THE PROBE READS THE MONITORING PLANE'S OWN TABLE, NOT PRODUCT DATA.
    // A bounded select that returns zero rows still proves the database and
    // PostgREST answered, so there is no reason to read a member-facing table
    // to learn it. Honest limit, stated where it is decided: this proves the
    // service-role path to the database is up. It does not prove any particular
    // product table's grants or policies are intact.
    reads: "platform_heartbeats",
    slowMs: 2_000,
    maxObservationAgeSeconds: DEFAULT_MAX_OBSERVATION_AGE_SECONDS,
  }),
  Object.freeze({
    key: "storage.media",
    label: "Public media storage",
    substrate: PROBE_SUBSTRATE.OBJECT_STORAGE,
    reads: "rora-media",
    slowMs: 3_000,
    maxObservationAgeSeconds: DEFAULT_MAX_OBSERVATION_AGE_SECONDS,
  }),
  Object.freeze({
    key: "storage.private",
    label: "Private resource storage",
    substrate: PROBE_SUBSTRATE.OBJECT_STORAGE,
    reads: "rora-resource-private",
    slowMs: 3_000,
    maxObservationAgeSeconds: DEFAULT_MAX_OBSERVATION_AGE_SECONDS,
  }),
  Object.freeze({
    key: "storage.attachments",
    label: "Private attachment storage",
    substrate: PROBE_SUBSTRATE.OBJECT_STORAGE,
    reads: "channel-hub-attachments",
    slowMs: 3_000,
    maxObservationAgeSeconds: DEFAULT_MAX_OBSERVATION_AGE_SECONDS,
  }),
]);

export const PROBE_TARGET_KEYS = Object.freeze(PROBE_TARGET.map((target) => target.key));

const TARGET_BY_KEY = new Map(PROBE_TARGET.map((target) => [target.key, target]));

export function getProbeTarget(key) {
  return TARGET_BY_KEY.get(String(key || "")) || null;
}

/**
 * WHICH SUBSTRATES EACH DECLARED HEALTH SIGNAL RESTS ON.
 *
 * Data, not a recipe branch — the same posture as `HEALTH_PATH_PATTERNS` in
 * the telemetry vocabulary, and derived from it rather than invented: a
 * signal's targets are the substrates its declared health PATHS actually
 * touch.
 *
 *   every `read` signal        the runtime read paths are database reads. None
 *                              of them fetches an object inline; a signed URL is
 *                              minted from row metadata.
 *   `/resources`-backed        the resource subsystem stores rows in the
 *   dependencies               database and bytes in both media buckets.
 *   channel_hub dependency     `/channel-hub`, `/chat`, `/channels` — database,
 *                              plus the private attachment bucket those routes
 *                              mint signed URLs from. MEASURED FINDING: nothing
 *                              in this product subscribes to Supabase realtime
 *                              (zero `supabase.channel(` call sites in the
 *                              frontend), so `realtime-dependencies` has no
 *                              realtime substrate to probe and is not given a
 *                              pretend one.
 *   hearth / open_hours        `/hearth` and `/open-hours` are database-only.
 *   every `write` signal       THE EMPTY SET, by §3.1. Not an oversight, and
 *                              the surface says so by name.
 */
export const SIGNAL_PROBE_BINDING = Object.freeze({
  channel_hub: Object.freeze({
    "message-writes": Object.freeze([]),
    "channel-reads": Object.freeze(["database.primary"]),
    "realtime-dependencies": Object.freeze(["database.primary", "storage.attachments"]),
  }),
  reader: Object.freeze({
    "publication-writes": Object.freeze([]),
    "archive-reads": Object.freeze(["database.primary"]),
    "reference-dependencies": Object.freeze(["database.primary", "storage.media", "storage.private"]),
  }),
  showcase_wall: Object.freeze({
    "publication-writes": Object.freeze([]),
    "gallery-reads": Object.freeze(["database.primary"]),
    "media-dependencies": Object.freeze(["database.primary", "storage.media", "storage.private"]),
  }),
  hearth: Object.freeze({
    "prompt-writes": Object.freeze([]),
    "presence-reads": Object.freeze(["database.primary"]),
    "room-dependencies": Object.freeze(["database.primary"]),
  }),
  open_hours: Object.freeze({
    "cadence-writes": Object.freeze([]),
    "response-reads": Object.freeze(["database.primary"]),
    "schedule-dependencies": Object.freeze(["database.primary"]),
  }),
  discovery_loop: Object.freeze({
    "media-writes": Object.freeze([]),
    "feed-reads": Object.freeze(["database.primary"]),
    "media-dependencies": Object.freeze(["database.primary", "storage.media", "storage.private"]),
  }),
  collection_atlas: Object.freeze({
    "entry-writes": Object.freeze([]),
    "source-reads": Object.freeze(["database.primary"]),
    "source-dependencies": Object.freeze(["database.primary", "storage.media", "storage.private"]),
  }),
});

/**
 * The target keys bound to one declared signal, or the empty list.
 *
 * Total and fail-closed: an unknown recipe or an undeclared signal binds to
 * nothing, which renders `not_probed` rather than inventing a check.
 */
export function probeTargetsForSignal(recipeKey, signalKey) {
  const keys = SIGNAL_PROBE_BINDING[String(recipeKey || "")]?.[String(signalKey || "")] || [];
  return keys.map(getProbeTarget).filter(Boolean);
}

const PROBE_KEY_PATTERN = /^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$/;

export function isKnownProbeKey(key) {
  return PROBE_KEY_PATTERN.test(String(key || "")) && TARGET_BY_KEY.has(String(key));
}

/**
 * The row a runner inserts. Pure, so a test can assert the exact shape with no
 * database — and so the three-state shape the table's CHECK enforces is stated
 * once, here, rather than discovered at the first failed INSERT.
 */
export function buildProbeRow({
  probeKey,
  outcome,
  reason = null,
  latencyMs = null,
  now = new Date(),
  cadenceSeconds = PROBE_CADENCE_SECONDS,
  retentionDays = PROBE_RETENTION_DAYS,
  writerId,
  releaseId = null,
} = {}) {
  if (!isKnownProbeKey(probeKey)) return null;
  if (!Object.values(PROBE_OUTCOME).includes(outcome)) return null;
  const slot = slotFor(now, cadenceSeconds);
  if (!slot) return null;
  // The table refuses `available` with a reason and refuses anything else
  // without one. Mirrored here so a malformed observation is a null row rather
  // than a rejected INSERT repeating every five minutes forever — the same
  // reasoning `normalizeWriterId` records for the identity column.
  const isAvailable = outcome === PROBE_OUTCOME.AVAILABLE;
  const storedReason = isAvailable ? null : String(reason || PROBE_REASON.ERROR).slice(0, 80);
  if (!isAvailable && !storedReason) return null;
  const observed = now instanceof Date ? now : new Date(now);
  const duration = Number(latencyMs);
  return {
    probe_key: String(probeKey),
    tick_at: slot.toISOString(),
    writer_id: normalizeWriterId(writerId),
    observed_at: observed.toISOString(),
    outcome,
    reason: storedReason,
    latency_ms: Number.isFinite(duration) && duration >= 0 ? Math.round(duration) : null,
    cadence_seconds: cadenceSeconds,
    ...(releaseId ? { release_id: releaseId } : {}),
    retain_until: new Date(slot.getTime() + retentionDays * 86_400_000).toISOString(),
  };
}

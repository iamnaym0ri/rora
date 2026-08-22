// COMMAND PANEL V2 — Phase 7.1 §4. The platform heartbeat's vocabulary.
//
// Pure. No database, no clock of its own, no Verse. Everything a reader or a
// writer needs to agree on lives here so the two cannot drift apart, and so a
// contract test can drive the whole thing with no I/O.
//
// ─── THE CLAIM, NAMED ONCE ──────────────────────────────────────────────────
//
// §4.2: "at least one application instance alive" and "every expected instance
// alive" are different claims, and the reader's vocabulary must match the one
// chosen.
//
// THIS IS THE FIRST. Not by preference — the second is unanswerable in this
// repository. Nothing declares how many instances are expected: no replica
// count, no instance registry, no fleet declaration for a reader to compare
// against. So the token is `at_least_one_instance`, the prose beside it says
// so in words, and `AT_LEAST_ONE_INSTANCE_TEXT` is the only sentence any
// surface is allowed to render for it. A coverage answer that MEANT "at least
// one" while SOUNDING like "all of them" is the quiet overclaim this program
// exists to prevent.

/** The scheduled interval. 288 ticks/day per writer. */
export const HEARTBEAT_CADENCE_SECONDS = 300;

/** Matches the hourly operational rollup retention — the exact range the health surface can ask about. */
export const HEARTBEAT_RETENTION_DAYS = 400;

export const HEARTBEAT_CLAIM = Object.freeze({
  AT_LEAST_ONE_INSTANCE: "at_least_one_instance",
});

/** The one sentence a surface may render for the claim. Prose lives in the declaration, never in a token — 5d's rule. */
export const HEARTBEAT_CLAIM_TEXT = Object.freeze({
  [HEARTBEAT_CLAIM.AT_LEAST_ONE_INSTANCE]:
    "Each covered slot means at least one backend instance was alive and recorded it. It is not a claim that every running instance was alive.",
});

/**
 * Coverage attestation. THREE members, and the third is not a degraded first.
 *
 * `unattested` is what §4.5 demands: "If the heartbeat is missing or its read
 * fails, coverage is unavailable and every rule requiring coverage is
 * withdrawn. It must never become a healthy zero." A rule reads this token, not
 * a number, precisely so that "we do not know" cannot arithmetic itself into
 * "nothing was wrong".
 */
export const COVERAGE_ATTESTATION = Object.freeze({
  COMPLETE: "complete",
  INCOMPLETE: "incomplete",
  UNATTESTED: "unattested",
});

export const COVERAGE_REASON = Object.freeze({
  /** No tick has ever been retained. The launch state, and NOT a zero. */
  NEVER_REPORTED: "platform_heartbeat_never_reported",
  /** The store or its read failed. */
  READ_FAILED: "platform_heartbeat_read_failed",
  /**
   * The window begins before the earliest retained tick, so the earlier part of
   * it cannot be attested at all. Reporting a percentage here would render the
   * heartbeat's own youth as an outage.
   */
  STARTED_AFTER_WINDOW: "platform_heartbeat_started_after_window",
  /** The window is shorter than one slot, so there is nothing to attest yet. */
  WINDOW_SHORTER_THAN_CADENCE: "window_shorter_than_cadence",
  /** No window bounds were resolvable (an `all` window against an empty store). */
  WINDOW_UNRESOLVED: "coverage_window_unresolved",
  /**
   * The window is wider than one bounded read of the tick table can attest.
   *
   * A truncated read is a FAILED read, not a smaller one — Phase 3 made the same
   * call for rollups. Evaluating coverage from a partial slot list would
   * under-count covered slots and manufacture an outage out of a row limit,
   * which is the worst possible failure for the one surface whose job is to say
   * whether an absence is real.
   */
  WINDOW_EXCEEDS_READ_LIMIT: "coverage_window_exceeds_read_limit",
});

export const COVERAGE_ATTESTATION_TEXT = Object.freeze({
  [COVERAGE_ATTESTATION.COMPLETE]:
    "We recorded every check-in we expected in this period, so if nothing happened here, it really was quiet \u2014 not just unwatched.",
  [COVERAGE_ATTESTATION.INCOMPLETE]:
    "Some expected check-ins in this period were never recorded. Anything from those gaps is missing rather than zero.",
  [COVERAGE_ATTESTATION.UNATTESTED]:
    "We can't confirm we were watching for this whole period, so a quiet stretch here might just be a stretch nobody was recording.",
});

/**
 * Floor an instant to its cadence slot.
 *
 * The database enforces the same rule with a CHECK, and it enforces it because
 * of what happens without it: an unfloored wall clock gives every write its own
 * microsecond, `count(distinct tick_at)` counts WRITES rather than covered
 * slots, and coverage reads as complete no matter how many slots were missed.
 */
export function slotFor(instant, cadenceSeconds = HEARTBEAT_CADENCE_SECONDS) {
  // The explicit nullish guard is the same one `platformHeartbeatCoverage.asMs`
  // needs, for the same reason and found the same way: `new Date(null)` is the
  // EPOCH, not `Invalid Date`. Without it `slotFor(null)` answers
  // 1970-01-01T00:00:00Z — a perfectly valid-looking slot — and a caller that
  // passed nothing gets a tick fifty-six years in the past instead of a refusal.
  if (instant == null || instant === "") return null;
  const ms = instant instanceof Date ? instant.getTime() : new Date(instant).getTime();
  if (!Number.isFinite(ms)) return null;
  const cadence = Number(cadenceSeconds);
  if (!Number.isFinite(cadence) || cadence <= 0) return null;
  const seconds = Math.floor(ms / 1000);
  return new Date(Math.floor(seconds / cadence) * cadence * 1000);
}

/**
 * How many slots a window contains, counting only slots that have CLOSED.
 *
 * The in-flight slot is excluded deliberately. Including it would make the most
 * recent slot permanently "missed" — a coverage surface that is always slightly
 * red for a reason that has nothing to do with the platform.
 */
export function expectedSlots({ from, to, cadenceSeconds = HEARTBEAT_CADENCE_SECONDS }) {
  const cadenceMs = Number(cadenceSeconds) * 1000;
  // A slot counts only when it lies ENTIRELY inside the window, so `from` is
  // rounded UP and `to` is rounded DOWN.
  //
  // Flooring `from` was the first attempt and it is wrong in a way that only
  // shows on short windows: a window of [11:59, 12:00] would floor to the 11:55
  // slot and expect it, even though four of that slot's five minutes happened
  // before the window began. The window would then report a missed slot for a
  // minute it never covered.
  //
  // `to` is floored for the reason the header gives: the slot the window ends
  // inside has not closed, so it cannot be expected yet.
  const startSlot = slotFor(from, cadenceSeconds);
  const end = slotFor(to, cadenceSeconds);
  if (!startSlot || !end) return null;
  const fromMs = from instanceof Date ? from.getTime() : new Date(from).getTime();
  const start = startSlot.getTime() === fromMs ? startSlot.getTime() : startSlot.getTime() + cadenceMs;
  const count = Math.floor((end.getTime() - start) / cadenceMs);
  return count < 0 ? 0 : count;
}

/** The first slot that lies entirely inside a window. The counterpart of `expectedSlots`'s lower bound. */
export function firstSlotInWindow(from, cadenceSeconds = HEARTBEAT_CADENCE_SECONDS) {
  const startSlot = slotFor(from, cadenceSeconds);
  if (!startSlot) return null;
  const fromMs = from instanceof Date ? from.getTime() : new Date(from).getTime();
  return startSlot.getTime() === fromMs
    ? startSlot
    : new Date(startSlot.getTime() + cadenceSeconds * 1000);
}

const WRITER_ID_PATTERN = /^[a-z0-9][a-z0-9_.:-]{0,79}$/;
const RELEASE_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9_.:/-]{0,79}$/;

/**
 * Reduce any identity string to something the column's CHECK accepts.
 *
 * The mirror of the database constraint, applied here so an unexpected hostname
 * fails as a *sanitized* identity rather than as a rejected INSERT every five
 * minutes forever. A heartbeat writer that cannot write is the one failure mode
 * this whole design is supposed to make visible, so it must not be a failure
 * mode the writer creates for itself.
 */
export function normalizeWriterId(raw, fallback = "unknown-instance") {
  const cleaned = String(raw ?? "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_.:-]/g, "-")
    .replace(/^[^a-z0-9]+/, "")
    .slice(0, 80);
  return WRITER_ID_PATTERN.test(cleaned) ? cleaned : fallback;
}

export function normalizeReleaseId(raw) {
  const cleaned = String(raw ?? "").trim().slice(0, 80);
  if (!cleaned) return null;
  return RELEASE_ID_PATTERN.test(cleaned) ? cleaned : null;
}

/**
 * Resolve this process's writer identity from the deployment environment.
 *
 * Read in priority order, most specific first. A replica id distinguishes two
 * instances of one deployment, which is the distinction the composite key
 * exists to record; a deployment id alone would make two replicas collide on
 * the same (tick_at, writer_id) and silently under-count writers.
 *
 * The pid is appended so two processes on one host are two writers. It changes
 * on restart, which is correct: a restarted process IS a different process, and
 * pretending otherwise would let a crash-loop look like continuous coverage.
 */
export function resolveWriterIdentity(env = process.env, hostname = "") {
  const replica = env.RAILWAY_REPLICA_ID || env.RAILWAY_SERVICE_INSTANCE_ID || "";
  const deployment = env.RAILWAY_DEPLOYMENT_ID || env.RENDER_INSTANCE_ID || env.FLY_ALLOC_ID || "";
  const host = env.HOSTNAME || hostname || "";
  const base = String(replica || deployment || host || "local").slice(0, 60);
  const pid = Number(env.HEARTBEAT_PID ?? process.pid) || 0;
  return normalizeWriterId(`${base}.${pid}`);
}

export function resolveReleaseId(env = process.env) {
  return normalizeReleaseId(
    env.RAILWAY_GIT_COMMIT_SHA || env.RENDER_GIT_COMMIT || env.SOURCE_VERSION || env.RORA_RELEASE_ID || "",
  );
}

/** The row a writer inserts. Pure, so a test can assert the exact shape without a database. */
export function buildHeartbeatRow({
  now = new Date(),
  cadenceSeconds = HEARTBEAT_CADENCE_SECONDS,
  retentionDays = HEARTBEAT_RETENTION_DAYS,
  writerId,
  releaseId = null,
} = {}) {
  const slot = slotFor(now, cadenceSeconds);
  if (!slot) return null;
  const observed = now instanceof Date ? now : new Date(now);
  return {
    tick_at: slot.toISOString(),
    writer_id: normalizeWriterId(writerId),
    observed_at: observed.toISOString(),
    cadence_seconds: cadenceSeconds,
    ...(releaseId ? { release_id: releaseId } : {}),
    retain_until: new Date(slot.getTime() + retentionDays * 86_400_000).toISOString(),
  };
}

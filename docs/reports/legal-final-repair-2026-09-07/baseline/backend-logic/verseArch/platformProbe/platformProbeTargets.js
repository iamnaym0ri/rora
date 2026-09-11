// COMMAND PANEL V2 — Phase 7.2 §2.5 / §3.1. WHAT A PROBE ACTUALLY TOUCHES.
//
// ─── THE LIST OF THINGS A PROBE MUST NEVER DO, AND HOW EACH IS PREVENTED ────
//
// §2.5 enumerates them. They are not managed here by care; they are prevented
// by what this file is allowed to contain.
//
//   write content a member could see   Every runner below is a READ. There is
//                                      no write runner and `PROBE_SUBSTRATE`
//                                      has no member that would need one.
//   mutate state                       Same. `select`, `list`. No insert, no
//                                      update, no upsert, no remove.
//   consume a rate limit a real user   The runners speak to the substrate
//   needs                              DIRECTLY through the service-role
//                                      client. They never issue an HTTP
//                                      request to this application's own
//                                      routes, so no express rate limiter, no
//                                      session, and no CSRF token is involved.
//   trigger a notification             Nothing here touches a notification,
//                                      inbox or activity table.
//   appear in an activity feed         Same.
//   emit an `activity.request`         ── THE TRAP, and the structural answer.
//                                      `operationalTelemetryObserver` observes
//                                      EXPRESS RESPONSES. A probe that spoke to
//                                      its own backend over HTTP would be
//                                      observed, would emit `activity.request`,
//                                      and 5d's baselines would learn the
//                                      probe: every rate this surface computes
//                                      would acquire a denominator nobody
//                                      experienced, and the monitor would be
//                                      measuring itself.
//
//                                      So this module IMPORTS NOTHING FROM
//                                      `operationalTelemetry/` and makes no
//                                      request to its own app. A contract test
//                                      asserts both, by reading this file's
//                                      source — because the guard that works
//                                      against this class of defect is the one
//                                      that reads the literal text, as 7.1 §H9
//                                      found for the missing SELECT columns.
//
// ─── AND WHAT A GREEN PROBE DOES NOT MEAN ───────────────────────────────────
//
// The storage runners list a prefix that DOES NOT EXIST. An empty answer with
// no error proves the object-storage API answered; reading a real prefix would
// return member-uploaded object names for no additional evidence. The database
// runner reads the monitoring plane's own table for the same reason.
//
// The cost of that choice, stated rather than hidden: these probes prove the
// SUBSTRATE answered. They do not prove any particular product table's grants
// or policies are intact, and they cannot. `PROBE_CLAIM_TEXT` is the sentence
// that says so, and it is the only sentence a surface may render for them.

import { supabase } from "../../shared/db.js";
import { supabaseAdmin } from "../../shared/supabaseAdmin.js";
import {
  PROBE_OUTCOME,
  PROBE_REASON,
  PROBE_TARGET,
  PROBE_TIMEOUT_MS,
} from "./platformProbeContract.js";

/** A prefix no upload can ever occupy, so a successful list reads nothing about anybody. */
const UNOCCUPIED_PREFIX = "__rora_probe__";

/**
 * Run one thunk under a hard deadline.
 *
 * A hung substrate must not stall the cycle: without this, one unreachable
 * bucket would hold the other three probes hostage and the whole cadence would
 * drift, which turns a single dependency failure into platform-wide staleness.
 */
async function withDeadline(run, timeoutMs = PROBE_TIMEOUT_MS) {
  let timer = null;
  const timeout = new Promise((resolve) => {
    // DELIBERATELY NOT `unref`'d, unlike the cadence timer in the runner. An
    // unref'd deadline can be skipped when nothing else holds the event loop,
    // so the race would never settle and the caller would await a hung
    // substrate forever — the exact failure this deadline exists to prevent.
    // `clearTimeout` in the `finally` below is what keeps it from holding the
    // process open on the happy path.
    timer = setTimeout(() => resolve({ timedOut: true }), timeoutMs);
  });
  try {
    return await Promise.race([run().then((value) => ({ value })), timeout]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/** The database and PostgREST answered. A bounded read; zero rows is still an answer. */
async function probeDatabase({ db }) {
  const { error } = await db.from("platform_heartbeats").select("tick_at").limit(1);
  return error ? { ok: false, reason: PROBE_REASON.ERROR } : { ok: true };
}

/** The object-storage API answered for this bucket. Lists a prefix that cannot exist. */
function probeBucket(bucket) {
  return async ({ storage }) => {
    const { error } = await storage.from(bucket).list(UNOCCUPIED_PREFIX, { limit: 1 });
    return error ? { ok: false, reason: PROBE_REASON.ERROR } : { ok: true };
  };
}

/** The runner for each declared target key. A target with no runner is `not_configured`, never invented. */
export const PROBE_RUNNER = Object.freeze({
  "database.primary": probeDatabase,
  "storage.media": probeBucket("rora-media"),
  "storage.private": probeBucket("rora-resource-private"),
  "storage.attachments": probeBucket("channel-hub-attachments"),
});

/**
 * Execute one declared target and return an OBSERVATION, never a throw.
 *
 * `degraded` is a real outcome and not a soft failure: a substrate that answers
 * past its declared `slowMs` has told you something an owner can act on before
 * it stops answering at all. Collapsing it into `available` would throw away
 * the only early warning this plane has; collapsing it into `unavailable` would
 * page someone for a slow list call.
 */
export async function runProbeTarget(target, {
  db = supabase,
  storage = supabaseAdmin.storage,
  now = () => Date.now(),
  timeoutMs = PROBE_TIMEOUT_MS,
} = {}) {
  const runner = PROBE_RUNNER[target?.key];
  if (typeof runner !== "function") {
    return { probeKey: target?.key ?? null, outcome: PROBE_OUTCOME.UNAVAILABLE, reason: PROBE_REASON.NOT_CONFIGURED, latencyMs: null };
  }
  const startedAt = now();
  let raced;
  try {
    raced = await withDeadline(() => runner({ db, storage }), timeoutMs);
  } catch {
    return { probeKey: target.key, outcome: PROBE_OUTCOME.UNAVAILABLE, reason: PROBE_REASON.THREW, latencyMs: Math.max(0, now() - startedAt) };
  }
  const latencyMs = Math.max(0, now() - startedAt);
  if (raced?.timedOut) {
    return { probeKey: target.key, outcome: PROBE_OUTCOME.UNAVAILABLE, reason: PROBE_REASON.TIMEOUT, latencyMs };
  }
  const result = raced?.value;
  if (!result?.ok) {
    return { probeKey: target.key, outcome: PROBE_OUTCOME.UNAVAILABLE, reason: result?.reason || PROBE_REASON.ERROR, latencyMs };
  }
  if (Number.isFinite(target.slowMs) && latencyMs > target.slowMs) {
    return { probeKey: target.key, outcome: PROBE_OUTCOME.DEGRADED, reason: PROBE_REASON.SLOW, latencyMs };
  }
  return { probeKey: target.key, outcome: PROBE_OUTCOME.AVAILABLE, reason: null, latencyMs };
}

/** Every declared target, run concurrently. One slow substrate does not delay the others. */
export async function runProbeCycle(options = {}) {
  return Promise.all(PROBE_TARGET.map((target) => runProbeTarget(target, options)));
}

// KNOWN-CONTENT ADMISSION STAGE — pipeline L1 / D2-L5 (CHILD-SAFETY-L1)
// ============================================================================
// One synchronous stage, run on the bytes in memory BEFORE anything is
// reserved or written in a media bucket, and therefore before the
// asynchronous nudity check (pipeline L2 / D2-L1, Vision via
// moderation_media_jobs), a thumbnailer, the Media Gateway or any cache.
//
//   image / animated image / video  → every enabled matcher, in parallel
//     any match   → match handling (matchHandling.js), then the generic
//                   refusal `invalid_media_bytes` (the same answer as any byte
//                   refusal: nothing tells the uploader which check fired)
//     any error   → hold: `media_upload_transient` (503, Retry-After), the
//                   bytes are dropped, nothing is staged; a retry rescans
//     all no_match → continue to staging
//   other classes (audio, pdf, text) → not sent (Shield scans images and videos)
//
// Readiness (fail closed): at least one enabled matcher AND a valid evidence
// public key (a match must be preservable) AND the private evidence bucket.
// Not ready → every image and video upload holds. There is no setting, flag,
// mode or per-Verse option that skips this stage.
//
// It composes the matcher registry and the reporter; it is the only module
// that imports both.
import { logger } from "../../shared/logger.js";
import { mediaError } from "../../shared/mediaErrors.js";
import { supabaseAdmin } from "../../shared/supabaseAdmin.js";
import { KNOWN_CONTENT_ENV, MATCH_STATUS, SCANNED_CLASSES, aggregateMatchResults, assertMatchResult } from "./contract.js";
import { createMatcherRegistry } from "./matchers/index.js";
import { activeReporter } from "./reporters/index.js";
import { loadEvidencePublicKey } from "./evidenceSeal.js";
import { alertAddress, createMatchHandler, EVIDENCE_BUCKET } from "./matchHandling.js";
import { createKnownContentHealth } from "./health.js";

const BUCKET_CHECK_TTL_MS = 60_000;

export function knownContentBlocked() {
  return mediaError("invalid_media_bytes", { knownContent: "blocked" });
}

export function knownContentHeld() {
  return mediaError("media_upload_transient", { knownContent: "held" });
}

export function createKnownContentStage({
  env = process.env,
  registry = createMatcherRegistry({ env }),
  reporter = activeReporter(),
  db = supabaseAdmin,
  handleMatch = null,
  health = createKnownContentHealth({ env }),
  log = logger,
  now = () => Date.now(),
} = {}) {
  const onMatch = handleMatch || createMatchHandler({ env, db, reporter, log });
  let bucketCheckedAt = 0;
  let bucketReady = false;

  // The evidence store: the private bucket AND the recording functions and the
  // database fallback (an unapplied migration 01 or 04 holds uploads instead of
  // failing at match time). Checked together, cached for a minute.
  async function evidenceStoreReady() {
    if (now() - bucketCheckedAt < BUCKET_CHECK_TTL_MS) return bucketReady;
    try {
      const { data, error } = await db.storage.getBucket(EVIDENCE_BUCKET);
      const probe = error ? { error } : await db.rpc("known_content_evidence_store_ready_v1");
      bucketReady = !error && data?.public === false && !probe?.error && probe?.data === true;
    } catch {
      bucketReady = false;
    }
    bucketCheckedAt = now();
    return bucketReady;
  }

  async function readiness() {
    if (!registry.enabled.length) return { ready: false, reason: "no_enabled_matchers" };
    const key = loadEvidencePublicKey(env);
    if (!key.key) return { ready: false, reason: key.reason };
    // iMac review PS-SAFE-API-712: a match must reach the owner, so the alert
    // route is a readiness requirement, not a recommendation.
    if (!alertAddress(env)) return { ready: false, reason: "alert_route_absent" };
    if (!(await evidenceStoreReady())) return { ready: false, reason: "evidence_store_unavailable" };
    return { ready: true, reason: null };
  }

  async function admit({ bytes, mime, mediaClass, uploaderUserId, context = {} }) {
    if (!SCANNED_CLASSES.has(String(mediaClass || ""))) return { scanned: false, reason: "class_not_scanned" };
    if (!Buffer.isBuffer(bytes) || !bytes.length) throw knownContentHeld();

    const ready = await readiness();
    health.setReadiness(ready);
    if (!ready.ready) {
      health.recordNotReady(ready.reason);
      log.warn({ context: "knownContent.admission", reason: ready.reason }, "Known-content check not ready; upload held");
      throw knownContentHeld();
    }

    const started = now();
    const results = await Promise.all(registry.enabled.map(async (matcher) => {
      try {
        return assertMatchResult(await matcher.match(bytes, { mime, mediaClass }), matcher.id);
      } catch {
        return { status: MATCH_STATUS.ERROR, provider: matcher.id, reason: "matcher_contract_violation", matchRef: null };
      }
    }));
    const outcome = aggregateMatchResults(results);
    const latencyMs = now() - started;
    const firstError = results.find((r) => r.status === MATCH_STATUS.ERROR);
    health.recordScan({ ok: outcome.status !== MATCH_STATUS.ERROR, latencyMs, reason: firstError?.reason || outcome.reason || null });

    if (outcome.status === MATCH_STATUS.MATCH) {
      try {
        await onMatch({ bytes, mime, mediaClass, uploaderUserId, context, matches: outcome.matches });
      } catch {
        log.error({ context: "knownContent.admission" }, "Known-content match handler failed; upload stays blocked");
      }
      throw knownContentBlocked();
    }
    if (outcome.status !== MATCH_STATUS.NO_MATCH) {
      log.warn({ context: "knownContent.admission", reason: firstError?.reason || outcome.reason, providers: results.map((r) => r.provider) },
        "Known-content check failed; upload held");
      throw knownContentHeld();
    }
    return { scanned: true, providers: results.map((r) => r.provider), latencyMs };
  }

  function healthSnapshot() {
    const key = loadEvidencePublicKey(env);
    const configuredReady = registry.enabled.length > 0 && Boolean(key.key) && Boolean(alertAddress(env));
    const snapshot = health.snapshot(() => registry.describe());
    if (!configuredReady) {
      snapshot.state = "holding";
      snapshot.reason = !registry.enabled.length ? "no_enabled_matchers" : !key.key ? key.reason : "alert_route_absent";
    }
    snapshot.configuration = {
      enabledMatchers: registry.enabled.length,
      evidenceKey: key.key ? "present" : key.reason,
      evidenceStore: bucketCheckedAt ? (bucketReady ? "ready" : "unavailable") : "unchecked",
      alertRoute: alertAddress(env) ? "present" : "absent",
    };
    return snapshot;
  }

  return Object.freeze({ admit, healthSnapshot });
}

let defaultStage = null;

function stage() {
  defaultStage ||= createKnownContentStage();
  return defaultStage;
}

/**
 * TEST SEAM. Replaces the process-wide stage for a test file (pass null to
 * restore). No environment value, setting or route reaches it: only in-process
 * test code can call it, a source contract (tests/childSafetyL1Wiring.test.mjs)
 * proves no backend source outside tests/ does, and it refuses outright when
 * NODE_ENV is production.
 */
export function __setKnownContentStageForTests(replacement) {
  if (String(process.env.NODE_ENV || "").toLowerCase() === "production") {
    throw new Error("known-content test seam refused in production");
  }
  defaultStage = replacement;
}

/** A stage that clears every upload, for tests of OTHER behaviour (never used by production code). */
export function __passThroughKnownContentStageForTests() {
  return Object.freeze({
    admit: async ({ mediaClass } = {}) => ({ scanned: SCANNED_CLASSES.has(String(mediaClass || "")), providers: ["test-pass-through"], latencyMs: 0 }),
    healthSnapshot: () => ({ state: "test" }),
  });
}

/**
 * The production entry point: every upload path calls this with the prepared
 * bytes before staging them. Throws the generic refusal or the hold; returns
 * when the bytes may continue.
 */
export function admitKnownContent(args) {
  return stage().admit(args);
}

/** The compact summary each platform heartbeat tick carries (public-safe). */
export function knownContentHeartbeatSummary() {
  try {
    const snap = stage().healthSnapshot();
    return {
      state: snap.state,
      ...(snap.reason ? { reason: snap.reason } : {}),
      enabledMatchers: snap.configuration?.enabledMatchers ?? null,
      scans: snap.window?.scans ?? 0,
      successRate: snap.window?.successRate ?? null,
      p95Ms: snap.window?.p95Ms ?? null,
      holds: snap.holds || {},
    };
  } catch {
    return { state: "unavailable" };
  }
}

/** The /health block (public-safe; see health.js). */
export function getKnownContentHealth() {
  try {
    return stage().healthSnapshot();
  } catch {
    return { state: "unavailable" };
  }
}

// KNOWN-CONTENT ADMISSION STAGE — pipeline L1 / D2-L5 (CHILD-SAFETY-L1)
// ============================================================================
// One synchronous stage, run on the bytes in memory BEFORE anything is
// reserved or written in a media bucket, and therefore before the
// asynchronous nudity check (pipeline L2 / D2-L1, Vision via
// moderation_media_jobs), a thumbnailer, the Media Gateway or any cache.
//
//   Only types on the explicit scan list (parts/scanPlan.js) are admitted;
//   anything else is refused (`unsupported_media_type`). CS-1 (PS-SAFE-API-906):
//     image          the file itself
//     video          the file itself AND every cover picture the container carries
//     pdf            every embedded image (drawn or not) AND every rendered page
//     audio          every embedded picture (the sound itself carries no image)
//     text           no image; one that embeds a data: image is refused
//   Parts are extracted in an isolated worker (parts/extractParts.js) with
//   time, memory, page and image limits; over a limit → `file_too_large_to_check`.
//   Every image (the file and each part) goes to every enabled matcher:
//     any match   → match handling (matchHandling.js) on the WHOLE ORIGINAL
//                   upload (the PDF, audio or video bytes are what is sealed),
//                   then the generic refusal `invalid_media_bytes` (the same
//                   answer as any byte refusal: nothing tells the uploader
//                   which check fired)
//     any error   → hold: `media_upload_transient` (503, Retry-After), the
//                   bytes are dropped, nothing is staged; a retry rescans
//     all no_match → continue to staging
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
import { MATCH_STATUS, aggregateMatchResults, assertMatchResult } from "./contract.js";
import { PART_SCAN_CONCURRENCY, scanPlanFor, textEmbedsImage } from "./parts/scanPlan.js";
import { extractParts as defaultExtractParts } from "./parts/extractParts.js";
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

// CS-1 refusals of the file itself (before or instead of any scan). None says
// which layer looked; `knownContent: "refused"` marks them for callers that map errors.
const PART_REFUSALS = Object.freeze({
  too_large_to_check: () => mediaError("file_too_large_to_check", { knownContent: "refused" }),
  unsupported: () => mediaError("unsupported_media_type", { knownContent: "refused" }),
  invalid: () => mediaError("invalid_media_bytes", { knownContent: "refused" }),
});

export function createKnownContentStage({
  env = process.env,
  registry = createMatcherRegistry({ env }),
  reporter = activeReporter(),
  db = supabaseAdmin,
  handleMatch = null,
  health = createKnownContentHealth({ env }),
  log = logger,
  now = () => Date.now(),
  extractParts = defaultExtractParts,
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

  // Every enabled matcher on one image; a malformed answer counts as an error.
  async function scanImage(imageBytes, imageMime, imageClass) {
    return Promise.all(registry.enabled.map(async (matcher) => {
      try {
        return assertMatchResult(await matcher.match(imageBytes, { mime: imageMime, mediaClass: imageClass }), matcher.id);
      } catch {
        return { status: MATCH_STATUS.ERROR, provider: matcher.id, reason: "matcher_contract_violation", matchRef: null };
      }
    }));
  }

  async function admit({ bytes, mime, mediaClass, uploaderUserId, context = {} }) {
    const plan = scanPlanFor(mime);
    if (!plan) throw PART_REFUSALS.unsupported();
    if (!Buffer.isBuffer(bytes) || !bytes.length) throw knownContentHeld();
    if (plan === "text") {
      if (textEmbedsImage(bytes)) throw PART_REFUSALS.unsupported();
      return { scanned: false, reason: "no_image_content" };
    }

    const ready = await readiness();
    health.setReadiness(ready);
    if (!ready.ready) {
      health.recordNotReady(ready.reason);
      log.warn({ context: "knownContent.admission", reason: ready.reason }, "Known-content check not ready; upload held");
      throw knownContentHeld();
    }

    // What is sent: the file itself (images, video frames) and its parts.
    const items = [];
    if (plan === "direct" || plan === "video") items.push({ bytes, mime, mediaClass: String(mediaClass || (plan === "video" ? "video" : "image")), part: null });
    if (plan === "video" || plan === "pdf" || plan === "audio") {
      const extracted = await extractParts({ bytes, kind: plan, mime });
      if (extracted.outcome !== "parts") {
        if (extracted.outcome === "unavailable") {
          log.warn({ context: "knownContent.admission", plan }, "Parts worker unavailable; upload held");
          throw knownContentHeld();
        }
        log.info({ context: "knownContent.admission", plan, outcome: extracted.outcome }, "Upload refused before scanning");
        throw (PART_REFUSALS[extracted.outcome] || PART_REFUSALS.invalid)();
      }
      for (const part of extracted.parts) items.push({ bytes: part.bytes, mime: part.mime, mediaClass: "image", part: { kind: part.kind, index: part.index } });
    }
    if (!items.length) return { scanned: true, providers: [], parts: 0, latencyMs: 0 };

    const started = now();
    const scans = [];
    for (let i = 0; i < items.length; i += PART_SCAN_CONCURRENCY) {
      const batch = items.slice(i, i + PART_SCAN_CONCURRENCY);
      const answers = await Promise.all(batch.map((item) => scanImage(item.bytes, item.mime, item.mediaClass)));
      batch.forEach((item, k) => scans.push({ item, results: answers[k] }));
      // A match anywhere decides the upload; nothing further is sent.
      if (answers.some((results) => results.some((r) => r.status === MATCH_STATUS.MATCH))) break;
    }
    const latencyMs = now() - started;
    const outcomes = scans.map(({ item, results }) => ({ item, results, outcome: aggregateMatchResults(results) }));
    const firstError = outcomes.flatMap((o) => o.results).find((r) => r.status === MATCH_STATUS.ERROR);
    const matched = outcomes.find((o) => o.outcome.status === MATCH_STATUS.MATCH);
    const failed = outcomes.find((o) => o.outcome.status !== MATCH_STATUS.NO_MATCH && o.outcome.status !== MATCH_STATUS.MATCH);
    health.recordScan({ ok: !failed || Boolean(matched), latencyMs, reason: firstError?.reason || failed?.outcome.reason || null });

    if (matched) {
      // The WHOLE ORIGINAL upload goes through match handling (sealed as evidence), whichever part matched.
      try {
        await onMatch({ bytes, mime, mediaClass, uploaderUserId,
          context: matched.item.part ? { ...context, part: matched.item.part } : context, matches: matched.outcome.matches });
      } catch {
        log.error({ context: "knownContent.admission" }, "Known-content match handler failed; upload stays blocked");
      }
      throw knownContentBlocked();
    }
    if (failed) {
      log.warn({ context: "knownContent.admission", reason: firstError?.reason || failed.outcome.reason, providers: failed.results.map((r) => r.provider), parts: items.length - 1 },
        "Known-content check failed; upload held");
      throw knownContentHeld();
    }
    // CS-1 chunk 2b (PS-SAFE-API-906): the cleared part images go back to the caller, which stores them as
    // transient scan inputs for pipeline L2 (scanPartStore.js). Only cleared parts are ever returned.
    const scanParts = items.filter((i) => i.part).map((i) => Object.freeze({ bytes: i.bytes, mime: i.mime, kind: i.part.kind, index: i.part.index }));
    return { scanned: true, providers: registry.enabled.map((m) => m.id), parts: scanParts.length, latencyMs,
      ...(scanParts.length ? { scanParts: Object.freeze(scanParts) } : {}) };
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
    admit: async ({ mime } = {}) => ({ scanned: ["direct", "video", "pdf", "audio"].includes(scanPlanFor(mime)), providers: ["test-pass-through"], latencyMs: 0 }),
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

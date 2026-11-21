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
import crypto from "node:crypto";
import { logger } from "../../shared/logger.js";
import { mediaError } from "../../shared/mediaErrors.js";
import { supabaseAdmin } from "../../shared/supabaseAdmin.js";
import { MATCH_STATUS, aggregateMatchResults, assertMatchResult, matcherScans } from "./contract.js";
import { PART_SCAN_CONCURRENCY, scanPlanFor, textEmbedsImage } from "./parts/scanPlan.js";
import { extractParts as defaultExtractParts } from "./parts/extractParts.js";
import { createMatcherRegistry } from "./matchers/index.js";
import { activeReporter } from "./reporters/index.js";
import { loadEvidencePublicKey } from "./evidenceSeal.js";
import { alertAddress, createMatchHandler, EVIDENCE_BUCKET } from "./matchHandling.js";
import { createMatchFence } from "./matchFence.js";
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
/** How long a same-owner clearance is reused (CS-6 item 3); a newer known match always voids it. */
export const CLEARANCE_MAX_AGE_SECONDS = 24 * 3600;

const PART_REFUSALS = Object.freeze({
  too_large_to_check: () => mediaError("file_too_large_to_check", { knownContent: "refused" }),
  unsupported: () => mediaError("unsupported_media_type", { knownContent: "refused" }),
  invalid: () => mediaError("invalid_media_bytes", { knownContent: "refused" }),
});

export function createKnownContentStage({
  env = process.env,
  registry = createMatcherRegistry({ env }),
  reporter = activeReporter({ env }),
  db = supabaseAdmin,
  handleMatch = null,
  health = createKnownContentHealth({ env }),
  log = logger,
  now = () => Date.now(),
  extractParts = defaultExtractParts,
  verdictCache = true,
  spoolDir = null,
  matchFence = null,
} = {}) {
  const onMatch = handleMatch || createMatchHandler({ env, db, reporter, log, spoolDir });
  // Review R3-A (iMac #1517): every known match is visible to admission before any clearance is reused. The
  // database answers for recorded, indexed and fallback-held matches; this fence for the rest (matchFence.js).
  const fence = matchFence || createMatchFence({ db, env, spoolDir });

  // CS-6 item 3 (PS-SAFE-API-912; migration PLATFORM_SWEEP 16): verdicts remembered by the server's sha256 of the
  // exact bytes. A known match is blocked without asking any matcher, and still goes through match handling. A
  // clearance is reused only for the same owner, the same matcher set and at most CLEARANCE_MAX_AGE_SECONDS. Every
  // cache call that fails means "scan": the cache can only skip work, never a check that has not passed.
  // PS-SAFE-API-759 (iMac #2152): a matcher with a runtime generation (PhotoDNA: its pinned hasher bundle) is named
  // with it, so a clearance recorded under one generation is never reused under another. Arachnid has none: its
  // matcher set, and so every existing clearance, is unchanged.
  const matcherName = (m) => {
    const generation = typeof m.generation === "function" ? m.generation() : null;
    return generation ? `${String(m.id)}@${String(generation)}` : String(m.id);
  };
  const matcherSet = () => `v1:${registry.enabled.map(matcherName).sort().join(",")}`;
  // REFINEMENT List 01 S1: every verdict also carries `matchers`, the exact set its clearances are recorded under
  // (with any generation). The provider GIF recorder (migration 31) looks the clearance up by that string; ids alone
  // (`providers`) miss it as soon as PhotoDNA is enabled, and every picker GIF send was refused.
  // ...and a remembered clearance (the owner's own, or a forward's source) is reused only while EVERY enabled matcher
  // that scans these items reports ready. A matcher that is loading, failed its self-check or is partially
  // configured means "scan" (and its error then holds the upload). Matchers that do not scan the items' classes
  // (an image-only matcher for a video's own bytes is still asked for its frames) do not decide it.
  const reuseReady = (list) => registry.enabled.every((m) => !list.some((item) => matcherScans(m, item.mediaClass))
    || typeof m.status !== "function" || m.status()?.state === "ready");
  const digestOf = (b) => crypto.createHash("sha256").update(b).digest("hex");
  // True, false, or null when the database could not answer.
  async function priorMatch(digest) {
    try {
      const { data, error } = await db.rpc("known_content_prior_match_v1", { p_sha256: digest });
      return error ? null : data === true;
    } catch { return null; }
  }
  // Review R3 (iMac #1500): every digest of the upload (the file and each part) at once; the bulk form, then the
  // single-digest form. Review R3-A (#1517): null when the database could not answer for every digest: the matchers
  // are then asked and NO clearance is reused (a failed lookup can never let a reuse through).
  async function priorMatches(digests) {
    if (!verdictCache || !digests.length) return null;
    const unique = [...new Set(digests)].slice(0, 200);
    if (unique.length < new Set(digests).size) return null;
    try {
      const { data, error } = await db.rpc("known_content_prior_matches_v1", { p_sha256s: unique });
      if (!error && Array.isArray(data)) {
        return new Set(data.map((row) => (typeof row === "string" ? row : row?.known_content_prior_matches_v1)).filter((d) => /^[a-f0-9]{64}$/.test(String(d))));
      }
    } catch { /* fall back below */ }
    const known = new Set();
    for (const digest of unique) {
      const answer = await priorMatch(digest);
      if (answer === null) return null;
      if (answer) known.add(digest);
    }
    return known;
  }
  async function clearedDigests(owner, digests, maxAgeSeconds = CLEARANCE_MAX_AGE_SECONDS) {
    if (!verdictCache || !Number.isSafeInteger(Number(owner)) || Number(owner) <= 0 || !digests.length) return new Set();
    try {
      const { data, error } = await db.rpc("known_content_clearances_v1", { p_owner: Number(owner), p_sha256s: [...new Set(digests)],
        p_matchers: matcherSet(), p_max_age_seconds: maxAgeSeconds });
      if (error || !Array.isArray(data)) return new Set();
      return new Set(data.map((row) => (typeof row === "string" ? row : row?.known_content_clearances_v1)).filter((d) => /^[a-f0-9]{64}$/.test(String(d))));
    } catch { return new Set(); }
  }
  async function recordClearances(owner, digests) {
    if (!verdictCache || !Number.isSafeInteger(Number(owner)) || Number(owner) <= 0 || !digests.length) return;
    try {
      await db.rpc("record_known_content_clearances_v1", { p_owner: Number(owner), p_sha256s: [...new Set(digests)].slice(0, 200), p_matchers: matcherSet() });
    } catch { /* a missed clearance only means the next identical upload is scanned again */ }
  }
  let bucketCheckedAt = 0;
  let bucketReady = false;
  // PS-MON-API-062: when readiness was last computed (by an admission or the /health background refresh).
  let readinessCheckedAt = 0;
  let readinessRefresh = null;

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

  // Every enabled matcher that scans the item's class, on each item of ONE upload's batch; a malformed answer
  // counts as an error. Round 2.2.6 S-02: a matcher with `matchMany` gets the batch in one call (PhotoDNA sends up
  // to 5 hashes per request); the batch never mixes uploads. An item no matcher scans holds (aggregation).
  const violation = (matcher) => ({ status: MATCH_STATUS.ERROR, provider: matcher.id, reason: "matcher_contract_violation", matchRef: null });
  async function scanBatch(batch) {
    const perItem = batch.map(() => new Array(registry.enabled.length));
    await Promise.all(registry.enabled.map(async (matcher, mi) => {
      const indexes = batch.map((item, k) => (matcherScans(matcher, item.mediaClass) ? k : -1)).filter((k) => k >= 0);
      if (!indexes.length) return;
      const put = (k, answer) => { try { perItem[k][mi] = assertMatchResult(answer, matcher.id); } catch { perItem[k][mi] = violation(matcher); } };
      const started = now();
      if (typeof matcher.matchMany === "function") {
        let answers = null;
        try { answers = await matcher.matchMany(indexes.map((k) => ({ bytes: batch[k].bytes, mime: batch[k].mime, mediaClass: batch[k].mediaClass }))); } catch { answers = null; }
        indexes.forEach((k, j) => put(k, Array.isArray(answers) && answers.length === indexes.length ? answers[j] : null));
      } else {
        await Promise.all(indexes.map(async (k) => {
          try { put(k, await matcher.match(batch[k].bytes, { mime: batch[k].mime, mediaClass: batch[k].mediaClass })); } catch { perItem[k][mi] = violation(matcher); }
        }));
      }
      // PhotoDNA switch-on: this provider's own latency and outcome reasons for /health (never a match count).
      try { health.recordProviderBatch?.(matcher.id, { latencyMs: now() - started, answers: indexes.map((k) => perItem[k][mi]) }); } catch { /* observability only */ }
    }));
    return perItem.map((results) => results.filter(Boolean));
  }

  // `reuse: false` (CS-6 item 5, the re-check of stored media): every matcher is asked; no clearance and no forward
  // reuse applies. A known prior match still blocks, as for any admission.
  async function admit({ bytes, mime, mediaClass, uploaderUserId, context = {}, reuseFrom = null, reuse = true }) {
    const plan = scanPlanFor(mime);
    if (!plan) throw PART_REFUSALS.unsupported();
    if (!Buffer.isBuffer(bytes) || !bytes.length) throw knownContentHeld();
    if (plan === "text") {
      if (textEmbedsImage(bytes)) throw PART_REFUSALS.unsupported();
      return { scanned: false, reason: "no_image_content" };
    }

    const ready = await readiness();
    health.setReadiness(ready);
    readinessCheckedAt = now();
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

    // CS-6 item 3: the same bytes already sealed as a known match are blocked at once, for any uploader (the
    // answer is the same generic refusal), and handled again for THIS upload: evidence, suspension, case, alert.
    // Review R3: the file AND each of its parts, so bytes matched inside another file are known here too.
    for (const item of items) item.sha256 = digestOf(item.bytes);
    const wholeDigest = digestOf(bytes);
    const digests = [wholeDigest, ...items.map((item) => item.sha256)];
    async function blockAsPriorMatch(known) {
      // The upload now contains a known match, so its own bytes are one too (non-test): fenced before handling.
      fence.add([wholeDigest, ...known]);
      const hit = items.find((item) => known.has(item.sha256));
      try {
        await onMatch({ bytes, mime, mediaClass, uploaderUserId,
          context: { ...context, priorMatch: true, ...(hit?.part ? { part: hit.part } : {}) },
          matches: [{ provider: "rora_prior_match", matchRef: { classification: "prior_match" } }],
          matchedSha256s: [...known].filter((d) => d !== wholeDigest) });
      } catch {
        log.error({ context: "knownContent.admission" }, "Known-content match handler failed; upload stays blocked");
      }
      throw knownContentBlocked();
    }
    const lookup = await priorMatches(digests);
    const known = new Set([...(lookup || []), ...digests.filter((d) => fence.has(d))]);
    if (known.size) await blockAsPriorMatch(known);
    // Review R3-A (iMac #1517): a clearance is reused only when the database answered the lookup above AND every
    // outstanding durable match record (bucket pending folder, local spool) was read into the fence and names none
    // of these bytes. A record that does name them makes this upload a known match; an unreadable one means scan.
    async function reuseConfirmed() {
      if (lookup === null || !(await fence.refresh())) return false;
      const fenced = digests.filter((d) => fence.has(d));
      if (fenced.length) await blockAsPriorMatch(new Set(fenced));
      return true;
    }
    // CS-6 item 4 (forward reuse; coordinator decision 31 Oct): a forward of a released source the forwarder can
    // already see, whose bytes the caller proved are exactly the source's stored object (media_upload_stages:
    // owner, digest, published), reuses the SOURCE owner's clearance for those bytes: the derived clearance the
    // source's own upload recorded after its matcher check (recordDerivedClearance). Same matcher set, same
    // window as any clearance, never past a prior match (checked above); images only (a file with parts needs
    // its own registered part set). No clearance is recorded for the forwarder, so a forward of a forward is
    // checked again. A miss, or any failure, means the ordinary check below.
    const mayReuse = reuse && reuseReady(items);
    if (reuse && !mayReuse) log.info({ context: "knownContent.admission", reason: "matcher_not_ready" }, "Known-content clearance not reused: a matcher is not ready");
    if (mayReuse && reuseFrom && plan === "direct" && items.length === 1 && lookup !== null) {
      const source = Number(reuseFrom.ownerId);
      if ((await clearedDigests(source, [items[0].sha256])).has(items[0].sha256) && (await reuseConfirmed())) {
        log.info({ context: "knownContent.admission", reusedFrom: "released_source" }, "Known-content verdict reused for a forward");
        return { scanned: true, providers: registry.enabled.map((m) => m.id), matchers: matcherSet(), parts: 0, latencyMs: 0, reused: 1, reusedFrom: "released_source" };
      }
    }
    const cleared = !mayReuse || lookup === null ? new Set() : await clearedDigests(uploaderUserId, items.map((item) => item.sha256));
    if (cleared.size && !(await reuseConfirmed())) cleared.clear();
    const toScan = items.filter((item) => !cleared.has(item.sha256));
    const scanPartsOf = () => items.filter((i) => i.part).map((i) => Object.freeze({ bytes: i.bytes, mime: i.mime, kind: i.part.kind, index: i.part.index }));
    if (!toScan.length) {
      const reused = scanPartsOf();
      return { scanned: true, providers: registry.enabled.map((m) => m.id), matchers: matcherSet(), parts: reused.length, latencyMs: 0, reused: items.length,
        ...(reused.length ? { scanParts: Object.freeze(reused) } : {}) };
    }

    const started = now();
    const scans = [];
    for (let i = 0; i < toScan.length; i += PART_SCAN_CONCURRENCY) {
      const batch = toScan.slice(i, i + PART_SCAN_CONCURRENCY);
      const answers = await scanBatch(batch);
      batch.forEach((item, k) => scans.push({ item, results: answers[k] }));
      // A match anywhere decides the upload; nothing further is sent.
      if (answers.some((results) => results.some((r) => r.status === MATCH_STATUS.MATCH))) break;
    }
    const latencyMs = now() - started;
    const outcomes = scans.map(({ item, results }) => ({ item, results, outcome: aggregateMatchResults(results) }));
    const firstError = outcomes.flatMap((o) => o.results).find((r) => r.status === MATCH_STATUS.ERROR);
    const matchedOutcomes = outcomes.filter((o) => o.outcome.status === MATCH_STATUS.MATCH);
    const failed = outcomes.find((o) => o.outcome.status !== MATCH_STATUS.NO_MATCH && o.outcome.status !== MATCH_STATUS.MATCH);
    health.recordScan({ ok: !failed || matchedOutcomes.length > 0, latencyMs, reason: firstError?.reason || failed?.outcome.reason || null });

    if (matchedOutcomes.length) {
      // Review R3-B (iMac #1517): EVERY item the completed batch matched counts (no further batch is sent). An item
      // is a real match when any matcher's match on it is not the vendor's test classification; only real matches'
      // digests are fenced and indexed (a vendor test image never counts), and the upload is a vendor test only when
      // every match on every item is one. The lead item (context.part) is the first real match.
      const isReal = (o) => o.outcome.matches.some((m) => m?.matchRef?.test !== true);
      const real = matchedOutcomes.filter(isReal);
      const lead = real[0] || matchedOutcomes[0];
      const realDigests = [...new Set(real.map((o) => o.item.sha256))];
      if (real.length) fence.add([wholeDigest, ...realDigests]);
      // The WHOLE ORIGINAL upload goes through match handling (sealed as evidence), whichever parts matched.
      try {
        await onMatch({ bytes, mime, mediaClass, uploaderUserId,
          context: lead.item.part ? { ...context, part: lead.item.part } : context,
          matches: [lead, ...matchedOutcomes.filter((o) => o !== lead)].flatMap((o) => o.outcome.matches),
          // Review R3: the server's digests of the matched parts (the whole file's digest is the evidence's own).
          matchedSha256s: realDigests.filter((d) => d !== wholeDigest) });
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
    // Every matcher answered no_match for every item scanned: remember it (CS-6 item 3).
    await recordClearances(uploaderUserId, toScan.map((item) => item.sha256));
    // CS-1 chunk 2b (PS-SAFE-API-906): the cleared part images go back to the caller, which stores them as
    // transient scan inputs for pipeline L2 (scanPartStore.js). Only cleared parts are ever returned.
    const scanParts = scanPartsOf();
    // `fresh`: the whole file itself was answered by every matcher in THIS call (not taken from a clearance), so
    // the caller may record a derived clearance for the bytes Rora decodes from it (recordDerivedClearance).
    const fresh = toScan.some((item) => item.part === null);
    return { scanned: true, providers: registry.enabled.map((m) => m.id), matchers: matcherSet(), parts: scanParts.length, latencyMs,
      ...(items.length > toScan.length ? { reused: items.length - toScan.length } : {}),
      ...(fresh ? { fresh: true } : {}),
      ...(scanParts.length ? { scanParts: Object.freeze(scanParts) } : {}) };
  }

  /**
   * CS-6 item 4: after an upload the matchers cleared in this request (admit answered `fresh`), the caller records
   * a clearance for the bytes Rora's safe decoder produced from it and stored (its stage digest), under the same
   * owner and matcher set. That record is what a forward of the released object reuses. It never fails the upload.
   */
  async function recordDerivedClearance({ ownerId, sha256 }) {
    if (!/^[a-f0-9]{64}$/.test(String(sha256 || ""))) return;
    await recordClearances(ownerId, [String(sha256)]);
  }

  // Release 2.1 / PS-MON-API-062: the same readiness admission uses (configuration and the evidence store; never a
  // scan and never a matcher call), refreshed in the background from /health at most once a minute, so the state
  // after a restart is truthful without waiting for the first upload.
  function refreshReadinessInBackground() {
    if (readinessRefresh || (readinessCheckedAt && now() - readinessCheckedAt < BUCKET_CHECK_TTL_MS)) return;
    readinessRefresh = (async () => {
      try { health.setReadiness(await readiness()); }
      catch { health.setReadiness({ ready: false, reason: "evidence_store_unavailable" }); }
      finally { readinessCheckedAt = now(); readinessRefresh = null; }
    })();
  }

  function healthSnapshot() {
    refreshReadinessInBackground();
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

  /**
   * CS-6 item 5 (PS-SAFE-API-912; migration PLATFORM_SWEEP 24, contract cs6-recheck-2026-11-01.1): re-check STORED
   * bytes against the providers' current lists. The same pipeline as admission (readiness, parts, every enabled
   * matcher, prior matches, the fence) with no clearance reused, and on a match the NORMAL match handling: sealed
   * evidence, the case, the owner's suspension (the ban layer then hides the account's content and the byte
   * authority refuses its media), the report and the owner alert. Nothing is said to any user. It answers instead
   * of throwing: 'clear' | 'match' | 'refused' (a type or size the scan cannot take) | 'held' (not ready, a matcher
   * error or a missing parts worker: retry later).
   */
  async function recheck({ bytes, mime, mediaClass = null, ownerUserId = null, context = {} }) {
    try {
      await admit({ bytes, mime, mediaClass, uploaderUserId: ownerUserId, context: { ...context, recheck: true }, reuse: false });
      return "clear";
    } catch (error) {
      if (error?.knownContent === "blocked") return "match";
      if (error?.knownContent === "refused") return "refused";
      return "held";
    }
  }

  return Object.freeze({ admit, recheck, recordDerivedClearance, healthSnapshot });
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

/** CS-6 item 4: record the derived clearance for a freshly cleared upload's stored bytes (stagedMediaUpload). */
export async function recordDerivedKnownContentClearance(args) {
  const current = stage();
  if (typeof current.recordDerivedClearance !== "function") return;
  try { await current.recordDerivedClearance(args); } catch { /* the next forward is checked again */ }
}

/** CS-6 item 5: re-check stored bytes ('clear' | 'match' | 'refused' | 'held'); see createKnownContentStage. */
export async function recheckKnownContent(args) {
  const current = stage();
  if (typeof current.recheck !== "function") return "held";
  try { return await current.recheck(args); } catch { return "held"; }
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

// PHOTODNA MATCHER (Microsoft PhotoDNA Cloud Service), the second known-content matcher. OFF by default.
// ============================================================================
// Round 2.2.6 S-02 (owner, 7 Nov). Rora uses PhotoDNA technology licensed by Microsoft at no cost. Only a
// non-reversible hash of an image is sent to Microsoft, never the image.
//
// Source of the request and response shapes: the public API reference of the PhotoDNA Cloud Service v1.0,
// operation "Match Hash", as transcribed in the batch brief (Part 6 S-02). No SDK file, sample, term or test
// value is in this repository: the hasher is the owner's licensed code, loaded at run time from a private bucket
// and verified against the owner's pins.
//
//   POST {PHOTODNA_ENDPOINT}/MatchHash?enhance=false
//   headers  Content-Type: application/json, Ocp-Apim-Subscription-Key
//   body     [ { "DataRepresentation": "PreHashV2", "Value": "<base64 Edge Hash>" } ]   1 to 5 items = 1 request
//   answer   { TrackingId, MatchResults: [ { Status: { Code, Description, Exception }, ContentId, IsMatch,
//              MatchDetails: { AdvancedInfo: [], MatchFlags: [ { AdvancedInfo: [ { Key: "MatchId", Value } ],
//              Source, Violations: [...], MatchDistance } ] }, XPartnerCustomerId, TrackingId } ] }
//   Status.Code 3000 OK, 3002 invalid or missing parameters, 3004 unhandled error, 3206 not an image,
//              3208 size out of range.
//
// Reading of each result (fail closed): 3000 + IsMatch true → match; 3000 + IsMatch false → no_match; any other
// code, an HTTP error, a timeout, a body that is not this shape or a result count that differs from the request
// → error (the upload holds). Results are read by position, and a request only ever carries the images of ONE
// upload (matchMany), so a misread position can never clear another person's image: any match blocks the upload.
//
// What it scans: still images only (the file when it is an image, and every image part L1 already extracts:
// PDF pages and embedded images, audio artwork, video covers). Videos and animated images stay on Arachnid only.
//
// ON / OFF (environment variable NAMES; values are never logged, returned or put in an error):
//   OFF      none of PHOTODNA_SUBSCRIPTION_KEY, PHOTODNA_ENDPOINT, PHOTODNA_RUNTIME_PINS is set: not a matcher,
//            Arachnid works alone, /health shows photodna "off".
//   partial  some but not all are set (or one is malformed): a matcher that answers error for every image, so
//            image uploads hold, and the readiness alarm goes to the child-safety alert route.
//   ON       all set: at start the bundle (the owner's hasher.mjs, the SDK's WebAssembly files and
//            selfcheck.jpg, a Microsoft safe test image) is downloaded from the private bucket `photodna-runtime`
//            (migration PLATFORM_SWEEP 43), every file's SHA-256 is checked against PHOTODNA_RUNTIME_PINS, the
//            files are written to a private temp directory and hasher.mjs is imported. A self-check at start and
//            hourly hashes selfcheck.jpg and expects a match from Source "Test". Until it passes, and whenever it
//            fails, images hold and the alarm fires.
//
// The hasher contract (the owner writes hasher.mjs from Microsoft's sample):
//   export default async function createHasher({ dir }) -> { edgeHash({ bytes, mime, decode }) -> base64 string }
//   `bytes` is the original upload (or part), `decode()` returns { data, width, height, channels } (8-bit sRGB,
//   no alpha, first frame) from Rora's own decoder.
//   Optional (PhotoDNA switch-on, 11 Nov): edgeHashes({ bytes, mime, decode }) -> [whole] or [whole, borderRemoved].
//   The library returns a second hash when it detects a border; a border added to known material can hide it from
//   the whole-image hash. When present, every image is checked with all of its hashes, in ONE request (an image's
//   hashes are never split; a request still never mixes uploads). Per image: any hash MATCH → match (matchRef.hash
//   names the hash that decided, matchedHashes every hash that matched, and each flag carries its hash); otherwise
//   any ERROR → error (the upload holds); otherwise no_match. An image with one hash answers exactly as in 2.2.13.
//   The self-check always uses edgeHash (the whole-image hash).
//   Not hashable (PhotoDNA switch-on Part 1): the library refuses very small and flat images by design, and the
//   hasher then throws an Error whose `code` is exactly "photodna_not_hashable". PhotoDNA ABSTAINS for that item:
//   no_match with reason "photodna_not_hashable", nothing sent to Microsoft, and Arachnid (which scans every image)
//   decides. Every other hasher failure stays an error (the upload holds). A not-hashable self-check is a failure.
import crypto from "node:crypto";
import { promises as fsp } from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { MATCH_STATUS, KNOWN_CONTENT_ENV } from "../contract.js";

export const PHOTODNA_ID = "photodna";
export const PHOTODNA_RUNTIME_BUCKET = "photodna-runtime";
export const PHOTODNA_REQUIRED_FILES = Object.freeze(["hasher.mjs", "selfcheck.jpg"]);
export const PHOTODNA_MAX_BATCH = 5;
export const PHOTODNA_MAX_REQUESTS_PER_SECOND = 5;
export const PHOTODNA_SELF_CHECK_INTERVAL_MS = 60 * 60 * 1000;
export const PHOTODNA_STATUS = Object.freeze({ OK: 3000 });
/** The media classes PhotoDNA scans (still images). Videos and animated images stay on Arachnid only. */
export const PHOTODNA_MEDIA_CLASSES = Object.freeze(new Set(["image"]));
/** The hasher's code for an image the library refuses by design (very small or flat): PhotoDNA abstains. */
export const PHOTODNA_NOT_HASHABLE = "photodna_not_hashable";
/** edgeHashes answers [whole] or [whole, borderRemoved]; the roles are recorded on a match. */
export const PHOTODNA_HASH_ROLES = Object.freeze(["whole", "border_removed"]);

const RETRY_DELAYS_MS = Object.freeze([250, 750]);
const MAX_RETRY_AFTER_MS = 2000;
const MAX_HASH_CHARS = 16 * 1024;
const MAX_DECODE_PIXELS = 40_000_000;
const PIN_NAME = /^[A-Za-z0-9][A-Za-z0-9._-]{0,99}$/;
const BASE64 = /^[A-Za-z0-9+/]+={0,2}$/;
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const set = (value) => typeof value === "string" && value.trim().length > 0;

/** PHOTODNA_RUNTIME_PINS: `name=sha256` pairs, separated by commas or whitespace. Null when malformed. */
export function parsePhotoDnaPins(raw) {
  if (!set(raw)) return null;
  const pins = new Map();
  for (const pair of raw.trim().split(/[\s,]+/)) {
    const at = pair.indexOf("=");
    if (at < 1) return null;
    const name = pair.slice(0, at);
    const digest = pair.slice(at + 1).toLowerCase();
    if (!PIN_NAME.test(name) || name.includes("..") || !/^[0-9a-f]{64}$/.test(digest) || pins.has(name)) return null;
    pins.set(name, digest);
  }
  if (!PHOTODNA_REQUIRED_FILES.every((name) => pins.has(name))) return null;
  return pins;
}

/**
 * PS-SAFE-API-759 (iMac #2152): the runtime generation, a digest of the pinned hasher bundle (PHOTODNA_RUNTIME_PINS).
 * Admission binds every remembered clearance to it, so replacing the pinned files can never reuse an older verdict.
 * Lowercase hex only (it is part of the clearance's matcher set, migration 16's ^[a-z0-9_.:@,-]{1,200}$).
 */
export function photoDnaGeneration(pins) {
  if (!(pins instanceof Map) || !pins.size) return null;
  const canonical = [...pins.entries()].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)).map(([name, digest]) => `${name}=${digest}`).join("\n");
  return crypto.createHash("sha256").update(canonical, "utf8").digest("hex").slice(0, 16);
}

/** PHOTODNA_ENDPOINT: the service base (https, no credentials, no query). Null when unusable. */
export function photoDnaMatchUrl(raw) {
  if (!set(raw)) return null;
  let url;
  try { url = new URL(raw.trim()); } catch { return null; }
  if (url.protocol !== "https:" || url.username || url.password || url.search || url.hash) return null;
  const base = url.toString().replace(/\/+$/, "");
  const match = new URL(base.endsWith("/MatchHash") ? base : `${base}/MatchHash`);
  match.searchParams.set("enhance", "false");
  return match.toString();
}

/** The configuration state from the environment: off | partial | configured (and why partial). */
export function photoDnaConfig(env = process.env) {
  const names = [KNOWN_CONTENT_ENV.PHOTODNA_SUBSCRIPTION_KEY, KNOWN_CONTENT_ENV.PHOTODNA_ENDPOINT, KNOWN_CONTENT_ENV.PHOTODNA_RUNTIME_PINS];
  const present = names.filter((name) => set(env?.[name]));
  if (!present.length) return { state: "off" };
  if (present.length < names.length) return { state: "partial", reason: "photodna_partial_configuration" };
  const key = String(env[KNOWN_CONTENT_ENV.PHOTODNA_SUBSCRIPTION_KEY]).trim();
  const url = photoDnaMatchUrl(env[KNOWN_CONTENT_ENV.PHOTODNA_ENDPOINT]);
  const pins = parsePhotoDnaPins(env[KNOWN_CONTENT_ENV.PHOTODNA_RUNTIME_PINS]);
  if (!url) return { state: "partial", reason: "photodna_endpoint_invalid" };
  if (!pins) return { state: "partial", reason: "photodna_pins_invalid" };
  return { state: "configured", key, url, pins };
}

function advancedValue(list, key) {
  if (!Array.isArray(list)) return null;
  const item = list.find((entry) => entry && entry.Key === key);
  return item && item.Value != null ? String(item.Value).slice(0, 200) : null;
}

/** One MatchResults entry → a matcher answer. Exported for the contract tests. */
export function interpretPhotoDnaResult(result, { trackingId = null } = {}) {
  if (!result || typeof result !== "object" || Array.isArray(result)) return { status: MATCH_STATUS.ERROR, reason: "response_not_match_result" };
  const code = Number(result.Status?.Code);
  if (!Number.isInteger(code)) return { status: MATCH_STATUS.ERROR, reason: "status_missing" };
  if (code !== PHOTODNA_STATUS.OK) return { status: MATCH_STATUS.ERROR, reason: `status_${code}` };
  if (result.IsMatch === false) return { status: MATCH_STATUS.NO_MATCH };
  if (result.IsMatch !== true) return { status: MATCH_STATUS.ERROR, reason: "is_match_missing" };
  const flags = Array.isArray(result.MatchDetails?.MatchFlags) ? result.MatchDetails.MatchFlags : [];
  const matches = flags.slice(0, 20).map((flag) => ({
    source: flag?.Source == null ? null : String(flag.Source).slice(0, 80),
    violations: Array.isArray(flag?.Violations) ? flag.Violations.slice(0, 10).map((v) => String(v).slice(0, 10)) : [],
    matchDistance: Number.isFinite(Number(flag?.MatchDistance)) ? Number(flag.MatchDistance) : null,
    matchId: advancedValue(flag?.AdvancedInfo, "MatchId"),
  }));
  // The vendor's test class: every flag is from Source "Test" (a Microsoft safe test image), like Arachnid's "test".
  const test = matches.length > 0 && matches.every((m) => m.source === "Test");
  return {
    status: MATCH_STATUS.MATCH,
    matchRef: {
      matcher: PHOTODNA_ID,
      classification: test ? "test" : "photodna_match",
      test,
      matches,
      trackingId: result.TrackingId == null ? (trackingId == null ? null : String(trackingId).slice(0, 200)) : String(result.TrackingId).slice(0, 200),
    },
  };
}

/**
 * One image's answers, one per hash in PHOTODNA_HASH_ROLES order → that image's answer. Any match wins (a real match
 * over the vendor's test class), then any error holds, then no_match. A single-hash image answers unchanged.
 */
export function combinePhotoDnaAnswers(answers) {
  const list = Array.isArray(answers) ? answers : [];
  if (!list.length) return { status: MATCH_STATUS.ERROR, reason: "hash_answer_missing" };
  if (list.length === 1) return list[0] || { status: MATCH_STATUS.ERROR, reason: "hash_answer_missing" };
  const matched = list.map((answer, i) => ({ answer, hash: PHOTODNA_HASH_ROLES[i] || `hash_${i}` }))
    .filter(({ answer }) => answer?.status === MATCH_STATUS.MATCH && answer.matchRef && typeof answer.matchRef === "object");
  if (matched.length) {
    const lead = matched.find(({ answer }) => answer.matchRef.test !== true) || matched[0];
    const test = matched.every(({ answer }) => answer.matchRef.test === true);
    return {
      status: MATCH_STATUS.MATCH,
      matchRef: {
        ...lead.answer.matchRef,
        classification: test ? "test" : "photodna_match",
        test,
        hash: lead.hash,
        matchedHashes: matched.map(({ hash }) => hash),
        matches: matched.flatMap(({ answer, hash }) => (Array.isArray(answer.matchRef.matches) ? answer.matchRef.matches : []).map((m) => ({ ...m, hash }))).slice(0, 20),
      },
    };
  }
  const failed = list.find((answer) => answer?.status !== MATCH_STATUS.NO_MATCH);
  if (failed) return { status: MATCH_STATUS.ERROR, reason: failed?.reason || "hash_answer_missing" };
  return { status: MATCH_STATUS.NO_MATCH };
}

/** A whole MatchHash body for `count` hashes → one answer per hash, by position. Wrong shape → all error. */
export function interpretPhotoDnaResponse(body, count) {
  const fail = (reason) => Array.from({ length: count }, () => ({ status: MATCH_STATUS.ERROR, reason }));
  if (!body || typeof body !== "object" || Array.isArray(body) || !Array.isArray(body.MatchResults)) return fail("response_not_match_hash");
  if (body.MatchResults.length !== count) return fail("response_count_mismatch");
  return body.MatchResults.map((result) => interpretPhotoDnaResult(result, { trackingId: body.TrackingId }));
}

/** Rora's decoder for the hasher: 8-bit sRGB, no alpha, first frame, bounded pixels. */
export async function decodeStillImage(bytes) {
  const { default: sharp } = await import("sharp");
  const { data, info } = await sharp(bytes, { limitInputPixels: MAX_DECODE_PIXELS, failOn: "error", pages: 1 })
    .toColourspace("srgb").removeAlpha().raw().toBuffer({ resolveWithObject: true });
  return { data, width: info.width, height: info.height, channels: info.channels };
}

function retryAfterMs(header) {
  if (header == null) return null;
  const seconds = Number(header);
  if (Number.isFinite(seconds) && seconds >= 0) return seconds * 1000;
  const at = Date.parse(String(header));
  return Number.isFinite(at) ? Math.max(0, at - Date.now()) : null;
}

/** At most `perSecond` request starts in any rolling second, process-wide for this matcher. */
function createRateLimiter({ perSecond = PHOTODNA_MAX_REQUESTS_PER_SECOND, now = () => Date.now(), sleepImpl = sleep } = {}) {
  const starts = [];
  let chain = Promise.resolve();
  return function acquire() {
    const turn = chain.then(async () => {
      for (;;) {
        const t = now();
        while (starts.length && t - starts[0] >= 1000) starts.shift();
        if (starts.length < perSecond) { starts.push(t); return; }
        await sleepImpl(Math.max(1, 1000 - (t - starts[0])));
      }
    });
    chain = turn.catch(() => {});
    return turn;
  };
}

// Receives the alert address only, never the environment (which holds the subscription key).
async function defaultAlarm({ to, provider, reason }) {
  if (!to) return;
  const { sendTransactionalEmail } = await import("../../../roraArch/services/emailSender.js");
  await sendTransactionalEmail({
    to,
    purpose: "known_content_attention",
    subject: "Rora upload safety check is not ready: image uploads are held",
    text: [
      `The ${provider} known-content check is not ready (${reason}), so image uploads are being held.`,
      "Check the API's /health knownContent block and the switch-on runbook. Nothing is published while this lasts.",
    ].join("\n"),
  });
}

/**
 * Loads the owner's hasher bundle: every pinned file from the private bucket, each SHA-256 checked, written to a
 * private temp directory (0700 / 0600), then hasher.mjs imported and its factory called. Any failure throws an
 * Error whose `code` is a constant (never a file name, digest or provider text).
 */
export async function loadPhotoDnaBundle({ pins, storage, tmpRoot = os.tmpdir(), importModule = (href) => import(href) }) {
  const fail = (code) => Object.assign(new Error("PhotoDNA runtime unavailable"), { code });
  if (!storage?.from) throw fail("photodna_bundle_unavailable");
  const dir = await fsp.mkdtemp(path.join(tmpRoot, "rora-photodna-"));
  await fsp.chmod(dir, 0o700);
  for (const [name, digest] of pins) {
    let bytes;
    try {
      const { data, error } = await storage.from(PHOTODNA_RUNTIME_BUCKET).download(name);
      if (error || !data) throw new Error("missing");
      bytes = Buffer.from(await data.arrayBuffer());
    } catch {
      throw fail("photodna_bundle_unavailable");
    }
    if (crypto.createHash("sha256").update(bytes).digest("hex") !== digest) throw fail("photodna_bundle_pin_mismatch");
    await fsp.writeFile(path.join(dir, name), bytes, { mode: 0o600, flag: "wx" });
  }
  let factory;
  try { factory = (await importModule(pathToFileURL(path.join(dir, "hasher.mjs")).href))?.default; } catch { throw fail("photodna_hasher_import_failed"); }
  if (typeof factory !== "function") throw fail("photodna_hasher_contract");
  let hasher;
  try { hasher = await factory({ dir }); } catch { throw fail("photodna_hasher_start_failed"); }
  if (!hasher || typeof hasher.edgeHash !== "function") throw fail("photodna_hasher_contract");
  const selfcheck = await fsp.readFile(path.join(dir, "selfcheck.jpg"));
  return { hasher, selfcheck, dir };
}

/**
 * Build the PhotoDNA matcher. Injected by tests: `fetchImpl`, `sleepImpl`, `now`, `storage` (the private bucket
 * client), `importModule`, `alarm`, `autoStart` (false = no load or timer until `start()`).
 */
export function createPhotoDnaMatcher({
  env = process.env,
  fetchImpl = globalThis.fetch,
  sleepImpl = sleep,
  now = () => Date.now(),
  storage = null,
  importModule,
  tmpRoot,
  alarm = defaultAlarm,
  autoStart = true,
  decode = decodeStillImage,
  log = null,
} = {}) {
  const config = photoDnaConfig(env);
  const describeOff = () => ({ provider: PHOTODNA_ID, enabled: false, state: "off" });
  if (config.state === "off") {
    return Object.freeze({
      id: PHOTODNA_ID, enabled: false, state: "off", mediaClasses: PHOTODNA_MEDIA_CLASSES,
      status: () => ({ state: "off" }), generation: () => null, describe: describeOff, start: async () => ({ state: "off" }), stop() {},
      async match() { return { status: MATCH_STATUS.ERROR, provider: PHOTODNA_ID, reason: "not_configured", matchRef: null, attempts: 0, latencyMs: 0 }; },
      async matchMany(items) { return (items || []).map(() => ({ status: MATCH_STATUS.ERROR, provider: PHOTODNA_ID, reason: "not_configured", matchRef: null, attempts: 0, latencyMs: 0 })); },
    });
  }

  const timeoutMs = 15_000; // the Arachnid adapter's default request budget
  const acquire = createRateLimiter({ now, sleepImpl });
  let state = config.state === "partial" ? "not_ready" : "loading";
  let reason = config.state === "partial" ? config.reason : "photodna_loading";
  let runtime = null;
  let loading = null;
  let timer = null;
  let lastAlarmAt = 0;

  function notReady(why) {
    state = "not_ready";
    reason = why;
    if (now() - lastAlarmAt >= 15 * 60 * 1000) {
      lastAlarmAt = now();
      const to = String(env?.[KNOWN_CONTENT_ENV.ALERT_EMAIL] || env?.RORA_MEDIA_ALERT_EMAIL || "").trim();
      Promise.resolve().then(() => alarm({ to, provider: PHOTODNA_ID, reason: why })).catch(() => {});
    }
    log?.warn?.({ context: "knownContent.photodna", reason: why }, "PhotoDNA not ready; image uploads held");
  }
  if (config.state === "partial") notReady(config.reason);

  async function post(values) {
    const controller = new AbortController();
    const stopTimer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      await acquire();
      const response = await fetchImpl(config.url, {
        method: "POST",
        headers: { "Content-Type": "application/json", "Ocp-Apim-Subscription-Key": config.key, Accept: "application/json" },
        body: JSON.stringify(values.map((value) => ({ DataRepresentation: "PreHashV2", Value: value }))),
        signal: controller.signal,
        redirect: "error",
      });
      if (response.status === 429) return { retry: true, reason: "rate_limited", waitMs: retryAfterMs(response.headers?.get?.("retry-after")) };
      if (response.status >= 500) return { retry: true, reason: `http_${response.status}` };
      if (!response.ok) return { final: values.map(() => ({ status: MATCH_STATUS.ERROR, reason: `http_${response.status}` })) };
      let body;
      try { body = await response.json(); } catch { return { final: values.map(() => ({ status: MATCH_STATUS.ERROR, reason: "response_not_json" })) }; }
      return { final: interpretPhotoDnaResponse(body, values.length) };
    } catch (error) {
      return { retry: true, reason: error?.name === "AbortError" ? "timeout" : "network_error" };
    } finally {
      clearTimeout(stopTimer);
    }
  }

  /** One MatchHash request with the Arachnid adapter's bounded retry, timeout and 429 rules. */
  async function matchHashes(values) {
    let last = "unknown";
    let attempts = 0;
    for (let i = 0; i <= RETRY_DELAYS_MS.length; i += 1) {
      const outcome = await post(values);
      attempts = i + 1;
      if (outcome.final) return { answers: outcome.final, attempts };
      last = outcome.reason;
      if (i === RETRY_DELAYS_MS.length) break;
      if (outcome.reason === "rate_limited" && outcome.waitMs != null && outcome.waitMs > MAX_RETRY_AFTER_MS) break;
      await sleepImpl(outcome.reason === "rate_limited" && outcome.waitMs != null ? outcome.waitMs : RETRY_DELAYS_MS[i]);
    }
    return { answers: values.map(() => ({ status: MATCH_STATUS.ERROR, reason: last })), attempts };
  }

  const validHash = (value) => typeof value === "string" && value.length > 0 && value.length <= MAX_HASH_CHARS && BASE64.test(value);

  /** The whole-image hash (the self-check's, and 2.2.13's only one). Any failure, not-hashable included → null. */
  async function edgeHash(item) {
    let value;
    try {
      value = await runtime.hasher.edgeHash({ bytes: item.bytes, mime: item.mime, decode: () => decode(item.bytes) });
    } catch {
      return null;
    }
    return validHash(value) ? value : null;
  }

  /**
   * An upload's image → { values } (its 1 or 2 hashes, whole first), { notHashable: true } when the hasher throws
   * exactly PHOTODNA_NOT_HASHABLE, or null for every other failure or a malformed answer.
   */
  async function imageHashes(item) {
    const input = { bytes: item.bytes, mime: item.mime, decode: () => decode(item.bytes) };
    let values;
    try {
      values = typeof runtime.hasher.edgeHashes === "function"
        ? await runtime.hasher.edgeHashes(input)
        : [await runtime.hasher.edgeHash(input)];
    } catch (error) {
      return error !== null && typeof error === "object" && error.code === PHOTODNA_NOT_HASHABLE ? { notHashable: true } : null;
    }
    if (!Array.isArray(values) || values.length < 1 || values.length > PHOTODNA_HASH_ROLES.length || !values.every(validHash)) return null;
    return { values: [...values] };
  }

  async function selfCheck() {
    const value = await edgeHash({ bytes: runtime.selfcheck, mime: "image/jpeg" });
    if (!value) return false;
    const { answers } = await matchHashes([value]);
    const answer = answers[0];
    return answer?.status === MATCH_STATUS.MATCH && answer.matchRef?.test === true;
  }

  async function runSelfCheck() {
    if (!runtime) return;
    let ok = false;
    try { ok = await selfCheck(); } catch { ok = false; }
    if (ok) { state = "ready"; reason = null; } else notReady("photodna_self_check_failed");
  }

  async function start() {
    if (config.state !== "configured") return { state, reason };
    if (!loading) {
      loading = (async () => {
        try {
          runtime = await loadPhotoDnaBundle({ pins: config.pins, storage: storage || (await defaultStorage()), ...(tmpRoot ? { tmpRoot } : {}), ...(importModule ? { importModule } : {}) });
        } catch (error) {
          notReady(String(error?.code || "photodna_bundle_unavailable"));
          loading = null; // a later start (the hourly timer) tries the bundle again
          return;
        }
        await runSelfCheck();
      })();
    }
    await loading;
    if (!timer) {
      timer = setInterval(() => { void (runtime ? runSelfCheck() : start()); }, PHOTODNA_SELF_CHECK_INTERVAL_MS);
      timer.unref?.();
    }
    return { state, reason };
  }

  async function defaultStorage() {
    const { supabaseAdmin } = await import("../../../shared/supabaseAdmin.js");
    return supabaseAdmin.storage;
  }

  if (autoStart && config.state === "configured") void start().catch(() => {});

  async function matchMany(items) {
    const started = now();
    const list = Array.isArray(items) ? items : [];
    const done = (result, attempts = 0) => ({ ...result, provider: PHOTODNA_ID, attempts, latencyMs: now() - started,
      ...(result.status === MATCH_STATUS.MATCH ? {} : { matchRef: null }) });
    if (state === "loading" && loading) await loading.catch(() => {});
    if (state !== "ready" || !runtime) return list.map(() => done({ status: MATCH_STATUS.ERROR, reason: reason || "photodna_not_ready" }));
    const answers = new Array(list.length);
    const hashed = [];
    await Promise.all(list.map(async (item, index) => {
      if (!Buffer.isBuffer(item?.bytes) || !item.bytes.length) { answers[index] = done({ status: MATCH_STATUS.ERROR, reason: "no_bytes" }); return; }
      const image = await imageHashes(item);
      if (!image) { answers[index] = done({ status: MATCH_STATUS.ERROR, reason: "hash_failed" }); return; }
      // Part 1: PhotoDNA abstains; nothing is sent for this item and Arachnid decides.
      if (image.notHashable) { answers[index] = done({ status: MATCH_STATUS.NO_MATCH, reason: PHOTODNA_NOT_HASHABLE }); return; }
      hashed.push({ index, values: image.values });
    }));
    hashed.sort((a, b) => a.index - b.index);
    // Every hash counts toward the 5-per-request limit; an image's hashes always go in the same request.
    const requests = [];
    for (const entry of hashed) {
      const last = requests.at(-1);
      if (last && last.size + entry.values.length <= PHOTODNA_MAX_BATCH) { last.entries.push(entry); last.size += entry.values.length; }
      else requests.push({ entries: [entry], size: entry.values.length });
    }
    for (const request of requests) {
      const { answers: results, attempts } = await matchHashes(request.entries.flatMap((entry) => entry.values));
      let at = 0;
      for (const entry of request.entries) {
        answers[entry.index] = done(combinePhotoDnaAnswers(results.slice(at, at + entry.values.length)), attempts);
        at += entry.values.length;
      }
    }
    return answers;
  }

  return Object.freeze({
    id: PHOTODNA_ID,
    enabled: true,
    mediaClasses: PHOTODNA_MEDIA_CLASSES,
    status: () => ({ state, ...(reason ? { reason } : {}) }),
    // The pinned bundle's identity; "unpinned" for a partial configuration (never ready, so never reused anyway).
    generation: () => photoDnaGeneration(config.pins) || "unpinned",
    describe: () => ({ provider: PHOTODNA_ID, enabled: true, state, ...(reason ? { reason } : {}) }),
    start,
    stop() { if (timer) clearInterval(timer); timer = null; },
    matchMany,
    async match(bytes, context = {}) {
      return (await matchMany([{ bytes, mime: context.mime, mediaClass: context.mediaClass }]))[0];
    },
  });
}

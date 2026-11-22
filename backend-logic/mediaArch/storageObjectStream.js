// RORA MEDIA GATEWAY — SHARED LOW-LEVEL BYTE STREAMER
// ============================================================================
// One function reaches the private Storage plane and turns it into a response.
// It is deliberately the ONLY thing in Rora that does so for a browser, and it
// is deliberately unaware of who is asking: it takes a bucket and an object
// key that a caller has already decided this request is entitled to.
//
// That split is the whole point of the architecture. Resource Core keeps its
// authority, Channel Hub keeps its authority, the public route keeps its signed
// reference — and none of them re-implement HTTP media semantics. If this file
// ever grows a permission check, the layering has been broken.
//
// What it must get right, because the browser-direct Storage path it replaces
// already gets it right for free:
//
//   · Range. <video preload="metadata"> issues a range request on first paint
//     and seeking is nothing but ranges. A handler that answers 200-with-whole-
//     file breaks scrubbing across every feed in the product.
//   · Conditional requests. The revalidation that makes a cache policy real.
//   · Streaming. A 2.5 MB image buffered per concurrent request is survivable;
//     the same code on a video is a memory incident. Bytes are piped, never
//     collected.
//   · Abort. A browser that scrolls away mid-image must not leave a socket
//     draining a file into a response nobody will read.

import { Readable, pipeline } from "stream";
import { promisify } from "util";

import { logger } from "../shared/logger.js";
import { boundedTimeoutMs } from "../shared/boundedFetch.js";
import {
  CORP,
  MEDIA_ERROR,
  MEDIA_ERROR_STATUS,
  contentDispositionHeader,
} from "./mediaContract.js";
import { storageOrigin } from "./mediaReference.js";
import { noteMediaViewed } from "./recheck/viewNote.js";
import { isMediaObjectWithheld } from "./withheldObjects.js";

const pipelineAsync = promisify(pipeline);

// Time allowed for the upstream to produce RESPONSE HEADERS. It is not a
// deadline on the body: a legitimately large object may stream for minutes, and
// a whole-response timeout would truncate it. Once headers arrive the timer is
// cleared and the only remaining cancellation is the client going away.
function upstreamHeaderTimeoutMs() {
  return boundedTimeoutMs(process.env.RORA_MEDIA_UPSTREAM_TIMEOUT_MS, 10_000, {
    minMs: 1_000,
    maxMs: 60_000,
  });
}

// Request headers forwarded upstream. An allowlist, not a denylist: the caller's
// Authorization, Cookie and Origin must never reach the Storage plane, and an
// unknown future header should default to "not forwarded".
const FORWARDED_REQUEST_HEADERS = Object.freeze([
  "range",
  "if-range",
  "if-none-match",
  "if-modified-since",
]);

// Response headers copied back to the browser. Also an allowlist. Everything
// Storage says about itself — its server banner, its upstream timing, its
// own cache directives — is infrastructure detail and is dropped.
const FORWARDED_RESPONSE_HEADERS = Object.freeze([
  "content-type",
  "content-length",
  "content-range",
  "accept-ranges",
  "etag",
  "last-modified",
]);

export class StorageStreamError extends Error {
  constructor(code, { status = null, cause = null } = {}) {
    super(code);
    this.name = "StorageStreamError";
    this.code = code;
    this.status = status ?? MEDIA_ERROR_STATUS[code] ?? 502;
    if (cause) this.cause = cause;
  }
}

function serviceRoleKey() {
  return String(process.env.SUPABASE_SERVICE_ROLE_KEY || "").trim();
}

/**
 * The private upstream URL for one object.
 *
 * The AUTHENTICATED object endpoint is used for every bucket, public ones
 * included. That is a deliberate choice: it means the gateway's behaviour does
 * not depend on a bucket's public flag, so making `rora-media` private later —
 * which is where the private data plane is heading — changes nothing here.
 */
function upstreamUrlFor({ bucket, objectKey }) {
  const origin = storageOrigin();
  if (!origin) throw new StorageStreamError(MEDIA_ERROR.NOT_CONFIGURED);
  const encodedKey = String(objectKey).split("/").map(encodeURIComponent).join("/");
  return `${origin}/storage/v1/object/${encodeURIComponent(bucket)}/${encodedKey}`;
}

function upstreamHeadersFor(req) {
  const key = serviceRoleKey();
  if (!key) throw new StorageStreamError(MEDIA_ERROR.NOT_CONFIGURED);
  const headers = {
    Authorization: `Bearer ${key}`,
    apikey: key,
  };
  for (const name of FORWARDED_REQUEST_HEADERS) {
    const value = req?.headers?.[name];
    if (typeof value === "string" && value) headers[name] = name === "if-none-match" ? strongEntityTags(value) : value;
  }
  return headers;
}

// ─── Weak comparison for If-None-Match (REFINEMENT List 02 follow-up 3) ─────
// RFC 9110 §13.1.2: If-None-Match uses the WEAK comparison: `W/"x"` matches
// `"x"`. Self-hosted Storage compares the header byte for byte, so a client
// holding a weak validator (one Cloudflare weakened, or any client's) got a full
// 200 instead of a 304 on every path that reaches this origin (`/media/owned/*`,
// and any `/media/v1/o/*` the edge passes through). The tags are forwarded with
// `W/` stripped, and an upstream 200 is checked once more here before a byte is
// streamed: a weak match answers 304. Authorization has already run by then.
function entityTags(header) {
  return String(header || "").split(",").map((tag) => tag.trim()).filter(Boolean);
}

function strongEntityTags(header) {
  return entityTags(header).map((tag) => tag.replace(/^W\//, "")).join(", ");
}

export function ifNoneMatchWeakHit(header, etag) {
  if (!header || !etag) return false;
  const tags = entityTags(header);
  if (tags.includes("*")) return true;
  const opaque = String(etag).trim().replace(/^W\//, "");
  return tags.some((tag) => tag.replace(/^W\//, "") === opaque);
}

// ─── Range arithmetic ────────────────────────────────────────────────────────
// Needed because the gateway is a better media origin than its upstream, and
// has to be. Self-hosted Storage 1.60 answers a ranged HEAD with 200 and the
// FULL length, and answers a 416 with no Content-Range at all. Passing either
// through would break GET/HEAD parity and leave a 416 the client cannot act on,
// so both are computed here from the object's real size.
//
// Only the single-range form is handled, which is also the only form Storage
// implements. A multipart range request falls through to ordinary behaviour
// rather than being answered wrongly.
function parseSingleByteRange(header, size) {
  const raw = String(header || "").trim();
  const match = /^bytes=(\d*)-(\d*)$/.exec(raw);
  if (!match || !Number.isFinite(size) || size <= 0) return null;
  const [, startRaw, endRaw] = match;

  if (startRaw === "" && endRaw === "") return null;
  if (startRaw === "") {
    // Suffix form: the last N bytes, clamped to the object.
    const suffix = Number(endRaw);
    if (!Number.isFinite(suffix) || suffix <= 0) return { unsatisfiable: true };
    const start = Math.max(0, size - suffix);
    return { start, end: size - 1 };
  }
  const start = Number(startRaw);
  if (!Number.isFinite(start) || start >= size) return { unsatisfiable: true };
  const end = endRaw === "" ? size - 1 : Math.min(Number(endRaw), size - 1);
  if (!Number.isFinite(end) || end < start) return { unsatisfiable: true };
  return { start, end };
}

/**
 * Ask the upstream for an object's size without transferring it.
 *
 * Used only on the 416 path, so a client that asked for an impossible range is
 * told what range would have been possible. One extra request on an error path
 * is a fair price for a correct answer; nothing on the success path uses it.
 */
async function upstreamObjectSize({ bucket, objectKey }) {
  try {
    const probe = await fetch(upstreamUrlFor({ bucket, objectKey }), {
      method: "HEAD",
      // Deliberately no forwarded caller headers: this asks the object's size,
      // and a Range or conditional header would make the answer conditional.
      headers: upstreamHeadersFor(null),
      redirect: "error",
      signal: AbortSignal.timeout(upstreamHeaderTimeoutMs()),
    });
    if (!probe.ok) return null;
    const length = Number(probe.headers.get("content-length"));
    return Number.isFinite(length) && length > 0 ? length : null;
  } catch {
    return null;
  }
}

/**
 * Storage answers "no such object" with 400 and a JSON body naming the bucket
 * and key. Neither the status nor the body may reach the browser: the status
 * would mislabel a missing object as a client error, and the body is exactly
 * the infrastructure disclosure this gateway exists to stop.
 */
function mapUpstreamFailure(status) {
  if (status === 404 || status === 400) return new StorageStreamError(MEDIA_ERROR.NOT_FOUND);
  if (status === 416) return new StorageStreamError(MEDIA_ERROR.RANGE_NOT_SATISFIABLE);
  if (status === 401 || status === 403) {
    // The gateway holds the service role, so this is a Rora-side credential or
    // policy failure, never the caller's fault. It must not become a 403 on the
    // browser side, which would read as "you are not allowed".
    return new StorageStreamError(MEDIA_ERROR.UPSTREAM_UNAVAILABLE);
  }
  return new StorageStreamError(MEDIA_ERROR.UPSTREAM_UNAVAILABLE);
}

function applyResponseHeaders(res, upstream, options) {
  for (const name of FORWARDED_RESPONSE_HEADERS) {
    const value = upstream.headers.get(name);
    if (value) res.setHeader(name, value);
  }
  // Content type is decided here, not by the URL and not by sniffing. A domain
  // caller may know better than Storage does — Channel Hub stages every
  // attachment as application/octet-stream and keeps the real type on the row.
  if (options.contentType) res.setHeader("Content-Type", options.contentType);

  // Storage always accepts ranges; say so even on a 304, so a client that
  // revalidates before seeking does not conclude ranges are unsupported.
  res.setHeader("Accept-Ranges", "bytes");
  res.setHeader("Cache-Control", options.cacheControl);
  res.setHeader("Cross-Origin-Resource-Policy", options.corp);
  // Renderable media is served inline; a browser must not be allowed to decide
  // an image is HTML and run it.
  res.setHeader("X-Content-Type-Options", "nosniff");

  const deliveryMime=String(options.contentType||upstream.headers.get('content-type')||'').split(';')[0];
  if(!/^(?:image\/(?:jpeg|png|webp|gif)|video\/(?:mp4|webm|quicktime)|audio\/(?:mpeg|ogg|wav))$/.test(deliveryMime)) {
    res.setHeader('Content-Security-Policy', "sandbox; default-src 'none'");
    options={...options,disposition:{type:'attachment',filename:options.disposition?.filename||'download'}};
  }
  if (options.disposition) {
    res.setHeader(
      "Content-Disposition",
      contentDispositionHeader(options.disposition.type, options.disposition.filename),
    );
  }
  if (options.corp !== CORP.PUBLIC) {
    // A private response varies by who asked. Without this a shared cache is
    // entitled to hand one viewer's bytes to the next one.
    res.setHeader("Vary", "Cookie, Origin, Range");
  } else {
    res.setHeader("Vary", "Origin, Range");
  }
}

/**
 * Stream one Storage object to an Express response.
 *
 * @param {object}  args
 * @param {object}  args.req            Express request (method + conditional headers)
 * @param {object}  args.res            Express response
 * @param {string}  args.bucket         Storage bucket — already authorised by the caller
 * @param {string}  args.objectKey      Storage object key — already authorised by the caller
 * @param {string|Function} args.cacheControl Exact policy, or a getter evaluated after reauthorization
 * @param {string}  [args.corp]         Cross-Origin-Resource-Policy value
 * @param {string}  [args.contentType]  Overrides the upstream content type
 * @param {object}  [args.disposition]  { type: "inline"|"attachment", filename }
 * @returns {Promise<{status:number, bytesStreamed:boolean}>}
 */
export async function streamStorageObject({
  req,
  res,
  bucket,
  objectKey,
  cacheControl,
  corp = CORP.PRIVATE,
  contentType = null,
  disposition = null,
  beforeResponse = null,
  maxDurationMs = null,
}) {
  const method = String(req?.method || "GET").toUpperCase() === "HEAD" ? "HEAD" : "GET";
  // The L1 object fence (withheldObjects.js): an object a known-content re-check matched is never served, on any
  // path through this streamer, whoever asks. Not a permission check: it is about the object, and it answers exactly
  // like a missing object. Fail-closed: when the fence cannot answer, nothing is fetched.
  let withheld;
  try { withheld = await isMediaObjectWithheld({ bucket, objectKey }); }
  catch { throw new StorageStreamError(MEDIA_ERROR.UPSTREAM_UNAVAILABLE); }
  if (withheld) throw new StorageStreamError(MEDIA_ERROR.NOT_FOUND);
  const controller = new AbortController();
  // CS-6 item 5: re-check on view, in the background (no permission decision; it never changes this response).
  void noteMediaViewed({ bucket, objectKey });

  // Two independent reasons to abort, wired before the request is issued so a
  // client that disconnects during connect is still honoured.
  const abortForClient = () => {
    if (!res.writableEnded) controller.abort();
  };
  req.on?.("aborted", abortForClient);
  res.on?.("close", abortForClient);

  let headerTimer = setTimeout(() => {
    controller.abort(new Error("upstream header timeout"));
  }, upstreamHeaderTimeoutMs());
  if (typeof headerTimer.unref === "function") headerTimer.unref();

  let durationTimer;
  if (maxDurationMs) {
    durationTimer = setTimeout(() => {
      controller.abort();
      res.destroy();
    }, maxDurationMs);
    durationTimer.unref?.();
    res.once('close', () => clearTimeout(durationTimer));
    res.once('finish', () => clearTimeout(durationTimer));
  }
  let upstream;
  try {
    upstream = await fetch(upstreamUrlFor({ bucket, objectKey }), {
      method,
      headers: upstreamHeadersFor(req),
      // A redirect is never followed. Storage does not issue one on this path,
      // and honouring one would let an upstream response choose where this
      // backend sends an authenticated request.
      redirect: "error",
      signal: controller.signal,
    });
  } catch (error) {
    if (controller.signal.aborted && res.writableEnded) return { status: 0, bytesStreamed: false };
    if (error instanceof StorageStreamError) throw error;
    const timedOut = String(error?.message || "").includes("upstream header timeout");
    throw new StorageStreamError(
      timedOut ? MEDIA_ERROR.UPSTREAM_TIMEOUT : MEDIA_ERROR.UPSTREAM_UNAVAILABLE,
      { cause: error },
    );
  } finally {
    clearTimeout(headerTimer);
    headerTimer = null;
  }

  // Authorization precedes conditional handling, including a validating 304.
  if (beforeResponse) {
    try {
      if (!await beforeResponse()) throw new StorageStreamError(MEDIA_ERROR.NOT_FOUND);
    } catch (error) {
      await upstream.body?.cancel().catch(() => {});
      throw error;
    }
  }
  // Reauthorization may shorten an independent asset's review window while
  // Storage responds. Never publish the earlier, longer cache lifetime.
  if (typeof cacheControl === 'function') cacheControl = cacheControl();
  const status = upstream.status;

  if (status === 416) {
    await upstream.body?.cancel().catch(() => {});
    const failure = new StorageStreamError(MEDIA_ERROR.RANGE_NOT_SATISFIABLE);
    // `bytes * /<size>` is what tells a client which range it should have asked
    // for. Storage does not send it, so it is recovered with a HEAD — an extra
    // round trip that only ever happens on this error path.
    const upstreamRange = upstream.headers.get("content-range");
    if (upstreamRange) {
      failure.contentRange = upstreamRange;
    } else {
      const size = await upstreamObjectSize({ bucket, objectKey });
      failure.contentRange = size ? `bytes */${size}` : null;
    }
    throw failure;
  }

  if (status >= 400) {
    // The upstream body is never forwarded and never logged: it names the
    // bucket and the key.
    await upstream.body?.cancel().catch(() => {});
    throw mapUpstreamFailure(status);
  }

  const requestedRange = req?.headers?.range;
  const upstreamLength = Number(upstream.headers.get("content-length"));

  // Storage honours If-None-Match but not If-Modified-Since, so the date form
  // is completed here. Only when the caller did NOT also send an ETag — if it
  // did, Storage has already had the stronger validator and answered 200
  // deliberately, and second-guessing that would serve a stale 304.
  if (status === 200 && !requestedRange && !req?.headers?.["if-none-match"]) {
    const since = Date.parse(String(req?.headers?.["if-modified-since"] || ""));
    const lastModified = Date.parse(String(upstream.headers.get("last-modified") || ""));
    if (Number.isFinite(since) && Number.isFinite(lastModified) && lastModified <= since) {
      await upstream.body?.cancel().catch(() => {});
      applyResponseHeaders(res, upstream, { cacheControl, corp, contentType, disposition });
      res.removeHeader("Content-Length");
      res.status(304).end();
      return { status: 304, bytesStreamed: false };
    }
  }

  if (status === 200 && ifNoneMatchWeakHit(req?.headers?.["if-none-match"], upstream.headers.get("etag"))) {
    await upstream.body?.cancel().catch(() => {});
    applyResponseHeaders(res, upstream, { cacheControl, corp, contentType, disposition });
    res.removeHeader("Content-Length");
    res.status(304).end();
    return { status: 304, bytesStreamed: false };
  }

  if (status === 304) {
    applyResponseHeaders(res, upstream, { cacheControl, corp, contentType, disposition });
    res.removeHeader("Content-Length");
    res.status(304).end();
    return { status: 304, bytesStreamed: false };
  }

  // A ranged HEAD comes back from Storage as a full 200. Answering the caller
  // that way would mean HEAD and GET disagree about the same request, so the
  // partial-content headers are computed from the object's real size.
  if (method === "HEAD" && requestedRange && status === 200) {
    const parsed = parseSingleByteRange(requestedRange, upstreamLength);
    if (parsed?.unsatisfiable) {
      await upstream.body?.cancel().catch(() => {});
      const failure = new StorageStreamError(MEDIA_ERROR.RANGE_NOT_SATISFIABLE);
      failure.contentRange = `bytes */${upstreamLength}`;
      throw failure;
    }
    if (parsed) {
      await upstream.body?.cancel().catch(() => {});
      applyResponseHeaders(res, upstream, { cacheControl, corp, contentType, disposition });
      res.setHeader("Content-Range", `bytes ${parsed.start}-${parsed.end}/${upstreamLength}`);
      res.setHeader("Content-Length", String(parsed.end - parsed.start + 1));
      res.status(206).end();
      return { status: 206, bytesStreamed: false };
    }
  }

  applyResponseHeaders(res, upstream, { cacheControl, corp, contentType, disposition });
  res.status(status === 206 ? 206 : 200);

  if (method === "HEAD" || !upstream.body) {
    await upstream.body?.cancel().catch(() => {});
    res.end();
    return { status: res.statusCode, bytesStreamed: false };
  }

  try {
    // pipeline propagates backpressure and destroys both ends on failure, which
    // is what actually releases the upstream socket when a browser walks away.
    await pipelineAsync(Readable.fromWeb(upstream.body), res);
  } catch (error) {
    if (res.writableEnded || controller.signal.aborted) {
      return { status: res.statusCode, bytesStreamed: true };
    }
    logger.warn({ err: error, bucket }, "[media] stream interrupted");
    if (!res.headersSent) throw new StorageStreamError(MEDIA_ERROR.UPSTREAM_UNAVAILABLE, { cause: error });
    res.destroy();
  }
  return { status: res.statusCode, bytesStreamed: true };
}

/**
 * Turn a StorageStreamError into a response.
 *
 * Bodies are minimal and identical in shape across every failure, because the
 * difference between "malformed reference", "wrong bucket" and "no such object"
 * is exactly the information an attacker is probing for.
 */
export function sendMediaFailure(res, error) {
  if (res.headersSent) {
    res.destroy();
    return;
  }
  const code = error?.code && MEDIA_ERROR_STATUS[error.code] ? error.code : MEDIA_ERROR.UPSTREAM_UNAVAILABLE;
  const status = MEDIA_ERROR_STATUS[code];
  res.setHeader("Cache-Control", "no-store");
  if (code === MEDIA_ERROR.RANGE_NOT_SATISFIABLE && error?.contentRange) {
    res.setHeader("Content-Range", error.contentRange);
  }
  res.removeHeader('ETag');
  res.removeHeader('Last-Modified');
  // Avoid Express generating a validator for an authorization failure.
  res.status(status).type('application/json').end(JSON.stringify({ ok: false, error: code }));
}

// REFINEMENT List 02 S2: semi-permanent JSON reads answer 304 when nothing changed.
//
// For a GET whose answer rarely changes (the Main profile header, the Verse hub
// list, the Verse identity and hero catalog) the 200 carries a STRONG ETag (a
// hash of the exact bytes sent) and `Cache-Control: private, no-cache`: the
// device may keep the answer but must ask every time, and a request whose
// `If-None-Match` names the current tag gets an empty 304 instead of the body.
//
// The handler runs in full either way: authorization, blocks and visibility are
// decided per request exactly as before; only the bytes on the wire change. A tag
// is a hash of one viewer's answer, so a tag from one account can only match
// another account's answer when the two answers are byte-identical. Errors and
// non-200 answers pass through untouched.
import crypto from "node:crypto";

export const REVALIDATED_JSON_CACHE = "private, no-cache";

/** The strong validator for an exact response body. */
export function strongEtag(text) {
  return `"${crypto.createHash("sha256").update(text, "utf8").digest("base64url").slice(0, 32)}"`;
}

/** RFC 9110 If-None-Match: weak comparison, `*`, or a comma list. */
export function ifNoneMatchHits(header, etag) {
  if (!header) return false;
  const raw = String(header).trim();
  if (raw === "*") return true;
  const opaque = etag.replace(/^W\//, "");
  return raw.split(",").some((part) => part.trim().replace(/^W\//, "") === opaque);
}

export function revalidatedJson(req, res, next) {
  return revalidate(req, res, next, []);
}

/**
 * The same, for a read whose 200 body carries a per-request value nobody reads
 * on success (List 02 correction: `/verses/mine` sends a fresh `traceId`, a
 * `tr_<time>_<random>` string, on every answer). Those top-level fields are left
 * out of the 200 body, so it is byte-stable; the request is still traceable
 * by its `X-Request-ID` header, and error answers keep their `traceId`.
 */
export function revalidatedJsonWithout(...fields) {
  const dropped = fields.map(String);
  return (req, res, next) => revalidate(req, res, next, dropped);
}

// REFINEMENT List 03 part 2: a dropped field may be nested ("packet.meta.packetBuiltAt", the shared-post read's
// per-request build time). Only the objects on the path are copied; the handler's own objects are never mutated.
function withoutPath(body, path) {
  const [head, ...rest] = path.split(".");
  if (!body || typeof body !== "object" || Array.isArray(body) || !Object.hasOwn(body, head)) return body;
  const copy = { ...body };
  if (rest.length) copy[head] = withoutPath(body[head], rest.join("."));
  else delete copy[head];
  return copy;
}

function revalidate(req, res, next, dropped) {
  if (req.method !== "GET" && req.method !== "HEAD") return next();
  const sendJson = res.json.bind(res);
  res.json = (raw) => {
    if (res.statusCode !== 200) return sendJson(raw);
    let body = raw;
    if (dropped.length && body && typeof body === "object" && !Array.isArray(body)) {
      for (const field of dropped) body = withoutPath(body, field);
    }
    const text = JSON.stringify(body);
    if (typeof text !== "string") return sendJson(raw);
    const etag = strongEtag(text);
    res.set("Cache-Control", REVALIDATED_JSON_CACHE);
    res.set("ETag", etag);
    if (ifNoneMatchHits(req.headers["if-none-match"], etag)) {
      res.removeHeader("Content-Type");
      res.removeHeader("Content-Length");
      return res.status(304).end();
    }
    res.type("application/json");
    return res.send(text);
  };
  return next();
}

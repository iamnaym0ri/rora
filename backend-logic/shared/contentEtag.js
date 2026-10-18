import { createHash } from "node:crypto";

/**
 * MAIN-B5 C5-2.2: a weak ETag over the CONTENT of a JSON response, for read
 * routes whose body also carries a per-request field (a trace id). Set it with
 * `res.set("ETag", contentEtag(content))` before `res.json(...)`: Express then
 * keeps this tag and answers a matching If-None-Match with 304 and no body, so
 * a background refresh of unchanged content costs one small round trip.
 */
export function contentEtag(content) {
  return `W/"c5-${createHash("sha1").update(JSON.stringify(content ?? null)).digest("base64url")}"`;
}

import { createHmac, timingSafeEqual } from "node:crypto";
import { deflateRawSync, inflateRawSync } from "node:zlib";

export const INBOX_V2_FILTERS = new Set(["all", "unread", "requests", "content", "mentions", "social"]);
const TTL_MS = 15 * 60 * 1000;
export class InboxV2Error extends Error {
  constructor(code, status = 400) { super(code); this.code = code; this.status = status; }
}
function signature(body, secret) {
  if (!secret) throw new InboxV2Error("inbox_temporarily_unavailable", 503);
  return createHmac("sha256", secret).update(`rora.inbox.v2|${body}`).digest("base64url");
}
export function issueInboxToken(value, { secret = process.env.SESSION_SECRET, now = Date.now() } = {}) {
  const json = Buffer.from(JSON.stringify({ ...value, expires: now + TTL_MS }));
  if (json.length > 4 * 1024 * 1024) throw new InboxV2Error("inbox_snapshot_too_large", 503);
  const body = deflateRawSync(json).toString("base64url");
  if (body.length > 90000) throw new InboxV2Error("inbox_snapshot_too_large", 503);
  return `${body}.${signature(body, secret)}`;
}
export function readInboxToken(token, { account, kind, secret = process.env.SESSION_SECRET, now = Date.now() } = {}) {
  if (typeof token !== "string" || token.length > 90044) throw new InboxV2Error("invalid_inbox_token");
  const [body, supplied, extra] = token.split(".");
  if (!body || !/^[A-Za-z0-9_-]+$/.test(body) || !supplied || extra) throw new InboxV2Error("invalid_inbox_token");
  const expected = signature(body, secret);
  if (!/^[A-Za-z0-9_-]{43}$/.test(supplied) || !timingSafeEqual(Buffer.from(supplied), Buffer.from(expected))) {
    throw new InboxV2Error("invalid_inbox_token");
  }
  let value;
  // Authenticate before inflation; enforce output length inside zlib itself.
  try { value = JSON.parse(inflateRawSync(Buffer.from(body, "base64url"), { maxOutputLength: 4 * 1024 * 1024 }).toString("utf8")); }
  catch { throw new InboxV2Error("invalid_inbox_token"); }
  if (value.account !== Number(account) || value.kind !== kind) throw new InboxV2Error("invalid_inbox_token");
  if (!Number.isFinite(value.expires) || value.expires <= now) throw new InboxV2Error("inbox_snapshot_expired", 409);
  return value;
}
// Exact observed delivery IDs, delta encoded before compression. Long bursts
// stay small in URL cursors even when global sequence ids are interleaved.
export function packInboxEventIds(ids) {
  const sorted = [...new Set(ids.map(String))].map(BigInt).sort((a,b) => a < b ? -1 : a > b ? 1 : 0);
  let previous = 0n;
  return sorted.map(id => { const delta = (id - previous).toString(); previous = id; return delta; });
}
export function unpackInboxEventIds(deltas) {
  if (!Array.isArray(deltas)) throw new InboxV2Error("invalid_inbox_token");
  let previous = 0n;
  return deltas.map(delta => {
    if (typeof delta !== "string" || !/^[0-9]{1,19}$/.test(delta)) throw new InboxV2Error("invalid_inbox_token");
    previous += BigInt(delta); return previous.toString();
  });
}
export function inboxFilterKey(filter = "all", bucket = "all") {
  if (!INBOX_V2_FILTERS.has(filter) || !["all", "requests", "content", "mentions", "social"].includes(bucket)) {
    throw new InboxV2Error("invalid_inbox_filter");
  }
  return `${filter}:${bucket}`;
}
export function inboxCountLabel(count) { return Number(count) > 9 ? "9+" : String(Math.max(0, Number(count) || 0)); }
// Timestamps retain the database's microseconds. Parse only the second and add
// the fraction, so ties do not become JS millisecond collisions.
export function inboxTimeKey(value) {
  const text = String(value || "");
  const match = /^(.*T\d{2}:\d{2}:\d{2})(?:\.(\d{1,6}))?(Z|[+-]\d{2}:?\d{2})$/.exec(text);
  if (!match) throw new InboxV2Error("invalid_inbox_timestamp");
  const second = Date.parse(`${match[1]}${match[3]}`);
  if (!Number.isFinite(second)) throw new InboxV2Error("invalid_inbox_timestamp");
  return BigInt(second) * 1000n + BigInt((match[2] || "").padEnd(6, "0"));
}
export function compareInboxRows(a, b) {
  const at = inboxTimeKey(a.created_at), bt = inboxTimeKey(b.created_at);
  if (at !== bt) return at > bt ? -1 : 1;
  const ai = BigInt(a.activityId), bi = BigInt(b.activityId);
  return ai === bi ? String(a.id).localeCompare(String(b.id)) : ai > bi ? -1 : 1;
}
/**
 * MAIN-B5 round 2 (iMac review #428 R1): the response projection of a stored
 * inbox event, shared by v1 and v2. `idempotency_key` is server-only dedupe
 * metadata: it stays in the database unchanged (retries keep their identity)
 * but never reaches a client, because it embeds ids (a hidden owner's, for one)
 * that the projected event deliberately withholds.
 */
const SERVER_ONLY_EVENT_FIELDS = ["idempotency_key", "idempotencyKey"];
export function presentableInboxEvent(event) {
  if (!event || typeof event !== "object" || !SERVER_ONLY_EVENT_FIELDS.some((key) => key in event)) return event;
  const out = { ...event };
  for (const key of SERVER_ONLY_EVENT_FIELDS) delete out[key];
  return out;
}
export function matchesInboxFilter(row, filter, bucket) {
  return (filter === "all" || (filter === "unread" ? ["unread", "actionable"].includes(row.status) : row.bucket === filter))
    && (bucket === "all" || row.bucket === bucket);
}

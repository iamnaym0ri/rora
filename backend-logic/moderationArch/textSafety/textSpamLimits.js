import { createHash } from "node:crypto";
import { rateLimitKeyed } from "../../shared/rateLimit.js";
import { normalizeText } from "./textScreening.js";

/**
 * Public spam limits (owner decision, 25 Nov 2026): ordinary talk, swearing
 * included, is never refused for its words; repetition and floods are. Public
 * writing surfaces only (comments, chat and Channel Hub, discussions, Verse
 * card comments; new writes, not edits or profile saves); never DMs or an
 * invite-only Verse. The counters are the existing rate-limit store
 * (shared/rateLimit.js: Redis, or memory without it), per account, across all
 * public surfaces together.
 *
 *   duplicate - the same text (after the screening's own normalisation: NFKC,
 *               case, spacing) at least DUPLICATE_MIN_CHARS long: DUPLICATE_LIMIT
 *               copies per DUPLICATE_WINDOW_SEC; the next one is refused (422
 *               content_refused, refusal "duplicate_text": the code every shipped
 *               client already treats as a definite refusal; #2836).
 *               Short replies ("lol", "nice", an emoji) are never counted.
 *   flood     - more than FLOOD_LIMIT writes in FLOOD_WINDOW_SEC: a slow-down
 *               until that window ends (429 with Retry-After).
 *
 * A retry of the same operation (the same Idempotency-Key, Channel Hub action
 * key or Look Into operation id) is counted once.
 */
export const SPAM_LIMITS = Object.freeze({
  DUPLICATE_MIN_CHARS: 10,
  DUPLICATE_LIMIT: 3,
  DUPLICATE_WINDOW_SEC: 600,
  FLOOD_LIMIT: 20,
  FLOOD_WINDOW_SEC: 30,
});
export const SPAM_SURFACES = Object.freeze(["main_comment", "verse_comment", "verse_chat", "reader_comment", "showcase_comment", "verse_card_comment"]);
export const DUPLICATE_MESSAGE = "You've already posted this a few times. Write something new, or try again in a few minutes.";
export const SLOW_DOWN_MESSAGE = "You're posting very fast. Wait a few seconds, then try again.";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const digest = (value) => createHash("sha256").update(value).digest("hex").slice(0, 32);

function operationKeyOf(req) {
  const candidates = [req.get?.("Idempotency-Key") ?? req.headers?.["idempotency-key"], req.body?.actionKey, req.params?.operationId];
  const key = candidates.map((v) => String(v ?? "")).find((v) => UUID.test(v));
  return key ? key.toLowerCase() : null;
}

/** Whether this request is a new public write the spam limits count. */
export function spamCounted(surface, req) {
  return SPAM_SURFACES.includes(surface) && String(req?.method || "POST").toUpperCase() === "POST";
}

/**
 * null to proceed, or `{ status, body, headers }` for a refused write. `limit`
 * is the rate-limit primitive (injectable for tests).
 */
export async function checkPublicSpam({ surface, req, texts }, { limit = rateLimitKeyed, now = Date.now } = {}) {
  const userId = Number(req?.user?.id ?? req?.session?.user?.id);
  if (!spamCounted(surface, req) || !Number.isSafeInteger(userId) || userId <= 0) return null;
  const operation = operationKeyOf(req);
  if (operation) {
    const first = await limit({ key: `spam-op:${userId}:${operation}`, windowSec: SPAM_LIMITS.DUPLICATE_WINDOW_SEC, limit: 1 });
    if (!first.allowed) return null;
  }
  const flood = await limit({ key: `spam-flood:${userId}`, windowSec: SPAM_LIMITS.FLOOD_WINDOW_SEC, limit: SPAM_LIMITS.FLOOD_LIMIT });
  if (!flood.allowed) {
    const retryAfterSeconds = Math.max(1, Math.min(SPAM_LIMITS.FLOOD_WINDOW_SEC, Math.ceil(((flood.resetAt || 0) - now()) / 1000)));
    return { status: 429, headers: { "Retry-After": String(retryAfterSeconds) },
      body: { ok: false, code: "slow_down", surface, error: SLOW_DOWN_MESSAGE, message: SLOW_DOWN_MESSAGE, retryAfterSeconds } };
  }
  const text = normalizeText((texts || []).filter((t) => typeof t === "string").join("\n")).trim();
  if ([...text].length < SPAM_LIMITS.DUPLICATE_MIN_CHARS) return null;
  const repeat = await limit({ key: `spam-dup:${userId}:${digest(text)}`, windowSec: SPAM_LIMITS.DUPLICATE_WINDOW_SEC, limit: SPAM_LIMITS.DUPLICATE_LIMIT });
  if (!repeat.allowed) {
    return { status: 422, body: { ok: false, code: "content_refused", refusal: "duplicate_text", surface, error: DUPLICATE_MESSAGE,
      message: DUPLICATE_MESSAGE, guidelinesPath: "/community-guidelines" } };
  }
  return null;
}

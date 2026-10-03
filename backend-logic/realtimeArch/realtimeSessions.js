// RORA REALTIME GATEWAY — SESSIONS
// ============================================================================
// A session ends when its row is deleted: a sign-out, an owner ending one
// device, a password change or reset, account deletion or deactivation, a
// moderation action. Every later request then finds nothing. A stream is the
// one request that never comes back for a second look, so it is TOLD, and it
// also CHECKS:
//
//   told    `endSessionStreams` / `endAccountStreams` run right after the row
//           is deleted and close the streams that session (or account) holds,
//           on this instance first and then on every other one over the bus.
//   checks  `sessionStillHolds` is the stream's own re-read of the session
//           store — once as soon as the stream registers (a sign-out that
//           finished while the stream was still being authorized found nothing
//           to close) and on every heartbeat (a lost bus hop, a revocation made
//           by a process with no hub). A missed signal costs one interval.
//
// What a stream remembers of its session is a TAG: a one-way digest of the
// session's stored row key. Not the session id — that is the server half of
// the cookie — and not the row key either, so nothing on the hub, on the bus
// or in a heap snapshot names a session. A revocation may name its session in
// either form the store accepts (the raw id a request holds, or the stored key
// the settings list shows), so it is turned into the tags of both readings;
// whichever was meant, one of them is the stream's.
//
// Nothing here throws. The session row is already gone when these run, and a
// realtime failure must never turn a sign-out into an error.

import { logger } from "../shared/logger.js";
import { lookupHash } from "../shared/protectedData.js";
import { sessionRowKey } from "../roraArch/services/protectedSessionStore.js";
import { endSessionsEverywhere } from "./realtimeBus.js";

const TAG_LABEL = "realtime-session";

function tagOfRowKey(rowKey) {
  return lookupHash(rowKey, TAG_LABEL);
}

/** The tag a stream carries for the session that opened it; null without one. */
export function streamSessionTag(sessionId) {
  const id = String(sessionId ?? "").trim();
  return id ? tagOfRowKey(sessionRowKey(id)) : null;
}

/** Tags that match a stream whether each ref is a raw session id or a stored row key. */
function tagsFor(refs) {
  const tags = new Set();
  for (const ref of Array.isArray(refs) ? refs : [refs]) {
    const value = String(ref ?? "").trim();
    if (!value) continue;
    tags.add(tagOfRowKey(value));                // read as a stored row key
    tags.add(tagOfRowKey(sessionRowKey(value))); // read as a raw session id
  }
  return [...tags];
}

function accountId(userId) {
  const id = Number(userId);
  return Number.isInteger(id) && id > 0 ? id : null;
}

/** One session ended — a sign-out, or its owner ending that device. Its streams close; the account's others stay. */
export function endSessionStreams({ userId, session }) {
  const id = accountId(userId);
  const sessionTags = tagsFor(session);
  if (!id || sessionTags.length === 0) return 0;
  try {
    return endSessionsEverywhere({ userId: id, sessionTags, keepTags: [] });
  } catch (error) {
    logger.warn({ err: error, context: "realtime.endSessionStreams" }, "Session ended but its realtime streams could not be closed; their heartbeat will");
    return 0;
  }
}

/** Every session of the account ended except `keep` (raw ids or stored keys). All its other streams close. */
export function endAccountStreams({ userId, keep = [] }) {
  const id = accountId(userId);
  if (!id) return 0;
  try {
    return endSessionsEverywhere({ userId: id, sessionTags: null, keepTags: tagsFor(keep) });
  } catch (error) {
    logger.warn({ err: error, context: "realtime.endAccountStreams" }, "Sessions revoked but their realtime streams could not be closed; their heartbeat will");
    return 0;
  }
}

/**
 * Does the stream's session still exist, and still belong to the stream's
 * account? One read through the configured express-session store — the same
 * lookup every request makes — so a revoked, signed-out or expired session
 * answers false. Rejects when the store cannot answer; the caller fails closed.
 *
 * With no store or no session id there is nothing to ask (a test harness that
 * fakes `req.session`), so it holds. Production always has both: the stream
 * was itself authorized by a session the store returned.
 */
export function sessionStillHolds({ store, sessionId, userId }) {
  if (!store || typeof store.get !== "function" || !sessionId) return Promise.resolve(true);
  return new Promise((resolve, reject) => {
    store.get(sessionId, (error, sess) => (error ? reject(error) : resolve(Number(sess?.user?.id) === Number(userId))));
  });
}

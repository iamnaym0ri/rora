/**
 * Session store reads/writes for the account-security surface.
 *
 * The table is owned by the protected session store (see
 * `roraArch/services/protectedSessionStore.js` and server.js): three columns —
 * `sid`, `sess` (json), `expire`. `sid` is a hash of the session id and the
 * payload is sealed, so this model no longer reads rows through PostgREST and
 * decodes them itself: it asks the one store that holds the keys. The account
 * id and last activity are the only values stored in the clear, and they are
 * what the store filters on.
 *
 * Deleting a row IS the revocation: express-session reads the store on every
 * request, so the next request from that browser finds nothing and is
 * unauthenticated. No token blocklist is needed.
 *
 * The one exception is a realtime stream — a single request that never comes
 * back to the store — so each delete here also ends the streams of the
 * sessions it removed, and the stream's own heartbeat re-reads the store as
 * the backstop (`realtimeArch/realtimeSessions.js`). That call never throws:
 * the revocation has already happened when it runs.
 */
import { getProtectedSessionStore } from "../services/protectedSessionStore.js";
import { endAccountStreams, endSessionStreams } from "../../realtimeArch/realtimeSessions.js";

/**
 * Every unexpired session belonging to a user, newest activity first.
 * Each row is `{ sid, sess, expire, legacy }` where `sid` is the STORED key —
 * what the settings list shows and what a revoke request must echo back.
 */
export async function listSessionsForUser(userId) {
  return getProtectedSessionStore().listForUser(userId);
}

/**
 * Delete one session, but only if it belongs to this user.
 *
 * Accepts the stored key (from the list) or a raw session id. The ownership
 * check is not redundant with the route's auth: without it, any authenticated
 * user could end any other user's session by guessing a key.
 *
 * @returns {Promise<boolean>} whether a row was actually removed
 */
export async function deleteSessionForUser(userId, sid, { revoke = null } = {}) {
  // `revoke` runs in the delete's transaction: the push revocation an explicit
  // sign-out owes the device that session registered (see the store).
  const removed = await getProtectedSessionStore().deleteForUser(userId, sid, { revoke });
  if (removed) endSessionStreams({ userId, session: sid });
  return removed;
}

/**
 * Delete every session for a user except the ones named (raw ids or keys).
 *
 * `keepSids` is the caller's own session — ending it too would sign them out
 * of the page they are using to do this, which reads as a bug rather than a
 * security action.
 *
 * @returns {Promise<number>} how many were removed
 */
export async function deleteOtherSessionsForUser(userId, keepSids = [], { revoke = null } = {}) {
  const removed = await getProtectedSessionStore().deleteOthersForUser(userId, keepSids, { revoke });
  endAccountStreams({ userId, keep: keepSids });
  return removed;
}

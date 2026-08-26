/**
 * Session store reads/writes for the account-security surface.
 *
 * The table is owned by `connect-pg-simple` (see server.js): three columns —
 * `sid`, `sess` (json), `expire`. There is no user_id column, so a user's
 * sessions are found by matching inside the JSON. Every live row carries
 * `sess.user.id`, which is what makes this possible at all.
 *
 * Deleting a row IS the revocation: express-session reads the store on every
 * request, so the next request from that browser finds nothing and is
 * unauthenticated. No token blocklist is needed.
 */
import { supabase } from "../../shared/db.js";

const TABLE = "session";

function ownedByUser(row, userId) {
  return Number(row?.sess?.user?.id) === Number(userId);
}

/**
 * Every unexpired session belonging to a user.
 *
 * `expire` is filtered server-side; ownership is filtered here, because the
 * store writes `sess` as `json` (not `jsonb`) and json has no containment
 * operator to filter on. The table is small — it prunes every 15 minutes and
 * holds tens of rows, not millions.
 */
export async function listSessionsForUser(userId) {
  const { data, error } = await supabase
    .from(TABLE)
    .select("sid, sess, expire")
    .gt("expire", new Date().toISOString());

  if (error) throw error;
  return (data || [])
    .filter((row) => ownedByUser(row, userId))
    .sort((left, right) => {
      const l = Number(left?.sess?.lastActivity || 0);
      const r = Number(right?.sess?.lastActivity || 0);
      return r - l;
    });
}

/**
 * Delete one session, but only if it belongs to this user.
 *
 * The ownership re-check is not redundant with the route's auth: without it,
 * any authenticated user could end any other user's session by guessing a sid.
 *
 * @returns {Promise<boolean>} whether a row was actually removed
 */
export async function deleteSessionForUser(userId, sid) {
  const target = String(sid || "").trim();
  if (!target) return false;

  const { data: row, error: readError } = await supabase
    .from(TABLE)
    .select("sid, sess")
    .eq("sid", target)
    .maybeSingle();

  if (readError) throw readError;
  if (!row || !ownedByUser(row, userId)) return false;

  const { error } = await supabase.from(TABLE).delete().eq("sid", target);
  if (error) throw error;
  return true;
}

/**
 * Delete every session for a user except the ones named.
 *
 * `keepSids` is the caller's own session — ending it too would sign them out
 * of the page they are using to do this, which reads as a bug rather than a
 * security action.
 *
 * @returns {Promise<number>} how many were removed
 */
export async function deleteOtherSessionsForUser(userId, keepSids = []) {
  const keep = new Set((Array.isArray(keepSids) ? keepSids : [keepSids]).filter(Boolean).map(String));
  const rows = await listSessionsForUser(userId);
  const doomed = rows.map((row) => row.sid).filter((sid) => !keep.has(sid));
  if (doomed.length === 0) return 0;

  const { error } = await supabase.from(TABLE).delete().in("sid", doomed);
  if (error) throw error;
  return doomed.length;
}

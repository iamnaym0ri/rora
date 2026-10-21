// VERSE-B6 owner Q6 (21 Oct), C6-CH-GRANT: per-member Channel Hub access
// grants, so approving an access request admits that member (CH-L1).
//
// A grant is the owner's explicit decision for ONE member in ONE channel. While
// it is active, that member passes the channel's read and write policies,
// including an announcements channel's owner-only posting. It does not lift a
// mute, a custom role without `verse.chat.write`, private-room admission,
// membership or the Verse/room/channel hierarchy: every other check of the
// shared authority still applies, and a grant is inert while its holder is not
// an active member (like private-room admission, it returns if they rejoin,
// unless the owner revoked it).
//
// Storage: `public.verse_chat_channel_grants`
// (migration VERSE_B6_2026-10-21_channel_access_grants.sql). Until that
// migration is applied, every read below answers "no grants", so the B6 API
// behaves exactly as before.
import { supabase } from "../../../shared/db.js";

export const CHANNEL_GRANT_TABLE = "verse_chat_channel_grants";
export const CHANNEL_GRANT_STATUS = Object.freeze({ ACTIVE: "active", REVOKED: "revoked" });
// A member's grants in one Verse, read with every aggregate (wall, dock,
// context, Look Into). Far above any real Verse; a larger set fails closed.
export const CHANNEL_GRANT_READ_LIMIT = 500;

/** The grants table (or the approve function) is not there yet: no grants. */
export function isMissingChannelGrantSchema(error) {
  const code = String(error?.code || "");
  if (["42P01", "42883", "PGRST202", "PGRST205"].includes(code)) return true;
  const message = String(error?.message || "");
  return /verse_chat_channel_grants|approve_channel_access_request_v1/.test(message)
    && /does not exist|could not find/i.test(message);
}

/** Channel ids this member holds an active grant for, in one Verse. */
export async function listActiveChannelGrantIds({ verseId, userId }, db = supabase) {
  const { data, error } = await db.from(CHANNEL_GRANT_TABLE)
    .select("channel_id")
    .eq("verse_id", Number(verseId))
    .eq("user_id", Number(userId))
    .eq("status", CHANNEL_GRANT_STATUS.ACTIVE)
    .order("channel_id", { ascending: true })
    .limit(CHANNEL_GRANT_READ_LIMIT + 1);
  if (error) {
    if (isMissingChannelGrantSchema(error)) return [];
    throw error;
  }
  const rows = Array.isArray(data) ? data : [];
  if (rows.length > CHANNEL_GRANT_READ_LIMIT) {
    throw Object.assign(new Error("channel grant read over its bound"), { code: "CHANNEL_GRANT_CAPACITY" });
  }
  return rows.map((row) => Number(row.channel_id)).filter(Number.isSafeInteger);
}

/** Does this member hold an active grant for this channel? */
export async function hasActiveChannelGrant({ channelId, userId }, db = supabase) {
  const { data, error } = await db.from(CHANNEL_GRANT_TABLE)
    .select("id")
    .eq("channel_id", Number(channelId))
    .eq("user_id", Number(userId))
    .eq("status", CHANNEL_GRANT_STATUS.ACTIVE)
    .limit(1);
  if (error) {
    if (isMissingChannelGrantSchema(error)) return false;
    throw error;
  }
  return Array.isArray(data) && data.length > 0;
}

/** The owner's view: every active grant in the Verse. */
export async function listVerseChannelGrants({ verseId }, db = supabase) {
  const { data, error } = await db.from(CHANNEL_GRANT_TABLE)
    .select("id, verse_id, channel_id, user_id, granted_by_user_id, access_request_id, status, created_at, updated_at")
    .eq("verse_id", Number(verseId))
    .eq("status", CHANNEL_GRANT_STATUS.ACTIVE)
    .order("created_at", { ascending: false })
    .limit(CHANNEL_GRANT_READ_LIMIT);
  if (error) {
    if (isMissingChannelGrantSchema(error)) return [];
    throw error;
  }
  return Array.isArray(data) ? data : [];
}

/**
 * Approve a pending request: ONE transaction marks it approved and writes (or
 * re-activates) the grant, so an approval can never report success without
 * admitting the member. Answers `{ outcome: "approved" | "already_approved",
 * grantId }`; throws `{ code: "ACCESS_REQUEST_UNAVAILABLE" }` for a request
 * that is no longer pending, foreign, or whose member/channel is gone, and
 * `{ code: "ACCESS_APPROVAL_UNAVAILABLE" }` before the migration is applied.
 */
export async function approveChannelAccessRequest({ verseId, requestId, ownerUserId }, db = supabase) {
  const { data, error } = await db.rpc("approve_channel_access_request_v1", {
    p_verse_id: Number(verseId),
    p_request_id: Number(requestId),
    p_owner_user_id: Number(ownerUserId),
  });
  if (error) {
    if (isMissingChannelGrantSchema(error)) {
      throw Object.assign(new Error("access approval unavailable"), { code: "ACCESS_APPROVAL_UNAVAILABLE" });
    }
    if (/access_request_unavailable/.test(String(error.message || ""))) {
      throw Object.assign(new Error("access request unavailable"), { code: "ACCESS_REQUEST_UNAVAILABLE" });
    }
    throw error;
  }
  const row = Array.isArray(data) ? data[0] : data;
  return { outcome: String(row?.outcome || "approved"), grantId: row?.grant_id == null ? null : String(row.grant_id) };
}

/** Revoke an active grant (owner). The row is kept as history. */
export async function revokeChannelGrant({ verseId, channelId, userId, revokerUserId }, db = supabase) {
  const now = new Date().toISOString();
  const { data, error } = await db.from(CHANNEL_GRANT_TABLE)
    .update({ status: CHANNEL_GRANT_STATUS.REVOKED, revoked_at: now, revoked_by_user_id: Number(revokerUserId), updated_at: now })
    .eq("verse_id", Number(verseId))
    .eq("channel_id", Number(channelId))
    .eq("user_id", Number(userId))
    .eq("status", CHANNEL_GRANT_STATUS.ACTIVE)
    .select("id, channel_id, user_id, status, revoked_at")
    .maybeSingle();
  if (error) {
    if (isMissingChannelGrantSchema(error)) return null;
    throw error;
  }
  return data || null;
}

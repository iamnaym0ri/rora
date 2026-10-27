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

// VERSE-B6 S-GRANT-NAME: the owner's access lists name each member by their
// persona in THIS Verse, never the Main profile. Same chain as the Channel Hub
// dock: the member's ACTIVE seat (verse_memberships.subaccount_id) and that
// seat's own profile (verse_sub_accounts.profiledata). Anyone without an active
// seat, or whose persona is purged or unnamed, answers no name.
/**
 * VERSE-B6S2 (iMac SR-EE2-03): the owner's list with completeness. It reads
 * one row past the cap, so `complete: false` says the list was cut and an
 * absence from it proves nothing. A table the read can't reach (missing, or a
 * schema-cache miss, #851) is `available: false`, never an empty complete list:
 * a failed read proves no absence. Any other failure throws.
 */
export async function listVerseChannelGrantsBounded({ verseId }, db = supabase) {
  const { data, error } = await db.from(CHANNEL_GRANT_TABLE)
    .select("id, verse_id, channel_id, user_id, granted_by_user_id, access_request_id, status, created_at, updated_at")
    .eq("verse_id", Number(verseId))
    .eq("status", CHANNEL_GRANT_STATUS.ACTIVE)
    .order("created_at", { ascending: false })
    .limit(CHANNEL_GRANT_READ_LIMIT + 1);
  if (error) {
    if (isMissingChannelGrantSchema(error)) return { grants: [], complete: false, available: false };
    throw error;
  }
  const rows = Array.isArray(data) ? data : [];
  return { grants: rows.slice(0, CHANNEL_GRANT_READ_LIMIT), complete: rows.length <= CHANNEL_GRANT_READ_LIMIT, available: true };
}

/**
 * VERSE-B6S2 (iMac SR-EE2-03): one member's grant on one channel, exactly:
 * `active`, `revoked` (the newest row was withdrawn) or `none` (never granted).
 * The recovery read after an uncertain withdrawal. A failed read throws,
 * including a missing table or a schema-cache miss (#851): an unreadable grant
 * is unknown, never `none`.
 */
export async function readChannelGrantStatus({ verseId, channelId, userId }, db = supabase) {
  const { data, error } = await db.from(CHANNEL_GRANT_TABLE)
    .select("id, channel_id, user_id, status, revoked_at, created_at, updated_at")
    .eq("verse_id", Number(verseId))
    .eq("channel_id", Number(channelId))
    .eq("user_id", Number(userId))
    .order("id", { ascending: false })
    .limit(1);
  if (error) throw error;
  const row = Array.isArray(data) ? data[0] : null;
  if (!row) return { state: "none", grant: null };
  return { state: row.status === CHANNEL_GRANT_STATUS.ACTIVE ? "active" : "revoked", grant: row };
}

export const CHANNEL_ACCESS_MEMBER_NAME_MAX = 96;
const MEMBER_LOOKUP_CHUNK = 200;

function personaDisplayName(profiledata) {
  const profile = profiledata && typeof profiledata === "object" && !Array.isArray(profiledata) ? profiledata : {};
  const text = String(profile.displayName || profile.display_name || profile.username || "").trim();
  return text ? text.slice(0, CHANNEL_ACCESS_MEMBER_NAME_MAX) : "";
}

/** Map of userId → `{ subaccountId, displayName }` for active members of one Verse. */
export async function listChannelAccessMembers({ verseId, userIds }, db = supabase) {
  const verse = Number(verseId);
  const ids = [...new Set((userIds || []).map(Number).filter((id) => Number.isSafeInteger(id) && id > 0))];
  const members = new Map();
  for (let start = 0; start < ids.length; start += MEMBER_LOOKUP_CHUNK) {
    const chunk = ids.slice(start, start + MEMBER_LOOKUP_CHUNK);
    const { data: seats, error: seatError } = await db.from("verse_memberships")
      .select("user_id, subaccount_id")
      .eq("verse_id", verse)
      .eq("status", "active")
      .in("user_id", chunk);
    if (seatError) throw seatError;
    const seatByUser = new Map();
    for (const seat of seats || []) {
      const subaccountId = Number(seat.subaccount_id);
      if (Number.isSafeInteger(subaccountId) && subaccountId > 0) seatByUser.set(Number(seat.user_id), subaccountId);
    }
    if (!seatByUser.size) continue;
    const { data: personas, error: personaError } = await db.from("verse_sub_accounts")
      .select("id, user_id, verse_id, profiledata, purged_at")
      .eq("verse_id", verse)
      .in("id", [...seatByUser.values()]);
    if (personaError) throw personaError;
    for (const persona of personas || []) {
      const userId = Number(persona.user_id);
      if (seatByUser.get(userId) !== Number(persona.id) || Number(persona.verse_id) !== verse || persona.purged_at) continue;
      const displayName = personaDisplayName(persona.profiledata);
      if (displayName) members.set(userId, { subaccountId: Number(persona.id), displayName });
    }
  }
  return members;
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

/**
 * Release 2.2.18 (owner item 20): a Verse persona's activity (active / idle / offline / hidden).
 *
 * Cause: DM members carried no presence, so every chat header said "Offline"; nothing updated a persona's activity
 * (subaccountCockpit.touchSubaccountActivity has no callers); and Main's heartbeat stops inside /verse/*.
 *
 * Now (table public.verse_persona_presence, migration 53 PLATFORM_SWEEP_2026-11-13_53_verse_persona_presence.sql; service role only, so it is never readable
 * through the public table API, unlike verse_sub_accounts):
 *   - POST /verses/presence/heartbeat { verseType, verseId, state } every 45 s while a Verse is on screen ("idle"
 *     after 5 quiet minutes), and while a Look Into conversation of that Verse is open in Main: records the
 *     persona's state and when it was seen; "active" also moves lastActiveAt.
 *   - every Verse DM send and Look Into send counts as activity (noteVersePersonaActivity).
 *   - presence: { status, lastActiveAt }: the recorded state while the last heartbeat is no older than 2 minutes,
 *     otherwise "offline" with lastActiveAt; "hidden" (and no time) when the owner's Main privacy.showOnlineStatus is
 *     false, or a block or restriction stands (presenceContract.presenceHiddenUserIds, Main's rule, fail-closed).
 * Look Into stays as it is: no origin marker anywhere (owner).
 * Everything here is best-effort: a presence failure never fails a send or a read.
 */
import { supabase } from "../../shared/db.js";
import { logger } from "../../shared/logger.js";
import { presenceHiddenUserIds } from "../../roraArch/contracts/presenceContract.js";

export const VERSE_PRESENCE_TABLE = "verse_persona_presence";
export const PRESENCE_FRESH_MS = 2 * 60_000;
export const PRESENCE_STATES = Object.freeze(["active", "idle"]);

let tableMissingLogged = false;
function missingTable(error) {
  const code = String(error?.code || "");
  return code === "42P01" || code === "PGRST205" || /verse_persona_presence/.test(String(error?.message || "")) && /not exist|schema cache/i.test(String(error?.message || ""));
}

/** Record one heartbeat. Returns true when it was written. */
export async function recordVersePersonaHeartbeat({ subAccId, state, now = new Date(), db = supabase }) {
  const id = Number(subAccId);
  if (!Number.isSafeInteger(id) || id <= 0 || !PRESENCE_STATES.includes(state)) return false;
  const at = now.toISOString();
  const row = { subaccount_id: id, state, seen_at: at, ...(state === "active" ? { last_active_at: at } : {}) };
  const { error } = await db.from(VERSE_PRESENCE_TABLE).upsert(row, { onConflict: "subaccount_id" });
  if (error) {
    if (missingTable(error)) {
      if (!tableMissingLogged) logger.warn({ context: "versePresence" }, "verse_persona_presence is not there yet; heartbeats are not recorded");
      tableMissingLogged = true;
      return false;
    }
    throw error;
  }
  return true;
}

/** A send counts as activity. Never throws. */
export function noteVersePersonaActivity(subAccId, { db = supabase } = {}) {
  return recordVersePersonaHeartbeat({ subAccId, state: "active", db })
    .catch((err) => { logger.warn({ err, context: "versePresence.activity" }, "Persona activity was not recorded"); return false; });
}

/** The presence one row reads as. Pure. */
export function presenceFromRow(row, { hidden = false, fallbackLastActiveAt = null, now = Date.now() } = {}) {
  if (hidden) return { status: "hidden", lastActiveAt: null };
  const seen = Date.parse(row?.seen_at || "");
  const lastActiveAt = row?.last_active_at || fallbackLastActiveAt || null;
  if (Number.isFinite(seen) && now - seen <= PRESENCE_FRESH_MS && PRESENCE_STATES.includes(row?.state)) {
    return { status: row.state, lastActiveAt };
  }
  return { status: "offline", lastActiveAt };
}

/**
 * Presence for personas, as the viewer may see it. `personas`: [{ id, user_id|userId, last_active_at? }].
 * Returns Map(String(subAccId) -> presence). An unreadable presence table reads as offline; an unreadable privacy
 * answer reads as hidden (fail-closed).
 */
export async function versePresenceFor({ personas = [], viewerUserId = null, db = supabase, now = Date.now() } = {}) {
  const list = (personas || []).filter((p) => p && p.id != null);
  const out = new Map();
  if (!list.length) return out;
  const ids = [...new Set(list.map((p) => Number(p.id)).filter((id) => Number.isSafeInteger(id) && id > 0))];
  let rows = [];
  try {
    const { data, error } = await db.from(VERSE_PRESENCE_TABLE).select("subaccount_id, state, seen_at, last_active_at").in("subaccount_id", ids);
    if (error && !missingTable(error)) throw error;
    rows = data || [];
  } catch (err) {
    logger.warn({ err, context: "versePresence.read" }, "Persona presence unavailable; reading as offline");
  }
  const byId = new Map(rows.map((r) => [String(r.subaccount_id), r]));
  let hidden;
  const owners = list.map((p) => Number(p.user_id ?? p.userId)).filter((id) => Number.isSafeInteger(id) && id > 0);
  try {
    hidden = await presenceHiddenUserIds(owners, viewerUserId);
  } catch {
    hidden = new Set(owners.filter((id) => id !== Number(viewerUserId)));
  }
  for (const p of list) {
    const owner = Number(p.user_id ?? p.userId);
    const ownerKnown = Number.isSafeInteger(owner) && owner > 0;
    out.set(String(p.id), presenceFromRow(byId.get(String(p.id)), {
      hidden: !ownerKnown || hidden.has(owner),
      fallbackLastActiveAt: p.last_active_at || null,
      now,
    }));
  }
  return out;
}

/** Adds `presence` to every member of these DM threads except the viewer's own persona. Mutates and returns them. */
export async function withDmMemberPresence(threads, { viewerUserId, selfSubAccId, db = supabase } = {}) {
  const list = Array.isArray(threads) ? threads : [];
  const members = [];
  for (const thread of list) {
    for (const member of Array.isArray(thread?.members) ? thread.members : []) {
      if (String(member?.id) !== String(selfSubAccId)) members.push(member);
    }
  }
  if (!members.length) return list;
  const presence = await versePresenceFor({ personas: members.map((m) => ({ id: m.id, user_id: m.userId })), viewerUserId, db });
  for (const thread of list) {
    for (const group of [thread?.members, thread?.others, thread?.other ? [thread.other] : null]) {
      for (const member of Array.isArray(group) ? group : []) {
        if (String(member?.id) === String(selfSubAccId)) continue;
        const value = presence.get(String(member?.id));
        if (value) member.presence = value;
      }
    }
  }
  return list;
}

/**
 * Presence System Foundation
 *
 * Defines presence status semantics, storage/read/update approach,
 * and friend-facing visibility rules.
 *
 * Statuses:
 *   active   - User is currently interacting with the platform
 *   idle     - User has the app open but hasn't interacted recently (5min+)
 *   inactive - User hasn't been seen in a longer window (30min+)
 *   dnd      - Do Not Disturb (user-set, hides from presence queries)
 *   offline  - User is not connected
 */

import { supabase } from "../../shared/db.js";
import * as settingsModel from "../models/settingsModel.js";
import * as blockModel from "../models/blockModel.js";
import { logger } from "../../shared/logger.js";
import { getPresenceCache, withHeldBeats } from "../services/presenceCache.js";

// --- Constants ---

export const PRESENCE_STATUS = {
  ACTIVE: "active",
  IDLE: "idle",
  INACTIVE: "inactive",
  DND: "dnd",
  OFFLINE: "offline",
};

const IDLE_THRESHOLD_MS = 5 * 60 * 1000;      // 5 minutes
const INACTIVE_THRESHOLD_MS = 30 * 60 * 1000;  // 30 minutes
const OFFLINE_THRESHOLD_MS = 60 * 60 * 1000;   // 1 hour

// --- Presence Operations ---

/**
 * Update user's presence heartbeat.
 * Called on user activity (API calls, explicit heartbeat).
 * REFINEMENT list 04: the beat is held in Redis and Postgres is written at most once per 10 minutes per account
 * (services/presenceCache.js); reads apply the held beat, so the derived status is unchanged. Without Redis, every
 * beat writes Postgres as before.
 */
export async function heartbeat(userId) {
  const at = Date.now();
  const cache = getPresenceCache();
  if (cache && !(await cache.beat(userId, at))) return;
  const now = new Date(at).toISOString();
  const { error } = await supabase
    .from("user_presence")
    .upsert(
      {
        user_id: userId,
        status: PRESENCE_STATUS.ACTIVE,
        last_heartbeat_at: now,
        last_active_at: now,
        updated_at: now,
      },
      { onConflict: "user_id" }
    );

  if (error) {
    logger.error({ err: error, context: "heartbeat" }, "Presence heartbeat failed");
    await cache?.releaseWrite(userId);
  }
}

/**
 * Set user's presence status explicitly (e.g., DND).
 */
export async function setStatus(userId, status, customStatus = null) {
  if (!Object.values(PRESENCE_STATUS).includes(status)) {
    throw new Error(`Invalid presence status: ${status}`);
  }

  const now = new Date().toISOString();
  const { error } = await supabase
    .from("user_presence")
    .upsert(
      {
        user_id: userId,
        status,
        custom_status: customStatus,
        last_heartbeat_at: now,
        updated_at: now,
      },
      { onConflict: "user_id" }
    );

  if (error) logger.error({ err: error, context: "setStatus" }, "Presence status update failed");
  // The next beat writes Postgres (and sets the status back to active), exactly as before the Redis beat.
  await getPresenceCache()?.releaseWrite(userId);
}

/**
 * Get presence for a single user.
 * If the target user has showOnlineStatus=false, returns hidden unless
 * the requesting user is the same user (requestingUserId).
 */
export async function getPresence(userId, requestingUserId = null) {
  // Check if user has hidden their online status or is blocked (unless viewing own status)
  if (requestingUserId && requestingUserId !== userId) {
    let hidden = true;
    let blocked = true;

    try {
      hidden = await isPresenceHidden(userId);
    } catch {
      hidden = true;
    }

    try {
      blocked = await blockModel.isBlocked(userId, requestingUserId);
    } catch {
      blocked = true;
    }

    // A RESTRICTION also hides presence, in one direction: if `userId`
    // restricted the caller, the caller stops seeing when they are around.
    // It returns the same "hidden" a privacy setting returns, deliberately —
    // a status the restricted party could tell apart from "they hid it" would
    // announce the restriction, which is the one thing it must never do.
    let restricted = true;
    try {
      restricted = (await blockModel.filterRestrictorsOf(requestingUserId, [userId])).length > 0;
    } catch {
      restricted = true;
    }

    if (hidden || blocked || restricted) return { userId, status: "hidden" };
  }

  const { data, error } = await supabase
    .from("user_presence")
    .select("*")
    .eq("user_id", userId)
    .maybeSingle();

  if (error) {
    logger.error({ err: error, context: "getPresence" }, "Presence lookup failed");
    return null;
  }
  if (!data) return { userId, status: PRESENCE_STATUS.OFFLINE };
  const [row] = withHeldBeats([data], await getPresenceCache()?.lastBeats([data.user_id]));
  return resolvePresenceStatus(row);
}

/**
 * Get presence for multiple users (batch, for friend lists).
 * Respects showOnlineStatus privacy setting — hidden users return status "hidden".
 * @param {number[]} userIds
 * @param {number|null} requestingUserId - the user making the request (to exclude self from hiding)
 * @returns {Promise<Map<number, Object>>}
 */
export async function getPresenceBatch(userIds, requestingUserId = null) {
  if (!userIds.length) return new Map();

  // Load presence + privacy settings in parallel.
  const [presenceResult, hiddenSet, blockedLookup, restrictorLookup] = await Promise.all([
    supabase.from("user_presence").select("*").in("user_id", userIds),
    getHiddenUserIds(userIds, requestingUserId),
    requestingUserId
      ? blockModel
          .getBidirectionalBlockedIds(requestingUserId)
          .then((ids) => ({ ids, failed: false }))
          .catch(() => ({ ids: [], failed: true }))
      : Promise.resolve({ ids: [], failed: false }),
    // Who among these people has restricted the CALLER. Same fail-closed
    // shape as the block lookup: an unavailable answer hides rather than
    // reveals.
    requestingUserId
      ? blockModel
          .filterRestrictorsOf(requestingUserId, userIds)
          .then((ids) => ({ ids, failed: false }))
          .catch(() => ({ ids: [], failed: true }))
      : Promise.resolve({ ids: [], failed: false }),
  ]);

  // Merge blocked IDs into hidden set. If lookup fails, fail closed by hiding all targets.
  if (blockedLookup?.failed) {
    for (const id of userIds) {
      if (id !== requestingUserId) hiddenSet.add(id);
    }
  } else {
    const blockedSet = new Set(blockedLookup?.ids || []);
    for (const id of blockedSet) {
      if (id !== requestingUserId) hiddenSet.add(id);
    }
  }

  if (restrictorLookup?.failed) {
    for (const id of userIds) {
      if (id !== requestingUserId) hiddenSet.add(id);
    }
  } else {
    for (const id of restrictorLookup?.ids || []) {
      if (id !== requestingUserId) hiddenSet.add(id);
    }
  }

  if (presenceResult.error) {
    logger.error({ err: presenceResult.error, context: "getPresenceBatch" }, "Presence batch lookup failed");
    return new Map();
  }

  const result = new Map();
  const rows = presenceResult.data || [];
  const held = rows.length ? await getPresenceCache()?.lastBeats(rows.map((row) => row.user_id)) : null;
  for (const row of withHeldBeats(rows, held)) {
    if (hiddenSet.has(row.user_id)) {
      result.set(row.user_id, { userId: row.user_id, status: "hidden" });
    } else {
      result.set(row.user_id, resolvePresenceStatus(row));
    }
  }
  // Fill missing with offline or hidden
  for (const id of userIds) {
    if (!result.has(id)) {
      if (hiddenSet.has(id)) {
        result.set(id, { userId: id, status: "hidden" });
      } else {
        result.set(id, { userId: id, status: PRESENCE_STATUS.OFFLINE });
      }
    }
  }
  return result;
}

/**
 * Release 2.2.18 (owner item 20): who among `userIds` the requester may not see as online: Main's own rule, as
 * getPresenceBatch applies it (privacy.showOnlineStatus === false, a block either way, or a restriction of the
 * requester), failing closed. The requester is never hidden from themselves. Used for Verse personas, whose owners'
 * Main setting decides.
 */
export async function presenceHiddenUserIds(userIds, requestingUserId = null) {
  const ids = [...new Set((userIds || []).map(Number).filter((id) => Number.isSafeInteger(id) && id > 0))];
  if (!ids.length) return new Set();
  const [hidden, blocked, restrictors] = await Promise.all([
    getHiddenUserIds(ids, requestingUserId),
    requestingUserId
      ? blockModel.getBidirectionalBlockedIds(requestingUserId).then((list) => ({ list, failed: false })).catch(() => ({ list: [], failed: true }))
      : Promise.resolve({ list: [], failed: false }),
    requestingUserId
      ? blockModel.filterRestrictorsOf(requestingUserId, ids).then((list) => ({ list, failed: false })).catch(() => ({ list: [], failed: true }))
      : Promise.resolve({ list: [], failed: false }),
  ]);
  for (const lookup of [blocked, restrictors]) {
    const listed = lookup.failed ? ids : (lookup.list || []).map(Number);
    for (const id of listed) if (id !== Number(requestingUserId)) hidden.add(id);
  }
  return hidden;
}

/**
 * Mark user as offline (on logout / session end).
 */
export async function goOffline(userId) {
  const now = new Date().toISOString();
  const { error } = await supabase
    .from("user_presence")
    .upsert(
      {
        user_id: userId,
        status: PRESENCE_STATUS.OFFLINE,
        updated_at: now,
      },
      { onConflict: "user_id" }
    );

  if (error) logger.error({ err: error, context: "goOffline" }, "Failed to mark presence offline");
  await getPresenceCache()?.releaseWrite(userId);
}

// --- Privacy helpers ---

async function isPresenceHidden(userId) {
  try {
    const row = await settingsModel.getSettingsRow(userId);
    return row?.settings?.privacy?.showOnlineStatus === false;
  } catch {
    // Fail closed on settings read errors.
    return true;
  }
}

async function getHiddenUserIds(userIds, requestingUserId) {
  const hidden = new Set();
  try {
    // Batch-load settings for all requested users
    const { data, error } = await supabase
      .from("rora_main_settings")
      .select("user_id, settings")
      .in("user_id", userIds);

    if (error) {
      for (const id of userIds) {
        if (id !== requestingUserId) hidden.add(id);
      }
      return hidden;
    }

    for (const row of data || []) {
      if (row.user_id === requestingUserId) continue; // Don't hide own status
      if (row.settings?.privacy?.showOnlineStatus === false) {
        hidden.add(row.user_id);
      }
    }
  } catch {
    // Fail closed on settings read errors.
    for (const id of userIds) {
      if (id !== requestingUserId) hidden.add(id);
    }
  }
  return hidden;
}

// --- Internal ---

/**
 * Resolve actual presence status from heartbeat timestamps.
 * DND is always respected (user-set). For other statuses,
 * we derive from last_heartbeat_at.
 */
function resolvePresenceStatus(row) {
  if (row.status === PRESENCE_STATUS.DND) {
    return {
      userId: row.user_id,
      status: PRESENCE_STATUS.DND,
      customStatus: row.custom_status,
      lastActiveAt: row.last_active_at,
    };
  }

  const now = Date.now();
  const lastBeat = row.last_heartbeat_at ? new Date(row.last_heartbeat_at).getTime() : 0;
  const elapsed = now - lastBeat;

  let derivedStatus;
  if (elapsed < IDLE_THRESHOLD_MS) {
    derivedStatus = PRESENCE_STATUS.ACTIVE;
  } else if (elapsed < INACTIVE_THRESHOLD_MS) {
    derivedStatus = PRESENCE_STATUS.IDLE;
  } else if (elapsed < OFFLINE_THRESHOLD_MS) {
    derivedStatus = PRESENCE_STATUS.INACTIVE;
  } else {
    derivedStatus = PRESENCE_STATUS.OFFLINE;
  }

  return {
    userId: row.user_id,
    status: derivedStatus,
    customStatus: row.custom_status,
    lastActiveAt: row.last_active_at,
  };
}

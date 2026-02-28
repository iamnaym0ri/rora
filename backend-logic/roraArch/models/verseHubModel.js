import { supabase } from "../../shared/db.js";
import * as socialModel from "./socialModel.js";

function relationMissing(error) {
  const msg = String(error?.message || "").toLowerCase();
  return (
    msg.includes("does not exist") ||
    msg.includes("relation") ||
    msg.includes("schema cache") ||
    msg.includes("could not find")
  );
}

function recoverableSchemaError(error) {
  const msg = String(error?.message || "").toLowerCase();
  const code = String(error?.code || "").toUpperCase();
  return (
    relationMissing(error) ||
    code === "42501" ||
    msg.includes("permission denied") ||
    msg.includes("not authorized")
  );
}

function compactError(error) {
  return {
    message: error?.message || null,
    code: error?.code || null,
    details: error?.details || null,
    hint: error?.hint || null,
  };
}

function warnRecoverable(scope, primaryError, fallbackError = null) {
  console.warn(`[verseHubModel.${scope}] using empty fallback`, {
    primary: compactError(primaryError),
    fallback: fallbackError ? compactError(fallbackError) : null,
  });
}

function asIsoCutoff(days) {
  const safe = Number(days || 0);
  if (!Number.isFinite(safe) || safe <= 0) return null;
  return new Date(Date.now() - safe * 86400 * 1000).toISOString();
}

async function loadJoinedRowsFromVerseSubAccounts(userId) {
  const { data, error } = await supabase
    .from("verse_sub_accounts")
    .select("id, user_id, versetype, profiledata, created_at, acc_settings")
    .eq("user_id", userId);

  if (error) throw error;
  return (data || []).map((row) => ({
    id: row.id,
    user_id: row.user_id,
    versetype: row.versetype,
    profiledata: row.profiledata || {},
    created_at: row.created_at || null,
    acc_settings: row.acc_settings || {},
  }));
}

async function loadJoinedRowsFromSubAccounts(userId) {
  const { data, error } = await supabase
    .from("sub_accounts")
    .select("id, user_id, versetype, profile_data, created_at, acc_settings")
    .eq("user_id", userId);

  if (error) throw error;
  return (data || []).map((row) => ({
    id: row.id,
    user_id: row.user_id,
    versetype: row.versetype,
    profiledata: row.profile_data || {},
    created_at: row.created_at || null,
    acc_settings: row.acc_settings || {},
  }));
}

async function loadAllJoinedRowsFromVerseSubAccounts(limit = 5000) {
  const { data, error } = await supabase
    .from("verse_sub_accounts")
    .select("id, user_id, versetype, created_at")
    .limit(limit);
  if (error) throw error;
  return data || [];
}

async function loadAllJoinedRowsFromSubAccounts(limit = 5000) {
  const { data, error } = await supabase
    .from("sub_accounts")
    .select("id, user_id, versetype, created_at")
    .limit(limit);
  if (error) throw error;
  return data || [];
}

export async function getJoinedVerseSubaccounts(userId) {
  try {
    return await loadJoinedRowsFromVerseSubAccounts(userId);
  } catch (primaryError) {
    if (!recoverableSchemaError(primaryError)) throw primaryError;
    try {
      return await loadJoinedRowsFromSubAccounts(userId);
    } catch (fallbackError) {
      if (!recoverableSchemaError(fallbackError)) throw fallbackError;
      warnRecoverable("getJoinedVerseSubaccounts", primaryError, fallbackError);
      return [];
    }
  }
}

export async function getAllJoinedVerseRows(limit = 5000) {
  try {
    return await loadAllJoinedRowsFromVerseSubAccounts(limit);
  } catch (primaryError) {
    if (!recoverableSchemaError(primaryError)) throw primaryError;
    try {
      return await loadAllJoinedRowsFromSubAccounts(limit);
    } catch (fallbackError) {
      if (!recoverableSchemaError(fallbackError)) throw fallbackError;
      warnRecoverable("getAllJoinedVerseRows", primaryError, fallbackError);
      return [];
    }
  }
}

export async function getFriendIds(userId) {
  try {
    const rows = await socialModel.myFriends(userId);
    return Array.from(
      new Set(
        (rows || [])
          .map((row) => Number(row.friend_id))
          .filter((id) => Number.isFinite(id))
      )
    );
  } catch (error) {
    console.warn("[verseHubModel.getFriendIds] fallback to empty friend list", compactError(error));
    return [];
  }
}

export async function getFriendVerseParticipation(friendIds = []) {
  const ids = Array.from(new Set((friendIds || []).filter((x) => Number.isFinite(Number(x)))));
  if (!ids.length) return {};

  let rows;
  try {
    const { data, error } = await supabase
      .from("verse_sub_accounts")
      .select("user_id, versetype")
      .in("user_id", ids);
    if (error) throw error;
    rows = data || [];
  } catch (primaryError) {
    if (!recoverableSchemaError(primaryError)) throw primaryError;
    const { data, error: fallbackError } = await supabase
      .from("sub_accounts")
      .select("user_id, versetype")
      .in("user_id", ids);
    if (fallbackError) {
      if (!recoverableSchemaError(fallbackError)) throw fallbackError;
      warnRecoverable("getFriendVerseParticipation", primaryError, fallbackError);
      return {};
    }
    rows = data || [];
  }

  const byVerse = {};
  const verseUsers = new Map();

  for (const row of rows) {
    const vt = String(row.versetype || "").trim();
    if (!vt) continue;
    if (!verseUsers.has(vt)) verseUsers.set(vt, new Set());
    verseUsers.get(vt).add(Number(row.user_id));
  }

  for (const [verseType, set] of verseUsers.entries()) {
    byVerse[verseType] = set.size;
  }

  return byVerse;
}

export async function getGlobalVerseParticipation(limit = 10000) {
  const rows = await getAllJoinedVerseRows(limit);
  const byVerse = {};
  const seen = new Map();

  for (const row of rows) {
    const vt = String(row.versetype || "").trim();
    const userId = Number(row.user_id);
    if (!vt || !Number.isFinite(userId)) continue;

    if (!seen.has(vt)) seen.set(vt, new Set());
    seen.get(vt).add(userId);
  }

  for (const [vt, set] of seen.entries()) {
    byVerse[vt] = set.size;
  }

  return byVerse;
}

export async function getUserVerseEngagement(subAccIds = [], windowDays = 45) {
  const ids = Array.from(
    new Set((subAccIds || []).map((x) => Number(x)).filter((x) => Number.isFinite(x)))
  );
  if (!ids.length) return {};

  const cutoff = asIsoCutoff(windowDays);
  let query = supabase
    .from("verse_feed_events")
    .select("subaccount_id, verse_type, event_type, weight, created_at")
    .in("subaccount_id", ids)
    .limit(6000);

  if (cutoff) query = query.gte("created_at", cutoff);

  const { data, error } = await query;
  if (error) {
    if (relationMissing(error)) return {};
    throw error;
  }

  const byVerse = {};
  for (const row of data || []) {
    const vt = String(row.verse_type || "").trim();
    if (!vt) continue;
    if (!byVerse[vt]) {
      byVerse[vt] = {
        eventCount: 0,
        weightedEvents: 0,
        lastEventAt: null,
      };
    }
    byVerse[vt].eventCount += 1;
    byVerse[vt].weightedEvents += Number(row.weight || 1);
    const stamp = row.created_at ? new Date(row.created_at).toISOString() : null;
    if (stamp && (!byVerse[vt].lastEventAt || stamp > byVerse[vt].lastEventAt)) {
      byVerse[vt].lastEventAt = stamp;
    }
  }

  return byVerse;
}

export async function getRecentFriendVerseActivity(friendIds = [], windowDays = 14) {
  const ids = Array.from(
    new Set((friendIds || []).map((x) => Number(x)).filter((x) => Number.isFinite(x)))
  );
  if (!ids.length) return [];

  let friendSubAccRows;
  try {
    const { data, error } = await supabase
      .from("verse_sub_accounts")
      .select("id, user_id, versetype")
      .in("user_id", ids);
    if (error) throw error;
    friendSubAccRows = data || [];
  } catch (primaryError) {
    if (!recoverableSchemaError(primaryError)) throw primaryError;
    const { data, error: fallbackError } = await supabase
      .from("sub_accounts")
      .select("id, user_id, versetype")
      .in("user_id", ids);
    if (fallbackError) {
      if (!recoverableSchemaError(fallbackError)) throw fallbackError;
      warnRecoverable("getRecentFriendVerseActivity.lookupSubaccounts", primaryError, fallbackError);
      return [];
    }
    friendSubAccRows = data || [];
  }

  const subAccIds = friendSubAccRows
    .map((row) => Number(row.id))
    .filter((id) => Number.isFinite(id));

  if (!subAccIds.length) return [];

  const cutoff = asIsoCutoff(windowDays);
  let query = supabase
    .from("verse_activity_events")
    .select("id, verse_type, actor_sub_acc_id, activity_type, created_at, object_type")
    .in("actor_sub_acc_id", subAccIds)
    .order("created_at", { ascending: false })
    .limit(200);

  if (cutoff) query = query.gte("created_at", cutoff);

  const { data, error } = await query;
  if (error) {
    if (relationMissing(error)) return [];
    throw error;
  }

  const bySubAccId = new Map(
    friendSubAccRows
      .map((row) => [Number(row.id), row])
      .filter(([id]) => Number.isFinite(id))
  );

  return (data || []).map((event) => {
    const owner = bySubAccId.get(Number(event.actor_sub_acc_id)) || null;
    return {
      id: event.id,
      verseType: event.verse_type,
      activityType: event.activity_type,
      objectType: event.object_type,
      createdAt: event.created_at,
      friendUserId: owner?.user_id || null,
      friendSubAccId: owner?.id || null,
    };
  });
}

export async function getUsersByIds(userIds = []) {
  const ids = Array.from(
    new Set((userIds || []).map((x) => Number(x)).filter((x) => Number.isFinite(x)))
  );
  if (!ids.length) return [];

  const { data, error } = await supabase
    .from("rora")
    .select("id, username, name")
    .in("id", ids);
  if (error) throw error;

  const { data: profiles, error: profileError } = await supabase
    .from("user_profiles")
    .select("user_id, profile_picture")
    .in("user_id", ids);
  if (profileError) throw profileError;

  const picByUser = new Map(
    (profiles || []).map((row) => [Number(row.user_id), row.profile_picture || null])
  );

  return (data || []).map((user) => ({
    ...user,
    pfp: picByUser.get(Number(user.id)) || null,
  }));
}

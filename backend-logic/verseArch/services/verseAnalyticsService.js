// parking2 §6.6 — verse analytics summary service.
//
// Computes live counts directly from existing tables (no aggregate
// storage). Each metric is returned with an `available` flag so the
// caller can be honest about which counts come from the database and
// which could not be computed. Windows: 24h, 7d, 30d, all.
//
// SELF-VERSE MVP REPAIR — Phase 6 (telemetry/support truth).
//   `verse_chat_messages` has NO `verse_id` column. The previous message /
//   active-sender metrics selected `verse_chat_messages.verse_id`, which errored
//   (Postgres 42703) and surfaced a misleading `read_failed` zero for EVERY
//   verse (self and predefined). Message metrics are now counted through the
//   real storage shape: `verse_chat_rooms.verse_id` / `verse_chat_channels.verse_id`
//   → room/channel ids → `verse_chat_messages.room_id` / `.channel_id`. The
//   summary also carries the canonical instance identity (verseId, slug,
//   templateKey, recipeKey, recipeInstanceId, safe route, metric scope) so two
//   self-verses sharing `aesthetic_club` stay distinct and never route to
//   `/verse/aesthetic_club`.

import { supabase } from "../../shared/db.js";
import { logger } from "../../shared/logger.js";
import * as verseModel from "../verseModel.js";
import { getActiveRecipeInstanceForVerse } from "./recipeInstanceService.js";
import { buildAnalyticsInstanceContext } from "../../roraArch/services/analyticsInstanceContext.js";
// H15 — the three-state value rule, authored in Phase 0. `toLegacyEnvelope`
// keeps the `{ available, value }` shape every existing reader consumes while
// making `available` finally tell the truth, and carries `state` + `reason`
// alongside for readers that want the distinction.
import {
  VALUE_REASON,
  notApplicableValue,
  okValue,
  toLegacyEnvelope,
  unavailableValue,
} from "../../roraArch/contracts/valueState.js";

const MISSING_TABLE_CODES = new Set(["42P01", "PGRST205"]);

function isMissingTable(error) {
  if (!error) return false;
  const code = String(error.code || "").trim();
  if (MISSING_TABLE_CODES.has(code)) return true;
  const msg = String(error.message || "").toLowerCase();
  return msg.includes("does not exist");
}

function windowStartIso(window) {
  const w = String(window || "7d").toLowerCase();
  if (w === "all") return null;
  const now = Date.now();
  const ms =
    w === "24h" ? 24 * 60 * 60 * 1000
    : w === "30d" ? 30 * 24 * 60 * 60 * 1000
    : 7 * 24 * 60 * 60 * 1000;
  return new Date(now - ms).toISOString();
}

async function countTable({ table, verseField = "verse_id", verseId, sinceIso = null, extraEq = null }) {
  try {
    let q = supabase.from(table).select("*", { count: "exact", head: true }).eq(verseField, Number(verseId));
    if (sinceIso) q = q.gte("created_at", sinceIso);
    if (extraEq) {
      for (const [k, v] of Object.entries(extraEq)) q = q.eq(k, v);
    }
    const { count, error } = await q;
    if (error) {
      if (isMissingTable(error)) return toLegacyEnvelope(unavailableValue(VALUE_REASON.BACKEND_MISSING));
      logger.warn({ err: error, table, verseId }, "countTable failed");
      return toLegacyEnvelope(unavailableValue(VALUE_REASON.READ_FAILED));
    }
    return toLegacyEnvelope(okValue(count || 0));
  } catch (err) {
    logger.warn({ err, table, verseId }, "countTable threw");
    return toLegacyEnvelope(unavailableValue(VALUE_REASON.READ_FAILED));
  }
}

// Phase 6 — the room/channel/recipe-instance join bridge for message metrics.
// Resolves the verse's chat rooms + channels (which DO carry verse_id) so
// messages (which do NOT) can be counted by room_id / channel_id. Returns the
// scope plus the raw rows (so the instance context can derive metricScope).
async function resolveVerseChatScope(verseId) {
  const vid = Number(verseId);
  let roomRows = [];
  let channelRows = [];
  let roomsAvailable = true;
  let channelsAvailable = true;

  const [roomsRes, channelsRes] = await Promise.all([
    supabase.from("verse_chat_rooms").select("id, verse_id, recipe_instance_id").eq("verse_id", vid),
    supabase.from("verse_chat_channels").select("id, verse_id, room_id, recipe_instance_id").eq("verse_id", vid),
  ]);

  if (roomsRes.error) {
    if (isMissingTable(roomsRes.error)) roomsAvailable = false;
    else logger.warn({ err: roomsRes.error, verseId }, "resolveVerseChatScope rooms failed");
  } else {
    roomRows = Array.isArray(roomsRes.data) ? roomsRes.data : [];
  }
  if (channelsRes.error) {
    if (isMissingTable(channelsRes.error)) channelsAvailable = false;
    else logger.warn({ err: channelsRes.error, verseId }, "resolveVerseChatScope channels failed");
  } else {
    channelRows = Array.isArray(channelsRes.data) ? channelsRes.data : [];
  }

  return { roomRows, channelRows, roomsAvailable, channelsAvailable };
}

// Phase 6 — count messages by room ids (never verse_chat_messages.verse_id).
async function countMessagesByRooms({ roomIds, sinceIso }) {
  if (!Array.isArray(roomIds) || roomIds.length === 0) return toLegacyEnvelope(okValue(0));
  try {
    let q = supabase
      .from("verse_chat_messages")
      .select("*", { count: "exact", head: true })
      .in("room_id", roomIds);
    if (sinceIso) q = q.gte("created_at", sinceIso);
    const { count, error } = await q;
    if (error) {
      if (isMissingTable(error)) return toLegacyEnvelope(unavailableValue(VALUE_REASON.BACKEND_MISSING));
      logger.warn({ err: error, roomIds: roomIds.length }, "countMessagesByRooms failed");
      return toLegacyEnvelope(unavailableValue(VALUE_REASON.READ_FAILED));
    }
    return toLegacyEnvelope(okValue(count || 0));
  } catch (err) {
    logger.warn({ err }, "countMessagesByRooms threw");
    return toLegacyEnvelope(unavailableValue(VALUE_REASON.READ_FAILED));
  }
}

// Phase 6 — distinct senders counted via room join (never verse_id).
async function distinctSenderCountByRooms({ roomIds, sinceIso }) {
  if (!Array.isArray(roomIds) || roomIds.length === 0) return toLegacyEnvelope(okValue(0));
  try {
    let q = supabase
      .from("verse_chat_messages")
      .select("sender_subaccount_id")
      .in("room_id", roomIds);
    if (sinceIso) q = q.gte("created_at", sinceIso);
    const { data, error } = await q;
    if (error) {
      if (isMissingTable(error)) return toLegacyEnvelope(unavailableValue(VALUE_REASON.BACKEND_MISSING));
      logger.warn({ err: error, roomIds: roomIds.length }, "distinctSenderCountByRooms failed");
      return toLegacyEnvelope(unavailableValue(VALUE_REASON.READ_FAILED));
    }
    const set = new Set();
    for (const row of data || []) {
      if (row?.sender_subaccount_id != null) set.add(String(row.sender_subaccount_id));
    }
    return toLegacyEnvelope(okValue(set.size));
  } catch (err) {
    logger.warn({ err }, "distinctSenderCountByRooms threw");
    return toLegacyEnvelope(unavailableValue(VALUE_REASON.READ_FAILED));
  }
}

// Phase 6 — recipe-scoped message count (Channel Hub recipe metric). Counts
// messages stamped with the active recipe instance id; when messages are not
// yet recipe-stamped this returns 0 honestly (the room-scoped count is the
// instance metric of record).
async function countMessagesByRecipeInstance({ recipeInstanceId, sinceIso }) {
  if (!recipeInstanceId) return toLegacyEnvelope(notApplicableValue(VALUE_REASON.NO_SUCH_ENTITY));
  try {
    let q = supabase
      .from("verse_chat_messages")
      .select("*", { count: "exact", head: true })
      .eq("recipe_instance_id", String(recipeInstanceId));
    if (sinceIso) q = q.gte("created_at", sinceIso);
    const { count, error } = await q;
    if (error) {
      if (isMissingTable(error)) return toLegacyEnvelope(unavailableValue(VALUE_REASON.BACKEND_MISSING));
      logger.warn({ err: error, recipeInstanceId }, "countMessagesByRecipeInstance failed");
      return toLegacyEnvelope(unavailableValue(VALUE_REASON.READ_FAILED));
    }
    return toLegacyEnvelope(okValue(count || 0));
  } catch (err) {
    logger.warn({ err, recipeInstanceId }, "countMessagesByRecipeInstance threw");
    return toLegacyEnvelope(unavailableValue(VALUE_REASON.READ_FAILED));
  }
}

// Best-effort canonical instance context for an analytics summary. Read-only;
// failures degrade to `null` instead of breaking the metrics payload.
async function loadAnalyticsInstanceContext({ verseId, roomRows, channelRows }) {
  try {
    const [verse, recipeInstance] = await Promise.all([
      verseModel.fetchVerseById(verseId),
      getActiveRecipeInstanceForVerse(verseId).catch(() => null),
    ]);
    if (!verse) return null;
    const { analyticsContext } = buildAnalyticsInstanceContext({
      verse,
      recipeInstance: recipeInstance || null,
      rooms: roomRows || [],
      channels: channelRows || [],
      route: { surface: "messages" },
    });
    return analyticsContext;
  } catch (err) {
    logger.warn({ err, verseId }, "loadAnalyticsInstanceContext failed");
    return null;
  }
}

export async function getVerseAnalyticsSummary({ verseId, window = "7d" }) {
  if (!verseId) return { available: true, window, metrics: {} };
  const sinceIso = windowStartIso(window);

  // Phase 6: resolve the room/channel scope first; message metrics join through
  // it instead of the nonexistent verse_chat_messages.verse_id.
  const scope = await resolveVerseChatScope(verseId);
  const roomIds = scope.roomRows.map((r) => Number(r.id)).filter(Boolean);
  const channelCount = scope.channelsAvailable
    ? toLegacyEnvelope(okValue(scope.channelRows.length))
    : toLegacyEnvelope(unavailableValue(VALUE_REASON.READ_FAILED));

  const instance = await loadAnalyticsInstanceContext({
    verseId,
    roomRows: scope.roomRows,
    channelRows: scope.channelRows,
  });
  const recipeInstanceId = instance?.recipeInstanceId || null;

  const [messages, activeSenders, recipeMessages, pins, openReports, resolvedReports, accessRequests] = await Promise.all([
    countMessagesByRooms({ roomIds, sinceIso }),
    distinctSenderCountByRooms({ roomIds, sinceIso }),
    countMessagesByRecipeInstance({ recipeInstanceId, sinceIso }),
    countTable({ table: "verse_channel_pins", verseId }),
    countTable({ table: "verse_moderation_reports", verseId, sinceIso, extraEq: { status: "open" } }),
    countTable({ table: "verse_moderation_reports", verseId, sinceIso, extraEq: { status: "resolved" } }),
    countTable({ table: "verse_channel_access_requests", verseId }),
  ]);

  // Honest message availability: if the rooms table itself was unreadable we
  // cannot attribute messages to the verse — say so rather than fake a zero.
  //
  // H15 — this used to flip `available` alone, leaving `state: "ok"` and a
  // stale `value` behind it. Replacing the whole envelope keeps the invariant
  // the rule exists to enforce: a value field is legal only in `ok`.
  let messagesOut = messages;
  let activeSendersOut = activeSenders;
  if (!scope.roomsAvailable) {
    messagesOut = toLegacyEnvelope(unavailableValue(VALUE_REASON.READ_FAILED));
    activeSendersOut = toLegacyEnvelope(unavailableValue(VALUE_REASON.READ_FAILED));
  }

  return {
    available: true,
    window,
    window_start: sinceIso,
    instance: instance || null,
    metrics: {
      messages: messagesOut,
      active_senders: activeSendersOut,
      recipe_messages: recipeMessages,
      channels: channelCount,
      pins,
      open_reports: openReports,
      resolved_reports: resolvedReports,
      access_requests: accessRequests,
    },
  };
}

export async function getChannelAnalyticsSummary({ verseId, channelId, window = "7d" }) {
  if (!verseId || !channelId) return { available: true, window, metrics: {} };
  const sinceIso = windowStartIso(window);
  const channelIdNum = Number(channelId);

  // Messages on this channel. The caller (moderationRoutes) has already verified
  // the channel belongs to this verse, so we count purely by channel_id and
  // never touch the nonexistent verse_chat_messages.verse_id.
  let messages;
  let activeSenders;
  try {
    let q = supabase
      .from("verse_chat_messages")
      .select("sender_subaccount_id, created_at", { count: "exact" })
      .eq("channel_id", channelIdNum);
    if (sinceIso) q = q.gte("created_at", sinceIso);
    const { data, count, error } = await q;
    if (error) {
      if (isMissingTable(error)) {
        messages = toLegacyEnvelope(unavailableValue(VALUE_REASON.BACKEND_MISSING));
        activeSenders = toLegacyEnvelope(unavailableValue(VALUE_REASON.BACKEND_MISSING));
      } else {
        logger.warn({ err: error, verseId, channelId }, "channel messages count failed");
        messages = toLegacyEnvelope(unavailableValue(VALUE_REASON.READ_FAILED));
        activeSenders = toLegacyEnvelope(unavailableValue(VALUE_REASON.READ_FAILED));
      }
    } else {
      messages = toLegacyEnvelope(okValue(count || 0));
      const set = new Set();
      for (const row of data || []) {
        if (row?.sender_subaccount_id != null) set.add(String(row.sender_subaccount_id));
      }
      activeSenders = toLegacyEnvelope(okValue(set.size));
    }
  } catch (err) {
    logger.warn({ err, verseId, channelId }, "channel summary threw");
    messages = toLegacyEnvelope(unavailableValue(VALUE_REASON.READ_FAILED));
    activeSenders = toLegacyEnvelope(unavailableValue(VALUE_REASON.READ_FAILED));
  }

  const pins = await countTable({
    table: "verse_channel_pins",
    verseId,
    extraEq: { channel_id: channelIdNum },
  });

  return {
    available: true,
    window,
    window_start: sinceIso,
    channel_id: channelIdNum,
    metrics: {
      messages,
      active_senders: activeSenders,
      pins,
    },
  };
}

// parking2 §6.6 — verse analytics summary service.
//
// Computes live counts directly from existing tables (no aggregate
// storage). Each metric is returned with an `available` flag so the
// caller can be honest about which counts come from the database and
// which could not be computed. Windows: 24h, 7d, 30d, all.

import { supabase } from "../../shared/db.js";
import { logger } from "../../shared/logger.js";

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
      if (isMissingTable(error)) return { available: false, value: 0 };
      logger.warn({ err: error, table, verseId }, "countTable failed");
      return { available: true, value: 0, error: "read_failed" };
    }
    return { available: true, value: Number(count || 0) };
  } catch (err) {
    logger.warn({ err, table, verseId }, "countTable threw");
    return { available: true, value: 0, error: "read_failed" };
  }
}

async function distinctSenderCount({ verseId, sinceIso }) {
  try {
    let q = supabase
      .from("verse_chat_messages")
      .select("sender_subaccount_id")
      .eq("verse_id", Number(verseId));
    if (sinceIso) q = q.gte("created_at", sinceIso);
    const { data, error } = await q;
    if (error) {
      if (isMissingTable(error)) return { available: false, value: 0 };
      logger.warn({ err: error, verseId }, "distinctSenderCount failed");
      return { available: true, value: 0, error: "read_failed" };
    }
    const set = new Set();
    for (const row of data || []) {
      if (row?.sender_subaccount_id != null) set.add(String(row.sender_subaccount_id));
    }
    return { available: true, value: set.size };
  } catch (err) {
    logger.warn({ err, verseId }, "distinctSenderCount threw");
    return { available: true, value: 0, error: "read_failed" };
  }
}

export async function getVerseAnalyticsSummary({ verseId, window = "7d" }) {
  if (!verseId) return { available: true, window, metrics: {} };
  const sinceIso = windowStartIso(window);

  const [messages, activeSenders, channels, pins, openReports, resolvedReports, accessRequests] = await Promise.all([
    countTable({ table: "verse_chat_messages", verseId, sinceIso }),
    distinctSenderCount({ verseId, sinceIso }),
    countTable({ table: "verse_chat_channels", verseId }),
    countTable({ table: "verse_channel_pins", verseId }),
    countTable({ table: "verse_moderation_reports", verseId, sinceIso, extraEq: { status: "open" } }),
    countTable({ table: "verse_moderation_reports", verseId, sinceIso, extraEq: { status: "resolved" } }),
    countTable({ table: "verse_channel_access_requests", verseId }),
  ]);

  return {
    available: true,
    window,
    window_start: sinceIso,
    metrics: {
      messages,
      active_senders: activeSenders,
      channels,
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
  const verseIdNum = Number(verseId);
  const channelIdNum = Number(channelId);

  // Messages on this channel
  let messages;
  let activeSenders;
  try {
    let q = supabase
      .from("verse_chat_messages")
      .select("sender_subaccount_id, created_at", { count: "exact" })
      .eq("verse_id", verseIdNum)
      .eq("channel_id", channelIdNum);
    if (sinceIso) q = q.gte("created_at", sinceIso);
    const { data, count, error } = await q;
    if (error) {
      if (isMissingTable(error)) {
        messages = { available: false, value: 0 };
        activeSenders = { available: false, value: 0 };
      } else {
        logger.warn({ err: error, verseId, channelId }, "channel messages count failed");
        messages = { available: true, value: 0, error: "read_failed" };
        activeSenders = { available: true, value: 0, error: "read_failed" };
      }
    } else {
      messages = { available: true, value: Number(count || 0) };
      const set = new Set();
      for (const row of data || []) {
        if (row?.sender_subaccount_id != null) set.add(String(row.sender_subaccount_id));
      }
      activeSenders = { available: true, value: set.size };
    }
  } catch (err) {
    logger.warn({ err, verseId, channelId }, "channel summary threw");
    messages = { available: true, value: 0, error: "read_failed" };
    activeSenders = { available: true, value: 0, error: "read_failed" };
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

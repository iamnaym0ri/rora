import { supabase } from "../../shared/db.js";
import { logger } from "../../shared/logger.js";

const VALID_EVENT_TYPES = new Set([
  "impression", "click", "enter", "create", "join", "leave", "dismiss", "undismiss", "like", "unlike", "dwell", "return",
]);

const EVENT_TO_STAT_COLUMN = {
  impression: "impressions",
  click: "clicks",
  enter: "enters",
  join: "joins",
  dismiss: "dismisses",
  like: "likes",
};

const EVENT_TO_LAST_AT = {
  impression: "last_impression_at",
  click: "last_click_at",
  enter: "last_enter_at",
  join: "last_join_at",
  dismiss: "last_dismiss_at",
  like: "last_like_at",
};

// Tag weight deltas per event type
const TAG_WEIGHT_DELTAS = {
  click: 0.05,
  enter: 0.12,
  join: 0.3,
  like: 0.2,
  dismiss: -0.15,
  unlike: -0.1,
  undismiss: 0.05,
};

export function isValidEventType(eventType) {
  return VALID_EVENT_TYPES.has(eventType);
}

export async function insertEvent(userId, verseKey, eventType, surface, context) {
  const { error } = await supabase.from("verse_hub_events").insert({
    user_id: userId,
    verse_key: verseKey,
    event_type: eventType,
    surface: surface || null,
    context: context || {},
  });
  if (error) {
    logger.error({ err: error, userId, verseKey, eventType, surface }, "verseEventModel insertEvent failed");
    throw error;
  }
}

export async function upsertUserVerseStats(userId, verseKey, eventType) {
  const col = EVENT_TO_STAT_COLUMN[eventType];
  if (!col) return; // events like undismiss/unlike/dwell don't have stat columns

  const lastAtCol = EVENT_TO_LAST_AT[eventType];
  const now = new Date().toISOString();

  // Try to read existing row
  const { data: existing } = await supabase
    .from("verse_user_verse_stats")
    .select("*")
    .eq("user_id", userId)
    .eq("verse_key", verseKey)
    .maybeSingle();

  if (existing) {
    const patch = {
      [col]: (existing[col] || 0) + 1,
      updated_at: now,
    };
    if (lastAtCol) patch[lastAtCol] = now;

    await supabase
      .from("verse_user_verse_stats")
      .update(patch)
      .eq("user_id", userId)
      .eq("verse_key", verseKey);
  } else {
    const row = {
      user_id: userId,
      verse_key: verseKey,
      [col]: 1,
      updated_at: now,
    };
    if (lastAtCol) row[lastAtCol] = now;

    const { error } = await supabase
      .from("verse_user_verse_stats")
      .insert(row);

    // Handle race condition - if another request inserted between our read and write
    if (error && String(error.code) === "23505") {
      const { data: retryRow } = await supabase
        .from("verse_user_verse_stats")
        .select("*")
        .eq("user_id", userId)
        .eq("verse_key", verseKey)
        .maybeSingle();

      if (retryRow) {
        const patch = { [col]: (retryRow[col] || 0) + 1, updated_at: now };
        if (lastAtCol) patch[lastAtCol] = now;
        await supabase
          .from("verse_user_verse_stats")
          .update(patch)
          .eq("user_id", userId)
          .eq("verse_key", verseKey);
      }
    } else if (error) {
      throw error;
    }
  }
}

export async function updateTagWeights(userId, verseTags, eventType) {
  const delta = TAG_WEIGHT_DELTAS[eventType];
  if (!delta || !Array.isArray(verseTags) || verseTags.length === 0) return;

  const now = new Date().toISOString();

  for (const tag of verseTags) {
    const cleanTag = String(tag || "").trim().toLowerCase();
    if (!cleanTag) continue;

    const { data: existing } = await supabase
      .from("verse_user_tag_weights")
      .select("weight")
      .eq("user_id", userId)
      .eq("tag", cleanTag)
      .maybeSingle();

    if (existing) {
      const newWeight = Math.max(-1, Math.min(5, (existing.weight || 0) + delta));
      await supabase
        .from("verse_user_tag_weights")
        .update({ weight: newWeight, updated_at: now })
        .eq("user_id", userId)
        .eq("tag", cleanTag);
    } else {
      const { error } = await supabase
        .from("verse_user_tag_weights")
        .insert({ user_id: userId, tag: cleanTag, weight: Math.max(-1, delta), updated_at: now });

      if (error && String(error.code) === "23505") {
        // Race: retry as update
        const { data: retryRow } = await supabase
          .from("verse_user_tag_weights")
          .select("weight")
          .eq("user_id", userId)
          .eq("tag", cleanTag)
          .maybeSingle();
        if (retryRow) {
          const newWeight = Math.max(-1, Math.min(5, (retryRow.weight || 0) + delta));
          await supabase
            .from("verse_user_tag_weights")
            .update({ weight: newWeight, updated_at: now })
            .eq("user_id", userId)
            .eq("tag", cleanTag);
        }
      } else if (error) {
        logger.warn({ err: error, userId, tag: cleanTag, eventType }, "verseEventModel updateTagWeights insert failed");
      }
    }
  }
}

export async function upsertGlobalStatsDaily(verseKey, eventType) {
  const col = EVENT_TO_STAT_COLUMN[eventType];
  if (!col) return;

  const today = new Date().toISOString().slice(0, 10);

  const { data: existing } = await supabase
    .from("verse_global_stats_daily")
    .select("*")
    .eq("day", today)
    .eq("verse_key", verseKey)
    .maybeSingle();

  if (existing) {
    await supabase
      .from("verse_global_stats_daily")
      .update({ [col]: (existing[col] || 0) + 1 })
      .eq("day", today)
      .eq("verse_key", verseKey);
  } else {
    const { error } = await supabase
      .from("verse_global_stats_daily")
      .insert({ day: today, verse_key: verseKey, [col]: 1 });

    if (error && String(error.code) === "23505") {
      const { data: retryRow } = await supabase
        .from("verse_global_stats_daily")
        .select("*")
        .eq("day", today)
        .eq("verse_key", verseKey)
        .maybeSingle();
      if (retryRow) {
        await supabase
          .from("verse_global_stats_daily")
          .update({ [col]: (retryRow[col] || 0) + 1 })
          .eq("day", today)
          .eq("verse_key", verseKey);
      }
    } else if (error) {
      logger.warn({ err: error, verseKey, eventType }, "verseEventModel upsertGlobalStatsDaily failed");
    }
  }
}

export async function getUserVerseStats(userId) {
  const { data, error } = await supabase
    .from("verse_user_verse_stats")
    .select("*")
    .eq("user_id", userId);

  if (error) {
    logger.warn({ err: error, userId }, "verseEventModel getUserVerseStats fallback to empty");
    return [];
  }
  return data || [];
}

export async function getUserTagWeights(userId) {
  const { data, error } = await supabase
    .from("verse_user_tag_weights")
    .select("tag, weight")
    .eq("user_id", userId);

  if (error) {
    logger.warn({ err: error, userId }, "verseEventModel getUserTagWeights fallback to empty");
    return [];
  }
  return data || [];
}

export async function getGlobalStatsByWindow(windowDays = 7) {
  const cutoff = new Date(Date.now() - windowDays * 86400 * 1000).toISOString().slice(0, 10);

  const { data, error } = await supabase
    .from("verse_global_stats_daily")
    .select("*")
    .gte("day", cutoff);

  if (error) {
    logger.warn({ err: error, windowDays }, "verseEventModel getGlobalStatsByWindow fallback to empty");
    return [];
  }
  return data || [];
}

export async function getPairStatsByWindow(windowDays = 30) {
  const cutoff = new Date(Date.now() - windowDays * 86400 * 1000).toISOString().slice(0, 10);

  const { data, error } = await supabase
    .from("verse_pair_stats_daily")
    .select("*")
    .gte("day", cutoff);

  if (error) {
    logger.warn({ err: error, windowDays }, "verseEventModel getPairStatsByWindow fallback to empty");
    return [];
  }
  return data || [];
}

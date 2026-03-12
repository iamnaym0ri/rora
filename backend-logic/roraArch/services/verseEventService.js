/**
 * Verse Event Service — V1 Unified Event Ingestion
 *
 * Single canonical entry point for all verse hub interactions.
 * Every verse interaction (impression, click, enter, join, dismiss, like, etc.)
 * flows through recordEvent() which atomically updates all learning tables.
 */

import * as verseEventModel from "../models/verseEventModel.js";
import * as settingsModel from "../models/settingsModel.js";
import { getVerseMetadata } from "../contracts/verseMetadataRegistry.js";
import { recordProfileActivitySafe } from "./verseActivityService.js";
import { emitEnteredVerse } from "./friendActivityService.js";

/**
 * Record a verse hub event. This is the ONE function all surfaces call.
 *
 * @param {number} userId
 * @param {object} params
 * @param {string} params.verseKey - The verse identifier
 * @param {string} params.eventType - impression|click|enter|join|dismiss|undismiss|like|unlike|dwell|return
 * @param {string} [params.surface] - Where the event originated (versesHub, overview, messages, search, etc.)
 * @param {object} [params.context] - Additional context (slot, query, referrer, bucket, etc.)
 * @returns {Promise<{ ok: boolean, verseKey: string, eventType: string }>}
 */
export async function recordEvent(userId, { verseKey, eventType, surface = null, context = {} } = {}) {
  const cleanKey = String(verseKey || "").trim().toLowerCase();
  const cleanType = String(eventType || "").trim().toLowerCase();

  if (!cleanKey) throw new Error("verseKey is required");
  if (!verseEventModel.isValidEventType(cleanType)) {
    throw new Error(`Invalid event type: ${cleanType}`);
  }

  // Validate verse exists and is enabled (DB-driven, no hardcoded gate)
  const meta = await getVerseMetadata(cleanKey);
  if (!meta) throw new Error(`Unknown verse: ${cleanKey}`);
  if (!meta.isEnabled) throw new Error(`Verse is disabled: ${cleanKey}`);

  const verseTags = meta.tags || [];

  // Check personalization privacy: if allowPersonalization is false,
  // skip per-user learning writes (user stats, tag weights).
  // Global momentum stats still update (they are anonymous/aggregate).
  let allowPersonalization = true;
  try {
    const settingsRow = await settingsModel.getSettingsRow(userId);
    if (settingsRow?.settings?.verseSystem?.data?.allowPersonalization === false) {
      allowPersonalization = false;
    }
  } catch (err) {
    // Fail-closed: don't track if we can't verify consent
    allowPersonalization = false;
    console.warn("[verseEvent] settings read failed, denying personalization by policy:", err?.message);
  }

  // Fire all writes in parallel (each is independent and idempotent-safe)
  const writes = [
    verseEventModel.insertEvent(userId, cleanKey, cleanType, surface, context),
    verseEventModel.upsertGlobalStatsDaily(cleanKey, cleanType),
  ];

  // Only write per-user learning data if personalization is allowed
  if (allowPersonalization) {
    writes.push(
      verseEventModel.upsertUserVerseStats(userId, cleanKey, cleanType),
      verseEventModel.updateTagWeights(userId, verseTags, cleanType),
    );
  }

  // Fire-and-forget pattern: we await all but don't let one failure block others
  const results = await Promise.allSettled(writes);

  // Log any failures but don't throw — event log insert is the critical one
  for (const result of results) {
    if (result.status === "rejected") {
      console.warn("[verseEventService.recordEvent] partial write failure:", result.reason?.message);
    }
  }

  // Check if the critical event log insert succeeded
  if (results[0].status === "rejected") {
    throw results[0].reason;
  }

  // Fire-and-forget: write to profile display activity table
  recordProfileActivitySafe(userId, cleanKey, cleanType, surface, context);

  // Fire-and-forget: fan-out to friends on enter/return events
  if (cleanType === "enter" || cleanType === "return") {
    emitEnteredVerse(userId, cleanKey);
  }

  return { ok: true, verseKey: cleanKey, eventType: cleanType };
}

/**
 * Record event without throwing — for use in fire-and-forget contexts
 * (e.g., joinVerse recording a join event).
 */
export async function recordEventSafe(userId, params) {
  try {
    return await recordEvent(userId, params);
  } catch (error) {
    console.warn("[verseEventService.recordEventSafe] suppressed:", error.message);
    return { ok: false, verseKey: params?.verseKey, eventType: params?.eventType, error: error.message };
  }
}

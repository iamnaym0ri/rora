/**
 * Recommendation Config — V1 Beta
 *
 * V1 scoring weights, thresholds, and decay parameters.
 * VERSE_CATALOG and VERSE_RELATION_MATRIX are preserved for backward compat
 * but are no longer the primary source of truth — DB-driven candidates
 * and co-occurrence similarity replace them.
 */

// ─── Dynamic verse catalog (replaces legacy static VERSE_CATALOG) ────

import { supabase } from "../../shared/db.js";

/**
 * Fetch enabled + public verse keys from the database.
 * @returns {Promise<string[]>} Array of verse_key strings
 */
export async function getVerseCatalog() {
  const { data } = await supabase
    .from("verse_metadata")
    .select("verse_key")
    .eq("is_enabled", true)
    .eq("is_public", true);
  return data?.map((r) => r.verse_key) ?? [];
}

export const VERSE_RELATION_MATRIX = {
  aesthetics: { anime: 0.68, tech: 0.34, car: 0.21 },
  anime: { aesthetics: 0.68, tech: 0.18, car: 0.16 },
  tech: { car: 0.52, aesthetics: 0.34, anime: 0.18 },
  car: { tech: 0.52, aesthetics: 0.21, anime: 0.16 },
};

// ─── V1 Beta Scoring Weights ─────────────────────────────────────────

export const V1_WEIGHTS = {
  taste: 0.22,       // User tag taste vector match
  similarity: 0.18,  // Co-occurrence similarity to user's top verses
  social: 0.16,      // Friend presence/activity
  momentum: 0.12,    // Global recent momentum
  explore: 0.08,     // Exploration bonus for unjoined verses
  metaWeight: 0.06,  // Verse metadata recommendation_weight
  recency: 0.10,     // Recency of user interaction
  feedbackPositive: 0.08, // Legacy feedback positive signal
};

export const V1_PENALTIES = {
  dismiss: 0.30,     // Dismiss penalty weight
};

// ─── V1 Legacy compat weights (used when V1 tables are empty) ────────

export const RECOMMENDATION_SIGNAL_WEIGHTS = {
  relatedUse: 0.24,
  friendPresence: 0.19,
  directEngagement: 0.15,
  ecosystemMomentum: 0.08,
  exploration: 0.03,
  feedbackPositive: 0.14,
  recency: 0.07,
  friendActivity: 0.06,
  defaultVerseAffinity: 0.04,
};

export const RECOMMENDATION_PENALTIES = {
  dismiss: 0.26,
};

// ─── Shared Constants ────────────────────────────────────────────────

export const DISMISS_COOLDOWN_DAYS = 10;
export const RECENCY_WINDOW_DAYS = 30;
export const MOMENTUM_WINDOW_DAYS = 7;
export const CO_OCCURRENCE_WINDOW_DAYS = 30;
export const SNAPSHOT_CACHE_TTL_MS = 45 * 1000; // 45 seconds

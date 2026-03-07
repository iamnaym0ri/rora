/**
 * Recommendation Config — V1 Beta
 *
 * V1 scoring weights, thresholds, and decay parameters.
 * VERSE_CATALOG and VERSE_RELATION_MATRIX are preserved for backward compat
 * but are no longer the primary source of truth — DB-driven candidates
 * and co-occurrence similarity replace them.
 */

// ─── Legacy V0 (kept for backward compat during transition) ─────────

export const VERSE_CATALOG = [
  {
    verseType: "aesthetics",
    title: "Aesthetics Verse",
    description: "Style, moodboards, creators, and visual culture.",
    status: "beta",
    tags: ["visual", "style", "creator", "social"],
    launchOrder: 1,
  },
  {
    verseType: "tech",
    title: "Tech Verse",
    description: "Code, products, builders, and innovation discussions.",
    status: "v0",
    tags: ["builder", "knowledge", "innovation", "social"],
    launchOrder: 2,
  },
  {
    verseType: "anime",
    title: "Anime Verse",
    description: "Series, fan culture, discovery, and community threads.",
    status: "v0",
    tags: ["fandom", "visual", "community", "social"],
    launchOrder: 3,
  },
  {
    verseType: "car",
    title: "Car Verse",
    description: "Builds, performance, and enthusiast community.",
    status: "v0",
    tags: ["hobby", "builder", "community", "social"],
    launchOrder: 4,
  },
];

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

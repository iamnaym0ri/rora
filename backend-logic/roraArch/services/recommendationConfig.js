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

export const RECOMMENDATION_WEIGHTS = {
  relatedUse: 0.35,
  friendPresence: 0.3,
  directEngagement: 0.2,
  ecosystemMomentum: 0.1,
  exploration: 0.05,
};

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

export const DISMISS_COOLDOWN_DAYS = 10;
export const RECENCY_WINDOW_DAYS = 30;

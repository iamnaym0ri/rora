import { aestheticsVerseConfig } from "../../verses/configs/aesthetics.js";
import { animeVerseConfig } from "../../verses/configs/anime.js";
import { carVerseConfig } from "../../verses/configs/car.js";
import { techVerseConfig } from "../../verses/configs/tech.js";

const VERSE_CONFIGS = [
  aestheticsVerseConfig,
  animeVerseConfig,
  techVerseConfig,
  carVerseConfig,
];

const COMING_SOON_READINESS = new Set(["scaffold", "planned"]);
const DEFAULT_VERSE_READINESS = "live";

export const VERSE_READINESS = Object.freeze(
  Object.fromEntries(
    VERSE_CONFIGS.map((config) => [config.key, config.readiness || "planned"])
  )
);

export function normalizeVerseAvailabilityKey(value) {
  const key = String(value || "").trim().toLowerCase();
  return key === "aesthetic" ? "aesthetics" : key;
}

export function getVerseReadiness(value) {
  const key = normalizeVerseAvailabilityKey(value);
  return VERSE_READINESS[key] || DEFAULT_VERSE_READINESS;
}

export function isComingSoonVerse(value) {
  return COMING_SOON_READINESS.has(getVerseReadiness(value));
}

export function isVerseRouteAuthorized(value) {
  return getVerseReadiness(value) === "live";
}

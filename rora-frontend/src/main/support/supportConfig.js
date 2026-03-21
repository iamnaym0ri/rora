import { mergeVerseMetadata, normalizeVerseKey } from "../utils/verseVisuals.js";

function titleCase(value = "") {
  return String(value || "")
    .split(/[-_\s]+/)
    .filter(Boolean)
    .map((chunk) => chunk.charAt(0).toUpperCase() + chunk.slice(1))
    .join(" ");
}

export const BUG_CATEGORY_OPTIONS = [
  { value: "feature_broken", label: "Something is broken", description: "A button, page, or action did not work the way it should." },
  { value: "visual_glitch", label: "Something looks wrong", description: "The layout jumped, overlapped, flickered, or looked off." },
  { value: "notification_failure", label: "Messages or notifications feel off", description: "Something was missing, repeated, delayed, or acting strangely." },
  { value: "search_failure", label: "I could not find or open something", description: "Search or discovery did not take you to the right place." },
  { value: "performance_minor", label: "It feels slow or stuck", description: "A screen lagged, froze, or took too long to respond." },
  { value: "edge_case", label: "Something else", description: "Choose this if none of the others feel close enough." },
];

export const MAIN_AREA_OPTIONS = [
  { value: "navigation", label: "Navigation / top bar" },
  { value: "feed", label: "Feed" },
  { value: "messages", label: "Messages" },
  { value: "overview", label: "Overview" },
  { value: "profile", label: "Profile" },
  { value: "settings", label: "Settings" },
  { value: "search", label: "Search" },
  { value: "composer", label: "Create flow" },
  { value: "notifications", label: "Inbox / notifications" },
  { value: "other", label: "Something else in Main" },
];

export const VERSE_AREA_OPTIONS = [
  { value: "landing", label: "Verse landing" },
  { value: "discovery", label: "Verse discovery" },
  { value: "feed", label: "Verse feed" },
  { value: "profile", label: "Verse profile" },
  { value: "interactions", label: "Verse interactions" },
  { value: "settings", label: "Verse settings" },
  { value: "other", label: "Something else in the verse" },
];

export const FEEDBACK_PLACEHOLDER = "Likes, dislikes, or improvement areas.";

export function getSupportOriginLabel(originArchitecture, verseType = "") {
  if (originArchitecture === "verse") {
    const normalizedVerse = normalizeVerseKey(verseType);
    return normalizedVerse ? `${titleCase(normalizedVerse)} Verse` : "A Verse";
  }
  return "Rora Main";
}

export function getSupportAreaOptions(originArchitecture) {
  return originArchitecture === "verse" ? VERSE_AREA_OPTIONS : MAIN_AREA_OPTIONS;
}

export function getSupportAreaLabel(originArchitecture, areaKey) {
  const entry = getSupportAreaOptions(originArchitecture).find((option) => option.value === areaKey);
  return entry?.label || "General";
}

export function getBugCategoryLabel(category) {
  return BUG_CATEGORY_OPTIONS.find((option) => option.value === category)?.label || "Issue";
}

export function getVerseSupportOptions() {
  const metadata = mergeVerseMetadata();
  return Object.values(metadata || {})
    .map((entry) => {
      const verseType = normalizeVerseKey(entry?.verseKey || entry?.verseType || entry?.key || "");
      if (!verseType) return null;
      return {
        value: verseType,
        label: String(entry?.displayName || entry?.title || titleCase(verseType)).trim() || titleCase(verseType),
      };
    })
    .filter(Boolean)
    .sort((left, right) => left.label.localeCompare(right.label));
}

export function buildAffectedAreaLabel({ originArchitecture, verseType, areaKey, areaDetail }) {
  const parts = [
    getSupportOriginLabel(originArchitecture, verseType),
    getSupportAreaLabel(originArchitecture, areaKey),
    String(areaDetail || "").trim(),
  ].filter(Boolean);
  return parts.join(" / ");
}

export function buildBugTitle({ originArchitecture, verseType, areaKey, category }) {
  const area = getSupportAreaLabel(originArchitecture, areaKey);
  const surface = getSupportOriginLabel(originArchitecture, verseType);
  const issue = getBugCategoryLabel(category);
  return `${issue} in ${surface}${area ? ` · ${area}` : ""}`;
}

export function formatRatingLabel(value) {
  const rating = Number(value || 0);
  if (!rating) return "0";
  return Number.isInteger(rating) ? String(rating) : rating.toFixed(1);
}

export function buildFeedbackSubject({ originArchitecture, verseType, rating }) {
  return `${getSupportOriginLabel(originArchitecture, verseType)} feedback · ${formatRatingLabel(rating)} stars`;
}

export function inferDefaultOriginFromSection(activeSection) {
  return activeSection === "verses" ? "verse" : "main";
}

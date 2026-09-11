import grungeImg from "../../assets/grunge.jpg";
import techImg from "../../assets/tech.jpg";
import animeImg from "../../assets/anime.jpg";
import carImg from "../../assets/car.jpg";
import grungeGif from "../../assets/grunge2.gif";
import techGif from "../../assets/tech.gif";
import animeGif from "../../assets/anime2.gif";
import carGif from "../../assets/car.gif";

export const FALLBACK_VERSE_META = {
  aesthetics: {
    verseKey: "aesthetics",
    displayName: "Aesthetic Verse",
    fontClass: "verse-font-aesthetics",
    accentColor: "#ff7ca3",
    status: "beta",
    description: "Visual aesthetics, style curation, and creative expression.",
    heroImageUrl: grungeImg,
    heroBackgroundUrl: grungeGif,
    browseAnimationUrl: grungeGif,
    fallbackConfig: {
      hero_image: grungeImg,
      hero_background: grungeGif,
    },
    browseMetadata: { tagline: "Curate your visual identity", category: "creative" },
  },
  tech: {
    verseKey: "tech",
    displayName: "Tech Verse",
    fontClass: "verse-font-tech",
    accentColor: "#67d3ff",
    status: "coming_soon",
    description: "Technology discussions, projects, and knowledge sharing.",
    heroImageUrl: techImg,
    heroBackgroundUrl: techGif,
    browseAnimationUrl: techGif,
    fallbackConfig: {
      hero_image: techImg,
      hero_background: techGif,
    },
    browseMetadata: { tagline: "Build and share knowledge", category: "knowledge" },
  },
  anime: {
    verseKey: "anime",
    displayName: "Anime Verse",
    fontClass: "verse-font-anime",
    accentColor: "#ffbf59",
    status: "coming_soon",
    description: "Anime community, watchlists, and fan content.",
    heroImageUrl: animeImg,
    heroBackgroundUrl: animeGif,
    browseAnimationUrl: animeGif,
    fallbackConfig: {
      hero_image: animeImg,
      hero_background: animeGif,
    },
    browseMetadata: { tagline: "Your anime universe", category: "entertainment" },
  },
  car: {
    verseKey: "car",
    displayName: "Car Verse",
    fontClass: "verse-font-car",
    accentColor: "#ff6868",
    status: "coming_soon",
    description: "Automotive culture, builds, and community.",
    heroImageUrl: carImg,
    heroBackgroundUrl: carGif,
    browseAnimationUrl: carGif,
    fallbackConfig: {
      hero_image: carImg,
      hero_background: carGif,
    },
    browseMetadata: { tagline: "Drive the culture", category: "lifestyle" },
  },
};

export function normalizeVerseKey(value) {
  const key = String(value || "").trim().toLowerCase();
  return key === "aesthetic" ? "aesthetics" : key;
}

export function titleCaseVerse(value) {
  const clean = normalizeVerseKey(value);
  if (!clean) return "Verse";
  return `${clean.charAt(0).toUpperCase()}${clean.slice(1)} Verse`;
}

export function mergeVerseMetadata(serverMetadata = null) {
  const merged = { ...FALLBACK_VERSE_META };
  for (const [key, value] of Object.entries(serverMetadata || {})) {
    const verseKey = normalizeVerseKey(key);
    const base = merged[verseKey] || { verseKey };
    merged[verseKey] = {
      ...base,
      ...(value || {}),
      verseKey,
      displayName: value?.displayName || base.displayName || titleCaseVerse(verseKey),
      accentColor: value?.accentColor || base.accentColor || "#a3a3a3",
      heroImageUrl:
        value?.heroImageUrl ||
        value?.fallbackConfig?.hero_image ||
        base.heroImageUrl ||
        null,
      heroBackgroundUrl:
        value?.heroBackgroundUrl ||
        value?.fallbackConfig?.hero_background ||
        base.heroBackgroundUrl ||
        null,
    };
  }
  return merged;
}

export function getVerseMeta(verseKey, metaMap = null) {
  const key = normalizeVerseKey(verseKey);
  const merged = metaMap || FALLBACK_VERSE_META;
  return (
    merged[key] || {
      verseKey: key,
      displayName: titleCaseVerse(key),
      fontClass: "verse-font-default",
      accentColor: "#9aa2b5",
      description: "No verse description yet",
      heroImageUrl: null,
      heroBackgroundUrl: null,
      fallbackConfig: {},
      browseMetadata: {},
    }
  );
}

export function resolveHeroAsset(meta) {
  return (
    meta?.heroBackgroundUrl ||
    meta?.heroImageUrl ||
    meta?.fallbackConfig?.hero_background ||
    meta?.fallbackConfig?.hero_image ||
    null
  );
}

export function resolveCardAsset(meta) {
  return meta?.heroImageUrl || meta?.fallbackConfig?.hero_image || null;
}

function cleanAssetUrl(value) {
  return String(value || "").trim();
}

export function resolveBrowseAnimationAsset(meta = null, showcase = null) {
  const browseShowcase = showcase && typeof showcase === "object" ? showcase : {};
  const browseMeta = meta && typeof meta === "object" ? meta : {};
  return (
    cleanAssetUrl(
      browseShowcase.browseAnimationUrl
      || browseShowcase.searchImageUrl
      || browseShowcase.search_image_url
      || browseShowcase.animationUrl
      || browseShowcase.previewGifUrl
      || browseShowcase.previewAnimationUrl
      || browseShowcase.gifUrl
      || browseMeta.browseAnimationUrl
      || browseMeta.visuals?.searchGifUrl
      || browseMeta.browseMetadata?.browseAnimationUrl
    )
    || null
  );
}

export function resolveBrowseHeroAsset(meta = null, row = null) {
  const browseShowcase = row?.showcase && typeof row.showcase === "object" ? row.showcase : {};
  const heroType = cleanAssetUrl(row?.hero_type).toLowerCase();
  const heroValue = cleanAssetUrl(row?.hero_value);
  return (
    cleanAssetUrl(browseShowcase.heroImageUrl)
    || (heroType === "image" && heroValue ? heroValue : "")
    || cleanAssetUrl(meta?.heroImageUrl || meta?.fallbackConfig?.hero_image)
    || null
  );
}

export function resolveBrowsePreviewAsset(row = null, meta = null) {
  const showcase = row?.showcase && typeof row.showcase === "object" ? row.showcase : {};
  return (
    resolveBrowseAnimationAsset(meta, showcase)
    || resolveBrowseHeroAsset(meta, row)
    || null
  );
}

export function formatShortDate(value) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleString([], {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

export function groupByCalendarDate(rows = [], getDate = (row) => row?.createdAt) {
  const grouped = {};
  for (const row of rows || []) {
    const raw = getDate(row);
    const date = raw ? new Date(raw) : null;
    const key = date && !Number.isNaN(date.getTime())
      ? date.toLocaleDateString([], { month: "short", day: "numeric", year: "numeric" })
      : "Unknown date";
    if (!grouped[key]) grouped[key] = [];
    grouped[key].push(row);
  }
  return grouped;
}

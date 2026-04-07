import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, LibraryBig, Settings, Settings2, SquarePen, Star } from "lucide-react";
import toast from "react-hot-toast";
import { useNavigate } from "react-router-dom";
import axios from "../../axios.jsx";
import LoadingState from "../../components/LoadingState.jsx";
import { HeartI } from "../../assets/svg.jsx";
import { resolveRecommendationRenderer } from "../contracts/rendererRegistry.js";
import {
  getVerseMeta,
  mergeVerseMetadata,
  normalizeVerseKey,
  resolveHeroAsset,
  titleCaseVerse,
} from "../utils/verseVisuals.js";
import { sortRowsByMainPriority } from "../utils/versePriority.js";
import { isComingSoonVerse } from "../utils/verseAvailability.js";
import { useMain } from "../useMain.js";
import {
  emitVerseEnter,
  emitVerseDwell,
  emitVerseImpressionOnce,
} from "../verses/verseEvents.js";
import SupportQuickActionButtons from "../support/SupportQuickActionButtons.jsx";
import VerseCreatorFlow from "../../pages/VerseCreatorFlow.jsx";

const PLACEHOLDER_VERSE_DESCRIPTIONS = {
  aesthetics: "A visual-first lane for style studies, moodboards, creator spotlights, and aesthetic culture. Track references, collect palettes, and share visual notes that turn inspiration into finished identity.",
  tech: "A build-focused lane for product ideas, engineering notes, practical shipping strategy, and technical exchange. Surface what is trending, compare implementation paths, and keep teams moving from concept to release.",
  anime: "A fandom-forward lane for anime highlights, scenes, character arcs, and watchlist chatter. Follow weekly momentum, discuss episode drops, and keep franchise conversations organized across genres and eras.",
  car: "An automotive lane for builds, meets, tuning culture, and design-first storytelling. Compare platform trends, follow community favorites, and collect references for performance, fitment, and visual execution.",
};

const TABLET_VERSE_MEDIA_QUERY = "(min-width: 600px) and (max-width: 1399px) and (pointer: coarse), (min-width: 600px) and (max-width: 1399px) and (hover: none)";

function dedupeByVerse(rows = []) {
  const map = new Map();
  for (const row of rows || []) {
    const key = normalizeVerseKey(row?.verseType || row?.verseKey || row?.name);
    if (!key || map.has(key)) continue;
    map.set(key, { ...row, verseType: key });
  }
  return [...map.values()];
}

function isAestheticVerseKey(value) {
  const key = normalizeVerseKey(value);
  return key === "aesthetic" || key === "aesthetics";
}

function recommendationReasons(verse) {
  const rows = Array.isArray(verse?.reasons) ? verse.reasons : [];
  const values = [];
  for (const row of rows) {
    if (typeof row === "string") {
      const value = row.trim();
      if (value) values.push(value);
      continue;
    }
    if (!row || typeof row !== "object") continue;
    const value = String(row.label || row.reason || row.text || "").trim();
    if (value) values.push(value);
  }
  if (values.length === 0 && verse?.reasonSummary) {
    values.push(String(verse.reasonSummary));
  }
  return [...new Set(values)].slice(0, 3);
}

function recommendationTags(verse) {
  const tags = Array.isArray(verse?.matchedTags) ? verse.matchedTags : [];
  const values = tags
    .map((tag) => {
      if (typeof tag === "string") return tag.trim();
      if (!tag || typeof tag !== "object") return "";
      return String(tag.name || tag.label || tag.tag || "").trim();
    })
    .filter(Boolean);
  return [...new Set(values)].slice(0, 3);
}

function recommendationBreakdownBadges(verse, threshold = 0.12) {
  const source = verse?.breakdown && typeof verse.breakdown === "object" ? verse.breakdown : {};
  const rows = [
    ["taste", "Taste"],
    ["social", "Social"],
    ["momentum", "Momentum"],
    ["similarity", "Similarity"],
  ];
  const badges = [];
  for (const [key, label] of rows) {
    const value = Number(verse?.[key] ?? source?.[key]);
    if (!Number.isFinite(value) || value < threshold) continue;
    badges.push(`${label} ${Math.round(value * 100)}%`);
  }
  return badges.slice(0, 4);
}

function countValue(...values) {
  for (const value of values) {
    const numeric = Number(value);
    if (Number.isFinite(numeric) && numeric >= 0) return Math.round(numeric);
  }
  return null;
}

function formatCount(...values) {
  const numeric = countValue(...values);
  return numeric == null ? "0" : numeric.toLocaleString();
}

function mergeOrderedVerseKeys(primary = [], secondary = []) {
  const seen = new Set();
  const out = [];
  for (const value of [...primary, ...secondary]) {
    const key = normalizeVerseKey(value);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(key);
  }
  return out;
}

function resolveTemplateLabel(templateKey = "") {
  const cleaned = String(templateKey || "").trim().replace(/[_-]+/g, " ");
  if (!cleaned) return "Template";
  return cleaned.replace(/\b\w/g, (match) => match.toUpperCase());
}

function describeOwnedActivity(value) {
  if (!value) return "No recent activity yet.";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Recent activity unavailable.";
  return `Active ${date.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })}`;
}

function buildDiscoverShelves(rows = [], query = "") {
  const items = Array.isArray(rows) ? rows : [];
  const trimmedQuery = String(query || "").trim();
  if (items.length === 0) return [];
  if (trimmedQuery) {
    return [{ key: "results", label: "Search results", rows: items.slice(0, 24) }];
  }

  const shelves = [
    { key: "latest", label: "Latest arrivals", rows: [...items].slice(0, 18) },
  ];

  const byTemplate = new Map();
  for (const row of items) {
    const key = String(row?.template_key || "unknown").trim().toLowerCase() || "unknown";
    if (!byTemplate.has(key)) byTemplate.set(key, []);
    byTemplate.get(key).push(row);
  }

  for (const [key, templateRows] of byTemplate.entries()) {
    shelves.push({
      key: `template-${key}`,
      label: resolveTemplateLabel(key),
      rows: templateRows.slice(0, 18),
    });
  }

  return shelves.filter((section) => section.rows.length > 0);
}

export default function VersesSection({ versePriorityContext = null }) {
  const navigate = useNavigate();
  const {
    user,
    verseHubIntent,
    verseBrowseSearch,
    clearVerseHubIntent,
    verseBrowseMode,
    setVerseShellBackground,
    setComposerOpen,
    setVerseSettingsOpen,
    toggleVerseBrowseMode,
  } = useMain();

  const [metaMap, setMetaMap] = useState(mergeVerseMetadata());
  const [hub, setHub] = useState({
    joined: [],
    recommended: [],
    directory: [],
    buckets: { likelyNext: [], friendRelevant: [], trending: [] },
    hiddenRecommendations: [],
    settingsContext: {},
  });
  const [likesSet, setLikesSet] = useState(new Set());
  const [favouritesSet, setFavouritesSet] = useState(new Set());
  const [loadingHub, setLoadingHub] = useState(true);
  const [hubError, setHubError] = useState("");
  const [focusVerseKey, setFocusVerseKey] = useState("");
  const [updatingVerse, setUpdatingVerse] = useState("");

  const [browseVerses, setBrowseVerses] = useState([]);
  const [browseStatsMap, setBrowseStatsMap] = useState({});
  const [browseIndex, setBrowseIndex] = useState(0);
  const [loadingBrowse, setLoadingBrowse] = useState(false);
  const [browseTemplateFilter, setBrowseTemplateFilter] = useState("");
  const [browseModeTransitioning, setBrowseModeTransitioning] = useState(false);
  const [heroVisualState, setHeroVisualState] = useState({
    current: "",
    previous: "",
    transitioning: false,
    currentVisible: false,
  });
  const heroImageLoadTokenRef = useRef(0);
  const recommendationObserverRef = useRef(null);
  const recommendationNodeMapRef = useRef(new Map());
  const recommendationDwellTimersRef = useRef(new Map());
  const recommendationDwellEmittedRef = useRef(new Set());
  const heroSwipeRef = useRef({ active: false, startX: 0, startY: 0, pointerId: null });
  const heroWheelLockRef = useRef(0);
  const tabletVerseDrawerRef = useRef(null);
  const tabletVerseActionsRef = useRef(null);
  const [isTabletVersesLayout, setIsTabletVersesLayout] = useState(false);
  const [tabletRecommendationsOpen, setTabletRecommendationsOpen] = useState(false);
  const [tabletActionsOpen, setTabletActionsOpen] = useState(false);
  const [creatorFlowOpen, setCreatorFlowOpen] = useState(false);

  // ── My Verses tab ──
  const [hubTab, setHubTab] = useState("discover"); // "myVerses" | "discover"
  const [myVerses, setMyVerses] = useState({ owned: [] });
  const [loadingMyVerses, setLoadingMyVerses] = useState(false);

  const fetchMyVerses = useCallback(async () => {
    setLoadingMyVerses(true);
    try {
      const res = await axios.get("/verses/mine", { params: { scope: "owned" } });
      setMyVerses({ owned: Array.isArray(res.data?.owned) ? res.data.owned : [] });
    } catch { /* silent */ }
    setLoadingMyVerses(false);
  }, []);

  useEffect(() => {
    if (hubTab === "myVerses") fetchMyVerses();
  }, [hubTab, fetchMyVerses]);

  const loadMetadata = useCallback(async () => {
    try {
      const res = await axios.get("/rora/main/verses/metadata");
      setMetaMap(mergeVerseMetadata(res.data?.metadata || {}));
    } catch {
      setMetaMap(mergeVerseMetadata());
    }
  }, []);

  const loadLikes = useCallback(async () => {
    try {
      const res = await axios.get("/rora/main/verses/likes");
      const likes = new Set((res.data?.likes || []).map((row) => normalizeVerseKey(row.verse_key)));
      setLikesSet(likes);
    } catch {
      setLikesSet(new Set());
    }
  }, []);

  const pickFocus = useCallback((nextHub) => {
    const all = dedupeByVerse([...(nextHub.joined || []), ...(nextHub.directory || [])]);
    if (all.length === 0) return "";
    if (verseHubIntent?.verseKey) {
      const hit = all.find((row) => normalizeVerseKey(row.verseType) === verseHubIntent.verseKey);
      if (hit) {
        clearVerseHubIntent();
        return hit.verseType;
      }
    }
    return normalizeVerseKey(all[0].verseType);
  }, [verseHubIntent?.verseKey, clearVerseHubIntent]);

  const loadHub = useCallback(async () => {
    setLoadingHub(true);
    setHubError("");
    try {
      const res = await axios.get("/rora/main/verses/hub");
      const nextHub = {
        joined: dedupeByVerse(res.data?.joined || []),
        recommended: dedupeByVerse(res.data?.recommended || []),
        directory: dedupeByVerse(res.data?.directory || []),
        buckets: {
          likelyNext: dedupeByVerse(res.data?.buckets?.likelyNext || []),
          friendRelevant: dedupeByVerse(res.data?.buckets?.friendRelevant || []),
          trending: dedupeByVerse(res.data?.buckets?.trending || []),
        },
        hiddenRecommendations: dedupeByVerse(res.data?.hiddenRecommendations || []),
        settingsContext: res.data?.settingsContext || {},
      };
      setHub(nextHub);
      const settingsFavs = [
        ...(Array.isArray(res.data?.settingsContext?.favouriteVerses) ? res.data.settingsContext.favouriteVerses : []),
        ...(Array.isArray(res.data?.settingsContext?.favoriteVerses) ? res.data.settingsContext.favoriteVerses : []),
      ];
      const rowFavs = [
        ...(nextHub.joined || []),
        ...(nextHub.directory || []),
      ]
        .filter((row) => row?.isFavourite === true || row?.isFavorite === true)
        .map((row) => row?.verseType || row?.verseKey);
      const favs = new Set(
        [...settingsFavs, ...rowFavs]
          .map((v) => normalizeVerseKey(v))
          .filter(Boolean)
      );
      setFavouritesSet(favs);
      setFocusVerseKey((prev) => prev || pickFocus(nextHub));
    } catch (error) {
      setHubError(error?.response?.data?.message || "Failed to load Verse Hub.");
    } finally {
      setLoadingHub(false);
    }
  }, [pickFocus]);

  const loadBrowse = useCallback(async () => {
    setLoadingBrowse(true);
    try {
      const res = await axios.get("/verses/discover", {
        params: {
          q: verseBrowseSearch.trim() || undefined,
          template_key: browseTemplateFilter.trim() || undefined,
          limit: 60,
        },
      });
      const rows = Array.isArray(res.data?.verses) ? res.data.verses : [];
      const nextRows = [...rows].sort((left, right) => {
        const leftTime = new Date(left?.created_at || 0).getTime();
        const rightTime = new Date(right?.created_at || 0).getTime();
        return rightTime - leftTime;
      });
      setBrowseVerses(nextRows);
      setBrowseStatsMap({});
      setBrowseIndex(0);
    } catch {
      setBrowseVerses([]);
      setBrowseStatsMap({});
      setBrowseIndex(0);
    } finally {
      setLoadingBrowse(false);
    }
  }, [browseTemplateFilter, verseBrowseSearch]);

  useEffect(() => {
    loadMetadata();
    loadLikes();
    loadHub();
  }, [loadHub, loadLikes, loadMetadata]);

  useEffect(() => {
    if (!verseBrowseMode) return;
    loadBrowse();
  }, [verseBrowseMode, loadBrowse]);

  useEffect(() => {
    setBrowseModeTransitioning(true);
    const timer = setTimeout(() => setBrowseModeTransitioning(false), 280);
    return () => clearTimeout(timer);
  }, [verseBrowseMode]);

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return undefined;
    const mediaQueryList = window.matchMedia(TABLET_VERSE_MEDIA_QUERY);
    const syncLayout = () => setIsTabletVersesLayout(mediaQueryList.matches);

    syncLayout();

    if (typeof mediaQueryList.addEventListener === "function") {
      mediaQueryList.addEventListener("change", syncLayout);
      return () => mediaQueryList.removeEventListener("change", syncLayout);
    }

    mediaQueryList.addListener(syncLayout);
    return () => mediaQueryList.removeListener(syncLayout);
  }, []);

  useEffect(() => {
    if (isTabletVersesLayout) return;
    setTabletRecommendationsOpen(false);
    setTabletActionsOpen(false);
  }, [isTabletVersesLayout]);

  useEffect(() => {
    if (typeof document === "undefined") return undefined;
    const shellRoot = document.querySelector(".main-shell-root");
    const shouldFlagOpen = isTabletVersesLayout && tabletRecommendationsOpen;
    shellRoot?.classList.toggle("is-verses-rec-open", shouldFlagOpen);
    document.body.classList.toggle("is-verses-rec-open", shouldFlagOpen);
    return () => {
      shellRoot?.classList.remove("is-verses-rec-open");
      document.body.classList.remove("is-verses-rec-open");
    };
  }, [isTabletVersesLayout, tabletRecommendationsOpen]);

  useEffect(() => {
    if (!tabletRecommendationsOpen && !tabletActionsOpen) return undefined;

    const handlePointerDown = (event) => {
      const target = event?.target;
      if (tabletVerseDrawerRef.current?.contains(target)) return;
      if (tabletVerseActionsRef.current?.contains(target)) return;
      setTabletRecommendationsOpen(false);
      setTabletActionsOpen(false);
    };

    window.addEventListener("pointerdown", handlePointerDown);
    return () => window.removeEventListener("pointerdown", handlePointerDown);
  }, [tabletRecommendationsOpen, tabletActionsOpen]);

  const recommendationEntries = useMemo(() => {
    const sourceBuckets = [
      { bucket: "likelyNext", rows: hub.buckets?.likelyNext || [] },
      { bucket: "friendRelevant", rows: hub.buckets?.friendRelevant || [] },
      { bucket: "trending", rows: hub.buckets?.trending || [] },
      { bucket: "explore", rows: hub.recommended || [] },
    ];
    const seen = new Set();
    const entries = [];

    for (const source of sourceBuckets) {
      const rows = dedupeByVerse(source.rows);
      for (let index = 0; index < rows.length; index += 1) {
        const row = rows[index];
        const key = normalizeVerseKey(row?.verseType);
        if (!key || seen.has(key)) continue;
        seen.add(key);
        entries.push({
          verse: { ...row, verseType: key },
          verseKey: key,
          bucket: source.bucket,
          rank: index + 1,
        });
      }
    }

    return entries;
  }, [hub]);

  const recommendationContextByKey = useMemo(() => {
    const map = new Map();
    for (const entry of recommendationEntries) {
      map.set(entry.verseKey, { bucket: entry.bucket, rank: entry.rank });
    }
    return map;
  }, [recommendationEntries]);

  const priorityConfig = useMemo(() => {
    const hubPinned = (Array.isArray(hub.settingsContext?.pinnedVerses) ? hub.settingsContext.pinnedVerses : [])
      .map((value) => normalizeVerseKey(value))
      .filter(Boolean);
    const hubFavourites = [
      ...(Array.isArray(hub.settingsContext?.favouriteVerses) ? hub.settingsContext.favouriteVerses : []),
      ...(Array.isArray(hub.settingsContext?.favoriteVerses) ? hub.settingsContext.favoriteVerses : []),
    ]
      .map((value) => normalizeVerseKey(value))
      .filter(Boolean);
    const contextPinned = (Array.isArray(versePriorityContext?.pinnedVerses) ? versePriorityContext.pinnedVerses : [])
      .map((value) => normalizeVerseKey(value))
      .filter(Boolean);
    const contextFavourites = (Array.isArray(versePriorityContext?.favouriteVerses) ? versePriorityContext.favouriteVerses : [])
      .map((value) => normalizeVerseKey(value))
      .filter(Boolean);
    return {
      defaultVerse: normalizeVerseKey(versePriorityContext?.defaultVerse || hub.settingsContext?.defaultVerse),
      pinnedVerses: mergeOrderedVerseKeys(contextPinned, hubPinned),
      favouriteVerses: mergeOrderedVerseKeys(contextFavourites, hubFavourites),
    };
  }, [hub.settingsContext, versePriorityContext?.defaultVerse, versePriorityContext?.favouriteVerses, versePriorityContext?.pinnedVerses]);

  const previewCarousel = useMemo(() => {
    const source = dedupeByVerse([
      ...(hub.joined || []),
      ...(hub.directory || []),
      ...recommendationEntries.map((entry) => entry.verse),
    ]);
    return sortRowsByMainPriority(source, {
      defaultVerse: priorityConfig.defaultVerse,
      pinnedVerses: priorityConfig.pinnedVerses,
      favouriteVerses: priorityConfig.favouriteVerses,
      keyOf: (row) => normalizeVerseKey(row?.verseType),
      // Keep backend relevance order inside each priority bucket.
      fallback: () => 0,
    });
  }, [
    hub.joined,
    hub.directory,
    recommendationEntries,
    priorityConfig.defaultVerse,
    priorityConfig.favouriteVerses,
    priorityConfig.pinnedVerses,
  ]);

  const focusVerse = useMemo(() => {
    const key = normalizeVerseKey(focusVerseKey);
    return previewCarousel.find((row) => normalizeVerseKey(row.verseType) === key) || previewCarousel[0] || null;
  }, [previewCarousel, focusVerseKey]);

  const browseVerse = useMemo(() => browseVerses[browseIndex] || null, [browseVerses, browseIndex]);
  const activeVerse = verseBrowseMode ? (browseVerse || focusVerse) : focusVerse;
  const activeVerseKey = normalizeVerseKey(activeVerse?.verseType);
  const activeIsComingSoon = isComingSoonVerse(activeVerseKey);
  const activeMeta = getVerseMeta(activeVerseKey, metaMap);
  const activeBrowseStats = activeVerseKey ? (browseStatsMap[activeVerseKey] || null) : null;
  const activeLiked = activeVerseKey ? likesSet.has(activeVerseKey) : false;
  const joinedVerseSet = useMemo(
    () => new Set((hub.joined || []).map((row) => normalizeVerseKey(row.verseType))),
    [hub.joined]
  );
  const activeJoined = activeVerseKey ? joinedVerseSet.has(activeVerseKey) : false;
  const activeFavourited = !!(activeVerseKey && favouritesSet.has(activeVerseKey));
  const activeIsDefault = !!(activeVerseKey && priorityConfig.defaultVerse === activeVerseKey);
  const activeIsAesthetic = isAestheticVerseKey(activeVerseKey);
  const aestheticNativeTitle = "✨ Aesthetics Verse ✨";
  const placeholderDescription = PLACEHOLDER_VERSE_DESCRIPTIONS[activeVerseKey] || "";
  const ownedBackgroundHero = useMemo(() => {
    const ownedRows = Array.isArray(myVerses?.owned) ? myVerses.owned : [];
    const heroRow = ownedRows.find((row) => String(row?.hero_type || "").trim().toLowerCase() === "image" && row?.hero_value);
    return heroRow?.hero_value || null;
  }, [myVerses?.owned]);

  const sectionBackground = verseBrowseMode
    ? null
    : hubTab === "myVerses"
      ? ownedBackgroundHero || null
      : resolveHeroAsset(activeMeta);
  const heroImage = verseBrowseMode ? null : (activeMeta?.heroImageUrl || activeVerse?.image || null);

  useEffect(() => {
    setVerseShellBackground(sectionBackground || null);
    return () => setVerseShellBackground(null);
  }, [sectionBackground, setVerseShellBackground]);

  useEffect(() => {
    const nextImage = String(heroImage || "").trim();
    const token = heroImageLoadTokenRef.current + 1;
    heroImageLoadTokenRef.current = token;

    if (!nextImage) {
      setHeroVisualState({ current: "", previous: "", transitioning: false, currentVisible: false });
      return undefined;
    }

    let cancelled = false;

    const commitLoadedImage = () => {
      if (cancelled || heroImageLoadTokenRef.current !== token) return;
      setHeroVisualState((prev) => {
        if (!prev.current) {
          return { current: nextImage, previous: "", transitioning: false, currentVisible: true };
        }
        if (prev.current === nextImage) {
          return prev;
        }
        return {
          current: nextImage,
          previous: prev.current,
          transitioning: true,
          currentVisible: false,
        };
      });
    };

    const preload = new window.Image();
    preload.onload = commitLoadedImage;
    preload.onerror = commitLoadedImage;
    preload.src = nextImage;
    if (preload.complete) {
      commitLoadedImage();
    }

    return () => {
      cancelled = true;
    };
  }, [heroImage]);

  useEffect(() => {
    if (!heroVisualState.transitioning) return undefined;

    const frameId = window.requestAnimationFrame(() => {
      setHeroVisualState((prev) => (
        prev.transitioning
          ? { ...prev, currentVisible: true }
          : prev
      ));
    });

    const settleTimerId = window.setTimeout(() => {
      setHeroVisualState((prev) => (
        prev.transitioning
          ? { ...prev, previous: "", transitioning: false, currentVisible: true }
          : prev
      ));
    }, 560);

    return () => {
      window.cancelAnimationFrame(frameId);
      window.clearTimeout(settleTimerId);
    };
  }, [heroVisualState.current, heroVisualState.transitioning]);

  const defaultOverlayDescription = useMemo(() => {
    if (verseBrowseMode) return "";
    return (
      placeholderDescription ||
      activeVerse?.description ||
      activeMeta?.description ||
      "Joined verse context with current highlights, style notes, and active community direction."
    );
  }, [verseBrowseMode, placeholderDescription, activeVerse?.description, activeMeta?.description]);

  const browseDescription = useMemo(() => {
    const base = activeBrowseStats?.description || activeMeta?.description || "";
    if (!placeholderDescription) {
      return base || "Verse description unavailable.";
    }
    if (!base) {
      return placeholderDescription;
    }
    return `${placeholderDescription} ${base}`;
  }, [activeBrowseStats?.description, activeMeta?.description, placeholderDescription]);
  const weeklyTrafficDisplay = formatCount(
    activeBrowseStats?.activeUserCount,
    activeBrowseStats?.weeklyTraffic,
    activeBrowseStats?.traffic,
  );
  const membersDisplay = formatCount(activeBrowseStats?.memberCount, activeBrowseStats?.members);
  const likesDisplay = formatCount(activeBrowseStats?.likeCount, activeBrowseStats?.likes);
  const posts7dDisplay = formatCount(
    activeBrowseStats?.recentPostCount,
    activeBrowseStats?.sevenDayPostCount,
    activeBrowseStats?.posts7d,
  );

  const subtitleUsername = user?.username || user?.name || "user";
  const browseBaseTitle = activeBrowseStats?.displayName || activeMeta?.displayName || activeVerse?.title || "Verse";
  const browseNativeTitle = activeIsAesthetic ? aestheticNativeTitle : browseBaseTitle;
  const heroTitle = activeIsAesthetic
    ? aestheticNativeTitle
    : (activeVerse?.title || activeMeta?.displayName || "Verse");
  const heroTitleClassName = `${activeMeta?.fontClass || ""}${activeIsAesthetic ? " main-aesthetic-verse-label main-aesthetic-verse-native-title" : ""}`.trim();
  const headerTitle = verseBrowseMode ? browseNativeTitle : "Verse Hub";
  const recommendationsEnabled = hub.settingsContext?.recommendEnabled !== false;
  const hasRecommendations = recommendationEntries.length > 0;

  const resolveHubEventContext = useCallback((verseKey, extras = {}) => {
    const key = normalizeVerseKey(verseKey);
    const matched = recommendationContextByKey.get(key);
    return {
      source: "hub",
      ...(matched ? { bucket: matched.bucket, rank: matched.rank } : {}),
      ...extras,
    };
  }, [recommendationContextByKey]);

  const clearRecommendationDwellTimer = useCallback((verseKey) => {
    const key = normalizeVerseKey(verseKey);
    if (!key) return;
    const timerId = recommendationDwellTimersRef.current.get(key);
    if (timerId != null) {
      window.clearTimeout(timerId);
      recommendationDwellTimersRef.current.delete(key);
    }
  }, []);

  const clearAllRecommendationDwellTimers = useCallback(() => {
    for (const timerId of recommendationDwellTimersRef.current.values()) {
      window.clearTimeout(timerId);
    }
    recommendationDwellTimersRef.current.clear();
  }, []);

  const attachRecommendationNode = useCallback((verseKey, bucket, rank, postId, node) => {
    const key = normalizeVerseKey(verseKey);
    if (!key) return;

    const knownNodes = recommendationNodeMapRef.current;
    const prevNode = knownNodes.get(key);
    if (prevNode && recommendationObserverRef.current) {
      recommendationObserverRef.current.unobserve(prevNode);
    }
    if (prevNode) {
      clearRecommendationDwellTimer(key);
    }

    if (!node) {
      knownNodes.delete(key);
      return;
    }

    node.dataset.verseKey = key;
    node.dataset.bucket = String(bucket || "explore");
    node.dataset.rank = String(rank || 0);
    node.dataset.postId = postId != null ? String(postId) : "";
    knownNodes.set(key, node);
    if (recommendationObserverRef.current) {
      recommendationObserverRef.current.observe(node);
    }
  }, [clearRecommendationDwellTimer]);

  useEffect(() => {
    if (verseBrowseMode) {
      clearAllRecommendationDwellTimers();
      recommendationDwellEmittedRef.current.clear();
      recommendationObserverRef.current?.disconnect();
      recommendationObserverRef.current = null;
      return;
    }

    if (typeof window === "undefined" || typeof window.IntersectionObserver !== "function") {
      return;
    }

    const observer = new window.IntersectionObserver((entries) => {
      for (const entry of entries) {
        const target = entry.target;
        const key = normalizeVerseKey(target?.dataset?.verseKey);
        if (!key) continue;
        const bucket = String(target?.dataset?.bucket || "explore");
        const rank = Number(target?.dataset?.rank || 0);
        const postId = Number(target?.dataset?.postId || 0);

        if (!entry.isIntersecting || entry.intersectionRatio < 0.5) {
          clearRecommendationDwellTimer(key);
          continue;
        }

        void emitVerseImpressionOnce({
          verseKey: key,
          surface: "versesHub",
          context: {
            source: "hub",
            ui: "card",
            bucket,
            rank: Number.isFinite(rank) && rank > 0 ? rank : undefined,
          },
          sessionKey: `versesHub:${bucket}:${key}`,
        });

        if (
          recommendationDwellEmittedRef.current.has(key) ||
          recommendationDwellTimersRef.current.has(key)
        ) {
          continue;
        }

        const timerId = window.setTimeout(() => {
          recommendationDwellTimersRef.current.delete(key);
          if (recommendationDwellEmittedRef.current.has(key)) return;
          recommendationDwellEmittedRef.current.add(key);
          void emitVerseDwell({
            verseKey: key,
            surface: "versesHub",
            seconds: 2,
            postId: Number.isFinite(postId) && postId > 0 ? postId : undefined,
            context: {
              source: "hub",
              ui: "card",
              bucket,
              rank: Number.isFinite(rank) && rank > 0 ? rank : undefined,
            },
          });
        }, 2000);
        recommendationDwellTimersRef.current.set(key, timerId);
      }
    }, { threshold: [0.5] });

    recommendationObserverRef.current = observer;
    for (const node of recommendationNodeMapRef.current.values()) {
      observer.observe(node);
    }

    return () => {
      observer.disconnect();
      clearAllRecommendationDwellTimers();
      if (recommendationObserverRef.current === observer) {
        recommendationObserverRef.current = null;
      }
    };
  }, [clearAllRecommendationDwellTimers, clearRecommendationDwellTimer, verseBrowseMode]);

  useEffect(() => {
    if (verseBrowseMode) return;
    if (typeof window !== "undefined" && typeof window.IntersectionObserver === "function") return;

    for (const entry of recommendationEntries) {
      void emitVerseImpressionOnce({
        verseKey: entry.verseKey,
        surface: "versesHub",
        context: {
          source: "hub",
          ui: "card",
          bucket: entry.bucket,
          rank: entry.rank,
        },
        sessionKey: `versesHub:${entry.bucket}:${entry.verseKey}`,
      });
    }
  }, [recommendationEntries, verseBrowseMode]);

  const enterVerse = useCallback((verse, context = {}) => {
    const key = normalizeVerseKey(verse?.verseType || verse?.verseKey);
    if (!key) return;
    if (isComingSoonVerse(key)) {
      toast.error("Cant enter, in development", { id: "verse-unauthorized" });
      return;
    }

    void emitVerseEnter({
      verseKey: key,
      surface: "versesHub",
      context: resolveHubEventContext(key, {
        ui: "hero",
        ...context,
      }),
    });
    navigate(`/verse/${key}`);
  }, [navigate, resolveHubEventContext]);

  const joinVerse = useCallback(async (verse) => {
    const key = normalizeVerseKey(verse?.verseType || verse?.verseKey);
    if (!key) return;
    setUpdatingVerse(`join:${key}`);
    try {
      await axios.post("/rora/main/verses/join", { verseType: key });
      toast.success(`Joined ${verse?.title || titleCaseVerse(key)}`);
      await loadHub();
    } catch (error) {
      toast.error(error?.response?.data?.message || "Failed to join verse.");
    } finally {
      setUpdatingVerse("");
    }
  }, [loadHub]);

  const toggleLike = useCallback(async (verse) => {
    const key = normalizeVerseKey(verse?.verseType || verse?.verseKey);
    if (!key) return;
    try {
      const res = await axios.post("/rora/main/verses/like", { verseKey: key });
      const liked = !!res.data?.liked;
      setLikesSet((prev) => {
        const next = new Set(prev);
        if (liked) next.add(key);
        else next.delete(key);
        return next;
      });
    } catch {
      toast.error("Could not update verse like.");
    }
  }, []);

  const toggleDismiss = useCallback(async (verse) => {
    const key = normalizeVerseKey(verse?.verseType || verse?.verseKey);
    if (!key) return;
    const isHidden = !!verse?.isHiddenByUser;
    const action = isHidden ? "undismiss" : "dismiss";
    setUpdatingVerse(`${action}:${key}`);
    try {
      await axios.post("/rora/main/verses/feedback", { verseType: key, action });
      await loadHub();
    } catch {
      toast.error("Failed to update recommendation state.");
    } finally {
      setUpdatingVerse("");
    }
  }, [loadHub]);

  const toggleFavourite = useCallback(async (verseKey) => {
    const key = normalizeVerseKey(verseKey);
    if (!key) return;
    try {
      const res = await axios.post("/rora/main/verses/favourite", { verseType: key });
      const isFav = !!res.data?.favourited;
      setFavouritesSet((prev) => {
        const next = new Set(prev);
        if (isFav) next.add(key);
        else next.delete(key);
        return next;
      });
      toast.success(isFav ? "Verse favourited" : "Verse unfavourited");
    } catch {
      toast.error("Could not update favourite.");
    }
  }, []);

  const stepCarousel = useCallback((direction) => {
    if (verseBrowseMode) {
      if (browseVerses.length < 2) return;
      setBrowseIndex((prev) => (prev + direction + browseVerses.length) % browseVerses.length);
      return;
    }

    if (previewCarousel.length < 2) return;
    const current = previewCarousel.findIndex(
      (row) => normalizeVerseKey(row.verseType) === normalizeVerseKey(focusVerse?.verseType)
    );
    const at = current >= 0 ? current : 0;
    const next = (at + direction + previewCarousel.length) % previewCarousel.length;
    setFocusVerseKey(normalizeVerseKey(previewCarousel[next]?.verseType));
  }, [verseBrowseMode, browseVerses.length, previewCarousel, focusVerse?.verseType]);

  const isInteractiveElement = useCallback((target) => {
    if (!target || typeof target.closest !== "function") return false;
    return !!target.closest("button, a, input, textarea, select, label, [role='button']");
  }, []);

  const beginHeroSwipe = useCallback((event) => {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    if (isInteractiveElement(event.target)) return;
    if (typeof event.currentTarget?.setPointerCapture === "function") {
      try {
        event.currentTarget.setPointerCapture(event.pointerId);
      } catch {
        // no-op: capture can fail on some browsers if pointer is already captured elsewhere
      }
    }
    heroSwipeRef.current = {
      active: true,
      startX: Number(event.clientX || 0),
      startY: Number(event.clientY || 0),
      pointerId: event.pointerId ?? null,
    };
  }, [isInteractiveElement]);

  const moveHeroSwipe = useCallback((event) => {
    const state = heroSwipeRef.current;
    if (!state.active) return;

    const deltaX = Number(event.clientX || 0) - state.startX;
    const deltaY = Number(event.clientY || 0) - state.startY;
    if (Math.abs(deltaX) < 46) return;
    if (Math.abs(deltaX) <= Math.abs(deltaY)) return;

    heroSwipeRef.current = { active: false, startX: 0, startY: 0, pointerId: null };
    if (typeof event.currentTarget?.releasePointerCapture === "function" && state.pointerId != null) {
      try {
        event.currentTarget.releasePointerCapture(state.pointerId);
      } catch {
        // no-op
      }
    }
    stepCarousel(deltaX < 0 ? 1 : -1);
  }, [stepCarousel]);

  const endHeroSwipe = useCallback((event) => {
    const state = heroSwipeRef.current;
    if (!state.active) return;
    heroSwipeRef.current = { active: false, startX: 0, startY: 0, pointerId: null };

    if (typeof event.currentTarget?.releasePointerCapture === "function" && state.pointerId != null) {
      try {
        event.currentTarget.releasePointerCapture(state.pointerId);
      } catch {
        // no-op
      }
    }

    const endX = Number(event.clientX || 0);
    const endY = Number(event.clientY || 0);
    const deltaX = endX - state.startX;
    const deltaY = endY - state.startY;
    if (Math.abs(deltaX) < 40 || Math.abs(deltaX) <= Math.abs(deltaY)) return;

    stepCarousel(deltaX < 0 ? 1 : -1);
  }, [stepCarousel]);

  const cancelHeroSwipe = useCallback(() => {
    heroSwipeRef.current = { active: false, startX: 0, startY: 0, pointerId: null };
  }, []);

  const wheelHeroCarousel = useCallback((event) => {
    const primaryDelta = Math.abs(event.deltaX) > Math.abs(event.deltaY)
      ? event.deltaX
      : (event.shiftKey ? event.deltaY : 0);
    if (!Number.isFinite(primaryDelta) || Math.abs(primaryDelta) < 16) return;

    const now = Date.now();
    if (now - heroWheelLockRef.current < 220) return;
    heroWheelLockRef.current = now;

    event.preventDefault();
    stepCarousel(primaryDelta > 0 ? 1 : -1);
  }, [stepCarousel]);

  const handleHeroKeyDown = useCallback((event) => {
    if (event.key === "ArrowLeft") {
      event.preventDefault();
      stepCarousel(-1);
      return;
    }
    if (event.key === "ArrowRight") {
      event.preventDefault();
      stepCarousel(1);
    }
  }, [stepCarousel]);

  const handleTabletBrowseToggle = useCallback(() => {
    toggleVerseBrowseMode();
    setTabletRecommendationsOpen(false);
  }, [toggleVerseBrowseMode]);

  const recommendationPanelContent = isTabletVersesLayout || !verseBrowseMode ? (
    <>
      <div className={`main-section-head${isTabletVersesLayout ? " main-verse-rec-tablet-head" : ""}`}>
        {isTabletVersesLayout ? (
          <>
            <div className="main-verse-rec-head-copy">
              <h3>Recommendations</h3>
              <p>Verse-native widgets with feedback + like flows.</p>
            </div>
            <div className="main-verse-rec-tablet-actions">
              <button
                type="button"
                className="main-top-browse-toggle"
                onClick={handleTabletBrowseToggle}
                aria-label={verseBrowseMode ? "Exit browse mode" : "Browse Library"}
                title={verseBrowseMode ? "Exit Browse Mode" : "Browse Library"}
              >
                <LibraryBig size={15} />
                <span>{verseBrowseMode ? "Exit Browse" : "Browse Library"}</span>
              </button>
            </div>
          </>
        ) : (
          <>
            <h3>Recommendations</h3>
            <p>Verse-native widgets with feedback + like flows.</p>
          </>
        )}
      </div>
      <div className="main-rec-list">
        {!recommendationsEnabled ? (
          <div className="main-rec-disabled-card">
            <p>Recommendations disabled in Settings.</p>
            <span>Enable "Verse Recommendations" to restore this panel.</span>
          </div>
        ) : (
          <>
            {hasRecommendations ? recommendationEntries.map((entry) => {
              const { verse, verseKey: key, bucket, rank } = entry;
              const liked = likesSet.has(key);
              const meta = getVerseMeta(key, metaMap);
              const Renderer = resolveRecommendationRenderer(key);
              const pending = updatingVerse.includes(key);
              const reasons = recommendationReasons(verse);
              const tags = recommendationTags(verse);
              const breakdownBadges = recommendationBreakdownBadges(verse);
              const likeCount = countValue(verse?.likeCount, verse?.like_count);
              const memberCount = countValue(verse?.memberCount, verse?.member_count, verse?.members);
              const comingSoon = isComingSoonVerse(key);
              const recommendationPostId = Number(
                verse?.postId ??
                verse?.post_id ??
                verse?.sourcePostId ??
                verse?.source_post_id ??
                0
              );
              return (
                <div
                  key={`rec-${key}`}
                  className="main-rec-entry"
                  onMouseEnter={() => setFocusVerseKey(key)}
                  onFocus={() => setFocusVerseKey(key)}
                  onClick={() => setFocusVerseKey(key)}
                  onKeyDown={(event) => {
                    if (event.currentTarget !== event.target) return;
                    if (event.key === "Enter" || event.key === " ") {
                      event.preventDefault();
                      setFocusVerseKey(key);
                    }
                  }}
                  role="button"
                  tabIndex={0}
                  aria-label={`Preview ${verse.title || meta.displayName || titleCaseVerse(key)}`}
                  ref={(node) => attachRecommendationNode(
                    key,
                    bucket,
                    rank,
                    Number.isFinite(recommendationPostId) && recommendationPostId > 0
                      ? recommendationPostId
                      : null,
                    node
                  )}
                >
                  <Renderer
                    verse={verse}
                    meta={meta}
                    liked={liked}
                    onLike={toggleLike}
                    onJoin={joinVerse}
                    joinDisabled={comingSoon}
                    joinLabel={comingSoon ? "Coming soon" : "Join"}
                    onEnter={(row) => enterVerse(row, { ui: "card", bucket, rank })}
                    enterDisabled={comingSoon}
                    enterLabel={comingSoon ? "Coming soon" : "Enter"}
                    onDismiss={toggleDismiss}
                    pending={pending}
                  />
                  {reasons.length > 0 || tags.length > 0 || breakdownBadges.length > 0 || likeCount != null || memberCount != null ? (
                    <div className="main-rec-insights">
                      {reasons.length > 0 ? (
                        <div className="main-rec-chip-row">
                          {reasons.map((reason) => (
                            <span key={`${key}-reason-${reason}`} className="main-rec-chip">{reason}</span>
                          ))}
                        </div>
                      ) : null}
                      {tags.length > 0 ? (
                        <div className="main-rec-chip-row">
                          {tags.map((tag) => (
                            <span key={`${key}-tag-${tag}`} className="main-rec-chip is-tag">{tag}</span>
                          ))}
                        </div>
                      ) : null}
                      {breakdownBadges.length > 0 ? (
                        <div className="main-rec-chip-row">
                          {breakdownBadges.map((badge) => (
                            <span key={`${key}-score-${badge}`} className="main-rec-chip is-score">{badge}</span>
                          ))}
                        </div>
                      ) : null}
                      {likeCount != null || memberCount != null ? (
                        <p className="main-rec-statline">
                          {likeCount != null ? `${likeCount} likes` : null}
                          {likeCount != null && memberCount != null ? " | " : null}
                          {memberCount != null ? `${memberCount} members` : null}
                        </p>
                      ) : null}
                    </div>
                  ) : null}
                </div>
              );
            }) : (
              <div className="main-rec-disabled-card">
                <p>No recommendations available right now.</p>
                <span>Interact with more verses to improve recommendation coverage.</span>
              </div>
            )}
            {hub.hiddenRecommendations.length > 0 ? (
              <div className="main-hidden-rec-block">
                <p>Dismissed</p>
                {hub.hiddenRecommendations.map((verse) => (
                  <button
                    key={`hidden-${verse.verseType}`}
                    type="button"
                    className="main-inline-btn"
                    onClick={() => toggleDismiss({ ...verse, isHiddenByUser: true })}
                  >
                    Restore {verse.title || titleCaseVerse(verse.verseType)}
                  </button>
                ))}
              </div>
            ) : null}
          </>
        )}
      </div>
    </>
  ) : (
    <>
      <div className="main-browse-side-panels">
        <div className="main-browse-override-card">
          <h3 className={activeIsAesthetic ? "main-aesthetic-verse-label main-aesthetic-verse-native-title" : ""}>{browseNativeTitle}</h3>
          <p>{browseDescription}</p>
        </div>
        <div className="main-browse-override-stats">
          <p><span>Weekly traffic</span><strong>{weeklyTrafficDisplay}</strong></p>
          <p><span>Members</span><strong>{membersDisplay}</strong></p>
          <p><span>Public likes</span><strong>{likesDisplay}</strong></p>
          <p><span>7d posts</span><strong>{posts7dDisplay}</strong></p>
        </div>
      </div>
    </>
  );

  const shelfRows = useMemo(() => ([
    { key: "likely", label: "Likely next", rows: hub.buckets?.likelyNext || [] },
    { key: "friends", label: "Friend relevant", rows: hub.buckets?.friendRelevant || [] },
    { key: "trending", label: "Trending now", rows: hub.buckets?.trending || [] },
  ]).map((section) => ({
    ...section,
    rows: dedupeByVerse(section.rows).slice(0, 8),
  })).filter((section) => section.rows.length > 0), [hub.buckets?.friendRelevant, hub.buckets?.likelyNext, hub.buckets?.trending]);

  const resolveOwnedCardCopy = useCallback((verseRow) => {
    return {
      heroType: verseRow?.hero_type || null,
      heroValue: verseRow?.hero_value || null,
      tagline: verseRow?.tagline || "",
      description: verseRow?.description || "",
      accentColor: verseRow?.accent_color || null,
    };
  }, []);

  const browseLibraryShelves = useMemo(
    () => buildDiscoverShelves(browseVerses, verseBrowseSearch),
    [browseVerses, verseBrowseSearch]
  );

  const browseTemplateOptions = useMemo(() => {
    const values = new Set();
    for (const row of browseVerses) {
      const key = String(row?.template_key || "").trim();
      if (key) values.add(key);
    }
    if (browseTemplateFilter) values.add(browseTemplateFilter);
    return [...values].sort((left, right) => left.localeCompare(right));
  }, [browseTemplateFilter, browseVerses]);

  if (loadingHub) {
    return (
      <section className="main-section main-verses-section">
        <div className="main-empty-state">
          <LoadingState />
        </div>
      </section>
    );
  }

  if (hubError) {
    return (
      <section className="main-section main-verses-section">
        <div className="main-empty-state is-error">
          <p>{hubError}</p>
          <button type="button" onClick={loadHub}>Retry</button>
        </div>
      </section>
    );
  }

  if (verseBrowseMode) {
    return (
      <section className={`main-section main-verses-section is-browse is-library-mode${browseModeTransitioning ? " is-browse-transitioning" : ""}${isTabletVersesLayout ? " is-tablet-layout" : ""}`}>
        <div className="main-section-head main-verse-hub-head is-library-mode">
          <div className="main-verse-library-headcopy">
            <h2 className="main-verse-hub-title">Browse Library</h2>
            <p>Explore public user-created verses like a living media library.</p>
          </div>
          <div className="main-verse-library-controls">
            <label className="main-verse-library-filter">
              <span>Template</span>
              <select
                value={browseTemplateFilter}
                onChange={(event) => setBrowseTemplateFilter(event.target.value)}
              >
                <option value="">All templates</option>
                {browseTemplateOptions.map((option) => (
                  <option key={option} value={option}>{resolveTemplateLabel(option)}</option>
                ))}
              </select>
            </label>
            <button
              type="button"
              className="main-verse-createBtn"
              onClick={() => setCreatorFlowOpen(true)}
            >
              <SquarePen size={14} />
              <span>Create a Verse</span>
            </button>
          </div>
        </div>

        <div className="main-verse-library-shell">
          {loadingBrowse ? (
            <div className="main-inline-loader"><LoadingState compact /></div>
          ) : browseLibraryShelves.length === 0 ? (
            <div className="main-verse-library-empty">
              <strong>No verses match this library view.</strong>
              <span>Try a different search or clear the template filter.</span>
            </div>
          ) : (
            browseLibraryShelves.map((shelf) => (
              <section key={shelf.key} className="main-verse-library-shelf">
                <div className="main-verse-library-shelfHead">
                  <h3>{shelf.label}</h3>
                  <span>{shelf.rows.length} domains</span>
                </div>
                <div className="main-verse-library-row">
                  {shelf.rows.map((row) => {
                    const heroStyle = String(row?.hero_type || "").trim().toLowerCase() === "image" && row?.hero_value
                      ? { backgroundImage: `linear-gradient(180deg, rgba(4,5,8,0.18), rgba(4,5,8,0.88)), url(${row.hero_value})` }
                      : { background: "linear-gradient(180deg, rgba(7,7,9,0.96), rgba(0,0,0,0.98))" };
                    return (
                      <article
                        key={`${shelf.key}-${row.verse_id}`}
                        className="main-verse-library-card"
                        style={row?.accent_color ? { "--verse-library-accent": row.accent_color } : undefined}
                      >
                        <button
                          type="button"
                          className="main-verse-library-cardMedia"
                          style={heroStyle}
                          onClick={() => navigate(`/verse/${row.slug}/feed`)}
                          aria-label={`Open ${row.name || row.slug}`}
                        >
                          <span className="main-verse-library-cardBadge">{resolveTemplateLabel(row.template_key)}</span>
                        </button>
                        <div className="main-verse-library-cardBody">
                          <div className="main-verse-library-cardCopy">
                            <strong>{row.name || row.slug}</strong>
                            <span>{row.tagline || row.description || "A public verse in the Rora library."}</span>
                          </div>
                          <div className="main-verse-library-cardFooter">
                            <small>{row.visibility === "public" ? "Public domain" : "Verse"}</small>
                            <button type="button" className="main-myverses-enterBtn" onClick={() => navigate(`/verse/${row.slug}/feed`)}>
                              Open
                            </button>
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              </section>
            ))
          )}
        </div>

        {creatorFlowOpen ? <VerseCreatorFlow onClose={() => setCreatorFlowOpen(false)} /> : null}
      </section>
    );
  }

  return (
    <section className={`main-section main-verses-section${verseBrowseMode ? " is-browse" : ""}${browseModeTransitioning ? " is-browse-transitioning" : ""}${isTabletVersesLayout ? " is-tablet-layout" : ""}`}>
      <div className="main-section-head main-verse-hub-head">
        <h2 className={`main-verse-hub-title${activeIsAesthetic && verseBrowseMode ? " main-aesthetic-verse-label main-aesthetic-verse-native-title" : ""}`}>{headerTitle}</h2>
        {!verseBrowseMode ? (
          <div className="main-verse-hub-subrow">
            <div className="main-verse-hub-tabs">
              <button
                type="button"
                className={`main-verse-hub-tab${hubTab === "myVerses" ? " is-active" : ""}`}
                onClick={() => setHubTab("myVerses")}
              >
                My Verses
              </button>
              <button
                type="button"
                className={`main-verse-hub-tab${hubTab === "discover" ? " is-active" : ""}`}
                onClick={() => setHubTab("discover")}
              >
                Discover
              </button>
            </div>
            <button
              type="button"
              className="main-verse-createBtn"
              onClick={() => setCreatorFlowOpen(true)}
            >
              <SquarePen size={14} />
              <span>Create a Verse</span>
            </button>
          </div>
        ) : null}
      </div>

      {hubTab === "myVerses" && !verseBrowseMode ? (
        <div className="main-myverses-panel">
          {loadingMyVerses ? (
            <div className="main-inline-loader"><LoadingState compact /></div>
          ) : (
            <div className="main-myverses-group">
              <h3 className="main-myverses-groupLabel">Owned domains</h3>
              {(myVerses.owned || []).length === 0 ? (
                <div className="main-myverses-emptyHero">
                  <div className="main-myverses-ownerPill">Owned domain</div>
                  <strong>You don’t have any owned verses right now.</strong>
                  <span>Create a verse to start building a place you control.</span>
                  <button type="button" className="main-myverses-enterBtn" onClick={() => setCreatorFlowOpen(true)}>
                    Create a Verse
                  </button>
                </div>
              ) : (
                <div className="main-myverses-cardGrid">
                  {(myVerses.owned || []).map((row) => {
                    const card = resolveOwnedCardCopy(row);
                    const heroStyle = card.heroType === "image" && card.heroValue
                      ? { backgroundImage: `linear-gradient(180deg, rgba(4,5,8,0.12), rgba(4,5,8,0.88)), url(${card.heroValue})`, backgroundSize: "cover", backgroundPosition: "center" }
                      : undefined;
                    return (
                      <article
                        key={row.verse_id}
                        className="main-myverses-card"
                        style={card.accentColor ? { "--my-verse-accent": card.accentColor } : undefined}
                      >
                        <div className="main-myverses-cardHero" style={heroStyle}>
                          <div className="main-myverses-ownerPill">Owned domain</div>
                          <h4>{row.name || row.slug}</h4>
                          <p>{card.tagline || card.description || "A live verse under your stewardship."}</p>
                        </div>
                        <div className="main-myverses-cardBody">
                          <p className="main-myverses-cardDescription">{card.description || "Shape the identity, rooms, and public surface of this place from your command room."}</p>
                          <div className="main-myverses-cardMeta">
                            <span>{formatCount(row.member_count)} members</span>
                            <span>{formatCount(row.room_count)} rooms</span>
                            <span>{formatCount(row.total_likes)} public likes</span>
                            <span>{describeOwnedActivity(row.last_activity_at)}</span>
                          </div>
                          <div className="main-myverses-cardActions">
                            <button className="main-myverses-enterBtn" onClick={() => navigate(`/verse/${row.slug}/feed`)}>Enter</button>
                            <button className="main-myverses-manageWideBtn" onClick={() => navigate(`/verse/${row.slug}/feed`, { state: { freshCreation: true } })}>
                              Manage domain
                            </button>
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      ) : null}

      {(hubTab === "discover" || verseBrowseMode) ? (
        <>
          {isTabletVersesLayout ? (
            <div className={`main-verse-rec-tablet-fab-shell${tabletRecommendationsOpen ? " is-hidden" : ""}`}>
              <button
                type="button"
                className="main-verse-rec-tablet-fab"
                onClick={() => setTabletRecommendationsOpen(true)}
                aria-label="Open recommendations panel"
              >
                <ChevronRight size={18} />
              </button>
            </div>
          ) : null}

          <div className="main-verse-hub-grid">
        <div className="main-verse-hero-column">
          {!activeVerse ? (
            <div className="main-empty-state">
              <p>No verse available.</p>
            </div>
          ) : (
            <div className="main-hero-shell">
              <button type="button" className="main-hero-nav-btn is-left" onClick={() => stepCarousel(-1)} aria-label="Previous verse">
                <ChevronLeft size={18} />
              </button>

              <article
                className="main-hero-box"
                onPointerDown={beginHeroSwipe}
                onPointerMove={moveHeroSwipe}
                onPointerUp={endHeroSwipe}
                onPointerCancel={cancelHeroSwipe}
                onWheel={wheelHeroCarousel}
                onKeyDown={handleHeroKeyDown}
                tabIndex={0}
                aria-label="Verse carousel"
              >
                {heroVisualState.previous ? (
                  <span
                    key={`hero-prev-${heroVisualState.previous}`}
                    className={`main-hero-media-layer is-previous${heroVisualState.transitioning ? " is-fading" : ""}`}
                    style={{ backgroundImage: `url(${heroVisualState.previous})` }}
                  />
                ) : null}
                {heroVisualState.current ? (
                  <span
                    key={`hero-current-${heroVisualState.current}`}
                    className={`main-hero-media-layer is-current${heroVisualState.currentVisible ? " is-visible" : ""}`}
                    style={{ backgroundImage: `url(${heroVisualState.current})` }}
                  />
                ) : null}
                {!verseBrowseMode ? (
                  <>
                    {activeIsDefault ? (
                      <span className="main-verse-default-chip main-hero-default-corner-chip">Default</span>
                    ) : null}
                    <div className="main-hero-title-overlay">
                      <h3 className={heroTitleClassName}>
                        {heroTitle}
                      </h3>
                      <button
                        type="button"
                        className="main-enter-verse-btn"
                        onClick={() => enterVerse(activeVerse, { ui: "hero" })}
                        disabled={activeIsComingSoon}
                      >
                        {activeIsComingSoon ? "Coming soon" : "Enter"}
                      </button>
                    </div>

                    <aside className="main-hero-description-overlay">
                      <p>{defaultOverlayDescription}</p>
                    </aside>
                  </>
                ) : (
                  <>
                    {isTabletVersesLayout ? (
                      <aside className="main-hero-description-overlay is-tablet-browse">
                        <div className="main-hero-browse-overlay-copy">
                          <h4 className={activeIsAesthetic ? "main-aesthetic-verse-label main-aesthetic-verse-native-title" : ""}>
                            {browseNativeTitle}
                          </h4>
                          <p>{browseDescription}</p>
                        </div>
                        <div className="main-hero-description-stats">
                          <p><span>Weekly traffic</span><strong>{weeklyTrafficDisplay}</strong></p>
                          <p><span>Members</span><strong>{membersDisplay}</strong></p>
                          <p><span>Public likes</span><strong>{likesDisplay}</strong></p>
                          <p><span>7d posts</span><strong>{posts7dDisplay}</strong></p>
                        </div>
                      </aside>
                    ) : null}

                    <div className="main-hero-actions-browse">
                      <button
                        type="button"
                        className={`main-browse-join-btn${activeJoined ? " is-joined" : ""}`}
                        onClick={() => joinVerse({ verseType: activeVerseKey, title: activeBrowseStats?.displayName || activeMeta?.displayName })}
                        disabled={activeJoined || updatingVerse === `join:${activeVerseKey}`}
                      >
                        {activeJoined ? "Joined" : updatingVerse === `join:${activeVerseKey}` ? "Joining..." : "Join"}
                      </button>
                      <button
                        type="button"
                        className={`main-hero-like-btn${activeLiked ? " is-on" : ""}`}
                        onClick={() => toggleLike({ verseType: activeVerseKey })}
                        aria-label={activeLiked ? "Unlike verse" : "Like verse"}
                        title={activeLiked ? "Unlike verse" : "Like verse"}
                      >
                        <HeartI liked={activeLiked} size={30} likedColor="#f5c542" />
                      </button>
                    </div>
                  </>
                )}
              </article>

              {!verseBrowseMode && activeJoined ? (
                <button
                  type="button"
                  className={`main-hero-fav-btn${activeFavourited ? " is-active" : ""}`}
                  onClick={() => toggleFavourite(activeVerseKey)}
                  aria-label={activeFavourited ? "Unfavourite verse" : "Favourite verse"}
                  title={activeFavourited ? "Unfavourite verse" : "Favourite verse"}
                >
                  <Star size={30} fill={activeFavourited ? "currentColor" : "none"} />
                </button>
              ) : null}

              <button type="button" className="main-hero-nav-btn is-right" onClick={() => stepCarousel(1)} aria-label="Next verse">
                <ChevronRight size={18} />
              </button>
            </div>
          )}
        </div>

        {!isTabletVersesLayout ? (
          <aside className={`main-verse-recommendation-column${verseBrowseMode ? " is-browse-override" : ""}`}>
            {recommendationPanelContent}
          </aside>
        ) : null}
      </div>

      {isTabletVersesLayout ? (
        <>
          <aside
            ref={tabletVerseDrawerRef}
            className={`main-verse-recommendation-column is-tablet-drawer${tabletRecommendationsOpen ? " is-tablet-open" : ""}`}
          >
            {recommendationPanelContent}
            <button
              type="button"
              className="main-verse-rec-tablet-close"
              onClick={() => setTabletRecommendationsOpen(false)}
              aria-label="Close recommendations panel"
            >
              <ChevronLeft size={18} />
            </button>
          </aside>

          <div
            ref={tabletVerseActionsRef}
            className={`main-verses-tablet-actions-shell${tabletActionsOpen ? " is-open" : ""}`}
          >
            <div className={`main-verses-tablet-actions-panel${tabletActionsOpen ? " is-open" : ""}`} aria-hidden={!tabletActionsOpen}>
              <button
                type="button"
                className="main-verses-tablet-actions-close"
                onClick={() => setTabletActionsOpen(false)}
                aria-label="Close verse actions"
              >
                <ChevronRight size={16} />
              </button>
              <div className="main-verses-tablet-actions-pill" role="menu" aria-label="Verse hub tablet actions">
                <button
                  type="button"
                  className="main-circle-btn"
                  onClick={() => {
                    setComposerOpen(true);
                    setTabletActionsOpen(false);
                  }}
                  aria-label="Create on Main"
                  title="Create on Main"
                >
                  <SquarePen size={15} />
                </button>
                <button
                  type="button"
                  className="main-circle-btn"
                  onClick={() => {
                    setVerseSettingsOpen((value) => !value);
                    setTabletActionsOpen(false);
                  }}
                  aria-label="Verse settings"
                  title="Verse settings"
                >
                  <Settings2 size={16} />
                </button>
                <button
                  type="button"
                  className="main-circle-btn"
                  onClick={() => {
                    navigate("/settings");
                    setTabletActionsOpen(false);
                  }}
                  aria-label="Main settings"
                  title="Main settings"
                >
                  <Settings size={16} />
                </button>
                <SupportQuickActionButtons onAfterAction={() => setTabletActionsOpen(false)} />
              </div>
            </div>
            <button
              type="button"
              className={`main-verses-tablet-actions-fab${tabletActionsOpen ? " is-hidden" : ""}`}
              onClick={() => setTabletActionsOpen(true)}
              aria-label="Open verse actions"
            >
              <ChevronLeft size={18} />
            </button>
          </div>
        </>
      ) : null}

      {!verseBrowseMode && shelfRows.length ? (
        <div className="main-verse-shelves">
          {shelfRows.map((section) => (
            <section key={section.key} className="main-verse-shelf">
              <div className="main-verse-shelfHead">
                <h3>{section.label}</h3>
              </div>
              <div className="main-verse-shelfRow">
                {section.rows.map((row) => {
                  const key = normalizeVerseKey(row?.verseType);
                  const meta = getVerseMeta(key, metaMap);
                  const art = resolveHeroAsset(meta) || row?.image || "";
                  return (
                    <button
                      key={`${section.key}-${key}`}
                      type="button"
                      className="main-verse-shelfCard"
                      onClick={() => setFocusVerseKey(key)}
                      style={art ? { backgroundImage: `linear-gradient(180deg, rgba(6,8,13,0.18), rgba(6,8,13,0.86)), url(${art})` } : undefined}
                    >
                      <span>{row?.title || meta?.displayName || titleCaseVerse(key)}</span>
                    </button>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      ) : null}
        </>
      ) : null}

      {verseBrowseMode && loadingBrowse ? (
        <div className="main-inline-loader">
          <LoadingState compact />
        </div>
      ) : null}

      {creatorFlowOpen ? (
        <VerseCreatorFlow onClose={() => setCreatorFlowOpen(false)} />
      ) : null}
    </section>
  );
}

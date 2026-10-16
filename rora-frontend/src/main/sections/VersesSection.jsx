// SELF-VERSE REBUILD — Phase 1 Boundary Banner
// Owner: mixed (predefined catalog + self-verse owned-list rendering)
// Policy: Main-hub Verses section. Browse/discover/featured rails run through the predefined `verseMetadataRegistry`; the "My Verses" rail pulls owned self verses via `/verses/mine?scope=owned`. Predefined and self-verse data are separated at the data-fetch layer, only co-rendered.
// Future-phase repair: Phase 7 (main-system instance-aware logic) — main-hub modernization that respects the boundary without UI churn.
// See: docs/self-verse-rebuild/phase-1/PHASE_1_OWNERSHIP_MAP.md

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import FoundingBadge from "../../components/FoundingBadge.jsx";
import { foundingAtOf } from "../../components/foundingMarker.js";
import { toLayoutLength } from "../../displayScale/displayScale.js";
import { BadgeCheck, ChevronDown, ChevronLeft, ChevronRight, Crown, Heart, LibraryBig, ListFilter, MoreHorizontal, Plus, Settings, Settings2, SquarePen, Star } from "lucide-react";
import toast from "react-hot-toast";
import { useLocation, useNavigate } from "react-router";
import axios from "../../axios.jsx";
import LoadingState from "../../components/LoadingState.jsx";
import { HeartI } from "../../assets/svg.jsx";
import { resolveRecommendationRenderer } from "../contracts/rendererRegistry.js";
import {
  getVerseMeta,
  mergeVerseMetadata,
  normalizeVerseKey,
  resolveBrowseHeroAsset,
  resolveBrowsePreviewAsset,
  resolveHeroAsset,
  titleCaseVerse,
} from "../utils/verseVisuals.js";
import { sortVerseHubRows } from "../utils/verseHubOrder.js";
import { VERSE_HUB_CHANGED, notifyVerseHubChanged } from "../../api/verseHubInvalidation.js";
import { isComingSoonVerse } from "../utils/verseAvailability.js";
import { buildVersePreviewPath } from "../utils/versePreviewRoute.js";
import { resolveVerseEntryPath } from "../utils/verseEntryPath.js";
import { useMain } from "../useMain.js";
import {
  emitVerseClick,
  emitVerseEnter,
  emitVerseDwell,
  emitVerseImpressionOnce,
} from "../verses/verseEvents.js";
import {
  buildRecommendationEntries,
  recommendationCandidateId,
  recommendationEventContext,
  recommendationFeedbackPayload,
  recommendationJoinPayload,
  recommendationLikeRequest,
  recommendationLikeStateKey,
  recommendationPreviewPath,
  recommendationTemplateKey,
  recommendationVerseKey,
  shouldActivateRecommendationKey,
  shouldActivateRecommendationPointer,
  updateRecommendationLikeSet,
} from "../utils/verseRecommendation.js";
import SupportQuickActionButtons from "../support/SupportQuickActionButtons.jsx";
// Translation Layer V1 — the describe-first Creator is now the entry point.
// It still reaches the multi-step Verse Studio through its own "build one by
// hand" affordance, which is the only way to create the five recipes that have
// no generation adapter yet.
import VerseGenerateFlow from "../../pages/VerseGenerateFlow.jsx";
import { MAIN_TABLET_MEDIA_QUERY } from "../utils/tabletMedia.js";
import { overlayOpen, settleTranslate, clearTranslate, startsOnSideways, trackSidewaysSwipe } from "../mobile/swipeGestures.js";
import useMobileViewport from "../mobile/useMobileViewport.js";
import useBodyScrollLock from "../mobile/useBodyScrollLock.js";
import { MobileActionSheet, MobileBottomSheet } from "../mobile/MobileOverlayPrimitives.jsx";
import { VERSE_RICH_DESCRIPTIONS } from "../contracts/verseMetadata.js";
import { RECIPE_LABELS, recipeUserFacingLabel } from "../../commands/providers/recipeProviderRegistry.js";
// Track A / A2a — operator-only outreach drafts. Shown only when the server
// answers that this account may build them; every route re-checks.
import { useOutreachCapability } from "../../draftPreview/outreach/outreachApi.js";
import OutreachDraftsPanel from "../../draftPreview/outreach/OutreachDraftsPanel.jsx";
import "../../draftPreview/outreach/outreach.css";

// Shared with the verse preview overlay so both "before you enter" surfaces show
// the same long-form copy (see verseMetadata.js).
const PLACEHOLDER_VERSE_DESCRIPTIONS = VERSE_RICH_DESCRIPTIONS;
const NO_VERSE_DESCRIPTION = "No verse description yet";

// The phone segments the Rora tutorial points at (main/tutorial/tutorialStory.js).
const PHONE_TAB_TUTORIAL_ANCHORS = {
  discover: "verse-hub-library",
  create: "verse-hub-create",
};

function dedupeByVerse(rows = []) {
  const map = new Map();
  for (const row of rows || []) {
    const key = recommendationCandidateId(row)
      || normalizeVerseKey(row?.verseType || row?.verseKey || row?.name);
    if (!key || map.has(key)) continue;
    map.set(key, { ...row });
  }
  return [...map.values()];
}

function positiveVerseId(row = {}) {
  const value = Number(row?.verseId ?? row?.verse_id);
  return Number.isFinite(value) && value > 0 ? value : null;
}

function versePriorityState(row = {}, options = {}) {
  const key = normalizeVerseKey(options.keyOf?.(row));
  const verseId = positiveVerseId(row);
  const explicitlyPredefined = row?.isPredefined === true || row?.is_predefined === true;
  const instanceScoped = verseId != null && !explicitlyPredefined;
  const defaultVerseId = Number(options.defaultVerseId);
  const favouriteVerseIds = new Set(
    (Array.isArray(options.favouriteVerseIds) ? options.favouriteVerseIds : [])
      .map(Number)
      .filter((value) => Number.isFinite(value) && value > 0)
  );
  const favouriteVerses = new Set(
    (Array.isArray(options.favouriteVerses) ? options.favouriteVerses : [])
      .map(normalizeVerseKey)
      .filter(Boolean)
  );
  const explicitDefault = row?.isDefault === true || row?.is_default === true;
  const explicitFavourite = row?.isFavourite === true
    || row?.isFavorite === true
    || row?.is_favourite === true
    || row?.is_favorite === true;

  return {
    verseId,
    preferenceKey: instanceScoped ? `verse:${verseId}` : key,
    isDefault: explicitDefault || (instanceScoped && Number.isFinite(defaultVerseId) && defaultVerseId > 0
      ? verseId === defaultVerseId
      : !!key && key === normalizeVerseKey(options.defaultVerse)),
    favourited: explicitFavourite || (instanceScoped
      ? favouriteVerseIds.has(verseId)
      : favouriteVerses.has(key)),
  };
}

function sortDefaultFavouriteAlphabetically(rows = [], options = {}) {
  const favouriteOrderMap = new Map(
    (Array.isArray(options.favouriteOrder) ? options.favouriteOrder : [])
      .map(normalizeFavouriteOrderKey)
      .filter(Boolean)
      .map((key, index) => [key, index])
  );

  return [...(Array.isArray(rows) ? rows : [])].sort((left, right) => {
    const leftState = versePriorityState(left, options);
    const rightState = versePriorityState(right, options);
    const leftRank = leftState.isDefault ? 0 : leftState.favourited ? 1 : 2;
    const rightRank = rightState.isDefault ? 0 : rightState.favourited ? 1 : 2;
    if (leftRank !== rightRank) return leftRank - rightRank;
    if (leftState.favourited && rightState.favourited) {
      const leftOrder = favouriteOrderMap.get(leftState.preferenceKey) ?? Number.MAX_SAFE_INTEGER;
      const rightOrder = favouriteOrderMap.get(rightState.preferenceKey) ?? Number.MAX_SAFE_INTEGER;
      if (leftOrder !== rightOrder) return leftOrder - rightOrder;
    }
    return String(options.titleOf?.(left) || "").localeCompare(
      String(options.titleOf?.(right) || ""),
      undefined,
      { sensitivity: "base" }
    );
  });
}

function normalizeFavouriteOrderKey(value) {
  const raw = String(value || "").trim().toLowerCase();
  const verseId = raw.match(/^(?:verse|self):(\d+)$/)?.[1];
  if (verseId) return `verse:${Number(verseId)}`;
  return normalizeVerseKey(raw.replace(/^predefined:/, ""));
}

function mergeFavouriteOrder(...groups) {
  const seen = new Set();
  const order = [];
  for (const group of groups) {
    for (const value of Array.isArray(group) ? group : []) {
      const key = normalizeFavouriteOrderKey(value);
      if (!key || seen.has(key)) continue;
      seen.add(key);
      order.push(key);
    }
  }
  return order;
}

function legacyFavouriteOrder(favouriteVerses = [], favouriteVerseIds = []) {
  return [
    ...(Array.isArray(favouriteVerses) ? favouriteVerses : []).map(normalizeVerseKey).filter(Boolean),
    ...(Array.isArray(favouriteVerseIds) ? favouriteVerseIds : [])
      .map(Number)
      .filter((value) => Number.isFinite(value) && value > 0)
      .map((value) => `verse:${value}`),
  ].reverse();
}

function verseInstanceIdentity(row = {}) {
  return recommendationCandidateId(row)
    || normalizeVerseKey(row?.verseType || row?.verseKey || row?.name);
}

function matchesVerseHubIntent(row = {}, intent = {}) {
  const intendedId = Number(intent?.verseId);
  const rowId = Number(row?.verseId || row?.verse_id);
  if (Number.isFinite(intendedId) && intendedId > 0) {
    return Number.isFinite(rowId) && rowId === intendedId;
  }

  const intendedSlug = normalizeVerseKey(intent?.slug);
  if (intendedSlug && normalizeVerseKey(row?.slug) === intendedSlug) return true;

  const intendedKey = normalizeVerseKey(intent?.verseKey);
  return !!intendedKey && normalizeVerseKey(row?.verseType || row?.verseKey) === intendedKey;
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

function recommendationLikedState(verse = {}) {
  const value = verse?.liked
    ?? verse?.isLiked
    ?? verse?.is_liked
    ?? verse?.viewerLiked
    ?? verse?.viewer_liked
    ?? verse?.viewerHasLiked
    ?? verse?.viewer_has_liked;
  if (value === true || value === "true") return true;
  if (value === false || value === "false") return false;
  return null;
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

function resolveLibraryMetadataLabel(row = {}) {
  const recipeKey = String(row?.recipe_key || row?.recipeKey || "").trim().toLowerCase();
  if (recipeKey) return recipeUserFacingLabel(recipeKey);
  if (row?.is_predefined) return resolveTemplateLabel(row?.template_key);
  return "Custom Verse";
}

function describeOwnedActivity(value) {
  if (!value) return "No recent activity yet.";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Recent activity unavailable.";
  return `Active ${date.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })}`;
}

function resolveBrowseLibraryVerseKey(row) {
  const candidates = [
    row?.slug,
    row?.template_key,
    row?.verseType,
    row?.verseKey,
    row?.name,
  ];
  for (const candidate of candidates) {
    const normalized = normalizeVerseKey(candidate);
    if (normalized) return normalized;
  }
  return "";
}

function navigateToOwnedVerse(navigate, verse) {
  const path = resolveVerseEntryPath(verse) || (verse?.slug ? `/verse/${encodeURIComponent(verse.slug)}/feed` : "");
  if (!path) return;
  const verseId = Number(verse?.verseId || verse?.verse_id);
  navigate(path, Number.isFinite(verseId) && verseId > 0 ? { state: { verseId } } : undefined);
}

function isBrowseLibraryComingSoon(row) {
  if (!row?.is_predefined) return false;
  return isComingSoonVerse(resolveBrowseLibraryVerseKey(row));
}

function buildDiscoverShelves(rows = []) {
  const items = Array.isArray(rows) ? rows : [];
  if (items.length === 0) return [];

  const availableNowRows = items
    .filter((row) => !isBrowseLibraryComingSoon(row) && row?.visibility !== "invite_only")
    .sort((left, right) => Number(right?.activity_score || 0) - Number(left?.activity_score || 0));
  const inviteOnlyRows = items.filter((row) => !isBrowseLibraryComingSoon(row) && row?.visibility === "invite_only");
  const comingSoonRows = items.filter((row) => isBrowseLibraryComingSoon(row));
  const recipeShelves = Object.entries(RECIPE_LABELS).map(([recipeKey, label]) => ({
    key: `recipe-${recipeKey.replaceAll("_", "-")}`,
    recipeKey,
    label: `${label} Verses`,
  })).map((section) => ({
    ...section,
    rows: items.filter((row) => !isBrowseLibraryComingSoon(row) && row?.recipe_key === section.recipeKey),
  }));
  const shelves = [
    { key: "active-verses", label: "Active Verses", rows: availableNowRows.slice(0, 18) },
    ...recipeShelves,
    { key: "public-verses", label: "Public Verses", rows: availableNowRows },
    { key: "invite-only", label: "Invite only", rows: inviteOnlyRows.slice(0, 18) },
    { key: "coming-soon", label: "Coming soon", rows: comingSoonRows.slice(0, 18) },
  ];

  return shelves.filter((section) => section.rows.length > 0);
}

function MobileVerseShelf({ shelf, renderCard }) {
  const stripRef = useRef(null);
  const scrollFrameRef = useRef(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const slideCount = shelf.rows.length;

  const syncActiveSlide = useCallback(() => {
    const strip = stripRef.current;
    if (!strip) return;
    const stripBox = strip.getBoundingClientRect();
    const scrollPadding = Number.parseFloat(getComputedStyle(strip).scrollPaddingLeft || "0") || 0;
    const targetLeft = stripBox.left + scrollPadding;
    let nearestIndex = 0;
    let nearestDistance = Number.POSITIVE_INFINITY;
    [...strip.children].forEach((card, index) => {
      const distance = Math.abs(card.getBoundingClientRect().left - targetLeft);
      if (distance < nearestDistance) {
        nearestIndex = index;
        nearestDistance = distance;
      }
    });
    setActiveIndex((current) => current === nearestIndex ? current : nearestIndex);
  }, []);

  const handleScroll = useCallback(() => {
    if (scrollFrameRef.current != null) cancelAnimationFrame(scrollFrameRef.current);
    scrollFrameRef.current = requestAnimationFrame(() => {
      scrollFrameRef.current = null;
      syncActiveSlide();
    });
  }, [syncActiveSlide]);

  const moveToSlide = useCallback((nextIndex) => {
    const strip = stripRef.current;
    if (!strip || slideCount === 0) return;
    const index = Math.max(0, Math.min(slideCount - 1, nextIndex));
    const card = strip.children[index];
    if (!card) return;
    const stripBox = strip.getBoundingClientRect();
    const cardBox = card.getBoundingClientRect();
    const scrollPadding = Number.parseFloat(getComputedStyle(strip).scrollPaddingLeft || "0") || 0;
    strip.scrollTo({
      // The rect difference is viewport pixels; scrollLeft is a layout length.
      left: strip.scrollLeft + toLayoutLength(cardBox.left - stripBox.left) - scrollPadding,
      behavior: "smooth",
    });
    setActiveIndex(index);
  }, [slideCount]);

  useEffect(() => {
    setActiveIndex(0);
    const strip = stripRef.current;
    strip?.scrollTo({ left: 0, behavior: "auto" });
    return () => {
      if (scrollFrameRef.current != null) cancelAnimationFrame(scrollFrameRef.current);
    };
  }, [shelf.key, slideCount]);

  return (
    <div className="main-verses-mobile-shelf">
      <div className="main-verses-mobile-shelf-head">
        <div className="main-verses-mobile-shelf-title-row">
          <h4>{shelf.label}</h4>
          <span>{slideCount}</span>
        </div>
        {slideCount > 1 ? (
          <div className="main-verses-mobile-shelf-controls" aria-label={`${shelf.label} slides`}>
            <button
              type="button"
              className="main-verses-mobile-shelf-arrow"
              onClick={() => moveToSlide(activeIndex - 1)}
              disabled={activeIndex === 0}
              aria-label={`Previous ${shelf.label} verse`}
            >
              <ChevronLeft size={13} aria-hidden="true" />
            </button>
            <div className="main-verses-mobile-shelf-dots" aria-hidden="true">
              {shelf.rows.map((row, index) => (
                <span
                  key={`${shelf.key}-dot-${recommendationCandidateId(row) || resolveBrowseLibraryVerseKey(row) || index}`}
                  className={index === activeIndex ? "is-active" : ""}
                  data-distance={Math.min(3, Math.abs(index - activeIndex))}
                />
              ))}
            </div>
            <button
              type="button"
              className="main-verses-mobile-shelf-arrow"
              onClick={() => moveToSlide(activeIndex + 1)}
              disabled={activeIndex === slideCount - 1}
              aria-label={`Next ${shelf.label} verse`}
            >
              <ChevronRight size={13} aria-hidden="true" />
            </button>
            <span className="main-verses-mobile-shelf-status" aria-live="polite">Slide {activeIndex + 1} of {slideCount}</span>
          </div>
        ) : null}
      </div>
      <div ref={stripRef} className="main-verses-mobile-list" onScroll={handleScroll}>
        {shelf.rows.map((row) => renderCard(row))}
      </div>
    </div>
  );
}

function normalizeOwnedShowcaseStats(rows = []) {
  return (Array.isArray(rows) ? rows : [])
    .map((row, index) => {
      if (!row || typeof row !== "object") return null;
      const label = String(row.label || row.name || row.key || "").trim();
      const value = row.value == null ? "" : String(row.value).trim();
      if (!label || !value) return null;
      return {
        id: `${label}-${index}`,
        label,
        value,
      };
    })
    .filter(Boolean)
    .slice(0, 4);
}

function resolveOwnedShowcase(verseRow) {
  const showcase = verseRow?.showcase && typeof verseRow.showcase === "object"
    ? verseRow.showcase
    : {};
  const configuredStats = normalizeOwnedShowcaseStats(showcase.stats);
  const fallbackStats = [
    { id: "members", label: "Members", value: formatCount(verseRow?.member_count) },
    { id: "rooms", label: "Rooms", value: formatCount(verseRow?.room_count) },
    { id: "likes", label: "Public likes", value: formatCount(verseRow?.total_likes) },
    { id: "activity", label: "Activity", value: describeOwnedActivity(verseRow?.last_activity_at) },
  ];
  const heroType = String(verseRow?.hero_type || "").trim().toLowerCase();
  const heroValue = String(verseRow?.hero_value || "").trim();
  const showcaseHeroImageUrl = String(showcase.heroImageUrl || "").trim() || (heroType === "image" ? heroValue : "");
  const showcaseBackgroundImageUrl = String(showcase.backgroundImageUrl || "").trim() || showcaseHeroImageUrl;

  return {
    ...verseRow,
    showcaseTitle: String(showcase.title || verseRow?.name || verseRow?.slug || "Your Verse").trim(),
    showcaseDescription: String(
      showcase.description
      || verseRow?.description
      || verseRow?.tagline
      || NO_VERSE_DESCRIPTION
    ).trim(),
    showcaseTagline: String(verseRow?.tagline || "").trim(),
    showcaseHeroImageUrl: showcaseHeroImageUrl || null,
    showcaseBackgroundImageUrl: showcaseBackgroundImageUrl || null,
    showcaseHeroImagePosition: String(showcase.heroImagePosition || "50% 50%").trim(),
    showcaseBackgroundImagePosition: String(showcase.backgroundImagePosition || "50% 50%").trim(),
    showcaseStats: configuredStats.length > 0 ? configuredStats : fallbackStats,
    accentColor: verseRow?.accent_color || null,
  };
}

// The last Verse hub this account loaded, in memory only (never stored). The
// hub remounts every time you come back to it (from a Verse preview, a Verse,
// another tab), and used to sit on "loading verse hub" for over a second each
// time; with this it shows at once and refreshes quietly (owner: navigating
// should feel smooth). Another account never reads it.
const hubMemory = { userId: null, hub: null, favourites: null, favouriteOrder: null };
function rememberedHubFor(userId) {
  return userId != null && hubMemory.userId === String(userId) && hubMemory.hub ? hubMemory : null;
}

export default function VersesSection({ versePriorityContext = null }) {
  const navigate = useNavigate();
  const location = useLocation();
  const openVersePreview = useCallback((rawSlug, returnView = "library") => {
    const slug = String(rawSlug || "").trim();
    if (!slug) return;
    const normalizedReturnView = ["joined", "library", "owned"].includes(returnView)
      ? returnView
      : "library";
    const returnState = normalizedReturnView === "library"
      ? { openVerseLibrary: true }
      : normalizedReturnView === "owned"
        ? { openVerseHub: true, openOwnedVerses: true }
        : { openVerseHub: true };
    navigate(buildVersePreviewPath(slug), {
      state: {
        versePreviewOrigin: {
          kind: "verses",
          path: `${location.pathname || "/main/verses"}${location.search || ""}${location.hash || ""}`,
          state: returnState,
        },
      },
    });
  }, [location.hash, location.pathname, location.search, navigate]);
  const {
    user,
    verseHubIntent,
    verseBrowseSearch,
    clearVerseHubIntent,
    verseBrowseMode,
    setVerseBrowseMode,
    setVerseSearchScope,
    setVerseShellBackground,
    setVerseSettingsOpen,
    setVerseTopbarLabel,
    toggleVerseBrowseMode,
  } = useMain();

  const [metaMap, setMetaMap] = useState(mergeVerseMetadata());
  const [rememberedHub] = useState(() => rememberedHubFor(user?.id));
  const [hub, setHub] = useState(() => rememberedHub?.hub || {
    joined: [],
    recommended: [],
    directory: [],
    buckets: { likelyNext: [], friendRelevant: [], trending: [] },
    hiddenRecommendations: [],
    settingsContext: {},
  });
  const [likesSet, setLikesSet] = useState(new Set());
  const [pendingLikesSet, setPendingLikesSet] = useState(new Set());
  const pendingLikeKeysRef = useRef(new Set());
  const [favouritesSet, setFavouritesSet] = useState(() => new Set(rememberedHub?.favourites || []));
  const [favouriteOrder, setFavouriteOrder] = useState(() => rememberedHub?.favouriteOrder || []);
  const [loadingHub, setLoadingHub] = useState(() => !rememberedHub);
  const [hubError, setHubError] = useState("");
  const [focusVerseKey, setFocusVerseKey] = useState("");
  const [updatingVerse, setUpdatingVerse] = useState("");

  const [browseVerses, setBrowseVerses] = useState([]);
  const [browseStatsMap, setBrowseStatsMap] = useState({});
  const [browseIndex, setBrowseIndex] = useState(0);
  const [loadingBrowse, setLoadingBrowse] = useState(false);
  const [browseTemplateFilter, setBrowseTemplateFilter] = useState("");
  const [browseModeTransitioning, setBrowseModeTransitioning] = useState(false);
  const [tabTransitioning, setTabTransitioning] = useState(false);
  const [heroVisualState, setHeroVisualState] = useState({
    current: "",
    previous: "",
    transitioning: false,
    currentVisible: false,
  });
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
  const outreachEnabled = useOutreachCapability();
  const [outreachPanelOpen, setOutreachPanelOpen] = useState(false);

  // ── My Verses tab ──
  const [hubTab, setHubTab] = useState("discover"); // "myVerses" | "discover"
  const [myVerses, setMyVerses] = useState({ owned: [] });
  const [loadingMyVerses, setLoadingMyVerses] = useState(false);
  const [ownedIndex, setOwnedIndex] = useState(0);

  // ── Phase 4 phone Verse Hub ──
  const { isPhone } = useMobileViewport();
  const [phoneDetail, setPhoneDetail] = useState(null);
  const [phoneActions, setPhoneActions] = useState(null);
  useBodyScrollLock(isPhone && (!!phoneDetail || !!phoneActions));

  const userIdRef = useRef(user?.id);
  userIdRef.current = user?.id;
  const ownedRequestRef = useRef(0);
  const hubRequestRef = useRef(0);
  const hubHydratedRef = useRef(Boolean(rememberedHub));
  const favouritePendingRef = useRef(null);
  const [myVersesError, setMyVersesError] = useState("");
  const fetchMyVerses = useCallback(async () => {
    const request = ++ownedRequestRef.current;
    const userId = user?.id;
    const current = () => request === ownedRequestRef.current && userId === userIdRef.current;
    if (!userId) return;
    setLoadingMyVerses(true);
    setMyVersesError("");
    try {
      const res = await axios.get("/verses/mine", { params: { scope: "owned" } });
      if (current()) setMyVerses({ owned: Array.isArray(res.data?.owned) ? res.data.owned : [] });
    } catch (error) {
      if (current()) setMyVersesError(error?.response?.data?.message || "Could not load your Verses. Try again.");
    } finally {
      if (current()) setLoadingMyVerses(false);
    }
  }, [user?.id]);

  useEffect(() => {
    if (hubTab === "myVerses") void fetchMyVerses();
  }, [hubTab, fetchMyVerses]);

  useEffect(() => {
    if (location.state?.openOwnedVerses === true) {
      setHubTab("myVerses");
    }
  }, [location.state?.openOwnedVerses]);

  // "Create a Verse" from outside the hub (the tutorial's first-steps list)
  // arrives as route state. Consume it once and strip it from the history
  // entry, so a reload or a Back into this entry does not reopen the studio.
  const openVerseCreatorToken = location.state?.openVerseCreator;
  useEffect(() => {
    if (!openVerseCreatorToken) return;
    setCreatorFlowOpen(true);
    const { openVerseCreator: _consumed, ...rest } = location.state || {};
    navigate(`${location.pathname}${location.search}`, {
      replace: true,
      state: Object.keys(rest).length ? rest : null,
    });
    // Only a new token should reopen the studio; the rest is read at the time.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openVerseCreatorToken]);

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
      const likes = (res.data?.likes || []).map((row) => {
        const verseId = positiveVerseId(row);
        return verseId != null ? `verse:${verseId}` : normalizeVerseKey(row.verse_key);
      }).filter(Boolean);
      setLikesSet(new Set(likes));
    } catch { /* recommendation rows can still hydrate viewerLiked */ }
  }, []);

  const pickFocus = useCallback((nextHub) => {
    const all = dedupeByVerse([...(nextHub.joined || []), ...(nextHub.directory || [])]);
    if (all.length === 0) return "";
    if (verseHubIntent?.verseId || verseHubIntent?.slug || verseHubIntent?.verseKey) {
      const hit = all.find((row) => matchesVerseHubIntent(row, verseHubIntent));
      if (hit) {
        clearVerseHubIntent();
        return verseInstanceIdentity(hit);
      }
    }
    return verseInstanceIdentity(all[0]);
  }, [verseHubIntent, clearVerseHubIntent]);

  const loadHub = useCallback(async () => {
    if (favouritePendingRef.current?.userId === user?.id) return;
    const request = ++hubRequestRef.current;
    const userId = user?.id;
    const current = () => request === hubRequestRef.current && userId === userIdRef.current;
    if (!userId) return;
    if (!hubHydratedRef.current) setLoadingHub(true);
    setHubError("");
    try {
      const res = await axios.get("/rora/main/verses/hub");
      if (!current()) return;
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
      hubHydratedRef.current = true;
      setHub(nextHub);
      const recommendationRows = dedupeByVerse([
        ...(nextHub.recommended || []),
        ...(nextHub.directory || []),
        ...Object.values(nextHub.buckets || {}).flatMap((rows) => (Array.isArray(rows) ? rows : [])),
      ]);
      setLikesSet((current) => {
        const next = new Set(current);
        for (const row of recommendationRows) {
          const state = recommendationLikedState(row);
          const stateKey = recommendationLikeStateKey(row);
          if (state == null || !stateKey.startsWith("verse:")) continue;
          if (state) next.add(stateKey);
          else next.delete(stateKey);
        }
        return next;
      });
      const settingsFavs = [
        ...(Array.isArray(res.data?.settingsContext?.favouriteVerses) ? res.data.settingsContext.favouriteVerses : []),
        ...(Array.isArray(res.data?.settingsContext?.favoriteVerses) ? res.data.settingsContext.favoriteVerses : []),
      ];
      const settingsFavIds = [
        ...(Array.isArray(res.data?.settingsContext?.favouriteVerseIds) ? res.data.settingsContext.favouriteVerseIds : []),
        ...(Array.isArray(res.data?.settingsContext?.favoriteVerseIds) ? res.data.settingsContext.favoriteVerseIds : []),
      ]
        .map(Number)
        .filter((value) => Number.isFinite(value) && value > 0)
        .map((value) => `verse:${value}`);
      const rowFavs = [
        ...(nextHub.joined || []),
        ...(nextHub.directory || []),
      ]
        .filter((row) => row?.isFavourite === true || row?.isFavorite === true)
        .map((row) => {
          const key = normalizeVerseKey(row?.verseType || row?.verseKey);
          return versePriorityState(row, { keyOf: () => key }).preferenceKey;
        });
      const favs = new Set(
        [...settingsFavs.map((v) => normalizeVerseKey(v)), ...settingsFavIds, ...rowFavs]
          .filter(Boolean)
      );
      setFavouritesSet(favs);
      const nextFavouriteOrder = mergeFavouriteOrder(
        res.data?.settingsContext?.favouriteVerseOrder,
        legacyFavouriteOrder(settingsFavs, settingsFavIds.map((value) => Number(String(value).slice(6)))),
        rowFavs,
      );
      setFavouriteOrder(nextFavouriteOrder);
      hubMemory.userId = String(userId);
      hubMemory.hub = nextHub;
      hubMemory.favourites = [...favs];
      hubMemory.favouriteOrder = nextFavouriteOrder;
      const hasRequestedFocus = !!(
        verseHubIntent?.verseId || verseHubIntent?.slug || verseHubIntent?.verseKey
      );
      const nextFocus = pickFocus(nextHub);
      setFocusVerseKey((prev) => (hasRequestedFocus ? nextFocus : (prev || nextFocus)));
    } catch (error) {
      if (current()) setHubError(error?.response?.data?.message || "Failed to load Verse Hub.");
    } finally {
      if (current()) setLoadingHub(false);
    }
  }, [user?.id, pickFocus, verseHubIntent?.slug, verseHubIntent?.verseId, verseHubIntent?.verseKey]);

  const loadBrowse = useCallback(async () => {
    setLoadingBrowse(true);
    try {
      const res = await axios.get("/verses/discover", {
        params: {
          limit: 500,
        },
      });
      const rows = Array.isArray(res.data?.verses) ? res.data.verses : [];
      const nextRows = [...rows].sort((left, right) => {
        const leftMeta = getVerseMeta(resolveBrowseLibraryVerseKey(left), metaMap);
        const rightMeta = getVerseMeta(resolveBrowseLibraryVerseKey(right), metaMap);
        const leftHasHero = !!resolveBrowseHeroAsset(leftMeta, left);
        const rightHasHero = !!resolveBrowseHeroAsset(rightMeta, right);
        if (leftHasHero !== rightHasHero) {
          return Number(rightHasHero) - Number(leftHasHero);
        }
        const leftOrder = Number(left?.verse_id || 0);
        const rightOrder = Number(right?.verse_id || 0);
        return rightOrder - leftOrder;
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
  }, [metaMap]);

  // A change of account starts the hub from empty. Mounting with this
  // account's remembered hub keeps it on screen while it refreshes.
  const hubOwnerRef = useRef(rememberedHub ? String(user?.id) : null);
  useEffect(() => {
    const requests = [ownedRequestRef, hubRequestRef];
    if (hubOwnerRef.current !== String(user?.id)) {
      hubOwnerRef.current = String(user?.id);
      hubHydratedRef.current = false;
      setMyVerses({ owned: [] });
      setHub({ joined: [], recommended: [], directory: [], trending: [], hiddenRecommendations: [], buckets: {}, settingsContext: {} });
      setFavouritesSet(new Set());
      setFavouriteOrder([]);
      setUpdatingVerse("");
      setOwnedIndex(0);
      setFocusVerseKey("");
    }
    return () => { requests.forEach(counter => { counter.current++; }); };
  }, [user?.id]);

  useEffect(() => {
    const refresh = () => { void fetchMyVerses(); void loadHub(); };
    const visible = () => { if (document.visibilityState === "visible") refresh(); };
    window.addEventListener(VERSE_HUB_CHANGED, refresh);
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", visible);
    return () => {
      window.removeEventListener(VERSE_HUB_CHANGED, refresh);
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", visible);
    };
  }, [fetchMyVerses, loadHub]);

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
    const timer = setTimeout(() => setBrowseModeTransitioning(false), 320);
    return () => clearTimeout(timer);
  }, [verseBrowseMode]);

  useEffect(() => {
    setTabTransitioning(true);
    const timer = setTimeout(() => setTabTransitioning(false), 240);
    return () => clearTimeout(timer);
  }, [hubTab]);

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return undefined;
    const mediaQueryList = window.matchMedia(MAIN_TABLET_MEDIA_QUERY);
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
    // The backend score order is the recommendation contract. Artwork should
    // never silently promote a lower-scored Verse or corrupt its analytics rank.
    return buildRecommendationEntries({
      likelyNext: hub.buckets?.likelyNext,
      friendRelevant: hub.buckets?.friendRelevant,
      trending: hub.buckets?.trending,
      recommended: hub.recommended,
    });
  }, [hub]);

  const recommendationContextByKey = useMemo(() => {
    const map = new Map();
    for (const entry of recommendationEntries) {
      const context = { bucket: entry.bucket, rank: entry.rank };
      map.set(entry.identityKey, context);
      map.set(entry.verseKey, context);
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
    const localFavouriteKeys = [...favouritesSet]
      .filter((value) => !String(value).startsWith("verse:"))
      .map((value) => normalizeVerseKey(value))
      .filter(Boolean);
    const localFavouriteIds = [...favouritesSet]
      .filter((value) => String(value).startsWith("verse:"))
      .map((value) => Number(String(value).slice(6)))
      .filter((value) => Number.isFinite(value) && value > 0);
    return {
      defaultVerse: normalizeVerseKey(versePriorityContext?.defaultVerse || hub.settingsContext?.defaultVerse),
      defaultVerseId: Number(versePriorityContext?.defaultVerseId || hub.settingsContext?.defaultVerseId) || null,
      pinnedVerses: mergeOrderedVerseKeys(contextPinned, hubPinned),
      pinnedVerseIds: hub.settingsContext?.quickSwitchPinnedVerseIds || [],
      // This local set is hydrated from every read surface, then updated
      // optimistically. Treating it as authoritative prevents stale context
      // arrays from keeping an unfavourited card in the favourite group.
      favouriteVerses: localFavouriteKeys,
      favouriteVerseIds: localFavouriteIds,
      favouriteOrder: mergeFavouriteOrder(
        favouriteOrder,
        versePriorityContext?.favouriteOrder,
        hub.settingsContext?.favouriteVerseOrder,
        legacyFavouriteOrder(
          mergeOrderedVerseKeys(contextFavourites, hubFavourites),
          [
            ...(Array.isArray(versePriorityContext?.favouriteVerseIds) ? versePriorityContext.favouriteVerseIds : []),
            ...(Array.isArray(hub.settingsContext?.favouriteVerseIds) ? hub.settingsContext.favouriteVerseIds : []),
          ],
        ),
      ),
    };
  }, [
    favouriteOrder,
    favouritesSet,
    hub.settingsContext,
    versePriorityContext?.defaultVerse,
    versePriorityContext?.defaultVerseId,
    versePriorityContext?.favouriteVerseIds,
    versePriorityContext?.favouriteOrder,
    versePriorityContext?.favouriteVerses,
    versePriorityContext?.pinnedVerses,
  ]);

  const previewCarousel = useMemo(() => {
    return sortVerseHubRows(dedupeByVerse(hub.joined || []), {
      ...priorityConfig,
      query: verseBrowseSearch,
      recency: "joined",
    });
  }, [hub.joined, priorityConfig, verseBrowseSearch]);

  const focusVerse = useMemo(() => {
    return previewCarousel.find((row) => verseInstanceIdentity(row) === focusVerseKey) || previewCarousel[0] || null;
  }, [previewCarousel, focusVerseKey]);

  const browseVerse = useMemo(() => browseVerses[browseIndex] || null, [browseVerses, browseIndex]);
  const activeVerse = verseBrowseMode ? (browseVerse || focusVerse) : focusVerse;
  const activeVerseKey = normalizeVerseKey(activeVerse?.verseType);
  const activeVerseMetaKey = normalizeVerseKey(activeVerse?.templateKey || activeVerse?.template_key || activeVerseKey);
  const activeIsComingSoon = isComingSoonVerse(activeVerseKey);
  const activeMeta = getVerseMeta(activeVerseMetaKey, metaMap);
  const activeBrowseStats = activeVerseKey ? (browseStatsMap[activeVerseKey] || null) : null;
  const activeLikeStateKey = activeVerse ? recommendationLikeStateKey(activeVerse) : "";
  const activeLiked = activeLikeStateKey ? likesSet.has(activeLikeStateKey) : false;
  const joinedVerseSet = useMemo(
    () => new Set((hub.joined || []).map((row) => normalizeVerseKey(row.verseType))),
    [hub.joined]
  );
  const joinedVerseIdentitySet = useMemo(
    () => new Set((hub.joined || []).map((row) => recommendationCandidateId(row)).filter(Boolean)),
    [hub.joined]
  );
  const activeJoined = activeVerseKey ? joinedVerseSet.has(activeVerseKey) : false;
  const activeFavouritePriorityState = activeVerse
    ? versePriorityState(activeVerse, { keyOf: () => activeVerseKey })
    : null;
  const activeFavouriteStateKey = activeFavouritePriorityState?.preferenceKey || "";
  const activeFavouriteVerseId = activeFavouriteStateKey.startsWith("verse:")
    ? activeFavouritePriorityState?.verseId
    : null;
  const activeFavourited = !!(activeFavouriteStateKey && favouritesSet.has(activeFavouriteStateKey));
  const activeIsDefault = !!(activeVerseKey && priorityConfig.defaultVerse === activeVerseKey);
  const activeIsAesthetic = isAestheticVerseKey(activeVerseKey);
  const aestheticNativeTitle = "✨ Aesthetics Verse ✨";
  const placeholderDescription = PLACEHOLDER_VERSE_DESCRIPTIONS[activeVerseKey] || "";
  const ownedCarousel = useMemo(() => {
    const ownedRows = Array.isArray(myVerses?.owned) ? [...myVerses.owned] : [];
    const showcases = ownedRows.map((row) => resolveOwnedShowcase(row));
    return sortVerseHubRows(showcases, {
      query: verseBrowseSearch,
      pinnedVerses: priorityConfig.pinnedVerses,
      pinnedVerseIds: priorityConfig.pinnedVerseIds,
      defaultVerse: priorityConfig.defaultVerse,
      defaultVerseId: priorityConfig.defaultVerseId,
      favouriteVerses: [
        ...priorityConfig.favouriteVerses,
        ...[...favouritesSet].filter((value) => !String(value).startsWith("verse:")),
      ],
      favouriteVerseIds: [
        ...priorityConfig.favouriteVerseIds,
        ...[...favouritesSet]
          .filter((value) => String(value).startsWith("verse:"))
          .map((value) => Number(String(value).slice(6))),
      ],
      favouriteOrder: priorityConfig.favouriteOrder,
      keyOf: (row) => row?.template_key || row?.slug,
      titleOf: (row) => row?.showcaseTitle || row?.name || row?.slug,
    });
  }, [
    favouritesSet,
    myVerses?.owned,
    verseBrowseSearch,
    priorityConfig.pinnedVerses,
    priorityConfig.pinnedVerseIds,
    priorityConfig.defaultVerse,
    priorityConfig.defaultVerseId,
    priorityConfig.favouriteVerseIds,
    priorityConfig.favouriteOrder,
    priorityConfig.favouriteVerses,
  ]);
  const activeOwnedVerse = useMemo(
    () => ownedCarousel[ownedIndex] || ownedCarousel[0] || null,
    [ownedCarousel, ownedIndex]
  );
  const ownedVerseKey = normalizeVerseKey(activeOwnedVerse?.template_key || activeOwnedVerse?.slug);
  const ownedVerseMeta = getVerseMeta(ownedVerseKey, metaMap);
  const ownedIsAesthetic = ownedVerseKey === "aesthetic" || ownedVerseKey === "aesthetics";
  const ownedNativeTitle = ownedIsAesthetic ? `✨ ${activeOwnedVerse?.showcaseTitle || "Aesthetics Verse"} ✨` : (activeOwnedVerse?.showcaseTitle || "");
  const ownedNativeTitleClass = `${ownedVerseMeta?.fontClass || ""}${ownedIsAesthetic ? " main-aesthetic-verse-label main-aesthetic-verse-native-title" : ""}`.trim();

  useEffect(() => {
    setOwnedIndex((prev) => {
      if (ownedCarousel.length === 0) return 0;
      return prev >= ownedCarousel.length ? 0 : prev;
    });
  }, [ownedCarousel.length]);

  // Phone Verse Hub cards already carry their own artwork. Publishing one
  // card's hero into the small shell backdrop competes with every view, so
  // all phone Hub views stay on the neutral section surface. The preview
  // route remains the only phone surface allowed to show a Verse backdrop.
  const sectionBackground = isPhone
    ? null
    : verseBrowseMode
    ? null
    : hubTab === "myVerses"
      ? (activeOwnedVerse?.showcaseBackgroundImageUrl || activeOwnedVerse?.showcaseHeroImageUrl || null)
      : resolveHeroAsset(activeMeta);
  const heroImage = verseBrowseMode
    ? null
    : hubTab === "myVerses"
      ? (activeOwnedVerse?.showcaseHeroImageUrl || null)
      : (activeMeta?.heroImageUrl || activeVerse?.image || null);

  useEffect(() => {
    setVerseShellBackground(sectionBackground || null);
    return () => setVerseShellBackground(null);
  }, [sectionBackground, setVerseShellBackground]);

  useEffect(() => {
    const nextImage = String(heroImage || "").trim();
    setHeroVisualState((prev) => {
      if (!nextImage) {
        return { current: "", previous: "", transitioning: false, currentVisible: false };
      }
      if (!prev.current) {
        return { current: nextImage, previous: "", transitioning: false, currentVisible: true };
      }
      if (prev.current === nextImage) return prev;
      return {
        current: nextImage,
        previous: prev.current,
        transitioning: true,
        currentVisible: false,
      };
    });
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
  }, [heroVisualState.transitioning]);

  const defaultOverlayDescription = useMemo(() => {
    if (verseBrowseMode) return "";
    return (
      placeholderDescription ||
      activeVerse?.description ||
      (activeVerse?.is_predefined ? activeMeta?.description : "") ||
      NO_VERSE_DESCRIPTION
    );
  }, [verseBrowseMode, placeholderDescription, activeVerse?.description, activeVerse?.is_predefined, activeMeta?.description]);

  const browseDescription = useMemo(() => {
    const base = activeBrowseStats?.description
      || activeVerse?.description
      || (activeVerse?.is_predefined ? activeMeta?.description : "")
      || "";
    if (!placeholderDescription) {
      return base || NO_VERSE_DESCRIPTION;
    }
    if (!base) {
      return placeholderDescription;
    }
    return `${placeholderDescription} ${base}`;
  }, [activeBrowseStats?.description, activeMeta?.description, activeVerse?.description, activeVerse?.is_predefined, placeholderDescription]);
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

  const ownedHeadingDisplayName = String(
    user?.displayName
    || user?.display_name
    || user?.name
    || user?.username
    || ""
  ).trim();
  const nonBrowseHeaderTitle = ownedHeadingDisplayName
    ? `${ownedHeadingDisplayName}${ownedHeadingDisplayName.endsWith("s") ? "'" : "'s"} Verses`
    : "Your Verses";
  const browseBaseTitle = activeBrowseStats?.displayName || activeMeta?.displayName || activeVerse?.title || "Verse";
  const browseNativeTitle = activeIsAesthetic ? aestheticNativeTitle : browseBaseTitle;
  const heroTitle = activeIsAesthetic
    ? aestheticNativeTitle
    : (activeVerse?.title || activeMeta?.displayName || "Verse");
  const heroTitleClassName = `${activeMeta?.fontClass || ""}${activeIsAesthetic ? " main-aesthetic-verse-label main-aesthetic-verse-native-title" : ""}`.trim();
  const isOwnedVersesTab = !verseBrowseMode && hubTab === "myVerses";
  const headerTitle = verseBrowseMode ? browseNativeTitle : (isOwnedVersesTab ? nonBrowseHeaderTitle : "Verse Hub");
  const recommendationsEnabled = hub.settingsContext?.recommendEnabled !== false;
  const hasRecommendations = recommendationEntries.length > 0;

  const resolveHubEventContext = useCallback((verseOrKey, extras = {}) => {
    const verse = verseOrKey && typeof verseOrKey === "object" ? verseOrKey : null;
    const key = verse ? recommendationVerseKey(verse) : normalizeVerseKey(verseOrKey);
    const identityKey = verse ? recommendationCandidateId(verse) : "";
    const matched = recommendationContextByKey.get(identityKey) || recommendationContextByKey.get(key);
    return recommendationEventContext(verse || { verseType: key }, {
      source: "hub",
      ...(matched ? { bucket: matched.bucket, rank: matched.rank } : {}),
      ...extras,
    });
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

  const attachRecommendationNode = useCallback((entry, postId, node) => {
    const identityKey = recommendationCandidateId(entry?.verse);
    const verseKey = recommendationVerseKey(entry?.verse);
    if (!identityKey || !verseKey) return;

    const knownNodes = recommendationNodeMapRef.current;
    const prevNode = knownNodes.get(identityKey);
    if (prevNode && recommendationObserverRef.current) {
      recommendationObserverRef.current.unobserve(prevNode);
    }
    if (prevNode) {
      clearRecommendationDwellTimer(identityKey);
    }

    if (!node) {
      knownNodes.delete(identityKey);
      return;
    }

    node.dataset.recommendationIdentity = identityKey;
    node.dataset.verseKey = verseKey;
    node.dataset.bucket = String(entry?.bucket || "explore");
    node.dataset.rank = String(entry?.rank || 0);
    node.dataset.postId = postId != null ? String(postId) : "";
    node.dataset.eventContext = JSON.stringify(recommendationEventContext(entry?.verse, {
      source: "hub",
      ui: "card",
      bucket: entry?.bucket || "explore",
      rank: entry?.rank || undefined,
    }));
    knownNodes.set(identityKey, node);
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
        const identityKey = String(target?.dataset?.recommendationIdentity || "").trim().toLowerCase();
        const verseKey = normalizeVerseKey(target?.dataset?.verseKey);
        if (!identityKey || !verseKey) continue;
        const bucket = String(target?.dataset?.bucket || "explore");
        const rank = Number(target?.dataset?.rank || 0);
        const postId = Number(target?.dataset?.postId || 0);
        let eventContext = {};
        try {
          eventContext = JSON.parse(target?.dataset?.eventContext || "{}");
        } catch {
          eventContext = {};
        }

        if (!entry.isIntersecting || entry.intersectionRatio < 0.5) {
          clearRecommendationDwellTimer(identityKey);
          continue;
        }

        void emitVerseImpressionOnce({
          verseKey,
          surface: "versesHub",
          context: {
            ...eventContext,
            bucket,
            rank: Number.isFinite(rank) && rank > 0 ? rank : undefined,
          },
          sessionKey: `versesHub:${bucket}:${identityKey}`,
        });

        if (
          recommendationDwellEmittedRef.current.has(identityKey) ||
          recommendationDwellTimersRef.current.has(identityKey)
        ) {
          continue;
        }

        const timerId = window.setTimeout(() => {
          recommendationDwellTimersRef.current.delete(identityKey);
          if (recommendationDwellEmittedRef.current.has(identityKey)) return;
          recommendationDwellEmittedRef.current.add(identityKey);
          void emitVerseDwell({
            verseKey,
            surface: "versesHub",
            seconds: 2,
            postId: Number.isFinite(postId) && postId > 0 ? postId : undefined,
            context: {
              ...eventContext,
              bucket,
              rank: Number.isFinite(rank) && rank > 0 ? rank : undefined,
            },
          });
        }, 2000);
        recommendationDwellTimersRef.current.set(identityKey, timerId);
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
        context: recommendationEventContext(entry.verse, {
          source: "hub",
          ui: "card",
          bucket: entry.bucket,
          rank: entry.rank,
        }),
        sessionKey: `versesHub:${entry.bucket}:${entry.identityKey}`,
      });
    }
  }, [recommendationEntries, verseBrowseMode]);

  const enterVerse = useCallback((verse, context = {}) => {
    const key = recommendationVerseKey(verse);
    if (!key) return;
    if (isComingSoonVerse(key)) {
      toast.error("Cant enter, in development", { id: "verse-unauthorized" });
      return;
    }

    void emitVerseEnter({
      verseKey: key,
      surface: "versesHub",
      context: resolveHubEventContext(verse, {
        ui: "hero",
        ...context,
      }),
    });
    if (verse?.isPredefined !== true && verse?.slug) {
      navigateToOwnedVerse(navigate, verse);
      return;
    }
    navigate(`/verse/${encodeURIComponent(key)}`);
  }, [navigate, resolveHubEventContext]);

  const joinVerse = useCallback(async (verse) => {
    const key = recommendationVerseKey(verse);
    const payload = recommendationJoinPayload(verse);
    if (!key || !payload.verseType) return;
    setUpdatingVerse(`join:${key}`);
    try {
      await axios.post("/rora/main/verses/join", payload);
      toast.success(`Joined ${verse?.title || titleCaseVerse(key)}`);
      await loadHub();
    } catch (error) {
      toast.error(error?.response?.data?.message || "Failed to join verse.");
    } finally {
      setUpdatingVerse("");
    }
  }, [loadHub]);

  const toggleLike = useCallback(async (verse) => {
    const key = recommendationVerseKey(verse);
    const stateKey = recommendationLikeStateKey(verse);
    const request = recommendationLikeRequest(verse);
    if (!key || !stateKey || !request.url || pendingLikeKeysRef.current.has(stateKey)) return;

    const previousLiked = likesSet.has(stateKey);
    pendingLikeKeysRef.current.add(stateKey);
    setPendingLikesSet((current) => new Set(current).add(stateKey));
    setLikesSet((current) => updateRecommendationLikeSet(current, verse, !previousLiked));

    try {
      const res = request.payload == null
        ? await axios.post(request.url)
        : await axios.post(request.url, request.payload);
      const liked = !!res.data?.liked;
      setLikesSet((prev) => updateRecommendationLikeSet(prev, verse, liked));
    } catch {
      setLikesSet((current) => updateRecommendationLikeSet(current, verse, previousLiked));
      toast.error("Could not update verse like.");
    } finally {
      pendingLikeKeysRef.current.delete(stateKey);
      setPendingLikesSet((current) => {
        const next = new Set(current);
        next.delete(stateKey);
        return next;
      });
    }
  }, [likesSet]);

  const toggleDismiss = useCallback(async (verse) => {
    const key = recommendationVerseKey(verse);
    if (!key) return;
    const isHidden = !!verse?.isHiddenByUser;
    const action = isHidden ? "undismiss" : "dismiss";
    setUpdatingVerse(`${action}:${key}`);
    try {
      await axios.post("/rora/main/verses/feedback", recommendationFeedbackPayload(verse, action));
      await loadHub();
    } catch {
      toast.error("Failed to update recommendation state.");
    } finally {
      setUpdatingVerse("");
    }
  }, [loadHub]);

  const activateRecommendationPreview = useCallback((entry, { ui = "card" } = {}) => {
    const verse = entry?.verse || entry;
    const verseKey = recommendationVerseKey(verse);
    const previewPath = recommendationPreviewPath(verse);
    if (!verseKey || !previewPath) {
      toast.error("Verse preview is unavailable.");
      return;
    }

    void emitVerseClick({
      verseKey,
      surface: "versesHub",
      context: recommendationEventContext(verse, {
        source: "hub",
        ui,
        bucket: entry?.bucket || "explore",
        rank: entry?.rank,
      }),
    });
    setTabletRecommendationsOpen(false);
    setPhoneActions(null);
    setPhoneDetail(null);
    navigate(previewPath);
  }, [navigate]);

  const toggleFavourite = useCallback(async (verseKey, verseId = null) => {
    const key = normalizeVerseKey(verseKey);
    if (!key) return;
    const numericVerseId = Number(verseId);
    const hasVerseId = Number.isFinite(numericVerseId) && numericVerseId > 0;
    const preferenceKey = hasVerseId ? `verse:${numericVerseId}` : key;
    const pendingKey = `favourite:${preferenceKey}`;
    const userId = userIdRef.current;
    if (favouritePendingRef.current?.userId === userId) return;
    const pending = { userId };
    favouritePendingRef.current = pending;
    hubRequestRef.current++; // fence a Hub read that predates this write

    const wasFavourite = favouritesSet.has(preferenceKey);
    const optimisticFavourite = !wasFavourite;
    const previousOrder = [...favouriteOrder];
    const optimisticOrder = optimisticFavourite
      ? [preferenceKey, ...previousOrder.filter((value) => value !== preferenceKey)]
      : previousOrder.filter((value) => value !== preferenceKey);
    const updateRow = (row, favourited) => {
      const rowId = positiveVerseId(row);
      const rowKey = normalizeVerseKey(row?.verseType || row?.verseKey || row?.template_key || row?.slug);
      const matches = hasVerseId ? rowId === numericVerseId : rowKey === key;
      return matches ? {
        ...row,
        isFavourite: favourited,
        isFavorite: favourited,
        is_favourite: favourited,
        is_favorite: favourited,
      } : row;
    };
    const applyLocalFavourite = (favourited, order) => {
      if (userId !== userIdRef.current || favouritePendingRef.current !== pending) return;
      setFavouritesSet((current) => {
        const next = new Set(current);
        if (favourited) next.add(preferenceKey);
        else next.delete(preferenceKey);
        return next;
      });
      setFavouriteOrder(order);
      setHub((current) => ({
        ...current,
        joined: (current.joined || []).map((row) => updateRow(row, favourited)),
        directory: (current.directory || []).map((row) => updateRow(row, favourited)),
      }));
      setBrowseVerses((current) => (current || []).map((row) => updateRow(row, favourited)));
      setMyVerses((current) => ({
        ...current,
        owned: (current.owned || []).map((row) => updateRow(row, favourited)),
      }));
      setPhoneDetail((current) => current ? updateRow(current, favourited) : current);
      setPhoneActions((current) => current ? updateRow(current, favourited) : current);
    };

    setUpdatingVerse(pendingKey);
    applyLocalFavourite(optimisticFavourite, optimisticOrder);
    try {
      const res = await axios.post("/rora/main/verses/favourite", {
        verseType: key,
        favourited: optimisticFavourite,
        ...(hasVerseId ? { verseId: numericVerseId } : {}),
      });
      if (userId !== userIdRef.current) return;
      hubRequestRef.current++;
      const isFav = !!res.data?.favourited;
      const serverOrder = Array.isArray(res.data?.favouriteVerseOrder)
        ? mergeFavouriteOrder(res.data.favouriteVerseOrder)
        : (isFav
          ? [preferenceKey, ...previousOrder.filter((value) => value !== preferenceKey)]
          : previousOrder.filter((value) => value !== preferenceKey));
      applyLocalFavourite(isFav, serverOrder);
      toast.success(isFav ? "Verse favourited" : "Verse unfavourited");
    } catch {
      if (userId !== userIdRef.current) return;
      applyLocalFavourite(wasFavourite, previousOrder);
      toast.error("Could not update favourite.");
    } finally {
      if (favouritePendingRef.current === pending) {
        favouritePendingRef.current = null;
        if (userId === userIdRef.current) {
          setUpdatingVerse("");
          notifyVerseHubChanged();
        }
      }
    }
  }, [favouriteOrder, favouritesSet]);

  const stepCarousel = useCallback((direction) => {
    if (verseBrowseMode) {
      if (browseVerses.length < 2) return;
      setBrowseIndex((prev) => (prev + direction + browseVerses.length) % browseVerses.length);
      return;
    }

    if (hubTab === "myVerses") {
      if (ownedCarousel.length < 2) return;
      setOwnedIndex((prev) => (prev + direction + ownedCarousel.length) % ownedCarousel.length);
      return;
    }

    if (previewCarousel.length < 2) return;
    // Resolve from the latest key inside the state setter. Self-verses can share
    // one template/verseType, so closing over `focusVerse?.verseType` left the
    // Joined carousel pointing at its first instance after the first click.
    // Using instance identity here keeps both Previous and Next circular across
    // distinct joined Verse instances.
    setFocusVerseKey((currentKey) => {
      const current = previewCarousel.findIndex((row) => (
        verseInstanceIdentity(row) === currentKey
      ));
      const at = current >= 0 ? current : 0;
      const next = (at + direction + previewCarousel.length) % previewCarousel.length;
      return verseInstanceIdentity(previewCarousel[next]);
    });
  }, [verseBrowseMode, browseVerses.length, hubTab, ownedCarousel.length, previewCarousel]);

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

  // Phone Verse Hub maps its 4 segments onto the existing browse/tab state so
  // no Verse Hub data or MainContext state is duplicated. "discover" reuses
  // the global verseBrowseMode (Verse Library), "joined"/"owned" reuse hubTab.
  const phoneVerseView = verseBrowseMode
    ? "discover"
    : hubTab === "myVerses"
      ? "owned"
      : "joined";

  useEffect(() => {
    setVerseSearchScope(phoneVerseView === "discover" ? "library" : phoneVerseView);
  }, [phoneVerseView, setVerseSearchScope]);

  // The phone top bar names the open tab ("Rora.Joined", "Rora.VerseLibrary",
  // "Rora.Owned 3"); the phone hub has no heading of its own.
  const ownedVerseCount = Array.isArray(myVerses?.owned) ? myVerses.owned.length : 0;
  useEffect(() => {
    if (!isPhone) return undefined;
    setVerseTopbarLabel(phoneVerseView === "discover"
      ? "VerseLibrary"
      : phoneVerseView === "owned"
        ? (loadingMyVerses && !ownedVerseCount ? "Owned" : `Owned ${ownedVerseCount}`)
        : "Joined");
    return () => setVerseTopbarLabel(null);
  }, [isPhone, phoneVerseView, loadingMyVerses, ownedVerseCount, setVerseTopbarLabel]);

  // The Library's template filter lives in the phone top bar, in the slot
  // MainShell leaves between search and the inbox.
  const [phoneTopbarSlot, setPhoneTopbarSlot] = useState(null);
  useEffect(() => {
    setPhoneTopbarSlot(isPhone ? document.getElementById("main-mobile-topbar-slot") : null);
  }, [isPhone]);

  // Set the browse-mode + hubTab pair explicitly per segment (no toggle/guard).
  // Toggling off a captured `verseBrowseMode` was racy — switching owned→discover
  // could no-op or get stuck mid-transition. Driving the booleans directly makes
  // every tap land on a deterministic phoneVerseView.
  const selectPhoneVerseView = useCallback((view) => {
    setPhoneDetail(null);
    setPhoneActions(null);
    if (view === "create") {
      setCreatorFlowOpen(true);
      return;
    }
    // Keep the shell search contract in lockstep with the selected segment.
    // The effect below remains the route/state synchronizer, while this eager
    // update prevents a same-frame search tap from using the previous scope.
    setVerseSearchScope(view === "discover" ? "library" : view);
    if (view === "discover") {
      setHubTab("discover");
      setVerseBrowseMode(true);
      return;
    }
    if (view === "owned") {
      setVerseBrowseMode(false);
      setHubTab("myVerses");
      return;
    }
    // "joined": browse off, and hubTab anything other than myVerses.
    setVerseBrowseMode(false);
    setHubTab("discover");
  }, [setVerseBrowseMode, setVerseSearchScope]);

  // Phone: a sideways swipe anywhere on the hub moves between Joined, Library
  // and Owned (Create stays a tap). A swipe that starts on a shelf, or on
  // anything else that scrolls sideways, scrolls that instead, and none run
  // while a sheet or the creator is open. The content leans with the finger.
  const [phoneHub, setPhoneHub] = useState(null);
  const phoneHubSwipe = useRef(null);
  useEffect(() => {
    phoneHubSwipe.current = {
      view: phoneVerseView,
      select: selectPhoneVerseView,
      blocked: Boolean(phoneDetail || phoneActions || creatorFlowOpen),
    };
  });
  useEffect(() => {
    if (!phoneHub) return undefined;
    const order = ["joined", "discover", "owned"];
    let stage = null;
    return trackSidewaysSwipe(phoneHub, {
      canStart: (target) => !phoneHubSwipe.current?.blocked && !overlayOpen() && !startsOnSideways(target, phoneHub),
      onDrag: (dx) => {
        stage = stage || phoneHub.querySelector(".main-verses-mobile-stage");
        if (!stage) return;
        const index = order.indexOf(phoneHubSwipe.current.view);
        const atEnd = (dx > 0 && index <= 0) || (dx < 0 && index >= order.length - 1);
        stage.style.transition = "none";
        stage.style.translate = `${Math.round(dx * (atEnd ? 0.12 : 0.4))}px 0`;
      },
      onRelease: (dx, speed) => {
        const current = phoneHubSwipe.current;
        const next = Math.abs(dx) > 70 || (Math.abs(dx) > 35 && speed > 0.45)
          ? order[order.indexOf(current.view) + (dx < 0 ? 1 : -1)]
          : null;
        const leaned = stage;
        stage = null;
        if (leaned) settleTranslate(leaned, 0, () => clearTranslate(leaned));
        if (next) current.select(next);
      },
    });
  }, [phoneHub]);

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
      <div className={`main-rec-list${recommendationsEnabled && !hasRecommendations && hub.hiddenRecommendations.length === 0 ? " is-empty" : ""}`}>
        {!recommendationsEnabled ? (
          <div className="main-rec-disabled-card">
            <p>Recommendations disabled in Settings.</p>
            <span>Enable "Verse Recommendations" to restore this panel.</span>
          </div>
        ) : (
          <>
            {hasRecommendations ? recommendationEntries.map((entry) => {
              const { verse, verseKey: key, identityKey, bucket, rank } = entry;
              const liked = likesSet.has(recommendationLikeStateKey(verse));
              const meta = getVerseMeta(recommendationTemplateKey(verse) || key, metaMap);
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
                  key={`rec-${identityKey}`}
                  className="main-rec-entry"
                  onClick={(event) => {
                    if (!shouldActivateRecommendationPointer(event)) return;
                    activateRecommendationPreview(entry, { ui: "card" });
                  }}
                  onKeyDown={(event) => {
                    if (!shouldActivateRecommendationKey(event)) return;
                    event.preventDefault();
                    activateRecommendationPreview(entry, { ui: "card" });
                  }}
                  role="button"
                  tabIndex={0}
                  aria-label={`Preview ${verse.title || meta.displayName || titleCaseVerse(key)}`}
                  ref={(node) => attachRecommendationNode(
                    entry,
                    Number.isFinite(recommendationPostId) && recommendationPostId > 0
                      ? recommendationPostId
                      : null,
                    node
                  )}
                >
                  <Renderer
                    verse={verse}
                    meta={{
                      ...meta,
                      displayName: verse?.title || meta?.displayName,
                      description: verse?.description || meta?.description,
                    }}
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
                            <span key={`${identityKey}-reason-${reason}`} className="main-rec-chip">{reason}</span>
                          ))}
                        </div>
                      ) : null}
                      {tags.length > 0 ? (
                        <div className="main-rec-chip-row">
                          {tags.map((tag) => (
                            <span key={`${identityKey}-tag-${tag}`} className="main-rec-chip is-tag">{tag}</span>
                          ))}
                        </div>
                      ) : null}
                      {breakdownBadges.length > 0 ? (
                        <div className="main-rec-chip-row">
                          {breakdownBadges.map((badge) => (
                            <span key={`${identityKey}-score-${badge}`} className="main-rec-chip is-score">{badge}</span>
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
              <div className="main-rec-disabled-card is-empty-state">
                <p>No recommendations available right now.</p>
                <span>Interact with more verses to improve recommendation coverage.</span>
              </div>
            )}
            {hub.hiddenRecommendations.length > 0 ? (
              <div className="main-hidden-rec-block">
                <p>Dismissed</p>
                {hub.hiddenRecommendations.map((verse) => (
                  <button
                    key={`hidden-${recommendationCandidateId(verse) || recommendationVerseKey(verse)}`}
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

  // Filter the library by the top-chrome search input (`verseBrowseSearch`,
  // driven from MainShell). Matches against verse name / slug / tagline /
  // description / template_key, and falls back to the meta displayName so
  // a user typing "Aesthetic" matches even if the row stores it as "aesthetics".
  const browseLibraryShelves = useMemo(() => {
    const query = String(verseBrowseSearch || "").trim().toLowerCase();
    const selectedFilter = String(browseTemplateFilter || "").trim().toLowerCase();
    const selectedRows = browseVerses.filter((row) => {
      if (!selectedFilter) return true;
      if (selectedFilter.startsWith("recipe:")) {
        return String(row?.recipe_key || "").toLowerCase() === selectedFilter.slice(7);
      }
      return String(row?.template_key || "").toLowerCase() === selectedFilter;
    });
    const filtered = !query ? selectedRows : selectedRows.filter((row) => {
      const meta = getVerseMeta(resolveBrowseLibraryVerseKey(row), metaMap);
      const haystack = [
        row?.name,
        row?.slug,
        row?.tagline,
        row?.description,
        row?.template_key,
        row?.verseType,
        meta?.displayName,
      ]
        .map((value) => String(value || "").toLowerCase())
        .join(" ");
      return haystack.includes(query);
    });
    return buildDiscoverShelves(filtered).map((shelf) => ({
      ...shelf,
      rows: sortDefaultFavouriteAlphabetically(shelf.rows, {
        defaultVerse: priorityConfig.defaultVerse,
        defaultVerseId: priorityConfig.defaultVerseId,
        favouriteVerses: [
          ...priorityConfig.favouriteVerses,
          ...[...favouritesSet].filter((value) => !String(value).startsWith("verse:")),
        ],
        favouriteVerseIds: [
          ...priorityConfig.favouriteVerseIds,
          ...[...favouritesSet]
            .filter((value) => String(value).startsWith("verse:"))
            .map((value) => Number(String(value).slice(6))),
        ],
        favouriteOrder: priorityConfig.favouriteOrder,
        keyOf: resolveBrowseLibraryVerseKey,
        titleOf: (row) => row?.name || row?.slug,
      }),
    }));
  }, [
    browseTemplateFilter,
    browseVerses,
    favouritesSet,
    metaMap,
    priorityConfig.defaultVerse,
    priorityConfig.defaultVerseId,
    priorityConfig.favouriteOrder,
    priorityConfig.favouriteVerseIds,
    priorityConfig.favouriteVerses,
    verseBrowseSearch,
  ]);
  const emptyOwnedShowcase = hubTab === "myVerses" && !verseBrowseMode && !loadingMyVerses && ownedCarousel.length === 0;

  const browseTemplateOptions = useMemo(() => {
    const values = new Map(
      Object.entries(RECIPE_LABELS).map(([recipeKey, label]) => [`recipe:${recipeKey}`, `${label} recipe`])
    );
    for (const row of browseVerses) {
      const key = String(row?.template_key || "").trim();
      if (key) values.set(key, resolveTemplateLabel(key));
    }
    if (browseTemplateFilter && !values.has(browseTemplateFilter)) {
      values.set(browseTemplateFilter, resolveTemplateLabel(browseTemplateFilter));
    }
    return [...values.entries()]
      .map(([value, label]) => ({ value, label }))
      .sort((left, right) => left.label.localeCompare(right.label));
  }, [browseTemplateFilter, browseVerses]);

  if (isPhone) {
    const phoneNavItems = [
      { key: "joined", label: "Joined", icon: <BadgeCheck size={15} /> },
      { key: "discover", label: "Library", icon: <LibraryBig size={15} /> },
      { key: "owned", label: "Owned", icon: <Crown size={15} /> },
      { key: "create", label: "Create", icon: <Plus size={15} /> },
    ];

    const activePhoneRailView = creatorFlowOpen ? "create" : phoneVerseView;

    const phoneHeroStyle = (image) => (
      image
        ? { backgroundImage: `linear-gradient(180deg, rgba(4,5,8,0.14), rgba(4,5,8,0.88)), url(${image})` }
        : { background: "linear-gradient(160deg, rgba(20,20,26,0.96), rgba(0,0,0,0.98))" }
    );

    // One action model feeds both the overflow action sheet and the detail
    // sheet, so phone actions always map to the real VersesSection handlers.
    const buildVerseActions = (descriptor) => {
      if (!descriptor) return [];
      const key = descriptor.verseKey;
      const favouritePreferenceKey = descriptor.favouriteVerseId
        ? `verse:${descriptor.favouriteVerseId}`
        : key;
      const liked = likesSet.has(recommendationLikeStateKey(descriptor.raw));
      const out = [];
      if (descriptor.kind === "owned") {
        out.push({ key: "open", label: "Enter verse", variant: "primary", onClick: () => navigateToOwnedVerse(navigate, descriptor.raw) });
        out.push({
          key: "preview",
          label: "Preview verse",
          onClick: () => openVersePreview(descriptor.raw?.slug || key, "owned"),
        });
        out.push({
          key: "fav",
          label: descriptor.favourited ? "Remove favourite" : "Favourite",
          disabled: updatingVerse === `favourite:${favouritePreferenceKey}`,
          onClick: () => toggleFavourite(key, descriptor.favouriteVerseId),
        });
        out.push({ key: "like", label: liked ? "Unlike" : "Like", onClick: () => toggleLike(descriptor.raw) });
        return out;
      }
      if (descriptor.kind === "browse") {
        out.push({
          key: "preview",
          label: descriptor.comingSoon ? "Coming soon" : "Preview verse",
          variant: "primary",
          disabled: descriptor.comingSoon,
          onClick: () => { if (!descriptor.comingSoon && descriptor.raw?.slug) openVersePreview(descriptor.raw.slug, "library"); },
        });
        if (descriptor.canFavourite) {
          out.push({
            key: "fav",
            label: descriptor.favourited ? "Remove favourite" : "Favourite",
            disabled: updatingVerse === `favourite:${favouritePreferenceKey}`,
            onClick: () => toggleFavourite(key, descriptor.favouriteVerseId),
          });
        }
        out.push({ key: "like", label: liked ? "Unlike" : "Like", onClick: () => toggleLike(descriptor.raw) });
        return out;
      }
      if (descriptor.joined) {
        out.push({
          key: "enter",
          label: descriptor.comingSoon ? "Coming soon" : "Enter verse",
          variant: "primary",
          disabled: descriptor.comingSoon,
          onClick: () => enterVerse(descriptor.raw, { ui: "sheet" }),
        });
        out.push({
          key: "preview",
          label: "Preview verse",
          onClick: () => openVersePreview(descriptor.raw?.slug || key, "joined"),
        });
        out.push({
          key: "fav",
          label: descriptor.favourited ? "Remove favourite" : "Favourite",
          disabled: updatingVerse === `favourite:${favouritePreferenceKey}`,
          onClick: () => toggleFavourite(key, descriptor.favouriteVerseId),
        });
      } else {
        const joining = updatingVerse === `join:${key}`;
        out.push({
          key: "join",
          label: descriptor.comingSoon ? "Coming soon" : joining ? "Joining…" : "Join verse",
          variant: "primary",
          disabled: descriptor.comingSoon || joining,
          onClick: () => joinVerse(descriptor.raw),
        });
        out.push({
          key: "preview",
          label: "Preview verse",
          onClick: () => openVersePreview(descriptor.raw?.slug || key, "joined"),
        });
      }
      out.push({ key: "like", label: liked ? "Unlike" : "Like", onClick: () => toggleLike(descriptor.raw) });
      if (descriptor.kind === "rec") {
        out.push({
          key: "dismiss",
          label: descriptor.raw?.isHiddenByUser ? "Restore recommendation" : "Not interested",
          variant: "destructive",
          onClick: () => toggleDismiss(descriptor.raw),
        });
      }
      return out;
    };

    const renderPhoneHeroOverlays = (descriptor) => {
      const stateKey = recommendationLikeStateKey(descriptor.raw);
      const liked = likesSet.has(stateKey);

      return (
        <>
          {descriptor.isDefault ? <span className="main-verses-mobile-chip is-default">Default</span> : null}
          <div className="main-verses-mobile-card-overlay-actions">
            {descriptor.statusLabel ? <span className="main-verses-mobile-chip is-status">{descriptor.statusLabel}</span> : null}
            {liked ? (
              <span className="main-verses-mobile-chip is-like" aria-label="Liked verse">
                <Heart size={19} fill="currentColor" />
              </span>
            ) : null}
            {descriptor.favourited ? (
              <span className="main-verses-mobile-chip is-fav" aria-label="Favourite verse">
                <Star size={19} fill="currentColor" />
              </span>
            ) : null}
          </div>
        </>
      );
    };

    const renderPhoneCard = (descriptor, {
      primaryLabel,
      onPrimary,
      primaryDisabled = false,
      onMediaActivate = null,
      mediaAriaLabel = null,
    } = {}) => {
      const likeStateKey = recommendationLikeStateKey(descriptor.raw);
      const liked = likesSet.has(likeStateKey);
      const likePending = pendingLikesSet.has(likeStateKey);

      return (
        <article key={`${descriptor.kind}-${descriptor.identityKey || descriptor.verseKey}`} className="main-verses-mobile-card" data-coming-soon={descriptor.comingSoon ? "true" : "false"} data-tutorial-anchor="verse-card">
        <div
          className="main-verses-mobile-card-media"
          style={phoneHeroStyle(descriptor.heroImage)}
        >
          <button
            type="button"
            className="main-verses-mobile-card-media-open"
            onClick={() => {
              setPhoneActions(null);
              if (onMediaActivate) {
                onMediaActivate();
                return;
              }
              setPhoneDetail(descriptor);
            }}
            aria-label={mediaAriaLabel || `Open details for ${descriptor.title}`}
          />
          {renderPhoneHeroOverlays(descriptor)}
        </div>
        <div className="main-verses-mobile-card-body">
          <div className="main-verses-mobile-card-copy">
            <strong className={descriptor.titleClass}>{descriptor.title}</strong>
            {descriptor.description ? <span>{descriptor.description}</span> : null}
          </div>
          {Array.isArray(descriptor.reasons) && descriptor.reasons.length > 0 ? (
            <div className="main-verses-mobile-card-chips">
              {descriptor.reasons.map((reason) => (
                <span key={`${descriptor.identityKey || descriptor.verseKey}-${reason}`} className="main-rec-chip">{reason}</span>
              ))}
            </div>
          ) : null}
          <div className="main-verses-mobile-card-actions">
            <button
              type="button"
              className="main-verses-mobile-enter"
              onClick={onPrimary}
              disabled={primaryDisabled}
            >
              {primaryLabel}
            </button>
            <button
              type="button"
              className={`main-verses-mobile-icon is-like${liked ? " is-liked" : ""}`}
              onClick={() => void toggleLike(descriptor.raw)}
              aria-label={`${liked ? "Unlike" : "Like"} ${descriptor.title}`}
              aria-pressed={liked}
              disabled={likePending}
              data-like-pending={likePending ? "true" : "false"}
            >
              <Heart size={16} fill={liked ? "currentColor" : "none"} />
            </button>
            {descriptor.canFavourite ? (
              <button
                type="button"
                className={`main-verses-mobile-icon${descriptor.favourited ? " is-on" : ""}`}
                onClick={() => toggleFavourite(descriptor.verseKey, descriptor.favouriteVerseId)}
                disabled={updatingVerse === `favourite:${descriptor.favouriteVerseId ? `verse:${descriptor.favouriteVerseId}` : descriptor.verseKey}`}
                aria-label={descriptor.favourited ? "Unfavourite verse" : "Favourite verse"}
              >
                <Star size={16} fill={descriptor.favourited ? "currentColor" : "none"} />
              </button>
            ) : null}
            <button
              type="button"
              className="main-verses-mobile-icon"
              onClick={() => {
                setPhoneDetail(null);
                setPhoneActions(descriptor);
              }}
              aria-label={`More actions for ${descriptor.title}`}
            >
              <MoreHorizontal size={16} />
            </button>
          </div>
        </div>
        </article>
      );
    };

    const renderJoinedCard = (row) => {
      const key = normalizeVerseKey(row.verseType || row.verseKey);
      const meta = getVerseMeta(key, metaMap);
      const isAesthetic = isAestheticVerseKey(key);
      const baseTitle = row.title || meta?.displayName || titleCaseVerse(key);
      const title = isAesthetic ? aestheticNativeTitle : baseTitle;
      const titleClass = `${meta?.fontClass || ""}${isAesthetic ? " main-aesthetic-verse-label main-aesthetic-verse-native-title" : ""}`.trim();
      const comingSoon = isComingSoonVerse(key);
      const priorityState = versePriorityState(row, {
        defaultVerse: priorityConfig.defaultVerse,
        defaultVerseId: priorityConfig.defaultVerseId,
        favouriteVerses: [
          ...priorityConfig.favouriteVerses,
          ...[...favouritesSet].filter((value) => !String(value).startsWith("verse:")),
        ],
        favouriteVerseIds: [
          ...priorityConfig.favouriteVerseIds,
          ...[...favouritesSet]
            .filter((value) => String(value).startsWith("verse:"))
            .map((value) => Number(String(value).slice(6))),
        ],
        keyOf: () => key,
      });
      const descriptor = {
        kind: "joined",
        verseKey: key,
        verseId: priorityState.verseId,
        favouriteVerseId: priorityState.preferenceKey.startsWith("verse:") ? priorityState.verseId : null,
        title,
        titleClass,
        heroImage: meta?.heroImageUrl || row.image || null,
        description: PLACEHOLDER_VERSE_DESCRIPTIONS[key]
          || row.description
          || (row?.is_predefined ? meta?.description : "")
          || NO_VERSE_DESCRIPTION,
        joined: true,
        canFavourite: true,
        favourited: priorityState.favourited,
        liked: likesSet.has(recommendationLikeStateKey(row)),
        isDefault: priorityState.isDefault,
        comingSoon,
        raw: row,
      };
      return renderPhoneCard(descriptor, {
        primaryLabel: comingSoon ? "Coming soon" : "Enter",
        primaryDisabled: comingSoon,
        onPrimary: () => enterVerse(row, { ui: "card" }),
      });
    };

    const renderRecCard = (entry) => {
      const { verse, verseKey: key, identityKey } = entry;
      const meta = getVerseMeta(recommendationTemplateKey(verse) || key, metaMap);
      const isAesthetic = isAestheticVerseKey(key);
      const baseTitle = verse.title || meta?.displayName || titleCaseVerse(key);
      const title = isAesthetic ? `✨ ${baseTitle} ✨` : baseTitle;
      const titleClass = `${meta?.fontClass || ""}${isAesthetic ? " main-aesthetic-verse-label main-aesthetic-verse-native-title" : ""}`.trim();
      const joined = joinedVerseIdentitySet.has(identityKey) || joinedVerseSet.has(key);
      const comingSoon = isComingSoonVerse(key);
      const reasons = recommendationReasons(verse);
      const priorityState = versePriorityState(verse, {
        defaultVerse: priorityConfig.defaultVerse,
        defaultVerseId: priorityConfig.defaultVerseId,
        favouriteVerses: [
          ...priorityConfig.favouriteVerses,
          ...[...favouritesSet].filter((value) => !String(value).startsWith("verse:")),
        ],
        favouriteVerseIds: [
          ...priorityConfig.favouriteVerseIds,
          ...[...favouritesSet]
            .filter((value) => String(value).startsWith("verse:"))
            .map((value) => Number(String(value).slice(6))),
        ],
        keyOf: () => key,
      });
      const descriptor = {
        kind: "rec",
        verseKey: key,
        verseId: priorityState.verseId,
        favouriteVerseId: priorityState.preferenceKey.startsWith("verse:") ? priorityState.verseId : null,
        identityKey,
        title,
        titleClass,
        heroImage: meta?.heroImageUrl || verse.image || null,
        description: verse.description
          || (verse?.is_predefined ? meta?.description : "")
          || NO_VERSE_DESCRIPTION,
        reasons,
        joined,
        canFavourite: joined,
        favourited: priorityState.favourited,
        isDefault: priorityState.isDefault,
        liked: likesSet.has(recommendationLikeStateKey(verse)),
        comingSoon,
        raw: verse,
      };
      const joining = updatingVerse === `join:${key}`;
      return renderPhoneCard(descriptor, {
        primaryLabel: comingSoon ? "Coming soon" : joined ? "Enter" : joining ? "Joining…" : "Join",
        primaryDisabled: comingSoon || joining,
        onPrimary: () => (joined ? enterVerse(verse, { ui: "card" }) : joinVerse(verse)),
        onMediaActivate: () => activateRecommendationPreview(entry, { ui: "phone_card" }),
        mediaAriaLabel: `Preview ${title}`,
      });
    };

    const renderBrowseCard = (shelfKey, row) => {
      const key = resolveBrowseLibraryVerseKey(row);
      const meta = getVerseMeta(key, metaMap);
      const isAesthetic = key === "aesthetic" || key === "aesthetics";
      const baseTitle = row.name || row.slug;
      const title = isAesthetic ? `✨ ${baseTitle} ✨` : baseTitle;
      const titleClass = `${meta?.fontClass || ""}${isAesthetic ? " main-aesthetic-verse-label main-aesthetic-verse-native-title" : ""}`.trim();
      const comingSoon = isBrowseLibraryComingSoon(row);
      const statusLabel = comingSoon
        ? "Coming soon"
        : row?.visibility === "invite_only"
          ? "Invite only"
          : row?.is_predefined
            ? "Core verse"
          : "Public";
      const verseId = positiveVerseId(row);
      const identityKey = recommendationCandidateId(row);
      const joined = joinedVerseIdentitySet.has(identityKey) || joinedVerseSet.has(key);
      const priorityState = versePriorityState(row, {
        defaultVerse: priorityConfig.defaultVerse,
        defaultVerseId: priorityConfig.defaultVerseId,
        favouriteVerses: [
          ...priorityConfig.favouriteVerses,
          ...[...favouritesSet].filter((value) => !String(value).startsWith("verse:")),
        ],
        favouriteVerseIds: [
          ...priorityConfig.favouriteVerseIds,
          ...[...favouritesSet]
            .filter((value) => String(value).startsWith("verse:"))
            .map((value) => Number(String(value).slice(6))),
        ],
        keyOf: () => key,
      });
      const descriptor = {
        kind: "browse",
        verseKey: key,
        verseId,
        favouriteVerseId: priorityState.preferenceKey.startsWith("verse:") ? priorityState.verseId : null,
        identityKey,
        title,
        titleClass,
        heroImage: String(verseBrowseSearch || "").trim()
          ? resolveBrowsePreviewAsset(row, meta)
          : resolveBrowseHeroAsset(meta, row),
        description: row.tagline || row.description || NO_VERSE_DESCRIPTION,
        statusLabel,
        joined,
        canFavourite: joined,
        favourited: priorityState.favourited,
        isDefault: priorityState.isDefault,
        liked: likesSet.has(recommendationLikeStateKey(row)),
        comingSoon,
        raw: row,
      };
      return renderPhoneCard(descriptor, {
        primaryLabel: comingSoon ? "Coming soon" : "Preview",
        primaryDisabled: comingSoon,
        onPrimary: () => { if (!comingSoon && row.slug) openVersePreview(row.slug, "library"); },
      });
    };

    const renderOwnedCard = (showcase) => {
      const key = normalizeVerseKey(showcase.template_key || showcase.slug);
      const meta = getVerseMeta(key, metaMap);
      const isAesthetic = key === "aesthetic" || key === "aesthetics";
      const baseTitle = showcase.showcaseTitle || showcase.name || showcase.slug || "Your Verse";
      const title = isAesthetic ? `✨ ${baseTitle} ✨` : baseTitle;
      const titleClass = `${meta?.fontClass || ""}${isAesthetic ? " main-aesthetic-verse-label main-aesthetic-verse-native-title" : ""}`.trim();
      const descriptor = {
        kind: "owned",
        verseKey: key,
        verseId: positiveVerseId(showcase),
        favouriteVerseId: showcase?.is_predefined === true || showcase?.isPredefined === true
          ? null
          : positiveVerseId(showcase),
        title,
        titleClass,
        heroImage: showcase.showcaseHeroImageUrl || showcase.showcaseBackgroundImageUrl || meta?.heroImageUrl || null,
        description: showcase.showcaseDescription || "",
        stats: showcase.showcaseStats || [],
        canFavourite: true,
        liked: likesSet.has(recommendationLikeStateKey(showcase)),
        ...versePriorityState(showcase, {
          defaultVerse: priorityConfig.defaultVerse,
          defaultVerseId: priorityConfig.defaultVerseId,
          favouriteVerses: [
            ...priorityConfig.favouriteVerses,
            ...[...favouritesSet].filter((value) => !String(value).startsWith("verse:")),
          ],
          favouriteVerseIds: [
            ...priorityConfig.favouriteVerseIds,
            ...[...favouritesSet]
              .filter((value) => String(value).startsWith("verse:"))
              .map((value) => Number(String(value).slice(6))),
          ],
          keyOf: () => key,
        }),
        raw: showcase,
      };
      return renderPhoneCard(descriptor, {
        primaryLabel: "Enter verse",
        onPrimary: () => navigateToOwnedVerse(navigate, showcase),
      });
    };

    const joinedPhoneRows = sortVerseHubRows(dedupeByVerse(hub.joined || []), {
      query: verseBrowseSearch,
      recency: "joined",
      pinnedVerses: priorityConfig.pinnedVerses,
      pinnedVerseIds: priorityConfig.pinnedVerseIds,
      defaultVerse: priorityConfig.defaultVerse,
      defaultVerseId: priorityConfig.defaultVerseId,
      favouriteVerses: [
        ...priorityConfig.favouriteVerses,
        ...[...favouritesSet].filter((value) => !String(value).startsWith("verse:")),
      ],
      favouriteVerseIds: [
        ...priorityConfig.favouriteVerseIds,
        ...[...favouritesSet]
          .filter((value) => String(value).startsWith("verse:"))
          .map((value) => Number(String(value).slice(6))),
      ],
      favouriteOrder: priorityConfig.favouriteOrder,
      keyOf: (row) => row?.verseType || row?.verseKey,
      titleOf: (row) => row?.title || getVerseMeta(normalizeVerseKey(row?.verseType || row?.verseKey), metaMap)?.displayName,
    });
    const phoneRecEntries = recommendationsEnabled ? recommendationEntries : [];
    const detailActions = buildVerseActions(phoneDetail);

    return (
      <section className="main-section main-verses-section is-phone-verses" data-phone-verse-view={phoneVerseView} data-tutorial-anchor="verse-hub">
        <div ref={setPhoneHub} className="main-verses-mobile">
          {/* The Library filter is an icon button over the native <select>,
              so a tap opens the system picker. It stays mounted on every tab
              and folds away off the Library, so it can animate both ways. */}
          {phoneTopbarSlot ? createPortal(
            <label
              className={`main-mobile-icon-btn main-verses-topbar-filter${phoneVerseView === "discover" ? " is-visible" : ""}${browseTemplateFilter ? " is-filtered" : ""}`}
              aria-hidden={phoneVerseView === "discover" ? undefined : "true"}
            >
              <ListFilter size={18} aria-hidden="true" />
              <select
                aria-label="Filter the Verse Library"
                value={browseTemplateFilter}
                disabled={phoneVerseView !== "discover"}
                onChange={(event) => setBrowseTemplateFilter(event.target.value)}
              >
                <option value="">All templates</option>
                {browseTemplateOptions.map((option) => (
                  <option key={option.value} value={option.value}>{option.label}</option>
                ))}
              </select>
            </label>,
            phoneTopbarSlot
          ) : null}

          <nav className="main-verses-mobile-tabs" role="tablist" aria-label="Verse hub sections" data-active-tab={activePhoneRailView} data-tutorial-anchor="verse-hub-tabs">
            {phoneNavItems.map((item) => (
              <button
                key={item.key}
                type="button"
                role="tab"
                aria-selected={activePhoneRailView === item.key}
                className={`main-verses-mobile-tab${activePhoneRailView === item.key ? " is-active" : ""}${item.key === "create" ? " is-create" : ""}`}
                data-tutorial-anchor={PHONE_TAB_TUTORIAL_ANCHORS[item.key]}
                onClick={() => selectPhoneVerseView(item.key)}
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            ))}
          </nav>

          {/* `key={phoneVerseView}` forces the stage subtree to fully remount
              on every segment change. Without it, a follow-up tap after a
              joined → discover → joined → discover cycle could leave a stale
              branch painted under the new tab highlight (button updated,
              content frozen). Remounting is cheap on phone (small lists) and
              guarantees the content matches `phoneVerseView` on every tap. */}
          <div
            key={phoneVerseView}
            className="main-verses-mobile-stage"
            data-tutorial-anchor={phoneVerseView === "discover" ? undefined : "verse-hub-yours"}
          >
            {phoneVerseView === "owned" && myVersesError ? <p role="alert">{myVersesError} <button type="button" onClick={fetchMyVerses}>Retry</button></p> : null}
            {hubError ? (
              <div className="main-empty-state is-error">
                <p>{hubError}</p>
                <button type="button" onClick={loadHub}>Retry</button>
              </div>
            ) : loadingHub ? (
              <div className="main-inline-loader is-verse-center"><LoadingState compact label="loading verse hub" /></div>
            ) : phoneVerseView === "joined" ? (
              joinedPhoneRows.length === 0 ? (
                <div className="main-verses-mobile-empty" data-tutorial-anchor="verse-hub-empty">
                  <strong>You haven’t joined any verses yet.</strong>
                  <span>Discover verses to join — they’ll show up here for one-tap entry.</span>
                  <button type="button" className="main-verses-mobile-cta" onClick={() => selectPhoneVerseView("discover")}>Discover verses</button>
                </div>
              ) : (
                <div className="main-verses-mobile-list">
                  {joinedPhoneRows.map((row) => renderJoinedCard(row))}
                </div>
              )
            ) : phoneVerseView === "discover" ? (
              <div className="main-verses-mobile-discover">
                {phoneRecEntries.length > 0 ? (
                  <section className="main-verses-mobile-block">
                    <div className="main-verses-mobile-block-head">
                      <h3>Recommended for you</h3>
                    </div>
                    <div className="main-verses-mobile-list">
                      {phoneRecEntries.map((entry) => renderRecCard(entry))}
                    </div>
                  </section>
                ) : null}

                <section className="main-verses-mobile-block">
                  {loadingBrowse && browseVerses.length === 0 ? (
                    <div className="main-inline-loader is-verse-center"><LoadingState compact label="loading verse library" /></div>
                  ) : browseLibraryShelves.length === 0 ? (
                    phoneRecEntries.length === 0 ? (
                      <div className="main-verses-mobile-empty">
                        <strong>No verses to browse right now.</strong>
                        <span>Try a different template filter or check back soon.</span>
                      </div>
                    ) : (
                      <div className="main-verses-mobile-note">No library verses match this filter.</div>
                    )
                  ) : (
                    browseLibraryShelves.map((shelf) => (
                      <MobileVerseShelf
                        key={shelf.key}
                        shelf={shelf}
                        renderCard={(row) => renderBrowseCard(shelf.key, row)}
                      />
                    ))
                  )}
                </section>
              </div>
            ) : phoneVerseView === "owned" ? (
              loadingMyVerses ? (
                <div className="main-inline-loader is-verse-center"><LoadingState compact label="Loading your verses" /></div>
              ) : ownedCarousel.length === 0 ? (
                <div className="main-verses-mobile-empty">
                  <strong>You don’t own any verses yet.</strong>
                  <span>Create your own verse and manage it from here.</span>
                  <button type="button" className="main-verses-mobile-cta" onClick={() => selectPhoneVerseView("create")}>Create a verse</button>
                </div>
              ) : (
                <div className="main-verses-mobile-list">
                  {ownedCarousel.map((showcase) => renderOwnedCard(showcase))}
                </div>
              )
            ) : null}
          </div>
        </div>

        <MobileBottomSheet
          open={!!phoneDetail}
          title={phoneDetail?.title || "Verse"}
          kicker="Verse"
          onClose={() => setPhoneDetail(null)}
          labelledBy="main-verses-mobile-detail-title"
        >
          {phoneDetail ? (
            <div className="main-verses-mobile-detail-sheet main-verses-mobile-card" data-coming-soon={phoneDetail.comingSoon ? "true" : "false"}>
              <div className="main-verses-mobile-card-media main-verses-mobile-detail-hero" style={phoneHeroStyle(phoneDetail.heroImage)}>
                {renderPhoneHeroOverlays(phoneDetail)}
              </div>
              <div className="main-verses-mobile-card-body">
                <div className="main-verses-mobile-card-copy">
                  <strong className={phoneDetail.titleClass}>{phoneDetail.title}</strong>
                  {phoneDetail.description ? <span>{phoneDetail.description}</span> : null}
                </div>
                {Array.isArray(phoneDetail.reasons) && phoneDetail.reasons.length > 0 ? (
                  <div className="main-verses-mobile-card-chips">
                    {phoneDetail.reasons.map((reason) => (
                      <span key={`detail-${reason}`} className="main-rec-chip">{reason}</span>
                    ))}
                  </div>
                ) : null}
                {Array.isArray(phoneDetail.stats) && phoneDetail.stats.length > 0 ? (
                  <div className="main-verses-mobile-detail-stats">
                    {phoneDetail.stats.map((stat) => (
                      <p key={stat.id || stat.label}><span>{stat.label}</span><strong>{stat.value}</strong></p>
                    ))}
                  </div>
                ) : null}
                <div className="main-verses-mobile-detail-actions">
                  {detailActions.map((action, idx) => (
                    <button
                      key={action.key}
                      type="button"
                      disabled={action.disabled}
                      className={`main-verses-mobile-detail-btn${action.variant === "primary" || idx === 0 ? " is-primary" : ""}${action.variant === "destructive" ? " is-destructive" : ""}`}
                      onClick={() => {
                        action.onClick?.();
                        if (action.variant === "primary") setPhoneDetail(null);
                      }}
                    >
                      {action.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          ) : null}
        </MobileBottomSheet>

        <MobileActionSheet
          open={!!phoneActions}
          title={phoneActions?.title || "Verse actions"}
          actions={buildVerseActions(phoneActions)}
          onClose={() => setPhoneActions(null)}
        />

        {creatorFlowOpen ? (
          <VerseGenerateFlow
            returnFocus={() => document.querySelector('[data-tutorial-anchor="verse-hub-create"]')}
            onClose={() => setCreatorFlowOpen(false)}
            onOpenOutreachDrafts={outreachEnabled ? () => setOutreachPanelOpen(true) : null}
          />
        ) : null}
        {outreachEnabled && outreachPanelOpen ? <OutreachDraftsPanel onClose={() => setOutreachPanelOpen(false)} /> : null}
      </section>
    );
  }

  if (loadingHub) {
    return (
      <section className="main-section main-verses-section">
        <div className="main-inline-loader is-verse-center">
          <LoadingState label={verseBrowseMode ? "loading verse library" : "loading verse hub"} />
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
      <section
        className={`main-section main-verses-section is-browse is-library-mode${browseModeTransitioning ? " is-browse-transitioning" : ""}${isTabletVersesLayout ? " is-tablet-layout" : ""}`}
        data-tutorial-anchor="verse-hub"
      >
        <div className="main-section-head main-verse-hub-head is-library-mode">
          <div className="main-verse-library-headcopy">
            <h2 className="main-verse-library-title">The Verse Library</h2>
          </div>
          <div className="main-verse-library-controls">
            <label className="main-verse-library-filter" aria-label="Filter the Verse Library">
              <select
                value={browseTemplateFilter}
                onChange={(event) => setBrowseTemplateFilter(event.target.value)}
              >
                <option value="">All templates</option>
                {browseTemplateOptions.map((option) => (
                  <option key={option.value} value={option.value}>{option.label}</option>
                ))}
              </select>
              <ChevronDown className="main-verse-library-filter-icon" size={14} aria-hidden="true" />
            </label>
            <button
              type="button"
              className="main-verse-createBtn"
              data-tutorial-anchor="verse-hub-create"
              onClick={() => setCreatorFlowOpen(true)}
            >
              <SquarePen size={14} />
              <span>Create a Verse</span>
            </button>
          </div>
        </div>

        <div className="main-verse-library-shell">
          {loadingBrowse ? (
            <div className="main-inline-loader is-verse-center"><LoadingState compact label="loading verse library" /></div>
          ) : browseLibraryShelves.length === 0 ? (
            <div className="main-verse-library-empty">
              <strong>No verses match this library view.</strong>
              <span>Try a different search or clear the template filter.</span>
            </div>
          ) : (
            browseLibraryShelves.map((shelf) => (
              <section key={shelf.key} className={`main-verse-library-shelf${shelf.key === "active-verses" ? " is-active-shelf" : ""}${shelf.key === "coming-soon" ? " is-coming-soon-shelf" : ""}`}>
                <div className="main-verse-library-shelfHead">
                  <h3>{shelf.label}</h3>
                  <span>{shelf.rows.length} domains</span>
                </div>
                <div className={`main-verse-library-row${shelf.key === "active-verses" ? " is-active-row" : ""}`}>
                  {shelf.rows.map((row) => {
                    const browseVerseKey = resolveBrowseLibraryVerseKey(row);
                    const rowMeta = getVerseMeta(browseVerseKey, metaMap);
                    const rowIsAesthetic = browseVerseKey === "aesthetic" || browseVerseKey === "aesthetics";
                    const rowNativeTitle = rowIsAesthetic ? `✨ ${row.name || row.slug} ✨` : (row.name || row.slug);
                    const rowNativeTitleClass = `${rowMeta?.fontClass || ""}${rowIsAesthetic ? " main-aesthetic-verse-label main-aesthetic-verse-native-title" : ""}`.trim();
                    const comingSoon = isBrowseLibraryComingSoon(row);
                    const statusLabel = comingSoon
                      ? "Coming soon"
                      : row?.visibility === "invite_only"
                        ? "Invite only"
                        : row?.is_predefined
                          ? "Core verse"
                          : "Public";
                    const heroAsset = String(verseBrowseSearch || "").trim()
                      ? resolveBrowsePreviewAsset(row, rowMeta)
                      : resolveBrowseHeroAsset(rowMeta, row);
                    const heroStyle = heroAsset
                      ? { backgroundImage: `linear-gradient(180deg, rgba(4,5,8,0.18), rgba(4,5,8,0.88)), url(${heroAsset})` }
                      : { background: "linear-gradient(180deg, rgba(7,7,9,0.96), rgba(0,0,0,0.98))" };
                    return (
                      <article
                        key={`${shelf.key}-${row.verse_id}`}
                        className={`main-verse-library-card${comingSoon ? " is-coming-soon" : ""}`}
                      >
                        <button
                          type="button"
                          className="main-verse-library-cardMedia"
                          style={heroStyle}
                          onClick={() => {
                            if (comingSoon) return;
                            openVersePreview(row.slug);
                          }}
                          aria-label={`Preview ${row.name || row.slug}`}
                          disabled={comingSoon}
                        >
                          <span className="main-verse-library-cardBadgeRow">
                            <span className="main-verse-library-cardBadge">{resolveLibraryMetadataLabel(row)}</span>
                            <FoundingBadge foundingAt={foundingAtOf(row)} />
                            <span className={`main-verse-library-cardStatus${comingSoon ? " is-coming-soon" : ""}`}>{statusLabel}</span>
                          </span>
                        </button>
                        <div className="main-verse-library-cardBody">
                          <div className="main-verse-library-cardCopy">
                            <strong className={rowNativeTitleClass}>{rowNativeTitle}</strong>
                            <span>{row.tagline || row.description || NO_VERSE_DESCRIPTION}</span>
                          </div>
                          <div className="main-verse-library-cardFooter">
                            <small>{row.visibility === "invite_only" ? "Invite-only verse" : row.is_predefined ? "Platform verse" : "Public domain"}</small>
                            <button
                              type="button"
                              className="main-myverses-enterBtn"
                              onClick={() => {
                                if (comingSoon) return;
                                openVersePreview(row.slug);
                              }}
                              disabled={comingSoon}
                            >
                              {comingSoon ? "Coming soon" : "Preview"}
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

        {creatorFlowOpen ? (
          <VerseGenerateFlow
            returnFocus={() => document.querySelector('[data-tutorial-anchor="verse-hub-create"]')}
            onClose={() => setCreatorFlowOpen(false)}
            onOpenOutreachDrafts={outreachEnabled ? () => setOutreachPanelOpen(true) : null}
          />
        ) : null}
        {outreachEnabled && outreachPanelOpen ? <OutreachDraftsPanel onClose={() => setOutreachPanelOpen(false)} /> : null}
      </section>
    );
  }

  return (
    <section
      className={`main-section main-verses-section${verseBrowseMode ? " is-browse" : ""}${browseModeTransitioning ? " is-browse-transitioning" : ""}${tabTransitioning ? " is-tab-transitioning" : ""}${isTabletVersesLayout ? " is-tablet-layout" : ""}${emptyOwnedShowcase ? " is-empty-owned-showcase" : ""}`}
      data-tutorial-anchor="verse-hub"
    >
      <div className="main-section-head main-verse-hub-head">
        <h2 className={`main-verse-hub-title${isOwnedVersesTab ? " is-personalized" : ""}${activeIsAesthetic && verseBrowseMode ? " main-aesthetic-verse-label main-aesthetic-verse-native-title" : ""}`}>{headerTitle}</h2>
        {!verseBrowseMode ? (
          <div className="main-verse-hub-subrow">
            <div className="main-verse-hub-tabs" data-tutorial-anchor="verse-hub-tabs">
              <button
                type="button"
                className={`main-verse-hub-tab${hubTab === "discover" ? " is-active" : ""}`}
                onClick={() => setHubTab("discover")}
              >
                Joined
              </button>
              <button
                type="button"
                className={`main-verse-hub-tab${hubTab === "myVerses" ? " is-active" : ""}`}
                onClick={() => setHubTab("myVerses")}
              >
                My Verses
              </button>
            </div>
            {outreachEnabled ? (
              <button
                type="button"
                className="main-verse-createBtn main-verse-outreachBtn"
                data-testid="outreach-drafts-open"
                onClick={() => setOutreachPanelOpen(true)}
              >
                <span>Outreach drafts</span>
              </button>
            ) : null}
            <button
              type="button"
              className="main-verse-createBtn"
              data-tutorial-anchor="verse-hub-create"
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
          {myVersesError ? <p role="alert">{myVersesError} <button type="button" onClick={fetchMyVerses}>Retry</button></p> : null}
          {loadingMyVerses ? (
            <div className="main-inline-loader is-verse-center"><LoadingState compact label="Loading your verses" /></div>
          ) : (
            <div className="main-myverses-group">
              {ownedCarousel.length === 0 ? (
                <div className="main-myverses-showcaseGrid is-empty" data-tutorial-anchor="verse-hub-yours">
                  <div className="main-verse-hero-column is-owned-showcase is-empty-showcase">
                    <div className="main-hero-shell">
                      <article className="main-hero-box is-owned-showcase is-empty-showcase" aria-label="Empty verse showcase">
                        <div className="main-myverses-emptyShowcaseMessage">
                          <strong>You don’t have any verses, create one.</strong>
                        </div>
                      </article>
                    </div>
                  </div>

                  <aside className="main-myverses-showcaseRail is-empty">
                    <article className="main-myverses-showcaseInfoCard is-empty">
                      <span className="main-myverses-showcaseLabel">Verse details</span>
                      <div className="main-myverses-showcaseInfoHead">
                        <h3>{nonBrowseHeaderTitle}</h3>
                        <p>Build your first verse and its hero, background, description, and stats will appear here.</p>
                      </div>
                      <p className="main-myverses-showcaseDescription">Create a verse to turn this rail into your active showcase panel.</p>
                      <div className="main-myverses-showcaseStatsBlock">
                        <span className="main-myverses-showcaseSubLabel">Stats</span>
                      <div className="main-myverses-showcaseStats">
                        <p><span>Members</span><strong>0</strong></p>
                        <p><span>Rooms</span><strong>0</strong></p>
                        <p><span>Public likes</span><strong>0</strong></p>
                        <p><span>Activity</span><strong>None yet</strong></p>
                      </div>
                      </div>
                    </article>
                  </aside>
                </div>
              ) : (
                <div className="main-myverses-showcaseGrid" data-tutorial-anchor="verse-hub-yours">
                  <div className="main-verse-hero-column is-owned-showcase">
                    {!activeOwnedVerse ? (
                      <div className="main-empty-state">
                        <p>No owned verse available.</p>
                      </div>
                    ) : (
                      <div className="main-hero-shell">
                          <button type="button" className="main-hero-nav-btn is-left" onClick={() => stepCarousel(-1)} aria-label="Previous verse">
                            <ChevronLeft size={18} />
                          </button>

                          <article
                            className="main-hero-box is-owned-showcase"
                            style={activeOwnedVerse.accentColor ? { "--my-verse-accent": activeOwnedVerse.accentColor } : undefined}
                            onPointerDown={beginHeroSwipe}
                            onPointerMove={moveHeroSwipe}
                            onPointerUp={endHeroSwipe}
                            onPointerCancel={cancelHeroSwipe}
                            onWheel={wheelHeroCarousel}
                            onKeyDown={handleHeroKeyDown}
                            tabIndex={0}
                            aria-label="My verses carousel"
                          >
                            {heroVisualState.previous ? (
                              <span
                                key={`hero-prev-${heroVisualState.previous}`}
                                className={`main-hero-media-layer is-previous${heroVisualState.transitioning ? " is-fading" : ""}`}
                                style={{
                                  backgroundImage: `url(${heroVisualState.previous})`,
                                  backgroundPosition: activeOwnedVerse.showcaseHeroImagePosition,
                                }}
                              />
                            ) : null}
                            {heroVisualState.current ? (
                              <span
                                key={`hero-current-${heroVisualState.current}`}
                                className={`main-hero-media-layer is-current${heroVisualState.currentVisible ? " is-visible" : ""}`}
                                style={{
                                  backgroundImage: `url(${heroVisualState.current})`,
                                  backgroundPosition: activeOwnedVerse.showcaseHeroImagePosition,
                                }}
                              />
                            ) : null}
                            <button
                              type="button"
                              className={`main-hero-fav-btn${favouritesSet.has(`verse:${activeOwnedVerse.verse_id}`) ? " is-active" : ""}`}
                              aria-label={`${favouritesSet.has(`verse:${activeOwnedVerse.verse_id}`) ? "Unfavourite" : "Favourite"} ${activeOwnedVerse.showcaseTitle}`}
                              aria-pressed={favouritesSet.has(`verse:${activeOwnedVerse.verse_id}`)}
                              disabled={updatingVerse.startsWith("favourite:")}
                              onPointerDown={event => event.stopPropagation()}
                              onClick={event => { event.stopPropagation(); void toggleFavourite(ownedVerseKey, activeOwnedVerse.verse_id); }}
                            >
                              <Star size={30} fill={favouritesSet.has(`verse:${activeOwnedVerse.verse_id}`) ? "currentColor" : "none"} />
                            </button>
                            <span className="main-myverses-showcaseHeroShade" />
                            <div className="main-myverses-showcaseHeroOverlay">
                              {isTabletVersesLayout ? (
                                <>
                                  <div className="main-hero-title-overlay main-myverses-tabletTitleOverlay">
                                    <h3 className={ownedNativeTitleClass}>{ownedNativeTitle}</h3>
                                    <button
                                      type="button"
                                      className="main-enter-verse-btn main-myverses-overlayEnterBtn"
                                      onClick={() => navigateToOwnedVerse(navigate, activeOwnedVerse)}
                                    >
                                      Enter verse
                                    </button>
                                  </div>

                                  <aside className="main-hero-description-overlay main-myverses-tabletStatsOverlay">
                                    {activeOwnedVerse.showcaseTagline ? (
                                      <p className="main-myverses-tabletTagline">{activeOwnedVerse.showcaseTagline}</p>
                                    ) : null}
                                    <p className="main-myverses-tabletDescription">{activeOwnedVerse.showcaseDescription}</p>
                                    <div className="main-hero-description-stats main-myverses-tabletStatsList">
                                      {activeOwnedVerse.showcaseStats.map((row) => (
                                        <p key={`${activeOwnedVerse.verse_id}-${row.id}`}>
                                          <span>{row.label}</span>
                                          <strong>{row.value}</strong>
                                        </p>
                                      ))}
                                    </div>
                                  </aside>
                                </>
                              ) : (
                                <>
                                  <div className="main-myverses-showcaseHeroTitleWrap">
                                    <h3 className={ownedNativeTitleClass}>{ownedNativeTitle}</h3>
                                  </div>
                                  <div className="main-myverses-showcaseHeroActionRow">
                                    <button
                                      type="button"
                                      className="main-enter-verse-btn main-myverses-overlayEnterBtn"
                                      onClick={() => navigateToOwnedVerse(navigate, activeOwnedVerse)}
                                    >
                                      Enter verse
                                    </button>
                                  </div>
                                </>
                              )}
                            </div>
                          </article>

                          <button type="button" className="main-hero-nav-btn is-right" onClick={() => stepCarousel(1)} aria-label="Next verse">
                            <ChevronRight size={18} />
                          </button>
                        </div>
                    )}
                  </div>

                  {activeOwnedVerse && !isTabletVersesLayout ? (
                    <aside className="main-myverses-showcaseRail" key={`owned-rail-${activeOwnedVerse.verse_id}`}>
                      <article className="main-myverses-showcaseInfoCard">
                        <span className="main-myverses-showcaseLabel">Verse details</span>
                        <div className="main-myverses-showcaseInfoHead">
                          <h3 className={ownedNativeTitleClass}>{ownedNativeTitle}</h3>
                          {activeOwnedVerse.showcaseTagline ? (
                            <p>{activeOwnedVerse.showcaseTagline}</p>
                          ) : null}
                        </div>
                        <p className="main-myverses-showcaseDescription">{activeOwnedVerse.showcaseDescription}</p>
                        <div className="main-myverses-showcaseStatsBlock">
                          <span className="main-myverses-showcaseSubLabel">Stats</span>
                          <div className="main-myverses-showcaseStats">
                            {activeOwnedVerse.showcaseStats.map((row) => (
                              <p key={`${activeOwnedVerse.verse_id}-${row.id}`}>
                                <span>{row.label}</span>
                                <strong>{row.value}</strong>
                              </p>
                            ))}
                          </div>
                        </div>
                      </article>
                    </aside>
                  ) : null}
                </div>
              )}
            </div>
          )}
        </div>
      ) : null}

      {isTabletVersesLayout && hubTab === "myVerses" && !verseBrowseMode ? (
        <>
          <div className={`main-verse-rec-tablet-fab-shell${tabletRecommendationsOpen ? " is-hidden" : ""}`}>
            <button
              type="button"
              className="main-verse-rec-tablet-fab"
              onClick={() => setTabletRecommendationsOpen(true)}
              aria-label="Open recommendations panel"
              data-tutorial-anchor="verse-hub-library"
            >
              <ChevronRight size={18} />
            </button>
          </div>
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
        </>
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
                data-tutorial-anchor="verse-hub-library"
              >
                <ChevronRight size={18} />
              </button>
            </div>
          ) : null}

          <div className="main-verse-hub-grid">
        <div className="main-verse-hero-column" data-tutorial-anchor="verse-hub-yours">
          {!activeVerse ? (
            <div className="main-empty-state" data-tutorial-anchor="verse-hub-empty">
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
                data-tutorial-anchor="verse-card"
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
                        onClick={() => toggleLike(activeVerse)}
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
                  onClick={() => toggleFavourite(activeVerseKey, activeFavouriteVerseId)}
                  aria-pressed={activeFavourited}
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

        </>
      ) : null}

      {creatorFlowOpen ? (
        <VerseGenerateFlow
          returnFocus={() => document.querySelector('[data-tutorial-anchor="verse-hub-create"]')}
          onClose={() => setCreatorFlowOpen(false)}
          onOpenOutreachDrafts={outreachEnabled ? () => setOutreachPanelOpen(true) : null}
        />
      ) : null}
      {outreachEnabled && outreachPanelOpen ? <OutreachDraftsPanel onClose={() => setOutreachPanelOpen(false)} /> : null}
    </section>
  );
}

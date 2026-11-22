import { verseEntryIdentity } from "../../verses/verseEntryPresentation.js";
import VerseDescription from '../engagement/VerseDescription.jsx';
import VerseFavouriteIcon from '../components/VerseFavouriteIcon.jsx';
import VerseDetailSheetContent, { VERSE_DETAIL_TITLE_ID } from '../verses/VerseDetailSheetContent.jsx';
import NativeVerseTitle from '../feed/NativeVerseTitle.jsx';
import { buildDeepLinkOrigin, rememberDeepLinkOrigin, DEEP_LINK_RESTORE_STATE_KEY } from '../utils/deepLinkReturn.js';
import { restoreElementScroll } from '../../platform/restoreElementScroll.js';
import { verseDisplayName, verseDescription, verseDisplayPacket, NO_VERSE_DESCRIPTION } from '../utils/verseDisplay.js';
import { likeVerseEngagement } from '../engagement/useVerseEngagement.js';
import VerseEngagementActions from '../engagement/VerseEngagementActions.jsx';
import VerseCardTapArea from '../engagement/VerseCardTapArea.jsx';
import useBackgroundRefresh from '../../components/discussion/useBackgroundRefresh.js';
import { confirmRora, failRora } from '../../platform/confirmRora.js';
// SELF-VERSE REBUILD — Phase 1 Boundary Banner
// Owner: mixed (predefined catalog + self-verse owned-list rendering)
// Policy: Main-hub Verses section. Browse/discover/featured rails run through the predefined `verseMetadataRegistry`; the "My Verses" rail pulls owned self verses via `/verses/mine?scope=owned`. Predefined and self-verse data are separated at the data-fetch layer, only co-rendered.
// Future-phase repair: Phase 7 (main-system instance-aware logic) — main-hub modernization that respects the boundary without UI churn.
// See: docs/self-verse-rebuild/phase-1/PHASE_1_OWNERSHIP_MAP.md

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useProtectedMedia } from "../../platform/useProtectedMedia.js";
import { resolveMediaUrl } from "../../blocks/features/showcase/showcaseMedia.js";
import { createPortal } from "react-dom";
import FoundingBadge from "../../components/FoundingBadge.jsx";
import { foundingAtOf } from "../../components/foundingMarker.js";
import { toLayoutLength } from "../../displayScale/displayScale.js";
import { BadgeCheck, ChevronDown, ChevronLeft, ChevronRight, Crown, Heart, LibraryBig, ListFilter, Plus, Settings, Settings2, SquarePen } from "lucide-react";
import toast from "react-hot-toast";
import { useLocation, useNavigate } from "react-router";
import axios from "../../axios.jsx";
import LoadingState from "../../components/LoadingState.jsx";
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
import { recoveryOwner } from "../../platform/browserRecovery.js";
import { catalogInviteOnly, buildDiscoverShelves, catalogPage, catalogQuery, mergeCatalogRows } from "../utils/verseCatalog.js";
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
import { fetchOutreachCapability } from "../../draftPreview/outreach/outreachApi.js";
import OutreachDraftsPanel from "../../draftPreview/outreach/OutreachDraftsPanel.jsx";
import "../../draftPreview/outreach/outreach.css";
import { cachedGet, resourceCache } from "../../platform/resourceCache.js";
import { nativeSessionBoundary } from "../../platform/sessionBoundary.js";

// Shared with the verse preview overlay so both "before you enter" surfaces show
// the same long-form copy (see verseMetadata.js).
const PLACEHOLDER_VERSE_DESCRIPTIONS = VERSE_RICH_DESCRIPTIONS;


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
  const instanceScoped = verseId != null;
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
    isDefault: typeof row.isDefault === 'boolean' ? row.isDefault : explicitDefault || (Number.isFinite(defaultVerseId) && defaultVerseId > 0
      ? verseId === defaultVerseId
      : explicitlyPredefined && !!key && key === normalizeVerseKey(options.defaultVerse)),
    favourited: typeof row.isFavourite === 'boolean' ? row.isFavourite : explicitFavourite || (instanceScoped
      ? favouriteVerseIds.has(verseId)
      : favouriteVerses.has(key)),
  };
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
  navigate(path, Number.isFinite(verseId) && verseId > 0 ? { state: {
    verseId, verseEntry: verseEntryIdentity(verse),
  } } : undefined);
}

function isBrowseLibraryComingSoon(row) {
  if (!row?.is_predefined) return false;
  return isComingSoonVerse(resolveBrowseLibraryVerseKey(row));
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
  }, [shelf.key]);

  // Appending catalog pages must not reset the reader's current slide.
  useEffect(() => { setActiveIndex(index => Math.min(index, Math.max(0, slideCount - 1))); }, [slideCount]);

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

// Release 2.2.19g (owner: "why the hero image is not showing in owned verses"). A
// private Verse's pictures are API routes that need the person's session, which a
// CSS url() in the app cannot send. This draws the card art through the same
// protected-media loader Overview uses (on the web it is the plain URL, no work).
// A hero without its own picture is plain black: no stand-in art or tint.
function VerseHeroBackdrop({ image, className, children, ...rest }) {
  const media = useProtectedMedia(image ? resolveMediaUrl(image) : "");
  const usable = image && media.state === "ready" && media.url ? media.url : "";
  const style = usable
    ? { backgroundImage: `linear-gradient(180deg, rgba(4,5,8,0.14), rgba(4,5,8,0.88)), url(${usable})` }
    : { background: "#000" };
  return <div className={className} style={style} {...rest}>{children}</div>;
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
      verseRow?.description
      || showcase.description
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
// Refinement list 02 A7: the hub, its card metadata (the heroes), the likes and
// the owned list are also kept in the account's resource cache
// (platform/resourceCache.js): persisted, so the first frame after a cold start
// shows the hub as last seen, and read again at most once per 5 minutes (with
// If-None-Match), or at once on a hub change this screen hears of.
const HUB_KEY = "verses.hub";
const META_KEY = "verses.metadata";
const LIKES_KEY = "verses.likes";
const OWNED_KEY = "verses.owned";
const OUTREACH_KEY = "verses.outreachCapability";
// Whether this person sees the outreach controls (the server decides; every
// outreach route checks again, so this only shows or hides). Kept with the hub
// (list 02 A7): asked again at most once per 5 minutes.
function useCachedOutreachCapability(userId) {
  const [enabled, setEnabled] = useState(() => resourceCache.data(userId, OUTREACH_KEY) === true);
  useEffect(() => {
    if (!userId || !resourceCache.due(userId, OUTREACH_KEY)) return undefined;
    let live = true;
    void fetchOutreachCapability().then((value) => {
      if (!live) return;
      setEnabled(value);
      resourceCache.put(userId, OUTREACH_KEY, value === true);
    });
    return () => { live = false; };
  }, [userId]);
  return enabled;
}
// A join, a leave or an own Verse change anywhere in the app (the API client
// rings VERSE_HUB_CHANGED) makes the hub due, even while this screen is closed.
if (typeof window !== "undefined") {
  window.addEventListener(VERSE_HUB_CHANGED, () => resourceCache.invalidate("verses.", nativeSessionBoundary.account()));
}
function rememberedHubFor(userId) {
  if (userId != null && hubMemory.userId === String(userId) && hubMemory.hub) return hubMemory;
  const cached = resourceCache.data(userId, HUB_KEY);
  return cached?.hub ? { userId: String(userId), hub: cached.hub, favourites: cached.favourites || [], favouriteOrder: cached.favouriteOrder || [] } : null;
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

  const hubStageRef = useRef(null);
  const restoredHubRef = useRef(null);
  const bindHubStage = useCallback((node) => {
    hubStageRef.current = node;
    if (!node) return undefined;
    const restore = location.state?.[DEEP_LINK_RESTORE_STATE_KEY];
    const key = `${location.key}:${user?.id}:${restore?.createdAt}`;
    if (restore?.scrollOwner !== 'verseHub' || restore.accountId !== String(user?.id || '')
      || Date.now() - restore.createdAt > 10000
      || (restoredHubRef.current?.key === key && restoredHubRef.current.node !== node)) return undefined;
    restoredHubRef.current = { key, node };
    const cancel = restoreElementScroll(node, restore.scrollY);
    return () => { cancel(); hubStageRef.current = null; };
  }, [location.key, location.state, user?.id]);

  const [metaMap, setMetaMap] = useState(() => mergeVerseMetadata(resourceCache.data(user?.id, META_KEY) || undefined));
  const [rememberedHub] = useState(() => rememberedHubFor(user?.id));
  const [hub, setHub] = useState(() => rememberedHub?.hub || {
    joined: [],
    recommended: [],
    directory: [],
    buckets: { likelyNext: [], friendRelevant: [], trending: [] },
    hiddenRecommendations: [],
    settingsContext: {},
  });
  const [likesSet, setLikesSet] = useState(() => new Set(resourceCache.data(user?.id, LIKES_KEY) || []));
  const [, setPendingLikesSet] = useState(new Set());
  const pendingLikeKeysRef = useRef(new Set());
  const [favouritesSet, setFavouritesSet] = useState(() => new Set(rememberedHub?.favourites || []));
  const [favouriteOrder, setFavouriteOrder] = useState(() => rememberedHub?.favouriteOrder || []);
  const [loadingHub, setLoadingHub] = useState(() => !rememberedHub);
  const [hubError, setHubError] = useState("");
  const [focusVerseKey, setFocusVerseKey] = useState("");
  const [updatingVerse, setUpdatingVerse] = useState("");

  const [browseVerses, setBrowseVerses] = useState([]);
  const [libraryShelves, setLibraryShelves] = useState([]);
  const [browseStatsMap, setBrowseStatsMap] = useState({});
  const [browseIndex, setBrowseIndex] = useState(0);
  const [loadingBrowse, setLoadingBrowse] = useState(false);
  const [browseError, setBrowseError] = useState('');
  const [browseNextOffset, setBrowseNextOffset] = useState(null);
  const browseRequest = useRef(0);
  const browseAbort = useRef(null);
  const browsePageState = useRef({ rows: [], offset: 0 });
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
  const outreachEnabled = useCachedOutreachCapability(user?.id);
  const [outreachPanelOpen, setOutreachPanelOpen] = useState(false);

  // ── My Verses tab ──
  const [hubTab, setHubTab] = useState("discover"); // "myVerses" | "discover"
  const [myVerses, setMyVerses] = useState(() => ({ owned: resourceCache.data(user?.id, OWNED_KEY) || [] }));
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
  const fetchMyVerses = useCallback(async ({ force = false } = {}) => {
    const userId = user?.id;
    if (!userId) return;
    // Fresh in the cache (list 02 A7): nothing to read.
    if (!force && !resourceCache.due(userId, OWNED_KEY)) return;
    const request = ++ownedRequestRef.current;
    const current = () => request === ownedRequestRef.current && userId === userIdRef.current;
    if (!resourceCache.peek(userId, OWNED_KEY)) setLoadingMyVerses(true);
    setMyVersesError("");
    try {
      const answer = await cachedGet(axios, "/verses/mine", { params: { scope: "owned" }, etag: resourceCache.peek(userId, OWNED_KEY)?.etag });
      if (answer.status === 304) { resourceCache.touch(userId, OWNED_KEY); return; }
      const owned = Array.isArray(answer.data?.owned) ? answer.data.owned : [];
      if (current()) {
        setMyVerses({ owned });
        resourceCache.put(userId, OWNED_KEY, owned, { etag: answer.etag });
      }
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

  // Card heroes come from this metadata. A failed read keeps what is already
  // shown (never the empty built-in set) and is retried by the next good hub load.
  const metadataFailedRef = useRef(false);
  const loadMetadata = useCallback(async ({ force = false } = {}) => {
    const userId = user?.id;
    if (!force && !resourceCache.due(userId, META_KEY)) return;
    try {
      const answer = await cachedGet(axios, "/rora/main/verses/metadata", { etag: resourceCache.peek(userId, META_KEY)?.etag });
      metadataFailedRef.current = false;
      if (answer.status === 304) { resourceCache.touch(userId, META_KEY); return; }
      setMetaMap(mergeVerseMetadata(answer.data?.metadata || {}));
      resourceCache.put(userId, META_KEY, answer.data?.metadata || {}, { etag: answer.etag });
    } catch {
      metadataFailedRef.current = true;
    }
  }, [user?.id]);

  const loadLikes = useCallback(async ({ force = false } = {}) => {
    const userId = user?.id;
    if (!force && !resourceCache.due(userId, LIKES_KEY)) return;
    try {
      const answer = await cachedGet(axios, "/rora/main/verses/likes", { etag: resourceCache.peek(userId, LIKES_KEY)?.etag });
      if (answer.status === 304) { resourceCache.touch(userId, LIKES_KEY); return; }
      const likes = (answer.data?.likes || []).map((row) => {
        const verseId = positiveVerseId(row);
        return verseId != null ? `verse:${verseId}` : normalizeVerseKey(row.verse_key);
      }).filter(Boolean);
      setLikesSet(new Set(likes));
      resourceCache.put(userId, LIKES_KEY, likes, { etag: answer.etag });
    } catch { /* recommendation rows can still hydrate viewerLiked */ }
  }, [user?.id]);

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

  const loadHub = useCallback(async ({ force = false } = {}) => {
    if (favouritePendingRef.current?.userId === user?.id) return;
    const userId = user?.id;
    if (!userId) return;
    const hasRequestedFocus = !!(
      verseHubIntent?.verseId || verseHubIntent?.slug || verseHubIntent?.verseKey
    );
    // Shown from the cache and checked within 5 minutes (list 02 A7): no read.
    const cachedHub = resourceCache.data(userId, HUB_KEY)?.hub || null;
    if (!force && hubHydratedRef.current && cachedHub && !resourceCache.due(userId, HUB_KEY)) {
      const nextFocus = pickFocus(cachedHub);
      setFocusVerseKey((prev) => (hasRequestedFocus ? nextFocus : (prev || nextFocus)));
      return;
    }
    const request = ++hubRequestRef.current;
    const current = () => request === hubRequestRef.current && userId === userIdRef.current;
    if (!hubHydratedRef.current) setLoadingHub(true);
    setHubError("");
    try {
      const etag = cachedHub && hubHydratedRef.current ? resourceCache.peek(userId, HUB_KEY)?.etag : null;
      const answer = await cachedGet(axios, "/rora/main/verses/hub", { etag });
      if (!current()) return;
      if (answer.status === 304) {
        resourceCache.touch(userId, HUB_KEY);
        const nextFocus = pickFocus(cachedHub);
        setFocusVerseKey((prev) => (hasRequestedFocus ? nextFocus : (prev || nextFocus)));
        return;
      }
      const res = { data: answer.data };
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
      if (metadataFailedRef.current) void loadMetadata();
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
      resourceCache.put(userId, HUB_KEY, { hub: nextHub, favourites: [...favs], favouriteOrder: nextFavouriteOrder }, { etag: answer.etag });
      const nextFocus = pickFocus(nextHub);
      setFocusVerseKey((prev) => (hasRequestedFocus ? nextFocus : (prev || nextFocus)));
    } catch (error) {
      if (current()) setHubError(error?.response?.data?.message || "Failed to load Verse Hub.");
    } finally {
      if (current()) setLoadingHub(false);
    }
  }, [user?.id, pickFocus, loadMetadata, verseHubIntent?.slug, verseHubIntent?.verseId, verseHubIntent?.verseKey]);

  const cancelBrowseRead = useCallback(() => {
    browseAbort.current?.abort(); browseRequest.current++;
  }, []);
  const loadBrowse = useCallback(async ({ append = false, background = false } = {}) => {
    browseAbort.current?.abort();
    const controller = new AbortController(); browseAbort.current = controller;
    const sequence = ++browseRequest.current;
    const owns = recoveryOwner(user?.id);
    const current = () => owns() && sequence === browseRequest.current && !controller.signal.aborted;
    if (!user?.id) return;
    let { rows, offset } = append ? browsePageState.current : { rows: [], offset: 0 };
    let shelves = [];
    if (offset === null) return;
    if (!append && !background) { setBrowseVerses([]); setBrowseStatsMap({}); }
    if (!background) { setLoadingBrowse(true); setBrowseError(''); setBrowseNextOffset(offset); }
    const params = catalogQuery(verseBrowseSearch, browseTemplateFilter);
    try {
      do {
        if (!background) browsePageState.current = { rows, offset };
        const response = await axios.get('/verses/discover', { params: { ...params, limit: 100, offset }, signal: controller.signal });
        if (!current()) return;
        const page = catalogPage(response.data, offset);
        shelves = page.shelves;
        rows = mergeCatalogRows(rows, page.rows); offset = page.nextOffset;
        if (!background) browsePageState.current = { rows, offset };
        if (!background) { setLibraryShelves(shelves); setBrowseVerses(rows); setBrowseNextOffset(offset); }
      } while (offset !== null);
      if (current()) { browsePageState.current = { rows, offset }; setLibraryShelves(shelves); setBrowseVerses(rows); setBrowseNextOffset(offset); setBrowseError(''); }
    } catch (error) {
      if (current() && !background) setBrowseError(error?.response?.data?.message || error.message || 'Could not load the Verse library. Try again.');
    } finally { if (current() && !background) setLoadingBrowse(false); }
  }, [user?.id, verseBrowseSearch, browseTemplateFilter]);

  useBackgroundRefresh(() => loadBrowse({ background: true }), Boolean(verseBrowseMode && user?.id && !loadingBrowse));

  // Own changes (a favourite, a like) are written to the cache at once (list 02
  // A7), so the hub opened again shows them; nothing is written before the hub
  // has its data.
  useEffect(() => {
    if (!user?.id || !hubHydratedRef.current || hubOwnerRef.current !== String(user.id)) return;
    resourceCache.update(user.id, HUB_KEY, () => ({ hub, favourites: [...favouritesSet], favouriteOrder }));
    if (hubMemory.userId === String(user.id)) {
      hubMemory.hub = hub;
      hubMemory.favourites = [...favouritesSet];
      hubMemory.favouriteOrder = favouriteOrder;
    }
  }, [hub, favouritesSet, favouriteOrder, user?.id]);
  useEffect(() => {
    if (user?.id) resourceCache.update(user.id, LIKES_KEY, () => [...likesSet]);
  }, [likesSet, user?.id]);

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
    // A hub change heard of (a join, a leave, an own edit) reads at once; the
    // app coming back reads only what is due (list 02 A7).
    const changed = () => {
      resourceCache.invalidate("verses.", user?.id);
      void fetchMyVerses({ force: true }); void loadHub({ force: true });
    };
    const refresh = () => { void fetchMyVerses(); void loadHub(); };
    const visible = () => { if (document.visibilityState === "visible") refresh(); };
    window.addEventListener(VERSE_HUB_CHANGED, changed);
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", visible);
    return () => {
      window.removeEventListener(VERSE_HUB_CHANGED, changed);
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", visible);
    };
  }, [fetchMyVerses, loadHub, user?.id]);

  useEffect(() => {
    loadMetadata();
    loadLikes();
    loadHub();
  }, [loadHub, loadLikes, loadMetadata]);

  useEffect(() => {
    if (!verseBrowseMode) return undefined;
    // Search/filter on the intended server catalog, not on the currently loaded page.
    setBrowseVerses([]); setBrowseError(''); setLoadingBrowse(true);
    const timer = setTimeout(() => { void loadBrowse(); }, 180);
    return () => { clearTimeout(timer); cancelBrowseRead(); };
  }, [verseBrowseMode, loadBrowse, cancelBrowseRead]);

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
  const joinedVerseSet = useMemo(
    () => new Set((hub.joined || []).map((row) => normalizeVerseKey(row.verseType))),
    [hub.joined]
  );
  const joinedVerseIdentitySet = useMemo(
    () => new Set((hub.joined || []).map((row) => recommendationCandidateId(row)).filter(Boolean)),
    [hub.joined]
  );
  const activeJoined = positiveVerseId(activeVerse) ? joinedVerseIdentitySet.has(recommendationCandidateId(activeVerse)) : joinedVerseSet.has(activeVerseKey);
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
  const ownedCarousel = useMemo(() => {
    const ownedRows = Array.isArray(myVerses?.owned) ? [...myVerses.owned] : [];
    const showcases = ownedRows.map((row) => resolveOwnedShowcase(row));
    return sortVerseHubRows(showcases, {
      collection: "owned",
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
  const ownedNativeTitle = verseDisplayName(activeOwnedVerse);
  const ownedNativeTitleClass = `${ownedVerseMeta?.fontClass || ""}${ownedIsAesthetic ? " main-aesthetic-verse-label main-aesthetic-verse-native-title" : ""}`.trim();

  const previousOwned = useRef({ rows: ownedCarousel, index: ownedIndex });
  useLayoutEffect(() => {
    const previous = previousOwned.current;
    let next = ownedIndex;
    if (previous.rows !== ownedCarousel) {
      const id = positiveVerseId(previous.rows[previous.index]);
      const found = id ? ownedCarousel.findIndex(row => positiveVerseId(row) === id) : -1;
      next = found >= 0 ? found : Math.min(ownedIndex, Math.max(0, ownedCarousel.length - 1));
      if (next !== ownedIndex) setOwnedIndex(next);
    }
    previousOwned.current = { rows: ownedCarousel, index: next };
  }, [ownedCarousel, ownedIndex]);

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
  const browseNativeTitle = verseDisplayName(activeVerse, browseBaseTitle);
  const heroTitle = verseDisplayName(activeVerse, activeMeta?.displayName);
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
      failRora("This verse is in development. Coming soon.");
      return;
    }

    if (hubStageRef.current) rememberDeepLinkOrigin(buildDeepLinkOrigin(location, {
      scrollOwner: 'verseHub', accountId: user?.id, scrollY: hubStageRef.current.scrollTop,
    }));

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
  }, [navigate, resolveHubEventContext, location, user?.id]);

  const joinVerse = useCallback((verse) => {
    openVersePreview(verse.slug || recommendationVerseKey(verse), "library");
  }, [openVersePreview]);

  const toggleLike = useCallback(async (verse, { want } = {}) => {
    const key = recommendationVerseKey(verse);
    const stateKey = recommendationLikeStateKey(verse);
    const request = recommendationLikeRequest(verse);
    if (!key || !stateKey || !request.url || pendingLikeKeysRef.current.has(stateKey)) return;

    const verseId = positiveVerseId(verse);
    if (verseId) {
      // Release 2.2.18 (owner item 21): the heart moves at once; the shared engagement store sends one request at a
      // time and settles it, and a refusal puts the heart back. 2.2.19l: the Verse overlay's heart says which way
      // (`want`, from the store's own state), so it never toggles against a stale Hub row.
      const wanted = typeof want === 'boolean' ? want : !likesSet.has(stateKey);
      setLikesSet(current => updateRecommendationLikeSet(current, verse, wanted));
      try {
        const outcome = await likeVerseEngagement(user?.id, verseId, { want: wanted });
        if (outcome?.item) setLikesSet(current => updateRecommendationLikeSet(current, verse, outcome.item.stats?.viewerLiked === true));
        if (outcome?.result === 'checked') confirmRora('Like status checked');
      } catch (error) {
        setLikesSet(current => updateRecommendationLikeSet(current, verse, !wanted));
        toast.error(error.message);
      }
      return;
    }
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
  }, [likesSet, user?.id]);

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

    const currentRow = [...(myVerses.owned || []), ...(hub.joined || []), ...(hub.directory || []), ...browseVerses]
      .find(row => hasVerseId ? positiveVerseId(row) === numericVerseId : normalizeVerseKey(row.verseType || row.verseKey || row.template_key) === key);
    const wasFavourite = typeof currentRow?.isFavourite === 'boolean' ? currentRow.isFavourite : favouritesSet.has(preferenceKey);
    const requestedFavourite = !wasFavourite;
    const previousOrder = [...favouriteOrder];
    const updateRow = (row, favourited, timestamps) => {
      const rowId = positiveVerseId(row);
      const rowKey = normalizeVerseKey(row?.verseType || row?.verseKey || row?.template_key || row?.slug);
      const matches = hasVerseId ? rowId === numericVerseId : rowKey === key;
      return matches ? {
        ...row,
        favouritedAt: favourited ? (timestamps?.[`verse:${rowId}`] ?? timestamps?.[`predefined:${rowKey}`] ?? (wasFavourite ? row.favouritedAt : null) ?? null) : null,
        isFavourite: favourited,
        isFavorite: favourited,
        is_favourite: favourited,
        is_favorite: favourited,
      } : row;
    };
    const applyLocalFavourite = (favourited, order, timestamps) => {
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
        joined: (current.joined || []).map((row) => updateRow(row, favourited, timestamps)),
        directory: (current.directory || []).map((row) => updateRow(row, favourited, timestamps)),
      }));
      setBrowseVerses((current) => (current || []).map((row) => updateRow(row, favourited, timestamps)));
      setMyVerses((current) => ({
        ...current,
        owned: (current.owned || []).map((row) => updateRow(row, favourited, timestamps)),
      }));
      setPhoneDetail((current) => current ? updateRow(current, favourited, timestamps) : current);
      setPhoneActions((current) => current ? updateRow(current, favourited, timestamps) : current);
    };

    setUpdatingVerse(pendingKey);
    try {
      const res = await axios.post("/rora/main/verses/favourite", {
        verseType: key,
        favourited: requestedFavourite,
        ...(hasVerseId ? { verseId: numericVerseId } : {}),
      });
      if (userId !== userIdRef.current) return;
      hubRequestRef.current++;
      if (typeof res.data?.favourited !== 'boolean') throw new Error('Favourite update was not confirmed.');
      const isFav = res.data.favourited;
      const serverOrder = Array.isArray(res.data?.favouriteVerseOrder)
        ? mergeFavouriteOrder(res.data.favouriteVerseOrder)
        : (isFav
          ? [preferenceKey, ...previousOrder.filter((value) => value !== preferenceKey)]
          : previousOrder.filter((value) => value !== preferenceKey));
      applyLocalFavourite(isFav, serverOrder, res.data?.favouriteVerseTimestamps);
      if (isFav) confirmRora("Favourited");
    } catch {
      if (userId !== userIdRef.current) return;
      failRora("Could not update favourite.");
    } finally {
      if (favouritePendingRef.current === pending) {
        favouritePendingRef.current = null;
        if (userId === userIdRef.current) {
          setUpdatingVerse("");
          notifyVerseHubChanged();
        }
      }
    }
  }, [favouriteOrder, favouritesSet, myVerses.owned, hub.joined, hub.directory, browseVerses]);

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
                    joinDisabled={false}
                    joinLabel="Preview"
                    onEnter={(row) => enterVerse(row, { ui: "card", bucket, rank })}
                    enterDisabled={false}
                    enterLabel="Enter"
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
          <NativeVerseTitle as="h3" packet={verseDisplayPacket(activeVerse)}>{browseNativeTitle}</NativeVerseTitle>
          <VerseDescription as="p" verse={activeVerse} />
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

  const browseLibraryShelves = useMemo(() => buildDiscoverShelves(browseVerses, libraryShelves), [browseVerses, libraryShelves]);
  const catalogReadState = <div className="main-catalog-read-state">
    {browseError ? <p role="alert">{browseError} <button type="button" onClick={() => loadBrowse({ append: true })}>Try again</button></p> : null}
    {loadingBrowse && browseVerses.length > 0 ? <p role="status">Loading more verses…</p> : null}
    {!loadingBrowse && !browseError && browseNextOffset !== null ? <button type="button" onClick={() => loadBrowse({ append: true })}>Load more verses</button> : null}
  </div>;
  const emptyOwnedShowcase = hubTab === "myVerses" && !verseBrowseMode && !loadingMyVerses && ownedCarousel.length === 0;

  const browseTemplateOptions = useMemo(() => {
    const values = new Map(
      [...Object.entries(RECIPE_LABELS).map(([recipeKey, label]) => [`recipe:${recipeKey}`, `${label} recipe`]), ["section:public", "Public"], ["section:invite_only", "Invite-only"], ["section:first_generation", "First generation verses"]]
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

    // One action model feeds both the overflow action sheet and the detail
    // sheet, so phone actions always map to the real VersesSection handlers.
    const buildVerseActions = (descriptor) => {
      if (!descriptor) return [];
      const key = descriptor.verseKey;
      const favouritePreferenceKey = descriptor.favouriteVerseId ? `verse:${descriptor.favouriteVerseId}` : key;
      const out = [{ key: 'open', label: descriptor.joined ? 'Enter' : 'Preview', variant: 'primary',
        unavailable: descriptor.joined && descriptor.comingSoon,
        onClick: () => descriptor.joined ? enterVerse(descriptor.raw, { ui: 'sheet' })
          : openVersePreview(descriptor.raw?.slug || key, descriptor.kind === 'browse' ? 'library' : 'joined') }];
      if (descriptor.joined) {
        out.push({ key: 'preview', label: 'Preview', onClick: () => openVersePreview(descriptor.raw?.slug || key, 'joined') });
        out.push({ key: 'fav', label: descriptor.favourited ? 'Remove favourite' : 'Favourite',
          disabled: updatingVerse === `favourite:${favouritePreferenceKey}`,
          onClick: () => toggleFavourite(key, descriptor.favouriteVerseId) });
      }
      out.push({ key: 'like', label: likesSet.has(recommendationLikeStateKey(descriptor.raw)) ? 'Unlike' : 'Like', onClick: () => toggleLike(descriptor.raw) });
      if (descriptor.kind === 'rec') out.push({ key: 'dismiss', label: descriptor.raw?.isHiddenByUser ? 'Restore recommendation' : 'Not interested',
        onClick: () => toggleDismiss(descriptor.raw) });
      return out;
    };

    const renderPhoneHeroOverlays = (descriptor) => <>
      <div className="main-verses-mobile-card-status">
        {descriptor.isDefault ? <span className="main-verses-mobile-chip is-default">Default</span> : null}
        {descriptor.statusLabel ? <span className="main-verses-mobile-chip is-status">{descriptor.statusLabel}</span> : null}
      </div>
      {descriptor.joined ? <button type="button" className={`main-verses-mobile-favourite${descriptor.favourited ? ' is-on' : ''}`}
        onClick={() => toggleFavourite(descriptor.verseKey, descriptor.favouriteVerseId)}
        disabled={updatingVerse === `favourite:${descriptor.favouriteVerseId ? `verse:${descriptor.favouriteVerseId}` : descriptor.verseKey}`}
        aria-pressed={descriptor.favourited} aria-label={descriptor.favourited ? 'Unfavourite verse' : 'Favourite verse'}>
        <VerseFavouriteIcon active={descriptor.favourited} />
      </button> : null}
    </>;

    const renderPhoneCard = (descriptor, { onPrimary } = {}) => (
      <article key={`${descriptor.kind}-${descriptor.identityKey || descriptor.verseId || descriptor.verseKey}`}
        data-verse-id={descriptor.verseId || undefined} className="main-verses-mobile-card" data-tutorial-anchor="verse-card">
        <VerseHeroBackdrop className="main-verses-mobile-card-media" image={descriptor.heroImage}>
          {/* Release 2.2.18 (owner item 21): a double tap on the picture likes the Verse; one tap still opens it. */}
          <VerseCardTapArea verseId={descriptor.verseId || positiveVerseId(descriptor.raw)} className="main-verses-mobile-card-media-open"
            onOpen={() => { setPhoneActions(null); setPhoneDetail(descriptor); }} ariaLabel={`Open details for ${descriptor.title}`} />
          {renderPhoneHeroOverlays(descriptor)}
          <div className="main-verses-mobile-card-copy">
            <NativeVerseTitle as="strong" packet={verseDisplayPacket(descriptor.raw)}>{descriptor.title}</NativeVerseTitle>
            <VerseDescription verse={descriptor.raw} />
          </div>
        </VerseHeroBackdrop>
        <div className="main-verses-mobile-card-actions">
          <button type="button" className="main-verses-mobile-enter" onClick={onPrimary}
            aria-disabled={descriptor.joined && descriptor.comingSoon || undefined}>
            {descriptor.joined ? 'Enter' : 'Preview'}
          </button>
          <VerseEngagementActions verseId={descriptor.verseId || positiveVerseId(descriptor.raw)} verse={descriptor.raw} />
        </div>
      </article>
    );

    const renderJoinedCard = (row) => {
      const key = normalizeVerseKey(row.verseType || row.verseKey);
      const meta = getVerseMeta(key, metaMap);
      const isAesthetic = isAestheticVerseKey(key);
      const baseTitle = row.title || meta?.displayName || titleCaseVerse(key);
      const title = verseDisplayName(row, baseTitle);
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
        // Release 2.2.19k (owner: "the miss.ethereal verse hero doesnt show on the joined section"): a Showcase
        // Verse's hero is its showcase picture (hero_type "palette"), as Owned already reads it (2.2.19g).
        heroImage: row.showcase?.heroImageUrl || meta?.heroImageUrl || row.heroImageUrl || row.image || row.showcase?.backgroundImageUrl || null,
        description: verseDescription(row, PLACEHOLDER_VERSE_DESCRIPTIONS),
        joined: true,
        canFavourite: true,
        favourited: priorityState.favourited,
        liked: likesSet.has(recommendationLikeStateKey(row)),
        isDefault: priorityState.isDefault,
        comingSoon,
        raw: row,
      };
      return renderPhoneCard(descriptor, {
        onPrimary: () => enterVerse(row, { ui: "card" }),
      });
    };

    const renderRecCard = (entry) => {
      const { verse, verseKey: key, identityKey } = entry;
      const meta = getVerseMeta(recommendationTemplateKey(verse) || key, metaMap);
      const isAesthetic = isAestheticVerseKey(key);
      const baseTitle = verse.title || meta?.displayName || titleCaseVerse(key);
      const title = verseDisplayName(verse, baseTitle);
      const titleClass = `${meta?.fontClass || ""}${isAesthetic ? " main-aesthetic-verse-label main-aesthetic-verse-native-title" : ""}`.trim();
      const joined = positiveVerseId(verse) ? joinedVerseIdentitySet.has(identityKey) : joinedVerseSet.has(key);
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
        heroImage: verse.showcase?.heroImageUrl || meta?.heroImageUrl || verse.heroImageUrl || verse.image || verse.showcase?.backgroundImageUrl || null,
        description: verseDescription(verse, PLACEHOLDER_VERSE_DESCRIPTIONS),
        reasons,
        joined,
        canFavourite: joined,
        favourited: priorityState.favourited,
        isDefault: priorityState.isDefault,
        liked: likesSet.has(recommendationLikeStateKey(verse)),
        comingSoon,
        raw: verse,
      };
      return renderPhoneCard(descriptor, {
        onPrimary: () => (joined ? enterVerse(verse, { ui: "card" }) : activateRecommendationPreview(entry, { ui: "phone_card" })),
      });
    };

    const renderBrowseCard = (shelfKey, row) => {
      const key = resolveBrowseLibraryVerseKey(row);
      const meta = getVerseMeta(key, metaMap);
      const isAesthetic = key === "aesthetic" || key === "aesthetics";
      const baseTitle = row.name || row.slug;
      const title = verseDisplayName(row, baseTitle);
      const titleClass = `${meta?.fontClass || ""}${isAesthetic ? " main-aesthetic-verse-label main-aesthetic-verse-native-title" : ""}`.trim();
      const comingSoon = isBrowseLibraryComingSoon(row);
      const statusLabel = comingSoon
        ? "Coming soon"
        : catalogInviteOnly(row)
          ? "Invite only"
          : row?.join_mode === "link" ? "Link access"
          : row?.is_predefined
            ? "Core verse"
          : "Public";
      const verseId = positiveVerseId(row);
      const identityKey = recommendationCandidateId(row);
      const joined = verseId ? joinedVerseIdentitySet.has(identityKey) : joinedVerseSet.has(key);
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
        description: verseDescription(row, PLACEHOLDER_VERSE_DESCRIPTIONS),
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
        onPrimary: () => { if (joined) enterVerse(row, { ui: "card" }); else if (row.slug) openVersePreview(row.slug, "library"); },
      });
    };

    const renderOwnedCard = (showcase) => {
      const key = normalizeVerseKey(showcase.template_key || showcase.slug);
      const meta = getVerseMeta(key, metaMap);
      const isAesthetic = key === "aesthetic" || key === "aesthetics";
      const baseTitle = showcase.showcaseTitle || showcase.name || showcase.slug || "Your Verse";
      const title = verseDisplayName(showcase, baseTitle);
      const titleClass = `${meta?.fontClass || ""}${isAesthetic ? " main-aesthetic-verse-label main-aesthetic-verse-native-title" : ""}`.trim();
      const descriptor = {
        kind: "owned",
        joined: joinedVerseIdentitySet.has(recommendationCandidateId(showcase)),
        verseKey: key,
        verseId: positiveVerseId(showcase),
        favouriteVerseId: positiveVerseId(showcase),
        title,
        titleClass,
        heroImage: showcase.showcaseHeroImageUrl || showcase.showcaseBackgroundImageUrl || meta?.heroImageUrl || null,
        description: verseDescription(showcase, PLACEHOLDER_VERSE_DESCRIPTIONS),
        comingSoon: isComingSoonVerse(key),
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
        onPrimary: () => descriptor.joined ? enterVerse(showcase, { ui: "card" }) : openVersePreview(showcase.slug, "owned"),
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
            ref={bindHubStage}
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
                {catalogReadState}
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
                  ) : browseError && browseVerses.length === 0 ? null : browseLibraryShelves.length === 0 ? (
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
              loadingMyVerses && ownedCarousel.length === 0 ? (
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

        {/* Release 2.2.19l (owner, 20 Nov): the overlay is the Verse's picture to the bottom of the screen, its controls
            on the picture's top right, the title on the picture (VerseDetailSheetContent). No X: it closes by a swipe
            down, a tap outside it, or Back. */}
        <MobileBottomSheet
          open={!!phoneDetail}
          className="main-verse-detail-sheet"
          hideClose
          onClose={() => setPhoneDetail(null)}
          labelledBy={VERSE_DETAIL_TITLE_ID}
          labelledByContent
        >
          {phoneDetail ? (
            <VerseDetailSheetContent
              descriptor={phoneDetail}
              actions={buildVerseActions(phoneDetail)}
              Backdrop={VerseHeroBackdrop}
              verseId={phoneDetail.verseId || positiveVerseId(phoneDetail.raw)}
              liked={likesSet.has(recommendationLikeStateKey(phoneDetail.raw))}
              onLike={(want) => toggleLike(phoneDetail.raw, { want })}
              onClose={() => setPhoneDetail(null)}
            />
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
          {catalogReadState}
          {loadingBrowse && browseVerses.length === 0 ? (
            <div className="main-inline-loader is-verse-center"><LoadingState compact label="loading verse library" /></div>
          ) : browseError && browseVerses.length === 0 ? null : browseLibraryShelves.length === 0 ? (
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
                    const rowNativeTitle = verseDisplayName(row);
                    const rowNativeTitleClass = `${rowMeta?.fontClass || ""}${rowIsAesthetic ? " main-aesthetic-verse-label main-aesthetic-verse-native-title" : ""}`.trim();
                    const comingSoon = isBrowseLibraryComingSoon(row);
                    const statusLabel = comingSoon
                      ? "Coming soon"
                      : catalogInviteOnly(row)
                        ? "Invite only"
                        : row?.join_mode === "link" ? "Link access"
                        : row?.is_predefined
                          ? "Core verse"
                          : "Public";
                    const heroAsset = String(verseBrowseSearch || "").trim()
                      ? resolveBrowsePreviewAsset(row, rowMeta)
                      : resolveBrowseHeroAsset(rowMeta, row);
                    const heroStyle = heroAsset
                      ? { backgroundImage: `linear-gradient(180deg, rgba(4,5,8,0.18), rgba(4,5,8,0.88)), url(${heroAsset})` }
                      : { background: "#000" };
                    return (
                      <article
                        key={`${shelf.key}-${row.verse_id}`}
                        className={`main-verse-library-card${comingSoon ? " is-coming-soon" : ""}`}
                      >
                        <VerseCardTapArea
                          verseId={row.verse_id}
                          className="main-verse-library-cardMedia"
                          style={heroStyle}
                          onOpen={() => {
                            openVersePreview(row.slug);
                          }}
                          ariaLabel={`Preview ${row.name || row.slug}`}
                        >
                          <span className="main-verse-library-cardBadgeRow">
                            <span className="main-verse-library-cardBadge">{resolveLibraryMetadataLabel(row)}</span>
                            <FoundingBadge foundingAt={foundingAtOf(row)} />
                            <span className={`main-verse-library-cardStatus${comingSoon ? " is-coming-soon" : ""}`}>{statusLabel}</span>
                          </span>
                        </VerseCardTapArea>
                        <div className="main-verse-library-cardBody">
                          <div className="main-verse-library-cardCopy">
                            <NativeVerseTitle as="strong" packet={verseDisplayPacket(row)} className={rowNativeTitleClass}>{rowNativeTitle}</NativeVerseTitle>
                            <VerseDescription verse={row} />
                          </div>
                          <div className="main-verse-library-cardFooter">
                            <small>{catalogInviteOnly(row) ? "Invite-only verse" : row.join_mode === "link" ? "Link access" : row.is_predefined ? "Platform verse" : "Public domain"}</small>
                            <button
                              type="button"
                              className="main-myverses-enterBtn"
                              aria-disabled={comingSoon && joinedVerseIdentitySet.has(recommendationCandidateId(row)) || undefined}
                              onClick={() => {
                                if (joinedVerseIdentitySet.has(recommendationCandidateId(row))) enterVerse(row, { ui: "card" }); else openVersePreview(row.slug);
                              }}
                                >
                              {joinedVerseIdentitySet.has(recommendationCandidateId(row)) ? "Enter" : "Preview"}
                            </button>
                          </div>
                          <VerseEngagementActions verseId={row.verse_id} verse={row} />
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
          {loadingMyVerses && ownedCarousel.length === 0 ? (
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
                              <VerseFavouriteIcon size={30} active={favouritesSet.has(`verse:${activeOwnedVerse.verse_id}`)} />
                            </button>
                            <span className="main-myverses-showcaseHeroShade" />
                            <div className="main-myverses-showcaseHeroOverlay">
                              {isTabletVersesLayout ? (
                                <>
                                  <div className="main-hero-title-overlay main-myverses-tabletTitleOverlay">
                                    <NativeVerseTitle as="h3" packet={verseDisplayPacket(activeOwnedVerse)} className={ownedNativeTitleClass}>{ownedNativeTitle}</NativeVerseTitle>
                                    <button
                                      type="button"
                                      className="main-enter-verse-btn main-myverses-overlayEnterBtn"
                                      onClick={() => joinedVerseIdentitySet.has(recommendationCandidateId(activeOwnedVerse)) ? enterVerse(activeOwnedVerse, { ui: "card" }) : openVersePreview(activeOwnedVerse.slug, "owned")}
                                      aria-disabled={joinedVerseIdentitySet.has(recommendationCandidateId(activeOwnedVerse)) && isComingSoonVerse(ownedVerseKey) || undefined}
                                    >
                                      {joinedVerseIdentitySet.has(recommendationCandidateId(activeOwnedVerse)) ? "Enter" : "Preview"}
                                    </button>
                                  </div>

                                  <aside className="main-hero-description-overlay main-myverses-tabletStatsOverlay">
                                    {activeOwnedVerse.showcaseTagline ? (
                                      <p className="main-myverses-tabletTagline">{activeOwnedVerse.showcaseTagline}</p>
                                    ) : null}
                                    <VerseDescription as="p" className="main-myverses-tabletDescription" verse={activeOwnedVerse} />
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
                                    <NativeVerseTitle as="h3" packet={verseDisplayPacket(activeOwnedVerse)} className={ownedNativeTitleClass}>{ownedNativeTitle}</NativeVerseTitle>
                                  </div>
                                  <div className="main-myverses-showcaseHeroActionRow">
                                    <button
                                      type="button"
                                      className="main-enter-verse-btn main-myverses-overlayEnterBtn"
                                      onClick={() => joinedVerseIdentitySet.has(recommendationCandidateId(activeOwnedVerse)) ? enterVerse(activeOwnedVerse, { ui: "card" }) : openVersePreview(activeOwnedVerse.slug, "owned")}
                                      aria-disabled={joinedVerseIdentitySet.has(recommendationCandidateId(activeOwnedVerse)) && isComingSoonVerse(ownedVerseKey) || undefined}
                                    >
                                      {joinedVerseIdentitySet.has(recommendationCandidateId(activeOwnedVerse)) ? "Enter" : "Preview"}
                                    </button>
                                  </div>
                                </>
                              )}
                            </div>
                            <VerseEngagementActions verseId={activeOwnedVerse.verse_id} verse={activeOwnedVerse} />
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
                          <NativeVerseTitle as="h3" packet={verseDisplayPacket(activeOwnedVerse)} className={ownedNativeTitleClass}>{ownedNativeTitle}</NativeVerseTitle>
                          {activeOwnedVerse.showcaseTagline ? (
                            <p>{activeOwnedVerse.showcaseTagline}</p>
                          ) : null}
                        </div>
                        <VerseDescription as="p" className="main-myverses-showcaseDescription" verse={activeOwnedVerse} />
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
                      <NativeVerseTitle as="h3" packet={verseDisplayPacket(activeVerse)} className={heroTitleClassName}>{heroTitle}</NativeVerseTitle>
                      <button
                        type="button"
                        className="main-enter-verse-btn"
                        onClick={() => activeJoined ? enterVerse(activeVerse, { ui: "hero" }) : openVersePreview(activeVerse.slug || activeVerseKey, "library")}
                        aria-disabled={activeJoined && activeIsComingSoon || undefined}
                      >
                        {activeJoined ? "Enter" : "Preview"}
                      </button>
                    </div>

                    <aside className="main-hero-description-overlay">
                      <VerseDescription as="p" verse={activeVerse} />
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
                          <VerseDescription as="p" verse={activeVerse} />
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
                        onClick={() => activeJoined ? enterVerse(activeVerse, { ui: "hero" }) : openVersePreview(activeVerse.slug || activeVerseKey, "library")}
                        aria-disabled={activeJoined && activeIsComingSoon || undefined}
                      >
                        {activeJoined ? "Enter" : "Preview"}
                      </button>

                    </div>
                  </>
                )}
                <VerseEngagementActions verseId={positiveVerseId(activeVerse)} verse={activeVerse} />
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
                  <VerseFavouriteIcon size={30} active={activeFavourited} />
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

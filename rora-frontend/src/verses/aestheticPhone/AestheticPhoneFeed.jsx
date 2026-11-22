import { PostImage, PostVideo } from "../../main/feed/PostMedia.jsx";
import { postMediaView } from "../../main/contracts/postAdmission.js";
import VersePostNotice from "../VersePostNotice.jsx";
import useProfilePullRefresh from '../../main/mobile/useProfilePullRefresh.js';
import useAuthoredPosts from '../useAuthoredPosts.js';
import { useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import toast from "react-hot-toast";
import { Columns2, EyeOff, Search, X } from "lucide-react";
import { canonicalAestheticPostId, resolveAestheticFeedItems } from './curatedPosts.js';
import { DEFAULT_TILE_RATIO, clampTileRatio, continuesFeed, knownTileRatio, placeMasonry } from './feedMasonry.js';
import axios from "../../axios.jsx";
import {
  getPacketAuthorUsername,
  getPacketLikedByMe,
  getPacketMetricCounts,
  getPacketPostText,
  getPacketPostType,
  getPacketSubaccountId,
} from "../../main/contracts/contentPacket.js";
import { normalizeVerseAvailabilityKey } from "../../main/utils/verseAvailability.js";
import { useVerse, useVerseRuntime } from "../../verseContext.js";
import { AuthContext } from "../../authContext.js";
import LikeBurst from "../../components/engagement/LikeBurst.jsx";
import { useDoubleTapAction } from "../../utils/useDoubleTapAction.js";
import usePostEngagement from "../usePostEngagement.js";
import { observeVersePosts, versePostStamp } from "../versePostCountClient.js";
import { verseContentCache } from "../verseContentCache.js";
import "./aestheticEngagement.css";

const FEED_EVENT_ENDPOINT = "/verses/feed/event";
const FEED_SEED_EVENT_ENDPOINT = "/verses/feed/seed-event";
const SEED_ASSET_CONTENT_ORIGIN = "editorial_seed";
const BASE_URL = import.meta.env.VITE_API_BASE_URL;

function resolveMediaUrl(url, baseUrl = "") {
  if (!url) return "";
  const value = String(url);
  if (/^https?:\/\//i.test(value) || value.startsWith("data:") || value.startsWith("blob:")) return value;
  if (!baseUrl) return value;
  if (value.startsWith("/")) return `${baseUrl}${value}`;
  return `${baseUrl}/${value}`;
}

function asText(value) {
  return String(value || "").trim();
}

function pickMediaUrl(item) {
  const direct =
    item?.coverUrl ||
    item?.cover_url ||
    item?.imageUrl ||
    item?.image_url ||
    item?.thumbUrl ||
    item?.thumb_url ||
    item?.image ||
    item?.media_url ||
    "";
  if (direct) return direct;

  const media = item?.media;
  if (!media) return "";
  if (typeof media === "string") {
    try {
      const parsed = JSON.parse(media);
      if (Array.isArray(parsed)) return pickMediaUrl({ media: parsed });
      if (parsed && typeof parsed === "object") return pickMediaUrl(parsed);
    } catch {
      return media;
    }
  }
  if (Array.isArray(media)) {
    const cover = media.find((entry) => entry?.isCover) || media[0];
    return cover?.url || cover?.src || cover?.image || cover?.publicUrl || "";
  }
  if (typeof media === "object") {
    return media.url || media.src || media.image || media.publicUrl || "";
  }
  return "";
}

function isSeedAsset(item) {
  if (canonicalAestheticPostId(item?.id)) return false;
  const entityType = asText(item?.entity_type || item?.entityType).toLowerCase();
  const origin = asText(item?.contentOrigin || item?.content_origin).toLowerCase();
  const postType = asText(item?.postType || item?.post_type).toLowerCase();
  return (
    origin === SEED_ASSET_CONTENT_ORIGIN ||
    postType === "editorial_seed" ||
    entityType === "seed_asset" ||
    Boolean(item?.seedAssetId || item?.seed_asset_id || item?.assetId || item?.asset_id)
  );
}

function pickAuthorSubaccountId(item) {
  return asText(
    getPacketSubaccountId(item) ||
      item?.author?.subAccId ||
      item?.author?.sub_acc_id ||
      item?.author?.subaccountId ||
      item?.author?.subaccount_id ||
      item?.author?.id ||
      item?.user?.subAccId ||
      item?.user?.sub_acc_id ||
      item?.user?.subaccountId ||
      item?.user?.id ||
      ""
  ) || null;
}

function normalizeItem(item) {
  const seedAsset = isSeedAsset(item);
  const counts = seedAsset ? null : getPacketMetricCounts(item);
  const username = seedAsset
    ? asText(item?.author?.username || item?.displayUsername || "rora").replace(/^@+/, "") || "rora"
    : getPacketAuthorUsername(item);
  const displayName = asText(item?.author?.displayName || item?.author?.name || item?.displayName);
  const seedAssetId = asText(item?.seedAssetId || item?.seed_asset_id || item?.assetId || item?.asset_id);
  const coverUrl = pickMediaUrl(item);
  if (!coverUrl && seedAsset) return null;

  return {
    id: item?.id || (seedAssetId ? `seed:${seedAssetId}` : null),
    entityKind: seedAsset ? "seed_asset" : "post",
    seedAssetId: seedAsset ? seedAssetId : null,
    contentOrigin: seedAsset ? SEED_ASSET_CONTENT_ORIGIN : "post",
    postType: seedAsset ? "editorial_seed" : getPacketPostType(item),
    text: seedAsset
      ? asText(item?.text || item?.caption_raw || item?.captionRaw || item?.caption)
      : getPacketPostText(item),
    coverUrl,
    mediaType: asText(item?.mediaType || item?.media_type || item?.type).toLowerCase(),
    likeCount: Number(seedAsset ? item?.likeCount ?? item?.like_count : counts?.likes) || 0,
    commentCount: Number(seedAsset ? item?.commentCount ?? item?.comment_count : counts?.comments) || 0,
    likedByMe: Boolean(seedAsset ? item?.likedByMe : getPacketLikedByMe(item)),
    author: {
      username: username || "anon",
      displayName,
    },
    verseSubaccountId: pickAuthorSubaccountId(item),
    boardTitle: asText(item?.boardTitle || item?.board_title || item?.curatedLabel || item?.curated_label),
    moderation: item?.moderation || item?._moderation,
    raw: item,
  };
}

function buildSeedParams(feedSeed) {
  if (!feedSeed || typeof feedSeed !== "object") return {};
  const seedTags = Array.isArray(feedSeed.seedTags)
    ? feedSeed.seedTags.map((tag) => String(tag).replace(/^#/, "").trim()).filter(Boolean).join(",")
    : typeof feedSeed.seedTags === "string"
      ? feedSeed.seedTags
      : undefined;
  return {
    seedId: feedSeed.seedId || undefined,
    seedKind: feedSeed.kind || (feedSeed.seedId ? "aesthetic" : undefined),
    seedText: feedSeed.seedText || undefined,
    seedTags,
  };
}

const SEARCH_CHIP_TONES = [
  {
    keys: ["goth", "dark", "vampire", "cathedral"],
    ink: "#efe9ff",
    border: "rgba(163, 129, 255, 0.46)",
    bg: "rgba(70, 51, 122, 0.34)",
    button: "rgba(16, 11, 31, 0.52)",
  },
  {
    keys: ["y2k", "chrome", "cyber", "metallic"],
    ink: "#e4fbff",
    border: "rgba(94, 226, 255, 0.44)",
    bg: "rgba(22, 122, 148, 0.30)",
    button: "rgba(5, 28, 36, 0.52)",
  },
  {
    keys: ["soft", "softgirl", "pink", "coquette", "blush"],
    ink: "#fff0f6",
    border: "rgba(255, 164, 203, 0.48)",
    bg: "rgba(168, 70, 116, 0.28)",
    button: "rgba(45, 12, 30, 0.46)",
  },
  {
    keys: ["grunge", "distressed", "rust", "mud", "noise"],
    ink: "#fff1de",
    border: "rgba(207, 137, 79, 0.46)",
    bg: "rgba(117, 71, 36, 0.30)",
    button: "rgba(35, 19, 9, 0.50)",
  },
  {
    keys: ["scene", "neon", "rave", "kandi"],
    ink: "#f1ffe8",
    border: "rgba(151, 245, 110, 0.44)",
    bg: "rgba(61, 133, 50, 0.28)",
    button: "rgba(12, 38, 10, 0.48)",
  },
  {
    keys: ["dream", "ethereal", "fairy", "angel"],
    ink: "#f7f2ff",
    border: "rgba(210, 185, 255, 0.42)",
    bg: "rgba(118, 88, 166, 0.24)",
    button: "rgba(30, 20, 48, 0.44)",
  },
];

function searchChipStyle(seed) {
  const value = asText(seed?.title || seed?.seedText || seed?.query || seed).toLowerCase();
  const tone = SEARCH_CHIP_TONES.find((entry) => entry.keys.some((key) => value.includes(key)));
  if (!tone) return undefined;
  return {
    "--av-chip-ink": tone.ink,
    "--av-chip-border": tone.border,
    "--av-chip-bg": tone.bg,
    "--av-chip-button": tone.button,
  };
}

function preserveFeedEngagement(normalized, current) {
  const byId = new Map(current.map(item => [`${item.entityKind}:${item.id}`, item]));
  return normalized.map(item => {
    const local = item && byId.get(`${item.entityKind}:${item.id}`);
    return local ? { ...item, likedByMe: local.likedByMe, likeCount: local.likeCount, commentCount: local.commentCount } : item;
  });
}

export default function AestheticPhoneFeed({
  onOpenExplore,
  getScrollContainer = null,
  onBeforeOpenPostFocus = null,
}) {
  const { emitIntent, routeState, setRouteState, verseSettings, userSubAccount } = useVerse();
  const runtime = useVerseRuntime();
  // 2.2.17 item 3: the feed and Post Focus share one like/comment state.
  const account = useContext(AuthContext)?.user?.id;
  const accountRef = useRef(account);
  accountRef.current = account;
  const rootRef = useRef(null);
  const cursorRef = useRef(null);
  const viewEmittedRef = useRef(new Set());
  const requestSequenceRef = useRef(0);
  const requestControllerRef = useRef(null);
  // Refinement list 02 (owner, 22 Nov 2026: "cache as much repetitive data"): the feed's plain view (no aesthetic
  // filter, no search seed) opens on what it last read in this app session (verses/verseContentCache.js), pictures
  // included as their URLs (the device's HTTP cache holds the bytes), and its first read then runs quietly over it.
  const plainFeedKey = runtime.verseId && !routeState?.aestheticFilter && !routeState?.feedSeed
    ? `aesthetic-feed:${runtime.verseId}:${runtime.subaccountId || userSubAccount?.id || ""}:${verseSettings?.feed?.defaultLane || ""}:${verseSettings?.feed?.defaultSort === "latest" ? "latest" : ""}`
    : null;
  const [seed] = useState(() => (plainFeedKey ? verseContentCache.read("recipe", plainFeedKey) : undefined) || null);
  const seededRef = useRef(seed);
  const [items, setItems] = useState(() => seed?.items || []);
  const [hiddenIds, setHiddenIds] = useState([]);
  const [loading, setLoading] = useState(() => !seed);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState("");
  const [hasMore, setHasMore] = useState(() => (seed ? seed.hasMore : true));
  const [hideMode, setHideMode] = useState(false);
  const [compactLayout, setCompactLayout] = useState(false);
  const [tileRatios, setTileRatios] = useState(() => seed?.tileRatios || {});
  const masonryRef = useRef({ items: [], compact: false, placed: new Map() });

  const verseId = runtime.verseId;
  const verseType = normalizeVerseAvailabilityKey(runtime.verseType) || "aesthetics";
  const activeAestheticId = routeState?.aestheticFilter || null;
  const feedSeed = routeState?.feedSeed || null;
  const feedNonce = routeState?.feedNonce || 0;
  const hiddenSet = useMemo(() => new Set(hiddenIds.map(String)), [hiddenIds]);
  const authored = useAuthoredPosts({ account: runtime.userId, verseId, persona: runtime.subaccountId || userSubAccount?.id },
    items.map(item => item.raw), !error);
  const visibleItems = useMemo(
    () => preserveFeedEngagement(authored.map(normalizeItem), items).filter((item) => item?.id && !hiddenSet.has(String(item.id))),
    [hiddenSet, authored, items]
  );
  const feedSeedChipStyle = useMemo(() => searchChipStyle(feedSeed), [feedSeed]);
  const tileRatioOf = useCallback(
    (item) => (compactLayout ? 1 : tileRatios[item.id] || knownTileRatio(item.raw) || DEFAULT_TILE_RATIO),
    [compactLayout, tileRatios]
  );
  // Placed tiles keep their column while the feed only grows; a replaced feed
  // or a layout switch places everything again.
  const masonryColumns = useMemo(() => {
    const state = masonryRef.current;
    if (state.compact !== compactLayout || !continuesFeed(state.items, visibleItems)) state.placed = new Map();
    state.items = visibleItems;
    state.compact = compactLayout;
    return placeMasonry(visibleItems, tileRatioOf, state.placed);
  }, [compactLayout, tileRatioOf, visibleItems]);
  const rememberTileRatio = useCallback((id, width, height) => {
    const ratio = clampTileRatio(width, height);
    if (!id || !ratio) return;
    setTileRatios((prev) => (Math.abs((prev[id] || 0) - ratio) < 0.001 ? prev : { ...prev, [id]: ratio }));
  }, []);

  // Release 2.2.18 (owner item 12, every setting must work): "Default sort" was saved but the phone never sent it.
  // The feed has two real orders: Latest, and the ranked default that "Trending" and "For You" both mean.
  const feedSort = verseSettings?.feed?.defaultSort === "latest" ? "latest" : null;
  const requestKey = useMemo(
    () => JSON.stringify({
      account: runtime.userId,
      persona: runtime.subaccountId,
      verseId,
      verseType,
      activeAestheticId,
      feedSeed,
      feedNonce,
      hiddenIds,
      lane: verseSettings?.feed?.defaultLane || null,
      sort: feedSort,
    }),
    [runtime.userId, runtime.subaccountId, activeAestheticId, feedNonce, feedSeed, feedSort, hiddenIds, verseId, verseSettings?.feed?.defaultLane, verseType]
  );

  const requestScopeRef = useRef(requestKey);
  requestScopeRef.current = requestKey;
  const fetchPage = useCallback(
    async ({ reset = false, quiet = false } = {}) => {
      if (!verseId) return;
      requestControllerRef.current?.abort();
      const controller = new AbortController();
      requestControllerRef.current = controller;
      const requestId = requestSequenceRef.current + 1;
      requestSequenceRef.current = requestId;
      if (reset && !quiet) {
        setLoading(true);
        setError("");
      } else if (reset) {
        setError("");
      } else {
        setLoadingMore(true);
      }

      try {
        const stamp = versePostStamp(accountRef.current);
        const response = await axios.get("/verses/feed", {
          params: {
            verseId,
            verseType,
            mode: "media",
            limit: 24,
            cursor: reset ? null : cursorRef.current,
            aestheticId: activeAestheticId || undefined,
            lane: verseSettings?.feed?.defaultLane || undefined,
            sort: feedSort || undefined,
            excludeIds: hiddenIds.filter(canonicalAestheticPostId).join(",") || undefined,
            ...buildSeedParams(feedSeed),
          },
          signal: controller.signal,
        });
        if (requestScopeRef.current !== requestKey || requestId !== requestSequenceRef.current || controller.signal.aborted) return;
        const rows = Array.isArray(response.data?.items) ? response.data.items : [];
        const resolved = await resolveAestheticFeedItems(rows, axios, {
          params: { verseId, verseType }, signal: controller.signal,
        });
        if (requestScopeRef.current !== requestKey || requestId !== requestSequenceRef.current || controller.signal.aborted) return;
        const normalized = resolved.map(normalizeItem).filter(Boolean);
        observeVersePosts(accountRef.current, normalized, stamp);
        cursorRef.current = response.data?.nextCursor || null;
        setHasMore(Boolean(cursorRef.current) && normalized.length > 0);
        setItems((prev) => {
          const merged = reset ? normalized : [...prev, ...normalized];
          const seen = new Set();
          return merged.filter((item) => {
            const key = String(item?.id || "");
            if (!key || seen.has(key)) return false;
            seen.add(key);
            return true;
          });
        });
      } catch (err) {
        if (requestScopeRef.current !== requestKey || requestId !== requestSequenceRef.current || controller.signal.aborted) return;
        const denied = [401, 403, 404].includes(err?.response?.status);
        // Over a cached feed a failed quiet read keeps what is shown; only a refusal clears it.
        if (quiet && !denied) return;
        if (denied) setItems([]);
        setError(err?.response?.data?.error || "Could not load the feed.");
        setHasMore(false);
      } finally {
        if (requestScopeRef.current === requestKey && requestId === requestSequenceRef.current && !controller.signal.aborted) {
          setLoading(false);
          setLoadingMore(false);
        }
      }
    },
    [requestKey, activeAestheticId, feedSeed, feedSort, hiddenIds, verseId, verseSettings?.feed?.defaultLane, verseType]
  );

  useEffect(() => {
    const quiet = Boolean(seededRef.current);
    cursorRef.current = quiet ? seededRef.current.cursor || null : null;
    viewEmittedRef.current = new Set();
    if (!quiet) setHasMore(true);
    void fetchPage({ reset: true, quiet }).finally(() => { seededRef.current = null; });
    return () => requestControllerRef.current?.abort();
  }, [fetchPage, requestKey]);

  // The plain feed as loaded (up to 96 posts) and its tiles' shapes, for the next visit.
  useEffect(() => {
    if (!plainFeedKey || loading || error || hiddenIds.length || items.length > 96 || !items.length) return;
    verseContentCache.write("recipe", plainFeedKey, { items, cursor: cursorRef.current, hasMore, tileRatios });
  }, [error, hasMore, hiddenIds.length, items, loading, plainFeedKey, tileRatios]);

  const refreshFeed = useCallback(() => fetchPage({ reset: true }), [fetchPage]);
  const pullState = useProfilePullRefresh(rootRef, {
    enabled: true, refresh: refreshFeed, scope: requestKey,
    canStart: !loading && !loadingMore && !routeState?.postFocus,
  });

  // Phase 3 — restore feed scroll position after Post Focus closes.
  // The runtime writes routeState.phoneFeedScrollRestore in
  // CLOSE_POST_FOCUS; we apply it once the feed has at least one
  // layout pass, then clear the flag so future feed resets start at
  // the top.
  useEffect(() => {
    const target = Number(routeState?.phoneFeedScrollRestore || 0);
    if (!Number.isFinite(target) || target <= 0) return;
    const container =
      (typeof getScrollContainer === "function" && getScrollContainer()) ||
      rootRef.current?.closest('[data-role="phone-content"]') ||
      null;
    if (!container) return;
    const raf = requestAnimationFrame(() => {
      try {
        container.scrollTo({ top: target, left: 0, behavior: "auto" });
      } catch {
        container.scrollTop = target;
      }
      setRouteState((s) => {
        if (!s || !s.phoneFeedScrollRestore) return s;
        const next = { ...s };
        delete next.phoneFeedScrollRestore;
        return next;
      });
    });
    return () => cancelAnimationFrame(raf);
  }, [getScrollContainer, routeState?.phoneFeedScrollRestore, setRouteState, loading]);

  useEffect(() => {
    const content = rootRef.current?.closest('[data-role="phone-content"]');
    if (!content) return undefined;
    const onScroll = () => {
      if (!hasMore || loading || loadingMore) return;
      const nearBottom = content.scrollHeight - content.scrollTop - content.clientHeight < 720;
      if (nearBottom) void fetchPage({ reset: false });
    };
    content.addEventListener("scroll", onScroll, { passive: true });
    return () => content.removeEventListener("scroll", onScroll);
  }, [fetchPage, hasMore, loading, loadingMore]);

  useEffect(() => {
    const content = rootRef.current?.closest('[data-role="phone-content"]');
    if (!content || !verseType) return undefined;
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          const id = entry.target.getAttribute("data-feed-entity-id");
          const kind = entry.target.getAttribute("data-feed-entity-kind") || "post";
          if (!id || isLocalPostId(id)) return;
          const key = `${kind}:${id}`;
          if (viewEmittedRef.current.has(key)) return;
          viewEmittedRef.current.add(key);
          if (kind === "seed_asset") {
            axios.post(FEED_SEED_EVENT_ENDPOINT, {
              verseType,
              verseId,
              assetId: id,
              eventType: "view",
              metadata: { surface: "phone_feed" },
            }).catch(() => {});
            return;
          }
          axios.post(FEED_EVENT_ENDPOINT, {
            verseType,
            verseId,
            postId: id,
            eventType: "view",
          }).catch(() => {});
        });
      },
      { root: content, threshold: 0.45 }
    );
    rootRef.current?.querySelectorAll("[data-feed-entity-id]").forEach((node) => observer.observe(node));
    return () => observer.disconnect();
  }, [visibleItems, verseId, verseType]);

  const clearAestheticFilter = useCallback(() => {
    emitIntent({
      type: "SET_AESTHETIC_FILTER",
      from: "AestheticPhoneFeed",
      payload: { aestheticId: null },
      meta: { source: "phone_context_chip" },
    });
    setRouteState((state) => ({ ...(state || {}), aestheticFilter: null }));
  }, [emitIntent, setRouteState]);

  const clearFeedSeed = useCallback(() => {
    emitIntent({
      type: "CLEAR_FEED_SEED",
      from: "AestheticPhoneFeed",
      payload: {},
      meta: { source: "phone_context_chip" },
    });
    setRouteState((state) => ({ ...(state || {}), feedSeed: null }));
  }, [emitIntent, setRouteState]);

  const hideItem = useCallback(
    async (item) => {
      if (!item?.id || isLocalPostId(item.id)) return;
      setHiddenIds((prev) => (prev.includes(String(item.id)) ? prev : [...prev, String(item.id)]));
      try {
        if (item.entityKind === "seed_asset") {
          await axios.post(FEED_SEED_EVENT_ENDPOINT, {
            verseType,
            verseId,
            assetId: item.seedAssetId,
            eventType: "hide",
            metadata: { surface: "phone_feed_hide_mode" },
          });
          return;
        }
        await axios.post(FEED_EVENT_ENDPOINT, {
          verseType,
          verseId,
          postId: item.id,
          eventType: "hide",
        });
      } catch {
        setHiddenIds((prev) => prev.filter((id) => id !== String(item.id)));
        toast.error("That post could not be hidden. It has been restored.");
      }
    },
    [verseId, verseType]
  );

  const openItem = useCallback(
    (item, initialSheet = null) => {
      if (!item?.id) return;
      // Phase 3 — capture feed scroll position BEFORE navigating so
      // CLOSE_POST_FOCUS can restore it. Use the shell-owned scroll
      // container (.av-phone-content) rather than scrollIntoView.
      let feedScrollTop = 0;
      try {
        if (typeof onBeforeOpenPostFocus === "function") {
          feedScrollTop = Number(onBeforeOpenPostFocus()) || 0;
        } else {
          const container =
            (typeof getScrollContainer === "function" && getScrollContainer()) ||
            rootRef.current?.closest('[data-role="phone-content"]') ||
            null;
          feedScrollTop = container?.scrollTop || 0;
        }
      } catch {
        feedScrollTop = 0;
      }
      emitIntent({
        type: "OPEN_POST_FOCUS",
        from: "AestheticPhoneFeed",
        payload: {
          postId: item.id,
          verseType,
          post: item.raw || item,
          feedScrollTop,
          initialSheet,
        },
        meta: { source: "phone_feed" },
      });
      // Navigation is the user's task; analytics is best-effort and must never
      // sit in front of it on a slow connection.
      void (async () => {
        try {
          if (item.entityKind === "seed_asset") {
            await axios.post(FEED_SEED_EVENT_ENDPOINT, {
              verseType,
              verseId,
              assetId: item.seedAssetId,
              eventType: "open",
              metadata: { surface: "phone_feed_card" },
            });
          } else {
            await axios.post(FEED_EVENT_ENDPOINT, {
              verseType,
              verseId,
              postId: item.id,
              eventType: "open",
            });
          }
        } catch {
          // Best-effort event only; Post Focus is already open.
        }
      })();
    },
    [emitIntent, getScrollContainer, onBeforeOpenPostFocus, verseId, verseType]
  );

  // Tapping a post author opens their aesthetic profile. Seed/editorial assets
  // have no subaccount, so they stay non-navigable.
  const openAuthor = useCallback((subAccId) => {
    if (!subAccId) return;
    emitIntent({
      type: "OPEN_PROFILE_EXPANDED",
      from: "AestheticPhoneFeed",
      payload: { subAccId, tab: "posts" },
    });
  }, [emitIntent]);

  return (
    <section
      ref={rootRef}
      className={`av-phone-feed ${compactLayout ? "is-compact" : ""}`}
      data-role="phone-feed"
      data-hide-mode={hideMode ? "true" : "false"}
    >
      <span className="av-phone-pull-status" role="status">{pullState === 'refreshing' ? 'Refreshing feed…' : ''}</span>
      <header className="av-phone-feed__header">
        <div className="av-phone-feed__titleGroup">
          <p className="av-phone-feed__kicker">A visual edit shaped by your taste</p>
          <h2>For you</h2>
        </div>
        <div className="av-phone-feed__headerActions">
          <button
            type="button"
            className={`av-phone-feed__iconBtn ${hideMode ? "is-active" : ""}`}
            onClick={() => setHideMode((value) => !value)}
            aria-pressed={hideMode}
            aria-label="Toggle hide mode"
            title="Hide mode"
          >
            <EyeOff size={18} strokeWidth={2} aria-hidden="true" />
          </button>
          <button
            type="button"
            className={`av-phone-feed__iconBtn ${compactLayout ? "is-active" : ""}`}
            onClick={() => setCompactLayout((value) => !value)}
            aria-pressed={compactLayout}
            aria-label="Toggle compact masonry"
            title="Layout"
          >
            <Columns2 size={18} strokeWidth={2} aria-hidden="true" />
          </button>
        </div>
      </header>

      <div className="av-phone-feed__chips" data-role="feed-context-chips">
        {activeAestheticId ? (
          <span className="av-phone-chip av-phone-chip--vibe" data-chip-kind="vibe">
            <span>vibe</span>
            <b>{activeAestheticId}</b>
            <button type="button" onClick={clearAestheticFilter} aria-label="Clear aesthetic filter">
              <X size={13} />
            </button>
          </span>
        ) : null}
        {feedSeed ? (
          <span
            className="av-phone-chip av-phone-chip--search"
            data-chip-kind="search"
            style={feedSeedChipStyle}
          >
            <span>search</span>
            <b>{feedSeed.title || feedSeed.seedText || "Search"}</b>
            <button type="button" onClick={clearFeedSeed} aria-label="Clear search seed">
              <X size={13} />
            </button>
          </span>
        ) : null}
        {!activeAestheticId && !feedSeed ? (
          <button type="button" className="av-phone-feed__exploreHint" onClick={onOpenExplore}>
            <Search size={14} />
            Find a vibe
          </button>
        ) : null}
      </div>

      {loading && !visibleItems.length ? <FeedSkeleton /> : null}

      {loading && visibleItems.length ? (
        <div className="av-phone-feed__refreshing" role="status">Refreshing your feed…</div>
      ) : null}

      {!loading && error ? (
        <div className={`av-phone-state${visibleItems.length ? " is-inline" : ""}`} data-state="error" role="alert">
          <h3>{visibleItems.length ? "Feed couldn’t refresh." : "Feed could not load."}</h3>
          <p>{error}{visibleItems.length ? " Showing your last available posts." : ""}</p>
          <button type="button" onClick={() => fetchPage({ reset: true })}>Retry</button>
        </div>
      ) : null}

      {!loading && !error && visibleItems.length === 0 ? (
        <div className="av-phone-state" data-state="empty">
          <h3>The feed is quiet right now.</h3>
          <p>
            {activeAestheticId || feedSeed
              ? "Loosen the filter or clear the search to bring more posts back."
              : "Search for a vibe in Explore or follow a board — your feed reshapes around what you tap."}
          </p>
          <button
            type="button"
            className="av-phone-state__cta"
            data-role="feed-empty-cta"
            onClick={onOpenExplore}
          >
            <Search size={14} aria-hidden="true" />
            Open Explore
          </button>
        </div>
      ) : null}

      {visibleItems.length > 0 ? (
        <div className="av-phone-masonry" data-role="feed-masonry">
          {masonryColumns.map((column, columnIndex) => (
            <div className="av-phone-masonry__column" key={`masonry-column-${columnIndex}`}>
              {column.map(({ item, index }) => (
                <FeedCard
                  key={item.id}
                  item={item}
                  index={index}
                  verseType={verseType}
                  verseId={verseId}
                  ratio={tileRatioOf(item)}
                  hideMode={hideMode}
                  onOpen={openItem}
                  onHide={hideItem}
                  onOpenAuthor={openAuthor}
                  onMediaSize={rememberTileRatio}
                />
              ))}
            </div>
          ))}
        </div>
      ) : null}

      {loadingMore ? <FeedSkeleton compact /> : null}
    </section>
  );
}

function FeedSkeleton({ compact = false }) {
  return (
    <div className={`av-phone-feed-skeleton ${compact ? "is-compact" : ""}`} data-role="feed-skeleton">
      {Array.from({ length: compact ? 2 : 6 }).map((_, index) => (
        <span key={`feed-skeleton-${index}`} />
      ))}
    </div>
  );
}

function FeedCard({ item, index, ratio, hideMode, verseType, verseId, onOpen, onHide, onOpenAuthor, onMediaSize }) {
  // Release 2.2.17 (owner): the tag on each tile is the author's @handle, on every post. It showed the display name
  // (no "@") whenever there was one, so members' posts read "AppleMade" while Rora's own read "@rora".
  const handle = String(item.author.username || "").replace(/^@+/, "").trim();
  const author = handle && handle !== "anon" ? `@${handle}` : (item.author.displayName || "@anon");
  const authorSubAccId = item.verseSubaccountId || null;
  const mediaUrl = resolveMediaUrl(item.coverUrl, BASE_URL);
  const isVideo = item.mediaType.includes("video");
  // 2.2.17 item 3: a double tap likes the post (never unlikes) with a heart
  // burst; a single tap still opens it. Hide mode keeps its immediate tap.
  const engagement = usePostEngagement(item, { verseType, verseId, poll: false });
  const [likeBurst, setLikeBurst] = useState(0);
  const canLike = !hideMode && item.entityKind !== "seed_asset" && Boolean(canonicalAestheticPostId(item.id)) && !isLocalPostId(item.id);
  const { liked, toggleLike } = engagement;
  const cardTap = useDoubleTapAction({
    enabled: canLike,
    maxDelay: 240, // keeps a single tap's open quick on a browsing grid
    onSingleTap: () => (hideMode ? onHide(item) : onOpen(item)),
    onDoubleTap: () => {
      setLikeBurst((value) => value + 1);
      if (!liked) void toggleLike(true);
    },
  });
  if (postMediaView(item).unavailable) return (
    <article className={`av-phone-card av-phone-card--${index % 4}`} data-role="feed-card"
      data-feed-entity-id={item.entityKind === "seed_asset" ? item.seedAssetId : item.id}
      data-feed-entity-kind={item.entityKind}>
      <VersePostNotice post={item} />
    </article>
  );

  return (
    <article
      className={`av-phone-card av-phone-card--${index % 4}${hideMode ? " is-hide-mode" : ""}`}
      data-role="feed-card"
      data-feed-entity-id={item.entityKind === "seed_asset" ? item.seedAssetId : item.id}
      data-feed-entity-kind={item.entityKind}
    >
      <div className="av-phone-card__media" style={{ "--av-tile-ratio": ratio }}>
        {isVideo ? (
          <PostVideo post={item} src={mediaUrl} muted loop playsInline preload="metadata"
            onLoadedMetadata={(event) => onMediaSize?.(item.id, event.currentTarget.videoWidth, event.currentTarget.videoHeight)} />
        ) : (
          <PostImage post={item} src={mediaUrl} alt={item.text || ""} loading="lazy"
            onLoad={(event) => onMediaSize?.(item.id, event.currentTarget.naturalWidth, event.currentTarget.naturalHeight)} />
        )}
        <button
          type="button"
          className="av-phone-card__openSurface"
          onClick={cardTap.onClick}
          onDoubleClick={cardTap.onDoubleClick}
          onTouchStart={cardTap.onTouchStart}
          onTouchMove={cardTap.onTouchMove}
          onTouchEnd={cardTap.onTouchEnd}
          onTouchCancel={cardTap.onTouchCancel}
          aria-label={hideMode ? `Hide post by ${author}` : `Open ${item.text ? `“${item.text}”` : `post by ${author}`}`}
        />
        <div className="av-phone-card__top">
          {authorSubAccId && !hideMode ? (
            <button
              type="button"
              className="av-phone-card__author is-link"
              data-role="feed-card-author-link"
              onClick={(event) => {
                event.stopPropagation();
                onOpenAuthor?.(authorSubAccId);
              }}
              onPointerUp={(event) => event.stopPropagation()}
            >
              {author}
            </button>
          ) : (
            <span className="av-phone-card__author">{author}</span>
          )}
          {item.boardTitle ? <span className="av-phone-card__board">{item.boardTitle}</span> : null}
        </div>
        {item.text ? (
          <p className="av-phone-card__caption">
            <span className="av-phone-card__captionText">{item.text}</span>
          </p>
        ) : null}
        {hideMode ? <span className="av-phone-card__hide">Hide</span> : null}
        <LikeBurst burst={likeBurst} size={56} />
      </div>
    </article>
  );
}
import { isLocalPostId } from '../postIdentity.js';

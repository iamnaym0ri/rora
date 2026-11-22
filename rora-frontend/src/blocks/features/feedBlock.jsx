import useAuthoredPosts from '../../verses/useAuthoredPosts.js';
import VersePostCount from "../../verses/VersePostCount.jsx";
import { PostImage, PostVideo } from "../../main/feed/PostMedia.jsx";
import { postMediaView } from "../../main/contracts/postAdmission.js";
import VersePostNotice from "../../verses/VersePostNotice.jsx";
// SELF-VERSE REBUILD — Phase 1 Boundary Banner
// Owner: shared (Phase-3-owned fetch contract)
// Policy: Feed renderer used by both predefined and self-verse runs. The fetch contract today double-keys on `verseId` AND `verseType` query params, which is the seat of feed double-keying.
// Future-phase repair: Phase 3 (feed/post isolation) — collapse the double-keyed fetch contract to a single instance-aware shape.
// See: docs/self-verse-rebuild/phase-1/PHASE_1_OWNERSHIP_MAP.md

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import axios from "../../axios.jsx";
import { useVerse, useVerseRuntime, useVerseManifest, useVerseBehavior } from "../../verseContext.js";
import { HeartI, CommentI } from "../../assets/svg.jsx";
import { normalizeVerseAvailabilityKey } from "../../main/utils/verseAvailability.js";
import {
  getPacketAuthorUsername,
  getPacketLikedByMe,
  getPacketMetricCounts,
  getPacketPostText,
  getPacketPostType,
  getPacketSubaccountId,
} from "../../main/contracts/contentPacket.js";
import { innerControlTarget } from "../../components/threadActions/innerControl.js";
import "../../verse.css";
import { verseContentCache } from "../../verses/verseContentCache.js";

const FEED_EVENT_ENDPOINT = "/verses/feed/event";
const FEED_SEED_EVENT_ENDPOINT = "/verses/feed/seed-event";
const SEED_ASSET_CONTENT_ORIGIN = "editorial_seed";
const RORA_EDITORIAL_NAME = "Rora";
const RORA_EDITORIAL_USERNAME = "rora";
const RORA_EDITORIAL_HANDLE = "@rora";
const LAYOUT_TO_DISPLAY = {
  column: "stack",
  grid: "grid",
  masonry: "masonry",
};

function resolveMediaUrl(url, baseUrl = "") {
  if (!url) return "";
  const u = String(url);

  if (/^https?:\/\//i.test(u) || u.startsWith("data:") || u.startsWith("blob:")) return u;

  if (!baseUrl) return u;
  if (u.startsWith("/")) return `${baseUrl}${u}`;
  return `${baseUrl}/${u}`;
}

function normalizeDisplayHandle(handle, username = RORA_EDITORIAL_USERNAME) {
  const cleanHandle = String(handle || "").trim();
  if (cleanHandle) {
    const normalized = cleanHandle.replace(/^@+/, "");
    return normalized ? `@${normalized}` : RORA_EDITORIAL_HANDLE;
  }

  const normalizedUsername = String(username || RORA_EDITORIAL_USERNAME).trim().replace(/^@+/, "");
  return normalizedUsername ? `@${normalizedUsername}` : RORA_EDITORIAL_HANDLE;
}

function isSeedAssetLikeItem(item) {
  const entityType = String(item?.entity_type || item?.entityType || "").trim().toLowerCase();
  const contentKind = String(item?.content_kind || item?.contentKind || "").trim().toLowerCase();
  const contentOrigin = String(item?.contentOrigin || item?.content_origin || "").trim().toLowerCase();
  const postType = String(item?.postType || item?.post_type || "").trim().toLowerCase();
  const seedAssetId = String(
    item?.seedAssetId ||
    item?.seed_asset_id ||
    item?.assetId ||
    item?.asset_id ||
    ""
  ).trim();

  return (
    contentOrigin === SEED_ASSET_CONTENT_ORIGIN
    || postType === "editorial_seed"
    || entityType === "seed_asset"
    || contentKind === "seed_asset"
    || Boolean(seedAssetId)
  );
}

function extractSeedMediaCandidate(value, depth = 0) {
  if (depth > 4) return null;
  if (!value) return null;

  if (typeof value === "string") {
    const trimmed = value.trim();
    if (!trimmed || trimmed === "null" || trimmed === "undefined") return null;
    if (trimmed.startsWith("{") || trimmed.startsWith("[")) {
      try {
        return extractSeedMediaCandidate(JSON.parse(trimmed), depth + 1);
      } catch {
        return null;
      }
    }
    return trimmed;
  }

  if (Array.isArray(value)) {
    for (const entry of value) {
      const next = extractSeedMediaCandidate(entry, depth + 1);
      if (next) return next;
    }
    return null;
  }

  if (typeof value !== "object") return null;

  for (const key of [
    "url",
    "src",
    "image",
    "imageUrl",
    "image_url",
    "coverUrl",
    "cover_url",
    "thumbUrl",
    "thumb_url",
    "publicUrl",
    "public_url",
    "mediaUrl",
    "media_url",
    "path",
  ]) {
    const next = extractSeedMediaCandidate(value?.[key], depth + 1);
    if (next) return next;
  }

  for (const key of ["file", "asset", "media", "value", "data", "source_payload", "sourcePayload"]) {
    const next = extractSeedMediaCandidate(value?.[key], depth + 1);
    if (next) return next;
  }

  return null;
}

function normalizeSeedMedia(item) {
  const mediaItems = [];
  const pushMedia = (entry) => {
    if (!entry) return;
    if (typeof entry === "string") {
      const url = extractSeedMediaCandidate(entry);
      if (!url) return;
      mediaItems.push({ url, type: "image", thumbUrl: url, altText: item?.text || "Curated by Rora" });
      return;
    }

    const url = extractSeedMediaCandidate(
      entry?.url ||
      entry?.src ||
      entry?.image ||
      entry?.imageUrl ||
      entry?.image_url ||
      entry?.coverUrl ||
      entry?.cover_url ||
      entry?.thumbUrl ||
      entry?.thumb_url
    );
    if (!url) return;

    const thumbUrl = extractSeedMediaCandidate(entry?.thumbUrl || entry?.thumb_url) || url;
    mediaItems.push({
      url,
      type: String(entry?.type || entry?.kind || "image"),
      thumbUrl,
      altText: String(entry?.altText || entry?.alt || item?.text || "Curated by Rora"),
    });
  };

  if (Array.isArray(item?.media)) {
    item.media.forEach(pushMedia);
  } else if (item?.media) {
    pushMedia(item.media);
  }

  if (!mediaItems.length) {
    [
      item?.coverUrl,
      item?.cover_url,
      item?.imageUrl,
      item?.image_url,
      item?.thumbUrl,
      item?.thumb_url,
      item?.sourceUrl,
      item?.source_url,
      item?.sourcePayload,
      item?.source_payload,
    ].forEach(pushMedia);
  }

  const deduped = [];
  const seen = new Set();
  for (const entry of mediaItems) {
    const key = String(entry?.url || "").trim();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    deduped.push(entry);
  }
  return deduped;
}

function normalizeSeedAuthor(item) {
  const rawAuthor = item?.author && typeof item.author === "object" ? item.author : {};
  const username = String(
    rawAuthor?.username ||
    item?.displayUsername ||
    item?.displayHandle ||
    RORA_EDITORIAL_USERNAME
  )
    .trim()
    .replace(/^@+/, "") || RORA_EDITORIAL_USERNAME;
  const displayName = String(
    rawAuthor?.displayName ||
    rawAuthor?.name ||
    item?.displayName ||
    RORA_EDITORIAL_NAME
  ).trim() || RORA_EDITORIAL_NAME;

  return {
    ...rawAuthor,
    username,
    handle: normalizeDisplayHandle(rawAuthor?.handle || item?.displayHandle, username),
    name: displayName,
    displayName,
    isSystem: item?.isSystem !== false,
    pfp: rawAuthor?.pfp || null,
  };
}

function collectSemanticMediaUrls(item, fallbackCover = null) {
  const urls = [];
  if (Array.isArray(item?.mediaUrls)) {
    for (const entry of item.mediaUrls) {
      const value = String(entry || "").trim();
      if (value) urls.push(value);
    }
  }
  if (!urls.length && Array.isArray(item?.media)) {
    for (const entry of item.media) {
      const value = String(entry?.url || entry?.src || entry?.image || "").trim();
      if (value) urls.push(value);
    }
  }
  if (!urls.length && fallbackCover) {
    urls.push(fallbackCover);
  }
  return [...new Set(urls)];
}

function pickSemanticField(primary, fallback) {
  const value = String(primary || "").trim();
  return value || fallback;
}

export default function FeedBlock({ verseId: verseIdProp, mode = "media", data, ui, behavior, interaction }) {
  const {
    emitIntent,
    routeState,
    routeParams,
    userSubAccount,
    verseSettings,
  } = useVerse();

  // PHASE-4: kernel runtime context (canonical (userId, verseId, verseType,
  // mode) source for blocks). Block-level overrides via props/behavior/data
  // still win — the kernel just stops the previous six-link fallback chain
  // from drifting per block.
  const runtime = useVerseRuntime();
  // PHASE-5: declarative manifest (or null for predefined rows that pre-date
  // Phase 5). The feed block reads `manifest.runtime.feed*` ahead of the
  // compiler-baked behavior props. Manifest absence falls back to behavior.
  const manifest = useVerseManifest();
  const manifestRuntime = manifest?.runtime || null;
  // PHASE-6: declared `feed.sort` policy. `null` for predefined rows or
  // when the manifest doesn't declare the behavior. The sort resolution
  // chain below layers this behind explicit overrides and user settings.
  const feedSortPolicy = useVerseBehavior("feed.sort");
  const declaredDefaultSort = feedSortPolicy?.defaultSort || null;
  // PHASE 10B-A2 Task 3 — declared content emphasis. Surfaces a
  // data-emphasis attribute on the feed root so styling/CSS can adapt
  // (e.g. media-heavy archetypes get a different card weight than
  // editorial). The mediaWeight flows into the request as a hint for
  // ranking-aware backends; consumers without manifest fall back.
  const contentEmphasisPolicy = useVerseBehavior("feed.contentEmphasis");
  const contentEmphasis = contentEmphasisPolicy?.emphasis || null;
  const contentEmphasisMediaWeight = Number.isFinite(contentEmphasisPolicy?.mediaWeight)
    ? contentEmphasisPolicy.mediaWeight
    : null;
  const verseId = runtime.verseId ?? verseIdProp;
  const rawVerseType =
    runtime.verseType ||
    manifest?.verseType ||
    behavior?.verseType ||
    data?.verseType ||
    "aesthetics";
  const verseType = normalizeVerseAvailabilityKey(rawVerseType) || "aesthetics";

  const aestheticId =
    behavior?.aestheticId ||
    data?.aestheticId ||
    routeState?.aestheticFilter ||
    routeParams?.id ||
    null;

  const defaultLane = verseSettings?.feed?.defaultLane || null;

  const uiCfg = useMemo(
    () => {
      // PHASE-5: prefer the manifest's declared layout family. The legacy
      // compiler-baked `behavior.defaultLayoutFamily` is the fallback path
      // for predefined rows that have no manifest.
      const declaredLayoutFamily =
        manifestRuntime?.feedLayoutFamily || behavior?.defaultLayoutFamily;
      const layoutFallback =
        declaredLayoutFamily && LAYOUT_TO_DISPLAY[declaredLayoutFamily]
          ? LAYOUT_TO_DISPLAY[declaredLayoutFamily]
          : null;
      const resolvedVariant = ui?.variant || (layoutFallback === "masonry" ? "masonry" : mode === "media" ? "masonry" : "list");
      const resolvedDisplayMode =
        ui?.displayMode ||
        layoutFallback ||
        (resolvedVariant === "masonry" ? "masonry" : "grid");

      return {
        title: ui?.title ?? "",
        dense: ui?.dense ?? false,
        variant: resolvedVariant,
        card: ui?.card || (mode === "media" ? "media" : "default"),
        displayMode: resolvedDisplayMode,
        cardWeight: ui?.cardWeight || "medium",
        contentDensity: ui?.contentDensity || "normal",
      };
    },
    [ui, mode, manifestRuntime?.feedLayoutFamily, behavior?.defaultLayoutFamily]
  );

  const feedSeed = routeState?.feedSeed || null;
  const seedIdQ = feedSeed?.seedId || undefined;
  const seedKindQ = feedSeed?.kind || (seedIdQ ? "aesthetic" : undefined);
  const seedTextQ = feedSeed?.seedText || undefined;
  const seedTagsQRaw = feedSeed?.seedTags || undefined;
  const seedTagsQ =
    Array.isArray(seedTagsQRaw)
      ? seedTagsQRaw.map((t) => String(t).replace(/^#/, "").trim()).filter(Boolean).join(",")
      : (typeof seedTagsQRaw === "string" ? seedTagsQRaw : undefined);

  const seedKey = useMemo(
    () => JSON.stringify({ seedIdQ, seedKindQ, seedTextQ, seedTagsQ }),
    [seedIdQ, seedKindQ, seedTextQ, seedTagsQ]
  );

  const [items, setItems] = useState(Array.isArray(data?.items) ? data.items : []);
  const [hasMore, setHasMore] = useState(true);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [loadError, setLoadError] = useState("");

  const scrollRef = useRef(null);
  const cursorRef = useRef(null);
  // Single-flight guard. Without these, this block fired the SAME feed request
  // up to six times per Verse entry: `fetchPage` listed `cfg.filters` — an
  // object rebuilt whenever the `behavior` prop changed identity — so the
  // callback got a new identity, the effect that depends on it re-ran, and
  // every one of those requests landed. None was cancelled and none was
  // sequence-checked, so a slow early response could overwrite a fast later
  // one, and `setLoading(false)` in the first `finally` cleared the spinner
  // while five requests were still in flight. That is the flicker.
  const requestSequenceRef = useRef(0);
  const requestControllerRef = useRef(null);
  // Always-current view of cfg, so fetchPage can read live values without
  // taking an unstable object as a dependency.
  const cfgRef = useRef(null);
  const viewedOnceRef = useRef(new Set());
  const viewEmittedRef = useRef(new Set());

  const handleIntent = (type, payload = {}, meta = {}) =>
    emitIntent({ type, from: "FeedBlock", payload, meta });

  const cfg = useMemo(() => {
    const baseFilters = behavior?.filters || {};
    const settingsSort = verseSettings?.feed?.defaultSort;
    // PHASE-6: sort resolution chain — explicit block override → user
    // setting → manifest-declared `feed.sort` default → engine fallback.
    // Trending is the engine's no-op fallback, so an explicit "trending"
    // value at any tier is dropped to keep the request URL clean.
    const sort =
      baseFilters.sort
      || (settingsSort && settingsSort !== "trending" ? settingsSort : undefined)
      || (declaredDefaultSort && declaredDefaultSort !== "trending" ? declaredDefaultSort : undefined);
    // PHASE-5: prefer manifest-declared feedFamily for the request filter.
    const declaredContentFamily = manifestRuntime?.feedFamily || behavior?.contentFamily || null;
    return {
      autoFetch: behavior?.autoFetch ?? true,
      endpoint: behavior?.endpoint || "/verses/feed",
      limit: behavior?.limit ?? 48,
      filters: {
        ...(sort ? { ...baseFilters, sort } : baseFilters),
        ...(declaredContentFamily ? { contentFamily: declaredContentFamily } : {}),
      },
    };
  }, [behavior, verseSettings?.feed?.defaultSort, manifestRuntime?.feedFamily, declaredDefaultSort]);

  const hiddenSet = useMemo(() => {
    const ids = interaction?.hiddenIds || [];
    return new Set(ids.map(String));
  }, [interaction?.hiddenIds]);

  const pickCoverUrl = useCallback((p) => {
    if (p.image) return p.image;

    const m = p.media;
    if (!m) return null;

    let arr = null;
    if (Array.isArray(m)) {
      arr = m;
    } else if (typeof m === "string") {
      try {
        const parsed = JSON.parse(m);
        arr = Array.isArray(parsed) ? parsed : null;
        if (!arr && typeof parsed === "string") return parsed;
      } catch {
        return m;
      }
    } else if (typeof m === "object") {
      return m.url || m.src || m.image || null;
    }

    if (!arr || arr.length === 0) return null;

    const cover = arr.find((x) => x?.isCover) || arr[0];
    return cover?.url || cover?.src || cover?.image || null;
  }, []);

  const normalizeFeedItem = useCallback((item) => {
    if (isSeedAssetLikeItem(item)) {
      const seedAssetId = String(
        item?.seedAssetId ||
        item?.seed_asset_id ||
        item?.assetId ||
        item?.asset_id ||
        item?.id ||
        ""
      ).trim();
      const author = normalizeSeedAuthor(item);
      const media = normalizeSeedMedia(item);
      const primaryMedia = media[0] || null;
      const cover =
        primaryMedia?.url ||
        item?.coverUrl ||
        item?.cover_url ||
        item?.imageUrl ||
        item?.image_url ||
        item?.thumbUrl ||
        item?.thumb_url ||
        null;
      if (!cover) return null;

      return {
        id: item?.id || `seed:${seedAssetId}`,
        moderation: item?.moderation || item?._moderation,
        contentOrigin: SEED_ASSET_CONTENT_ORIGIN,
        contentFamily: "image_dominant",
        layoutFamily: "masonry",
        focusMode: "gallery",
        compositionMode: null,
        videoDurationClass: null,
        seedAssetId,
        verseSubaccountId: null,
        userId: null,
        postType: "editorial_seed",
        text: item?.text || item?.caption_raw || item?.captionRaw || "",
        hashtags: Array.isArray(item?.hashtags) ? item.hashtags : [],
        createdAt:
          item?.createdAt ||
          item?.created_at ||
          item?.publishedAt ||
          item?.published_at ||
          item?.processedAt ||
          item?.processed_at ||
          null,
        coverUrl: cover,
        imageUrl: item?.imageUrl || item?.image_url || primaryMedia?.url || cover,
        thumbUrl: item?.thumbUrl || item?.thumb_url || primaryMedia?.thumbUrl || cover,
        mediaUrls: media.map((entry) => entry?.url).filter(Boolean),
        media,
        likeCount: Number(item?.likeCount ?? item?.like_count ?? 0) || 0,
        commentCount: Number(item?.commentCount ?? item?.comment_count ?? 0) || 0,
        saveCount: Number(item?.saveCount ?? item?.save_count ?? 0) || 0,
        viewCount: Number(item?.viewCount ?? item?.view_count ?? 0) || 0,
        author,
        displayName: item?.displayName || author.displayName || RORA_EDITORIAL_NAME,
        displayHandle: normalizeDisplayHandle(item?.displayHandle || author.handle, author.username),
        isSystem: item?.isSystem !== false,
        curatedLabel: item?.curatedLabel || item?.curated_label || "Curated by Rora",
        sourcePlatform: item?.sourcePlatform || item?.source_platform || null,
        sourcePageUrl: item?.sourcePageUrl || item?.source_page_url || null,
        sourceUrl: item?.sourceUrl || item?.source_url || item?.imageUrl || item?.image_url || cover || null,
        creatorName: item?.creatorName || item?.creator_name || null,
        creatorUrl: item?.creatorUrl || item?.creator_url || null,
        licenseType: item?.licenseType || item?.license_type || null,
        licenseUrl: item?.licenseUrl || item?.license_url || null,
        attributionText: item?.attributionText || item?.attribution_text || null,
        likedByMe: Boolean(item?.likedByMe),
        savedByMe: Boolean(item?.savedByMe),
        hiddenByMe: Boolean(item?.hiddenByMe),
        dismissedByMe: Boolean(item?.dismissedByMe),
        score: item?.score ?? null,
        reasons: item?.reasons ?? null,
        sensitive: false,
      };
    }

    const cover = pickCoverUrl(item);
    const counts = getPacketMetricCounts(item);
    const username = getPacketAuthorUsername(item);
    // PHASE-5: per-item semantics resolve through the manifest runtime first
    // (declared truth), then the legacy compiler-baked behavior props (for
    // predefined rows without a manifest), then heuristic fallbacks.
    const declaredContentFamily = manifestRuntime?.feedFamily || behavior?.contentFamily;
    const declaredLayoutFamily = manifestRuntime?.feedLayoutFamily || behavior?.defaultLayoutFamily;
    const declaredFocusMode = manifestRuntime?.feedFocusMode || behavior?.defaultFocusMode;
    const declaredCompositionMode = manifestRuntime?.feedCompositionMode || behavior?.compositionMode;
    const contentFamily = pickSemanticField(item?.contentFamily, declaredContentFamily || (cover ? "image_dominant" : "text_only"));
    const layoutFamily = pickSemanticField(item?.layoutFamily, declaredLayoutFamily || (contentFamily === "text_only" || contentFamily === "text_image" ? "column" : "grid"));
    const focusMode = pickSemanticField(item?.focusMode, declaredFocusMode || (contentFamily === "text_only" ? "reader" : contentFamily === "video_long" ? "watch" : contentFamily === "video_short" ? "rail" : contentFamily === "image_dominant" ? "gallery" : "contextual"));
    const mediaUrls = collectSemanticMediaUrls(item, cover);

    return {
      id: item.id,
      moderation: item?.moderation || item?._moderation,
      contentOrigin: "post",
      contentFamily,
      layoutFamily,
      focusMode,
      compositionMode: item?.compositionMode || declaredCompositionMode || null,
      videoDurationClass: item?.videoDurationClass || null,
      verseSubaccountId: getPacketSubaccountId(item),
      userId: item.user_id ?? item.userId ?? null,
      postType: getPacketPostType(item),
      text: getPacketPostText(item),
      coverUrl: mediaUrls[0] || cover,
      mediaUrls,
      likeCount: counts.likes,
      commentCount: counts.comments,
      likedByMe: getPacketLikedByMe(item),
      viewCount: counts.views,
      author: { username: item.author?.username || username },
      score: item.score ?? null,
      reasons: item.reasons ?? null,
      sensitive: item.sensitive ?? item.is_sensitive ?? false,
    };
  }, [
    behavior?.compositionMode,
    behavior?.contentFamily,
    behavior?.defaultFocusMode,
    behavior?.defaultLayoutFamily,
    manifestRuntime?.feedCompositionMode,
    manifestRuntime?.feedFamily,
    manifestRuntime?.feedFocusMode,
    manifestRuntime?.feedLayoutFamily,
    pickCoverUrl,
  ]);

  const emitSeedEvent = useCallback(async (assetId, eventType, metadata = {}) => {
    if (!assetId) return null;
    const response = await axios.post(FEED_SEED_EVENT_ENDPOINT, {
      verseType,
      verseId,
      assetId,
      eventType,
      metadata,
    });
    return response?.data || null;
  }, [verseId, verseType]);

  const authoredItems = useAuthoredPosts({ account: runtime.userId, verseId, persona: runtime.subaccountId || userSubAccount?.id }, items);
  const visibleItems = useMemo(
    () => authoredItems.map(item => item.composerOperationId ? normalizeFeedItem(item) : item).filter(Boolean).filter((item) => !hiddenSet.has(String(item.id))),
    [authoredItems, normalizeFeedItem, hiddenSet]
  );

  // The STABLE identity of the filter set. `cfg.filters` is a fresh object on
  // every cfg rebuild; its serialization is not. fetchPage depends on this
  // string and reads the object through cfgRef, so a re-render that changes
  // nothing semantically no longer produces a new fetchPage — and therefore no
  // longer produces another request.
  const filtersKey = useMemo(() => JSON.stringify(cfg.filters || {}), [cfg.filters]);
  cfgRef.current = cfg;

  // Refinement list 02 correction (owner, 22 Nov 2026: "any and all data that is cachable"): a block list opened before
  // in this app session shows what it last read at its first frame (verses/verseContentCache.js: per account, in
  // memory, reset with the session) and its first read then runs quietly over it.
  const blockCacheKey = Array.isArray(data?.items) || !cfg.autoFetch || !verseId ? null
    : JSON.stringify(["feed-block", String(verseId), verseType, mode, aestheticId || null, filtersKey, cfg.endpoint, cfg.limit, seedKey, defaultLane]);
  const blockSeedRef = useRef(undefined);
  if (blockSeedRef.current === undefined) {
    const cached = blockCacheKey ? verseContentCache.read("block-list", blockCacheKey) : null;
    blockSeedRef.current = cached?.items?.length ? { key: blockCacheKey } : null;
    if (blockSeedRef.current) {
      cursorRef.current = cached.cursor || null;
      setItems(cached.items);
      setHasMore(Boolean(cached.hasMore));
    }
  }

  const fetchPage = useCallback(
    async ({ reset = false, quiet = false } = {}) => {
      const activeCfg = cfgRef.current || {};
      if (!activeCfg.autoFetch || !verseId) return;
      if (Array.isArray(data?.items)) return;

      // Cancel whatever is still in flight before starting another. The
      // AestheticPhone feed has done this since it was written; the desktop
      // block never did.
      requestControllerRef.current?.abort();
      const controller = new AbortController();
      requestControllerRef.current = controller;
      const requestId = requestSequenceRef.current + 1;
      requestSequenceRef.current = requestId;
      const isCurrent = () => requestId === requestSequenceRef.current && !controller.signal.aborted;

      if (reset && !quiet) setLoading(true);
      else if (!reset) setLoadingMore(true);
      setLoadError("");

      try {
        const res = await axios.get(activeCfg.endpoint, {
          signal: controller.signal,
          params: {
            verseId,
            verseType,
            mode,
            limit: activeCfg.limit,
            cursor: reset ? null : cursorRef.current,
            aestheticId: aestheticId || undefined,
            lane: defaultLane || undefined,
            seedId: seedIdQ,
            seedKind: seedKindQ,
            seedText: seedTextQ,
            seedTags: seedTagsQ,
            // PHASE 10B-A2 Task 3 — content emphasis hint. The backend
            // reads `manifest.behaviors[id=feed.contentEmphasis]` as the
            // authoritative source; this query param is a cooperating
            // hint so the frontend's view of the policy is observable
            // in request logs and so the ranker can read it from the
            // request when manifest fetch is still in-flight.
            contentEmphasis: contentEmphasis || undefined,
            mediaWeightHint: contentEmphasisMediaWeight ?? undefined,
            ...activeCfg.filters,
          },
        });

        if (!isCurrent()) return;

        const rows = Array.isArray(res.data?.items) ? res.data.items : [];
        const nextCursor = res.data?.nextCursor ?? null;
        const normalized = rows.map(normalizeFeedItem).filter(Boolean);

        setItems((prev) => {
          if (reset) return normalized;
          const merged = [...prev, ...normalized];
          const deduped = [];
          const seen = new Set();
          for (const row of merged) {
            const key = String(row?.id ?? "");
            if (!key || seen.has(key)) continue;
            seen.add(key);
            deduped.push(row);
          }
          return deduped;
        });
        cursorRef.current = nextCursor;
        setHasMore(Boolean(nextCursor) && normalized.length > 0);
      } catch (err) {
        // An abort is this component cancelling itself, not a failure. Showing
        // "the feed could not be loaded" for it is how a superseded request
        // produced a visible error state on a page that was loading fine.
        const aborted = controller.signal.aborted
          || err?.name === "CanceledError" || err?.name === "AbortError" || err?.code === "ERR_CANCELED";
        if (aborted || !isCurrent()) return;
        // Over a cached list a failed quiet read keeps what is shown.
        if (quiet) return;
        setLoadError(reset
          ? "The feed could not be loaded."
          : "More posts could not be loaded."
        );
        setHasMore(false);
      } finally {
        // Only the newest request may clear the spinner. Previously the FIRST
        // response to arrive cleared it for all of them.
        if (isCurrent()) {
          setLoading(false);
          setLoadingMore(false);
        }
      }
    },
    [
      // cfg.* are read through cfgRef; only the STABLE key participates here.
      filtersKey,
      verseId,
      verseType,
      mode,
      aestheticId,
      defaultLane,
      data?.items,
      seedIdQ,
      seedKindQ,
      seedTextQ,
      seedTagsQ,
      contentEmphasis,
      contentEmphasisMediaWeight,
      normalizeFeedItem,
    ]
  );

  const onOpen = (item) => {
    if (item?.contentOrigin === SEED_ASSET_CONTENT_ORIGIN) {
      handleIntent("OPEN_POST_FOCUS", {
        postId: item.id,
        verseType,
        post: item,
      });
      void emitSeedEvent(item.seedAssetId, "open", { surface: "feed_card" }).catch(() => {});
      return;
    }

    const key = `${userSubAccount?.id || "me"}:${item.id}`;
    const vc = item.viewCount;

    const payload = {
      postId: item.id,
      verseType,
      post: { ...item, viewCount: vc },
    };

    if (!viewedOnceRef.current.has(key)) {
      void axios.post(`/verses/posts/${item.id}/view`, { verseType, verseId })
        .then(() => viewedOnceRef.current.add(key))
        .catch(() => {});
    }

    if (item?.focusMode === "reader" || item?.contentFamily === "text_only") {
      handleIntent("OPEN_VERSE_READER", payload);
      return;
    }

    if (item?.focusMode === "watch") {
      handleIntent("OPEN_VERSE_WATCH", { ...payload, viewerMode: "watch" });
      return;
    }

    if (item?.focusMode === "rail") {
      const railSeedItems = visibleItems.filter((entry) => entry?.focusMode === "rail" || entry?.contentFamily === "video_short");
      const initialIndex = Math.max(0, railSeedItems.findIndex((entry) => String(entry?.id) === String(item?.id)));
      handleIntent("OPEN_VERSE_WATCH", {
        ...payload,
        viewerMode: "rail",
        seedItems: railSeedItems,
        initialIndex,
      });
      return;
    }

    handleIntent("OPEN_POST_FOCUS", payload);

  };

  useEffect(() => {
    if (!Array.isArray(data?.items)) return;
    setItems(data.items.map(normalizeFeedItem).filter(Boolean));
    cursorRef.current = null;
    setHasMore(false);
  }, [data?.items, normalizeFeedItem]);

  useEffect(() => {
    if (Array.isArray(data?.items)) return;
    if (blockSeedRef.current && blockSeedRef.current.key === blockCacheKey) {
      fetchPage({ reset: true, quiet: true });
      return;
    }
    blockSeedRef.current = null;
    setItems([]);
    cursorRef.current = null;
    setHasMore(true);
    fetchPage({ reset: true });
  }, [verseId, verseType, mode, aestheticId, filtersKey, cfg.endpoint, cfg.limit, seedKey, data?.items, fetchPage]); // eslint-disable-line react-hooks/exhaustive-deps

  // The list as loaded (up to 96 posts), for the next visit.
  useEffect(() => {
    if (!blockCacheKey || loading || loadError || !items.length || items.length > 96) return;
    verseContentCache.write("block-list", blockCacheKey, { items, cursor: cursorRef.current, hasMore });
  }, [blockCacheKey, hasMore, items, loadError, loading]);

  // Cancel on unmount. Measured on the live site: leaving the Aesthetic Verse
  // left its feed request running for 8.9 SECONDS after the user was already
  // back on the Verse hub, competing with the hub's own requests (which took
  // 6.4s in the same window). The request could not be used by anyone once the
  // block was gone; it only consumed the connection and the server.
  useEffect(() => () => {
    requestSequenceRef.current += 1;
    requestControllerRef.current?.abort();
  }, []);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;

    const onScroll = () => {
      if (!hasMore || loadingMore || loading) return;
      const nearBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 800;
      if (nearBottom) fetchPage({ reset: false });
    };

    el.addEventListener("scroll", onScroll);
    return () => el.removeEventListener("scroll", onScroll);
  }, [hasMore, loadingMore, loading, fetchPage]);

  useEffect(() => {
    const container = scrollRef.current;
    if (!container || !verseType) return;

    const timers = new Map();
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const entityId = entry.target.dataset.feedEntityId;
          const entityKind = entry.target.dataset.feedEntityKind || "post";
          if (!entityId) continue;

          const seenKey = `${entityKind}:${entityId}`;
          if (entry.isIntersecting) {
            if (viewEmittedRef.current.has(seenKey) || timers.has(seenKey)) continue;
            const tid = setTimeout(() => {
              timers.delete(seenKey);
              if (viewEmittedRef.current.has(seenKey)) return;
              viewEmittedRef.current.add(seenKey);

              if (entityKind === "seed_asset") {
                axios.post(FEED_SEED_EVENT_ENDPOINT, {
                  verseType,
                  verseId,
                  assetId: entityId,
                  eventType: "view",
                  metadata: { surface: "feed_card" },
                }).catch(() => {});
                return;
              }

              if (isLocalPostId(entityId)) return;
              axios.post(FEED_EVENT_ENDPOINT, {
                verseType,
                verseId,
                postId: Number(entityId),
                eventType: "view",
              }).catch(() => {});
            }, 500);
            timers.set(seenKey, tid);
          } else {
            const tid = timers.get(seenKey);
            if (tid != null) {
              clearTimeout(tid);
              timers.delete(seenKey);
            }
          }
        }
      },
      { root: container, threshold: 0.5 }
    );

    const cards = container.querySelectorAll("[data-feed-entity-id]");
    cards.forEach((card) => observer.observe(card));

    return () => {
      observer.disconnect();
      for (const tid of timers.values()) clearTimeout(tid);
      timers.clear();
    };
  }, [visibleItems, verseId, verseType]);

  return (
    <div className={`feed-block mode-${mode} ${items.length === 0 ? "feedBlock-empty" : ""} variant-${uiCfg.variant} ${uiCfg.dense ? "dense" : ""} display-${uiCfg.displayMode} weight-${uiCfg.cardWeight} density-${uiCfg.contentDensity}`}>
      {uiCfg.title ? (
        <div className="feed-header">
          <h3>{uiCfg.title}</h3>
        </div>
      ) : null}

      {loading && !visibleItems.length && (
        <div className="feed-skeleton">
          <div className="sk-row" />
          <div className="sk-row" />
          <div className="sk-row" />
        </div>
      )}

      {!loading && loadError ? (
        <div className="feed-error" role="alert">
          <p>{loadError}</p>
          <button type="button" onClick={() => void fetchPage({ reset: visibleItems.length === 0 })}>
            Try again
          </button>
        </div>
      ) : null}

      {!loading && !loadError && visibleItems.length === 0 && (
        <div className="feed-empty">
          <p>No posts yet.</p>
        </div>
      )}

      {visibleItems.length !== 0 && (
        <div className="feed-scroll" ref={scrollRef}>
          <div className="feed-list">
            {visibleItems.map((item) => (
              <FeedCard
                key={item.id}
                item={item}
                card={uiCfg.card}
                actionMode={interaction?.mode || "open"}
                // Defaults to false, matching the declared default in
                // verseSettingsDeclaration and verseModel. It used to default
                // to true, so a marked post rendered unblurred for anyone whose
                // settings had not resolved yet — the unsafe state was the one
                // that held while the answer was unknown.
                showSensitive={verseSettings?.feed?.showSensitive ?? false}
                autoPlay={verseSettings?.feed?.autoplay ?? false}
                onHide={() => interaction?.onHide?.(item)}
                onOpen={() => (interaction?.onOpen ? interaction.onOpen(item) : onOpen(item))}
                onLongPress={(meta) => interaction?.onLongPress?.(item, meta)}
                longPressMs={interaction?.longPressMs}
                onUser={
                  item.contentOrigin === SEED_ASSET_CONTENT_ORIGIN
                    ? null
                    : () => handleIntent("OPEN_USER_OVERLAY", {
                        subAccId: item.verseSubaccountId,
                        verseType,
                      })
                }
                defaultFocusMode={behavior?.defaultFocusMode}
              />
            ))}
          </div>

          {loadingMore && (
            <div className="feed-skeleton" style={{ padding: 10 }}>
              <div className="sk-row" />
              <div className="sk-row" />
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function FeedCard({
  item,
  actionMode = "open",
  onHide,
  onOpen,
  onLongPress,
  longPressMs = 450,
  onUser,
  card = "media",
  // The declared default is false. A card rendered without the prop shows the
  // warning rather than hiding it.
  showSensitive = false,
  autoPlay = false,
  defaultFocusMode = null,
}) {
  const isMedia = card === "media";
  const isSeedAsset = item?.contentOrigin === SEED_ASSET_CONTENT_ORIGIN;
  const isSensitiveBlurred = item.sensitive && !showSensitive;
  const contentFamily = item?.contentFamily || "image_dominant";
  const layoutFamily = item?.layoutFamily || "grid";
  const focusMode = item?.focusMode || defaultFocusMode || "contextual";
  const compositionMode = item?.compositionMode || null;
  const mediaUrls = Array.isArray(item?.mediaUrls) && item.mediaUrls.length
    ? item.mediaUrls
    : [item?.coverUrl].filter(Boolean);
  const primaryMediaUrl = mediaUrls[0] || item?.coverUrl || "";
  const isVideo = contentFamily === "video_long" || contentFamily === "video_short";
  const entityKind = isSeedAsset ? "seed_asset" : "post";
  const entityId = isSeedAsset ? item.seedAssetId : item.id;
  const BASE_URL = import.meta.env.VITE_API_BASE_URL;
  const longPressTimerRef = useRef(null);
  const longPressHandledRef = useRef(false);
  const authorUsername = String(item?.author?.username || "anon").trim().replace(/^@+/, "") || "anon";
  const authorDisplayName = String(item?.author?.displayName || item?.author?.name || "").trim();
  const authorLabel =
    authorDisplayName && authorDisplayName.toLowerCase() !== authorUsername.toLowerCase()
      ? `${authorDisplayName} · @${authorUsername}`
      : `@${authorUsername}`;

  const clearLongPress = () => {
    if (longPressTimerRef.current) {
      clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  };

  useEffect(() => () => clearLongPress(), []);
  const postUnavailable = postMediaView(item).unavailable;
  useEffect(() => {
    if (!postUnavailable) return;
    clearLongPress();
    longPressHandledRef.current = false;
  }, [postUnavailable]);

  const onClick = () => {
    if (longPressHandledRef.current) {
      longPressHandledRef.current = false;
      return;
    }
    if (actionMode === "hide") onHide?.();
    else onOpen?.();
  };

  const startLongPress = (event) => {
    if (typeof onLongPress !== "function") return;
    clearLongPress();
    longPressHandledRef.current = false;
    const target = event.currentTarget;
    const rect = target?.getBoundingClientRect?.() || null;
    longPressTimerRef.current = setTimeout(() => {
      longPressHandledRef.current = true;
      onLongPress({
        anchorRect: rect
          ? { x: rect.left, y: rect.top, w: rect.width, h: rect.height }
          : null,
      });
    }, Math.max(250, Number(longPressMs) || 450));
  };

  const cancelLongPress = () => {
    clearLongPress();
    setTimeout(() => {
      longPressHandledRef.current = false;
    }, 0);
  };

  if (postUnavailable) return (
    <article className={`feed-card card-${card}`} data-feed-entity-id={entityId} data-feed-entity-kind={entityKind}>
      <VersePostNotice post={item} />
    </article>
  );

  return (
    <article
      className={`feed-card card-${card} type-${item.postType} family-${contentFamily} layout-${layoutFamily} focus-${focusMode}${compositionMode ? ` composition-${compositionMode}` : ""}${isSensitiveBlurred ? " is-sensitive" : ""}`}
      data-feed-entity-id={entityId}
      data-feed-entity-kind={entityKind}
      // The card opens its post; a control inside it (the author) acts alone.
      onClick={(event) => {
        if (innerControlTarget(event.target, event.currentTarget)) return;
        onClick();
      }}
      onPointerDown={startLongPress}
      onPointerUp={cancelLongPress}
      onPointerLeave={cancelLongPress}
      onPointerCancel={cancelLongPress}
      role="button"
      tabIndex={0}
      onKeyDown={(event) => {
        if (event.target !== event.currentTarget) return;
        if (event.key !== "Enter" && event.key !== " ") return;
        event.preventDefault();
        onClick?.();
      }}
      title={actionMode === "hide" ? "Click to hide" : "Open"}
    >
      {isSensitiveBlurred && (
        <div className="fc-sensitive-overlay">
          <span>Sensitive content</span>
        </div>
      )}

      {(contentFamily === "image_dominant" || contentFamily === "video_long" || contentFamily === "video_short") && isMedia && primaryMediaUrl ? (
        <div className="fc-media">
          {isVideo ? (
            <PostVideo post={item}
              className="fc-img"
              src={resolveMediaUrl(primaryMediaUrl, BASE_URL)}
              autoPlay={autoPlay}
              muted
              loop
              playsInline
              preload="metadata"
            />
          ) : (
            <PostImage post={item} className="fc-img" src={resolveMediaUrl(primaryMediaUrl, BASE_URL)} alt={item.text || ""} loading="lazy" />
          )}

          <div className="fc-overlay">
            <>
              <div className="fc-meta">
                {onUser ? (
                  <button
                    type="button"
                    className="fc-user"
                    onClick={(e) => {
                      e.stopPropagation();
                      onUser?.();
                    }}
                  >
                    {authorLabel}
                  </button>
                ) : (
                  <div className="fc-user">{authorLabel}</div>
                )}

                <div className="fc-stats">
                  <span><HeartI size={25} /><VersePostCount item={item} field="likeCount" value={item.likeCount} /></span>
                  <span><CommentI size={25} /> <VersePostCount item={item} field="commentCount" value={item.commentCount} /></span>
                </div>
              </div>

              {item.text ? <div className="fc-caption">{item.text}</div> : null}
              {contentFamily === "video_short" ? <div className="fc-badge is-video">Short</div> : null}
              {contentFamily === "video_long" ? <div className="fc-badge is-video">Watch</div> : null}
              {actionMode === "hide" ? <div className="fc-hideBadge">Hide</div> : null}
            </>
          </div>
        </div>
      ) : contentFamily === "text_image" ? (
        <div className="feed-card-body feed-card-body--textImage">
          <div className="feed-card-top">
            {onUser ? (
              <button
                type="button"
                className="feed-user"
                onClick={(e) => {
                  e.stopPropagation();
                  onUser?.();
                }}
              >
                {authorLabel}
              </button>
            ) : (
              <div className="feed-user">{authorLabel}</div>
            )}
          </div>
          <div className={`fc-textImage fc-textImage-${compositionMode || "text_first"}`}>
            {mediaUrls[0] ? (
              <div className="fc-textImage-media">
                <PostImage post={item} className="fc-textImage-img" src={resolveMediaUrl(mediaUrls[0], BASE_URL)} alt={item.text || ""} loading="lazy" />
              </div>
            ) : null}
            <div className="fc-textImage-copy">
              <h4 className="feed-title">{item.text?.slice(0, 96) || "Post"}</h4>
              <p className="fc-textBody">{item.text}</p>
              <div className="fc-inlineStats">
                <span><HeartI size={20} /><VersePostCount item={item} field="likeCount" value={item.likeCount} /></span>
                <span><CommentI size={20} /><VersePostCount item={item} field="commentCount" value={item.commentCount} /></span>
              </div>
            </div>
          </div>
        </div>
      ) : contentFamily === "text_only" ? (
        <div className="feed-card-body feed-card-body--reader">
          <div className="feed-card-top">
            {onUser ? (
              <button
                type="button"
                className="feed-user"
                onClick={(e) => {
                  e.stopPropagation();
                  onUser?.();
                }}
              >
                {authorLabel}
              </button>
            ) : (
              <div className="feed-user">{authorLabel}</div>
            )}
          </div>
          <h4 className="feed-title">{item.text?.slice(0, 96) || "Post"}</h4>
          <p className="fc-textBody">{item.text}</p>
          <div className="fc-inlineStats">
            <span><HeartI size={20} /><VersePostCount item={item} field="likeCount" value={item.likeCount} /></span>
            <span><CommentI size={20} /><VersePostCount item={item} field="commentCount" value={item.commentCount} /></span>
          </div>
          <div className="fc-readerHint">{focusMode === "reader" ? "Open in reader" : "Open post"}</div>
        </div>
      ) : (
        <div className="feed-card-body">
          <>
            <div className="feed-card-top">
              {onUser ? (
                <button
                  type="button"
                  className="feed-user"
                  onClick={(e) => {
                    e.stopPropagation();
                    onUser?.();
                  }}
                >
                  {authorLabel}
                </button>
              ) : (
                <div className="feed-user">{authorLabel}</div>
              )}
            </div>
            <h4 className="feed-title">{item.text?.slice(0, 80) || "Post"}</h4>
          </>
        </div>
      )}
    </article>
  );
}
import { isLocalPostId } from '../../verses/postIdentity.js';

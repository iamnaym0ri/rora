import VersePostCount from "../VersePostCount.jsx";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Heart, History, MessageCircle, RefreshCw, Search, Sparkles, Trash2, UserRound, X } from "lucide-react";
import axios from "../../axios.jsx";
import { verseContentCache } from "../verseContentCache.js";
import { normalizeVerseAvailabilityKey } from "../../main/utils/verseAvailability.js";
import { useVerse, useVerseRuntime } from "../../verseContext.js";
import ErrorToast from "../../platform/ErrorToast.jsx";

const BASE_URL = import.meta.env.VITE_API_BASE_URL;

function asText(value) {
  return String(value || "").trim();
}

function resolveMediaUrl(url, baseUrl = "") {
  if (!url) return "";
  const value = String(url);
  if (/^https?:\/\//i.test(value) || value.startsWith("data:") || value.startsWith("blob:")) return value;
  if (!baseUrl) return value;
  if (value.startsWith("/")) return `${baseUrl}${value}`;
  return `${baseUrl}/${value}`;
}

function prettyTitle(value) {
  return asText(value)
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .replace(/\b[a-z]/g, (char) => char.toUpperCase());
}

function normalizeDiscovery(rows) {
  const source = Array.isArray(rows) ? rows : [];
  return source.map((row, index) => {
    const id = asText(row?.id || row?.aestheticId || row?.aesthetic_id || row?.seedId || row?.seed_id);
    const title = asText(row?.title || row?.label || row?.name) || prettyTitle(id) || `Aesthetic ${index + 1}`;
    return {
      id: id || title.toLowerCase().replace(/\s+/g, "-"),
      title,
      seedText: asText(row?.seedText || row?.seed_text || row?.meta?.seedText || row?.meta?.seed_text || id || title),
      image: resolveMediaUrl(asText(row?.image || row?.imageUrl || row?.image_url || row?.coverImageUrl || row?.cover_image_url), BASE_URL),
    };
  });
}

function normalizeHistoryItem(row) {
  return {
    id: row?.id || `local-${asText(row?.query || row?.query_text)}`,
    query: asText(row?.query || row?.query_text),
    seedText: asText(row?.seedText || row?.seed_text || row?.meta?.seedText),
    seedTags: Array.isArray(row?.seedTags)
      ? row.seedTags
      : Array.isArray(row?.seed_tags)
        ? row.seed_tags
        : Array.isArray(row?.meta?.seedTags)
          ? row.meta.seedTags
          : [],
  };
}

function normalizeExploreSeeds(rows) {
  const source = Array.isArray(rows) ? rows : [];
  return source.map((row, index) => {
    const id = asText(row?.id || row?.seedId || row?.seed_id || row?.aestheticId || row?.aesthetic_id);
    const title = asText(row?.title || row?.label || row?.name) || prettyTitle(id) || `Aesthetic ${index + 1}`;
    const seedTags = Array.isArray(row?.seedTags)
      ? row.seedTags
      : Array.isArray(row?.seed_tags)
        ? row.seed_tags
        : Array.isArray(row?.tags)
          ? row.tags
          : [];
    return {
      id: id || title.toLowerCase().replace(/\s+/g, "-"),
      title,
      subtitle:
        asText(row?.subtitle || row?.description || row?.summary || row?.meta?.subtitle) ||
        "Freshly forming visual cluster",
      seedText: asText(row?.seedText || row?.seed_text || row?.meta?.seedText || row?.meta?.seed_text || id || title),
      seedTags,
      seedVec: row?.seedVec || row?.seed_vec || null,
      kind: asText(row?.kind) || "aesthetic",
      image: resolveMediaUrl(asText(row?.image || row?.imageUrl || row?.image_url || row?.coverImageUrl || row?.cover_image_url), BASE_URL),
    };
  });
}

function normalizeUser(row) {
  // `/verses/users/search` returns rows shaped as { id, versetype, profiledata, ... }
  // so the human-readable fields live under profiledata, not at the top level.
  const profile =
    (row && typeof row.profiledata === "object" && row.profiledata) ||
    (row && typeof row.profileData === "object" && row.profileData) ||
    {};
  return {
    id: row?.id || row?.subAccId || row?.subaccountId,
    username:
      asText(
        profile.username || profile.handle || row?.username || row?.handle
      ).replace(/^@+/, "") || "user",
    displayName:
      asText(
        profile.displayName ||
          profile.name ||
          row?.displayName ||
          row?.display_name ||
          row?.name ||
          profile.username ||
          row?.username
      ) || "User",
    pfp: asText(
      profile.pfp ||
        profile.avatarUrl ||
        profile.avatar_url ||
        profile.profile_picture ||
        row?.pfp ||
        row?.avatarUrl ||
        row?.avatar_url ||
        row?.profile_picture
    ),
  };
}

function pickContentImage(row) {
  const media = row?.media;
  if (Array.isArray(media)) {
    const cover = media.find((entry) => entry?.isCover) || media[0];
    return asText(cover?.url || cover?.src || cover?.image || cover?.publicUrl);
  }
  if (media && typeof media === "object") return asText(media.url || media.src || media.image || media.publicUrl);
  return asText(row?.coverUrl || row?.cover_url || row?.imageUrl || row?.image_url || row?.image || row?.media_url);
}

function pickPostId(row) {
  return row?.postId || row?.post_id || row?.id || "";
}

function isEditorialSeedItem(row) {
  const id = String(pickPostId(row) || "");
  return (
    id.startsWith("seed:") ||
    row?.postType === "editorial_seed" ||
    row?.post_type === "editorial_seed" ||
    row?.contentOrigin === "editorial_seed" ||
    row?.content_origin === "editorial_seed" ||
    !!row?.seedAssetId ||
    !!row?.seed_asset_id
  );
}

function canOpenPost(row) {
  return Boolean(row && typeof row === "object" && pickPostId(row) && !isEditorialSeedItem(row));
}

function pickTrendingTitle(row) {
  if (typeof row === "string") return prettyTitle(row);
  const top = Array.isArray(row?.top_aesthetics) ? row.top_aesthetics[0] : null;
  return prettyTitle(
    row?.aesthetic_id ||
      row?.aestheticId ||
      top?.id ||
      top?.title ||
      row?.top_aesthetic ||
      row?.caption ||
      row?.text ||
      "Trending"
  );
}

export default function AestheticPhoneExplore({ searchFocus, onReturnToFeed }) {
  const { emitIntent, routeState, setRouteState, verseSettings } = useVerse();
  const runtime = useVerseRuntime();
  const inputRef = useRef(null);
  const segmentSourceRef = useRef("auto");
  const [query, setQuery] = useState("");
  const [segment, setSegment] = useState("content");
  // Refinement list 02 correction (owner, 22 Nov 2026: "any and all data that is cachable"): Explore opened before in
  // this app session shows its rails and recent searches at the first frame (verses/verseContentCache.js); the reads
  // then run quietly over them.
  const exploreCacheKey = runtime.verseId ? `aesthetic-explore:${runtime.verseId}:${runtime.subaccountId || ""}` : null;
  const [exploreSeed] = useState(() => (exploreCacheKey ? verseContentCache.read("recipe", exploreCacheKey) : null) || null);
  const discoverySeededRef = useRef(Boolean(exploreSeed));
  const historySeededRef = useRef(Boolean(exploreSeed?.history));
  const [discovery, setDiscovery] = useState(() => exploreSeed?.discovery || []);
  const [trending, setTrending] = useState(() => exploreSeed?.trending || []);
  const [emergent, setEmergent] = useState(() => exploreSeed?.emergent || []);
  const [styleRailFallback, setStyleRailFallback] = useState(() => Boolean(exploreSeed?.styleRailFallback));
  const [users, setUsers] = useState([]);
  const [contentResults, setContentResults] = useState([]);
  const [loadingDiscovery, setLoadingDiscovery] = useState(() => !exploreSeed);
  const [searching, setSearching] = useState(false);
  const [loadingContent, setLoadingContent] = useState(false);
  const [loadingUsers, setLoadingUsers] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [history, setHistory] = useState(() => exploreSeed?.history || []);
  const [loadingHistory, setLoadingHistory] = useState(() => !exploreSeed?.history);
  const [historyError, setHistoryError] = useState("");
  const [discoveryError, setDiscoveryError] = useState("");
  const [discoveryNonce, setDiscoveryNonce] = useState(0);
  const [contentSearchError, setContentSearchError] = useState("");
  const [userSearchError, setUserSearchError] = useState("");
  const [submitError, setSubmitError] = useState("");
  const [contentSearchNonce, setContentSearchNonce] = useState(0);
  const [userSearchNonce, setUserSearchNonce] = useState(0);

  const verseId = runtime.verseId;
  const verseType = normalizeVerseAvailabilityKey(runtime.verseType) || "aesthetics";
  const trimmedQuery = query.trim();
  const searchMode = trimmedQuery.startsWith("@") ? "users" : "content";
  const activeSearchMode = segment === "users" || searchMode === "users" ? "users" : "content";
  const userSearchQuery = trimmedQuery.replace(/^@+/, "");
  const searchOverlayOpen = historyOpen || trimmedQuery.length > 0;
  const saveSearchHistory = verseSettings?.discovery?.saveSearchHistory !== false;

  useEffect(() => {
    if (!searchFocus) return;
    const raf = requestAnimationFrame(() => {
      inputRef.current?.focus?.({ preventScroll: true });
      setHistoryOpen(true);
      // Clear the one-shot only after focus has been committed. Clearing it
      // before the frame cancelled this very effect and made Search feel like
      // it ignored the first tap.
      setRouteState((state) => ({ ...(state || {}), phoneSearchFocus: false }));
    });
    return () => cancelAnimationFrame(raf);
  }, [searchFocus, setRouteState]);

  const loadHistory = useCallback(async (signal) => {
    if (!saveSearchHistory) {
      setHistory([]);
      setLoadingHistory(false);
      setHistoryError("");
      return;
    }
    if (!historySeededRef.current) setLoadingHistory(true);
    historySeededRef.current = false;
    setHistoryError("");
    try {
      const response = await axios.get("/verses/search/history", {
        params: { verseType, verseId, limit: 20 },
        signal,
      });
      if (signal?.aborted) return;
      const rows = Array.isArray(response.data?.items) ? response.data.items : [];
      setHistory(rows.map(normalizeHistoryItem).filter((item) => item.query));
    } catch {
      if (!signal?.aborted) setHistoryError("Recent searches could not be loaded.");
    } finally {
      if (!signal?.aborted) setLoadingHistory(false);
    }
  }, [saveSearchHistory, verseId, verseType]);

  useEffect(() => {
    const controller = new AbortController();
    void loadHistory(controller.signal);
    return () => controller.abort();
  }, [loadHistory]);

  useEffect(() => {
    let alive = true;
    // Over cached rails the first read is quiet.
    if (!discoverySeededRef.current) setLoadingDiscovery(true);
    discoverySeededRef.current = false;
    setDiscoveryError("");
    const loadExplore = async () => {
      try {
        const [discoveryResult, exploreResult] = await Promise.allSettled([
          axios.get("/verses/aesthetic/discovery", { params: { verseType, verseId, limit: 12 } }),
          axios.get("/verses/aesthetics/explore", { params: { verseType, verseId, limitTrending: 12, limitEmergent: 8 } }),
        ]);
        if (!alive) return;

        const discoveryPayload = discoveryResult.status === "fulfilled" ? discoveryResult.value.data : {};
        const explorePayload = exploreResult.status === "fulfilled" ? exploreResult.value.data : {};
        const discoveryFailed = discoveryResult.status === "rejected";
        const exploreFailed = exploreResult.status === "rejected";
        if (discoveryFailed && exploreFailed) {
          setDiscoveryError("Explore could not refresh. Try again when your connection is stable.");
          return;
        }
        if (discoveryFailed || exploreFailed) {
          setDiscoveryError("Some Explore sections could not refresh. Available results are still shown below.");
        }
        const discoveryRows = discoveryPayload.items || discoveryPayload.discovery || discoveryPayload.aesthetics;
        const nextTrending = Array.isArray(explorePayload.trending) ? explorePayload.trending : [];

        const emergentRows = Array.isArray(explorePayload.emergent) ? explorePayload.emergent : [];
        const tasteRows = Array.isArray(explorePayload.tasteRow) ? explorePayload.tasteRow : [];
        const fallbackStyleRows = tasteRows.length
          ? tasteRows
          : (!discoveryFailed && Array.isArray(discoveryRows) ? discoveryRows : []);
        const nextEmergent = emergentRows.length ? emergentRows : fallbackStyleRows;

        if (!alive) return;
        if (!discoveryFailed) setDiscovery(normalizeDiscovery(discoveryRows));
        if (!exploreFailed) {
          setTrending(nextTrending);
          setEmergent(nextEmergent);
          setStyleRailFallback(!emergentRows.length && fallbackStyleRows.length > 0);
        }
      } finally {
        if (alive) setLoadingDiscovery(false);
      }
    };
    void loadExplore();
    return () => {
      alive = false;
    };
  }, [discoveryNonce, verseId, verseType]);

  // The rails and recent searches as last read, for the next visit.
  useEffect(() => {
    if (!exploreCacheKey || loadingDiscovery || loadingHistory || (!discovery.length && !trending.length && !emergent.length)) return;
    verseContentCache.write("recipe", exploreCacheKey, { discovery, trending, emergent, styleRailFallback, history });
  }, [discovery, emergent, exploreCacheKey, history, loadingDiscovery, loadingHistory, styleRailFallback, trending]);

  useEffect(() => {
    if (activeSearchMode !== "users" || userSearchQuery.length < 1) {
      setUsers([]);
      setLoadingUsers(false);
      return undefined;
    }
    let alive = true;
    setLoadingUsers(true);
    setUserSearchError("");
    const timer = setTimeout(async () => {
      try {
        const response = await axios.get("/verses/users/search", {
          params: { verseType, verseId, q: userSearchQuery, limit: 10 },
        });
        if (alive) setUsers(Array.isArray(response.data?.users) ? response.data.users.map(normalizeUser) : []);
      } catch {
        if (alive) {
          setUsers([]);
          setUserSearchError("People search is unavailable. Try again.");
        }
      } finally {
        if (alive) setLoadingUsers(false);
      }
    }, 220);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [activeSearchMode, userSearchNonce, userSearchQuery, verseId, verseType]);

  useEffect(() => {
    if (activeSearchMode !== "content" || trimmedQuery.length < 2) {
      setContentResults([]);
      setLoadingContent(false);
      return undefined;
    }
    let alive = true;
    setLoadingContent(true);
    setContentSearchError("");
    const timer = setTimeout(async () => {
      try {
        const response = await axios.get("/verses/feed", {
          params: {
            verseType,
            verseId,
            mode: "media",
            limit: 8,
            seedKind: "search",
            seedText: trimmedQuery,
          },
        });
        if (alive) setContentResults(Array.isArray(response.data?.items) ? response.data.items : []);
      } catch {
        if (alive) {
          setContentResults([]);
          setContentSearchError("Content search is unavailable. Try again.");
        }
      } finally {
        if (alive) setLoadingContent(false);
      }
    }, 260);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [activeSearchMode, contentSearchNonce, trimmedQuery, verseId, verseType]);

  const submitSearch = useCallback(
    async (value = query) => {
      const trimmed = asText(value);
      if (!trimmed) return;
      setSearching(true);
      setSubmitError("");
      try {
        const response = await axios.post("/verses/search/submit", {
          verseType,
          verseId,
          query: trimmed,
        });
        const seed = response.data?.seed || {
          kind: "search",
          title: trimmed,
          seedId: response.data?.searchId || response.data?.historyItem?.id || null,
          seedText: response.data?.seedText || trimmed,
          seedTags: Array.isArray(response.data?.seedTags) ? response.data.seedTags : [],
          seedVec: response.data?.seedVec || null,
        };
        if (saveSearchHistory) {
          const returnedHistory = response.data?.historyItem || response.data?.entry;
          const nextHistory = normalizeHistoryItem(returnedHistory || {
            id: `local-${Date.now()}`,
            query: trimmed,
            seedText: seed.seedText,
            seedTags: seed.seedTags,
          });
          setHistory((current) => [
            nextHistory,
            ...current.filter((item) => item.id !== nextHistory.id && item.query.toLowerCase() !== trimmed.toLowerCase()),
          ].slice(0, 20));
        }
        emitIntent({
          type: "SET_FEED_SEED",
          from: "AestheticPhoneExplore",
          payload: { seed },
          meta: { source: "phone_search_submit" },
        });
        setRouteState((state) => ({
          ...(state || {}),
          feedSeed: seed,
          aestheticFilter: null,
          phoneSearchFocus: false,
          phoneTab: "feed",
        }));
        onReturnToFeed({ feedSeed: seed, aestheticFilter: null });
      } catch {
        setSubmitError("That search could not be applied. Your current feed has not changed.");
      } finally {
        setSearching(false);
      }
    },
    [emitIntent, onReturnToFeed, query, saveSearchHistory, setRouteState, verseId, verseType]
  );

  const removeHistoryItem = useCallback(async (item) => {
    if (!item?.id) return;
    const previous = history;
    setHistory((current) => current.filter((entry) => entry.id !== item.id));
    if (String(item.id).startsWith("local-")) return;
    try {
      await axios.delete(`/verses/search/history/${encodeURIComponent(item.id)}`, {
        params: { verseType, verseId },
      });
    } catch {
      setHistory(previous);
      setHistoryError("That search could not be removed.");
    }
  }, [history, verseId, verseType]);

  const pickHistoryItem = useCallback((item) => {
    if (!item?.query) return;
    const hasSeed = item.seedText || item.seedTags.length;
    if (!hasSeed) {
      setQuery(item.query);
      void submitSearch(item.query);
      return;
    }
    const seed = {
      kind: "search",
      title: item.query,
      seedId: item.id,
      seedText: item.seedText || item.query,
      seedTags: item.seedTags,
    };
    emitIntent({
      type: "SET_FEED_SEED",
      from: "AestheticPhoneExploreHistory",
      payload: { seed },
      meta: { source: "phone_search_history" },
    });
    onReturnToFeed({ feedSeed: seed, aestheticFilter: null });
  }, [emitIntent, onReturnToFeed, submitSearch]);

  const closeSearchMode = useCallback(() => {
    segmentSourceRef.current = "auto";
    setQuery("");
    setUsers([]);
    setContentResults([]);
    setHistoryOpen(false);
    setSegment("content");
    inputRef.current?.blur?.();
  }, []);

  useEffect(() => {
    if (!searchOverlayOpen) return undefined;
    const onKeyDown = (event) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      closeSearchMode();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [closeSearchMode, searchOverlayOpen]);

  const openContentResult = useCallback(
    (item) => {
      const postId = pickPostId(item);
      if (!postId) return;
      if (isEditorialSeedItem(item)) return;
      emitIntent({
        type: "OPEN_POST_FOCUS",
        from: "AestheticPhoneExplore",
        payload: {
          postId,
          verseType,
          verseId,
          post: item,
        },
        meta: { source: "phone_explore_search_result" },
      });
    },
    [emitIntent, verseId, verseType]
  );

  const openUserResult = useCallback(
    async (user) => {
      if (!user?.username && !user?.id) return;
      if (user.id) {
        emitIntent({
          type: "OPEN_USER_OVERLAY",
          from: "AestheticPhoneExplore",
          payload: { subAccId: user.id, verseType },
          meta: { source: "phone_explore_user_result" },
        });
        return;
      }
      const handle = String(user.username || "").replace(/^@+/, "");
      if (!handle) return;
      segmentSourceRef.current = "prefix";
      setQuery(`@${handle}`);
      setSegment("users");
      setHistoryOpen(true);
      try {
        const response = await axios.get("/verses/users/search", {
          params: { verseType, verseId, q: handle, limit: 6 },
        });
        const rows = Array.isArray(response.data?.users) ? response.data.users.map(normalizeUser) : [];
        setUsers(rows);
        const exact = rows.find((row) => String(row.username).toLowerCase() === handle.toLowerCase()) || rows[0];
        if (exact?.id) {
          emitIntent({
            type: "OPEN_USER_OVERLAY",
            from: "AestheticPhoneExplore",
            payload: { subAccId: exact.id, verseType },
            meta: { source: "phone_explore_user_lookup" },
          });
        }
      } catch {
        setUsers([]);
        setUserSearchError("That profile could not be opened. Try the search again.");
      }
    },
    [emitIntent, verseId, verseType]
  );

  const pickAesthetic = useCallback(
    (item) => {
      if (!item?.id) return;
      emitIntent({
        type: "SET_AESTHETIC_FILTER",
        from: "AestheticPhoneExplore",
        payload: { aestheticId: item.id },
        meta: { source: "phone_discovery_grid" },
      });
      setRouteState((state) => ({
        ...(state || {}),
        aestheticFilter: item.id,
        feedSeed: null,
        phoneSearchFocus: false,
        phoneTab: "feed",
      }));
      onReturnToFeed({ aestheticFilter: item.id, feedSeed: null });
    },
    [emitIntent, onReturnToFeed, setRouteState]
  );

  const pickSeed = useCallback(
    (item) => {
      if (!item?.id) return;
      const seed = {
        kind: item.kind || "aesthetic",
        title: item.title,
        seedId: item.id,
        seedText: item.seedText || item.title,
        seedTags: Array.isArray(item.seedTags) ? item.seedTags : [],
        seedVec: item.seedVec || null,
      };
      emitIntent({
        type: "SET_FEED_SEED",
        from: "AestheticPhoneExplore",
        payload: { seed },
        meta: { source: "phone_discover_new_aesthetic" },
      });
      setRouteState((state) => ({
        ...(state || {}),
        feedSeed: seed,
        aestheticFilter: null,
        phoneSearchFocus: false,
        phoneTab: "feed",
      }));
      onReturnToFeed({ feedSeed: seed, aestheticFilter: null });
    },
    [emitIntent, onReturnToFeed, setRouteState]
  );

  const emergentStyles = useMemo(() => normalizeExploreSeeds(emergent).slice(0, 8), [emergent]);

  return (
    <section
      className="av-phone-explore"
      data-role="phone-explore"
      data-search-open={searchOverlayOpen ? "true" : "false"}
    >
      <div className="av-phone-explore__sticky" data-role="explore-sticky-controls">
        <form
          className="av-phone-search"
          data-role="phone-search-form"
              onSubmit={(event) => {
                event.preventDefault();
                if (activeSearchMode === "content") void submitSearch();
              }}
            >
          <Search size={17} />
          <input
            ref={inputRef}
            value={query}
            onChange={(event) => {
              const next = event.target.value;
              setQuery(next);
              if (next.trim().startsWith("@")) {
                if (segment !== "users") segmentSourceRef.current = "prefix";
                setSegment("users");
              } else if (segmentSourceRef.current === "prefix") {
                segmentSourceRef.current = "auto";
                setSegment("content");
              }
              setHistoryOpen(true);
            }}
            onFocus={() => setHistoryOpen(true)}
            placeholder="Search aesthetics, posts, @people"
            aria-label="Search aesthetics"
            autoComplete="off"
          />
          {searchOverlayOpen ? (
            <button
              type="button"
              className="av-phone-search__clear"
              onClick={closeSearchMode}
              aria-label="Close search"
            >
              <X size={15} />
            </button>
          ) : null}
        </form>

        <div
          className="av-phone-segments"
          role="tablist"
          aria-label="Search result type"
          onKeyDown={(event) => {
            if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
            event.preventDefault();
            const next = segment === "content" ? "users" : "content";
            segmentSourceRef.current = "manual";
            setSegment(next);
            setQuery((value) => {
              const clean = value.trim().replace(/^@+/, "");
              return next === "users" ? `@${clean}` : clean;
            });
            requestAnimationFrame(() => {
              const button = event.currentTarget.querySelector(`[data-segment="${next}"]`);
              button?.focus?.();
            });
          }}
        >
          <button
            id="av-phone-search-tab-content"
            type="button"
            className={segment === "content" ? "is-active" : ""}
            onClick={() => {
              segmentSourceRef.current = "manual";
              setSegment("content");
              setQuery((value) => value.trim().replace(/^@+/, ""));
              inputRef.current?.focus?.({ preventScroll: true });
            }}
            role="tab"
            aria-selected={segment === "content"}
            aria-controls="av-phone-search-results-panel"
            tabIndex={segment === "content" ? 0 : -1}
            data-segment="content"
          >
            Content
          </button>
          <button
            id="av-phone-search-tab-users"
            type="button"
            className={segment === "users" ? "is-active" : ""}
            onClick={() => {
              segmentSourceRef.current = "manual";
              setSegment("users");
              setQuery((value) => {
                const trimmed = value.trim();
                return trimmed.startsWith("@") ? trimmed : `@${trimmed}`;
              });
              inputRef.current?.focus?.({ preventScroll: true });
            }}
            role="tab"
            aria-selected={segment === "users"}
            aria-controls="av-phone-search-results-panel"
            tabIndex={segment === "users" ? 0 : -1}
            data-segment="users"
          >
            Users
          </button>
        </div>
      </div>

      <div className="av-phone-explore__body">
        <div
          className="av-phone-explore__scroll"
          data-role="explore-card-scroll"
          aria-hidden={searchOverlayOpen ? "true" : undefined}
          inert={searchOverlayOpen ? true : undefined}
        >
          {!searchOverlayOpen && saveSearchHistory ? (
            <SearchHistoryList
              items={history}
              loading={loadingHistory}
              error={historyError}
              compact
              onPick={pickHistoryItem}
              onRemove={removeHistoryItem}
              onRetry={() => void loadHistory()}
            />
          ) : null}

          {discoveryError ? (
            <div className="av-phone-explore__notice" role="status">
              <span>{discoveryError}</span>
              <button type="button" onClick={() => setDiscoveryNonce((value) => value + 1)}>
                <RefreshCw size={14} aria-hidden="true" /> Retry
              </button>
            </div>
          ) : null}

          <section className="av-phone-discovery" data-role="aesthetic-discovery-grid">
            <div className="av-phone-section-head">
              <span><Sparkles size={15} /> Aesthetic discovery</span>
              {loadingDiscovery ? <em>Refreshing</em> : null}
            </div>
            <div className="av-phone-discovery__grid">
              {discovery.map((item, index) => {
                const isActive = routeState?.aestheticFilter === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    className={`av-phone-discovery-card av-phone-discovery-card--${index % 6}${isActive ? " is-active" : ""}`}
                    onClick={() => pickAesthetic(item)}
                    aria-pressed={isActive}
                  >
                    {item.image ? <img src={item.image} alt="" loading="lazy" /> : null}
                    <span>{item.title}</span>
                  </button>
                );
              })}
              {!loadingDiscovery && !discovery.length ? (
                <div className="av-phone-discovery__empty">
                  <strong>No aesthetics to explore yet.</strong>
                  <span>{discoveryError ? "Retry to load this collection." : "New aesthetics will appear here as the Verse grows."}</span>
                </div>
              ) : null}
            </div>
          </section>

          <ExploreTrendingRail
            loading={loadingDiscovery}
            items={trending}
            onOpen={openContentResult}
          />

          {verseSettings?.discovery?.showEmergentStyles !== false ? (
            <ExploreStyleRail
              loading={loadingDiscovery}
              items={emergentStyles}
              fallback={styleRailFallback}
              onPick={pickSeed}
            />
          ) : null}
        </div>

        {searchOverlayOpen ? (
          <div
            className="av-phone-search-overlay"
            data-role="search-results-overlay"
            data-mode={activeSearchMode}
            role="region"
            aria-label="Search results"
          >
            <div
              id="av-phone-search-results-panel"
              className="av-phone-search-results"
              data-role="search-results"
              role="tabpanel"
              aria-labelledby={activeSearchMode === "users" ? "av-phone-search-tab-users" : "av-phone-search-tab-content"}
            >
              {activeSearchMode === "content" ? (
                <>
                  <div className="av-phone-search-results__head">
                    <span>Content search</span>
                    {searching || loadingContent ? <em>Searching</em> : null}
                  </div>
                  {trimmedQuery.length < 2 ? (
                    saveSearchHistory ? (
                      <SearchHistoryList
                        items={history}
                        loading={loadingHistory}
                        error={historyError}
                        onPick={pickHistoryItem}
                        onRemove={removeHistoryItem}
                        onRetry={() => void loadHistory()}
                      />
                    ) : (
                      <div className="av-phone-search-results__empty">Type to search aesthetics and posts.</div>
                    )
                  ) : (
                    <div className="av-phone-result-grid" data-role="content-results">
                      {loadingContent && !contentResults.length
                        ? Array.from({ length: 6 }).map((_, index) => (
                            <span
                              key={`content-skeleton-${index}`}
                              className="av-phone-result-card av-phone-result-card--skeleton"
                              aria-hidden="true"
                            />
                          ))
                        : contentResults.slice(0, 8).map((item, index) => {
                            const image = pickContentImage(item);
                            return (
                              <button
                                key={item.id || index}
                                type="button"
                                className="av-phone-result-card"
                                data-role="search-result-post"
                                aria-label={asText(item?.caption || item?.text || item?.title) || `Open result ${index + 1}`}
                                onClick={() => openContentResult(item)}
                              >
                                {image ? <img src={image} alt="" loading="lazy" /> : <span aria-hidden="true" />}
                              </button>
                            );
                          })}
                      {contentSearchError ? (
                        <div className="av-phone-search-results__error" role="alert">
                          <span>{contentSearchError}</span>
                          <button type="button" onClick={() => setContentSearchNonce((value) => value + 1)}>Try again</button>
                        </div>
                      ) : null}
                      {trimmedQuery.length >= 2 && !loadingContent && !contentResults.length && !contentSearchError ? (
                        <div className="av-phone-search-results__empty">No content yet.</div>
                      ) : null}
                    </div>
                  )}
                  <ErrorToast message={submitError} id="aesthetic-explore-search-error" />
                </>
              ) : (
                <div className="av-phone-user-results" data-role="user-results">
                  {userSearchQuery ? (
                    users.map((user) => (
                      <button
                        key={user.id || user.username}
                        type="button"
                        className="av-phone-user-row"
                        data-role="search-result-user"
                        onClick={() => void openUserResult(user)}
                      >
                        <span className="av-phone-user-row__avatar">
                          {user.pfp ? <img src={user.pfp} alt="" /> : <UserRound size={18} />}
                        </span>
                        <span>
                          <b>{user.displayName}</b>
                          <em>@{user.username}</em>
                        </span>
                      </button>
                    ))
                  ) : (
                    <div className="av-phone-search-results__empty">Type a handle after @.</div>
                  )}
                  {userSearchQuery && loadingUsers && !users.length ? (
                    <div className="av-phone-search-results__empty">Searching people…</div>
                  ) : null}
                  {userSearchError ? (
                    <div className="av-phone-search-results__error" role="alert">
                      <span>{userSearchError}</span>
                      <button type="button" onClick={() => setUserSearchNonce((value) => value + 1)}>Try again</button>
                    </div>
                  ) : null}
                  {userSearchQuery && !loadingUsers && !users.length && !userSearchError ? (
                    <div className="av-phone-search-results__empty">No people found.</div>
                  ) : null}
                </div>
              )}
            </div>
          </div>
        ) : null}
      </div>
    </section>
  );
}

function SearchHistoryList({ items, loading, error, compact = false, onPick, onRemove, onRetry }) {
  const rows = Array.isArray(items) ? items.slice(0, compact ? 5 : 12) : [];
  return (
    <section
      className={`av-phone-search-history${compact ? " is-compact" : ""}`}
      data-role="search-history"
      aria-label="Recent searches"
    >
      <div className="av-phone-search-history__head">
        <span><History size={14} aria-hidden="true" /> Recent searches</span>
        {loading ? <em>Loading</em> : null}
      </div>
      {error ? (
        <div className="av-phone-search-history__state" role="status">
          <span>{error}</span>
          <button type="button" onClick={onRetry}>Retry</button>
        </div>
      ) : null}
      {!loading && !error && !rows.length ? (
        <div className="av-phone-search-history__state">Your recent searches will appear here.</div>
      ) : null}
      {rows.length ? (
        <div className="av-phone-search-history__list">
          {rows.map((item) => (
            <div key={item.id || item.query} className="av-phone-search-history__row">
              <button type="button" className="av-phone-search-history__query" onClick={() => onPick?.(item)}>
                <Search size={13} aria-hidden="true" />
                <span>{item.query}</span>
              </button>
              <button
                type="button"
                className="av-phone-search-history__remove"
                aria-label={`Remove search: ${item.query}`}
                onClick={() => onRemove?.(item)}
              >
                <Trash2 size={13} aria-hidden="true" />
              </button>
            </div>
          ))}
        </div>
      ) : null}
    </section>
  );
}

function ExploreTrendingRail({ loading, items, onOpen }) {
  const rows = Array.isArray(items) ? items.slice(0, 10) : [];
  return (
    <section className="av-phone-exploreRail" data-role="trending-tags" data-section="mobile-trending-posts">
      <div className="av-phone-section-head">
        <span><Sparkles size={15} /> Trending for you</span>
      </div>
      <div className="av-phone-exploreRail__scroller">
        {loading ? (
          Array.from({ length: 4 }).map((_, index) => (
            <span
              key={`av-phone-trending-skeleton-${index}`}
              className="av-phone-trending-card av-phone-trending-card--skeleton"
              aria-hidden="true"
            />
          ))
        ) : rows.length ? (
          rows.map((item, index) => {
            const image = resolveMediaUrl(pickContentImage(item), BASE_URL);
            const canOpen = canOpenPost(item);
            return (
              <button
                key={item?.id || `trend-${index}`}
                type="button"
                className={`av-phone-trending-card av-phone-trending-card--${index % 4}`}
                data-role="mobile-trending-post"
                data-has-image={image ? "true" : "false"}
                onClick={() => {
                  if (canOpen) onOpen(item);
                }}
                disabled={!canOpen}
              >
                {image ? <img src={image} alt="" loading="lazy" /> : null}
                <span className="av-phone-trending-card__shade" aria-hidden="true" />
                <span className="av-phone-trending-card__copy">
                  <b>{pickTrendingTitle(item)}</b>
                  <em>
                    <span><Heart size={13} /> <VersePostCount item={item} field="likeCount" value={Number(item?.like_count ?? item?.likes_count ?? item?.likeCount ?? 0) || 0} /></span>
                    <span><MessageCircle size={13} /> <VersePostCount item={item} field="commentCount" value={Number(item?.comment_count ?? item?.commentCount ?? 0) || 0} /></span>
                  </em>
                </span>
              </button>
            );
          })
        ) : (
          <span className="av-phone-exploreRail__empty">Trending is warming up.</span>
        )}
      </div>
    </section>
  );
}

function ExploreStyleRail({ loading, items, fallback, onPick }) {
  const rows = Array.isArray(items) ? items.slice(0, 8) : [];
  return (
    <section className="av-phone-exploreRail" data-role="mobile-discover-new-aesthetics">
      <div className="av-phone-section-head">
        <span><Sparkles size={15} /> {fallback ? "Discover aesthetics" : "Discover new aesthetics"}</span>
      </div>
      <div className="av-phone-styleRail">
        {loading ? (
          Array.from({ length: 4 }).map((_, index) => (
            <span
              key={`av-phone-style-skeleton-${index}`}
              className="av-phone-style-card av-phone-style-card--skeleton"
              aria-hidden="true"
            />
          ))
        ) : rows.length ? (
          rows.map((item, index) => (
            <button
              key={item.id || `style-${index}`}
              type="button"
              className={`av-phone-style-card av-phone-style-card--${index % 4}`}
              data-has-image={item.image ? "true" : "false"}
              onClick={() => onPick(item)}
            >
              {item.image ? <img src={item.image} alt="" loading="lazy" /> : null}
              <span className="av-phone-style-card__shade" aria-hidden="true" />
              <span className="av-phone-style-card__copy">
                <b>{item.title}</b>
                <em>{item.subtitle}</em>
              </span>
            </button>
          ))
        ) : (
          <span className="av-phone-exploreRail__empty">New aesthetics will appear here.</span>
        )}
      </div>
    </section>
  );
}

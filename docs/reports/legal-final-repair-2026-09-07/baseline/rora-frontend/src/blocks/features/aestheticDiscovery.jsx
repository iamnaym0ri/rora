import { useEffect, useMemo, useRef, useState, useCallback } from "react";
import axios from "../../axios.jsx";
import { PostI, XI } from "../../assets/svg.jsx";
import { useVerse, useVerseRuntime, useVerseBehavior } from "../../verseContext.js";
import LoadingState from "../../components/LoadingState.jsx";
import { normalizeVerseAvailabilityKey } from "../../main/utils/verseAvailability.js";
import "../../verse.css";

function nonEmptyString(value) {
  if (typeof value !== "string") return "";
  return value.trim();
}

function titleCase(value) {
  const v = nonEmptyString(value);
  if (!v) return "";
  return v
    .split(" ")
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}

function prettifyAestheticId(id) {
  const raw = nonEmptyString(id);
  if (!raw) return "";
  return titleCase(
    raw
      .replace(/([a-z])([A-Z])/g, "$1 $2")
      .replace(/[_-]+/g, " ")
      .replace(/\s+/g, " ")
  );
}

function pickDiscoveryImage(row) {
  const meta = row?.meta && typeof row.meta === "object" ? row.meta : {};
  const candidates = [
    row?.image,
    row?.imageUrl,
    row?.image_url,
    row?.thumb,
    row?.thumbnail,
    row?.thumbnailUrl,
    row?.thumbnail_url,
    row?.coverImage,
    row?.cover_image,
    row?.coverImageUrl,
    row?.cover_image_url,
    row?.representativeImageUrl,
    row?.representative_image_url,
    row?.previewImageUrl,
    row?.preview_image_url,
    meta?.image,
    meta?.imageUrl,
    meta?.image_url,
    meta?.thumb,
    meta?.thumbnail,
    meta?.thumbnailUrl,
    meta?.thumbnail_url,
    meta?.coverImageUrl,
    meta?.cover_image_url,
    meta?.previewImageUrl,
    meta?.preview_image_url,
    meta?.representativeImageUrl,
    meta?.representative_image_url,
    meta?.topClipImageUrl,
    meta?.top_clip_image_url,
  ]
    .map(nonEmptyString)
    .filter(Boolean);

  return candidates[0] || "";
}

function normalizeSeedTags(row) {
  const raw = row?.seedTags ?? row?.seed_tags ?? row?.tags ?? row?.meta?.seedTags ?? row?.meta?.seed_tags ?? [];
  if (!Array.isArray(raw)) return [];
  return raw.map((x) => nonEmptyString(String(x))).filter(Boolean);
}

function normalizeDiscoveryList(rows = []) {
  const src = Array.isArray(rows) ? rows : [];
  return src
    .map((row, index) => {
      const id =
        nonEmptyString(row?.id) ||
        nonEmptyString(row?.aestheticId) ||
        nonEmptyString(row?.aesthetic_id) ||
        nonEmptyString(row?.seedId) ||
        nonEmptyString(row?.seed_id) ||
        nonEmptyString(row?.seedKey) ||
        nonEmptyString(row?.seed_key) ||
        "";

      const titleCandidate =
        nonEmptyString(row?.title) ||
        nonEmptyString(row?.label) ||
        nonEmptyString(row?.name) ||
        "";

      const prettyId = prettifyAestheticId(id);
      const labelBase = titleCandidate || prettyId || `Aesthetic ${index + 1}`;
      const label = /aesthetic/i.test(labelBase) ? labelBase : `${labelBase} Aesthetic`;

      return {
        key: id || `aesthetic-${index}`,
        id: id || null,
        label,
        image: pickDiscoveryImage(row),
        seedText:
          nonEmptyString(row?.seedText) ||
          nonEmptyString(row?.seed_text) ||
          nonEmptyString(row?.meta?.seedText) ||
          nonEmptyString(row?.meta?.seed_text) ||
          id,
        seedTags: normalizeSeedTags(row),
      };
    })
    .filter((item) => item.label);
}

function AestheticThumbnail({ image, label }) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [image]);

  if (!image || failed) {
    return <span className="aest-disc__thumbFallback">{label.slice(0, 1)}</span>;
  }

  return (
    <img
      src={image}
      alt=""
      loading="lazy"
      draggable={false}
      onError={() => setFailed(true)}
    />
  );
}

export default function AestheticDiscoveryBlock({ mode = "filter", data, ui, behavior, tabletDrawer = false }) {
  const { emitIntent, routeState, verseSettings } = useVerse();
  const runtime = useVerseRuntime();

  // PHASE 10B-A2 Task 3 — read the declared discovery posture. The
  // manifest policy is the authoritative source for `maxItems` and
  // `rail` (on/off/auto). Predefined verses without a manifest fall
  // through to the legacy prop defaults.
  const discoveryPosture = useVerseBehavior("feed.discoveryPosture");

  const rawVerseType =
    behavior?.verseType ||
    data?.verseType ||
    runtime.verseType ||
    "aesthetics";
  const verseType = normalizeVerseAvailabilityKey(rawVerseType) || "aesthetics";
  const verseId = runtime.verseId;

  const cfg = useMemo(() => {
    const defaults = {
      columns: 1,
      cardRadius: 14,
      showLabels: true,
      density: "compact",
      variant: "rail",
      placeholder: "Search vibes…",
      maxSuggest: 8,
      discoveryLimit: 8,
      endpoints: {
        historyList: "/verses/search/history",
        search: "/verses/search/submit",
        historyDelete: "/verses/search/history", // will call `${historyDelete}/${id}`
        discovery: "/verses/aesthetic/discovery",
      },
    };

    const merged = {
      ...defaults,
      ...(ui || {}),
      ...(behavior || {}),
    };

    merged.endpoints = {
      ...defaults.endpoints,
      ...(ui?.endpoints || {}),
      ...(behavior?.endpoints || {}),
    };

    // PHASE 10B-A2 Task 3 — manifest discovery posture wins when
    // declared. `maxItems > 0` overrides the prop discoveryLimit.
    if (discoveryPosture && Number.isFinite(discoveryPosture.maxItems) && discoveryPosture.maxItems > 0) {
      merged.discoveryLimit = discoveryPosture.maxItems;
    }
    if (discoveryPosture && discoveryPosture.rail === "off") {
      merged.discoveryLimit = 0;
    }

    return merged;
  }, [ui, behavior, discoveryPosture]);

  const usesUnifiedNavbarSearch =
    !tabletDrawer
    && ["aesthetic", "aesthetics"].includes(String(verseType || "").trim().toLowerCase());
  const discoveryFetchLimit = usesUnifiedNavbarSearch
    ? Math.max(Number(cfg.discoveryLimit) || 8, 16)
    : Number(cfg.discoveryLimit) || 8;

  const normHist = (r) => ({
    id: r.id,
    query: r.query ?? r.query_text ?? "",
    seedText: r.seedText ?? r.meta?.seedText ?? "",
    seedTags: r.seedTags ?? r.meta?.seedTags ?? [],
    createdAt: r.createdAt ?? r.created_at ?? null,
    useCount: r.useCount ?? r.use_count ?? 0,
  });


  const activeAestheticId =
    routeState?.aestheticFilter ??
    routeState?.aestheticId ??
    null;

  const isTabletDrawer = tabletDrawer === true;
  const saveSearchHistory = !isTabletDrawer
    && !usesUnifiedNavbarSearch
    && verseSettings?.discovery?.saveSearchHistory !== false;

  const [query, setQuery] = useState("");
  const [history, setHistory] = useState([]); // [{id, query, seedText, seedTags, createdAt}]
  const [loadingHist, setLoadingHist] = useState(true);
  const [busy, setBusy] = useState(false);
  const payloadDiscovery = useMemo(() => {
    const rows =
      data?.discovery ??
      data?.aesthetics ??
      data?.items ??
      [];
    return normalizeDiscoveryList(rows);
  }, [data]);
  const [discovery, setDiscovery] = useState(payloadDiscovery);
  const [loadingDiscovery, setLoadingDiscovery] = useState(false);
  const [discoveryError, setDiscoveryError] = useState("");
  const [discoveryAttempt, setDiscoveryAttempt] = useState(0);
  const [historyError, setHistoryError] = useState("");
  const [historyAttempt, setHistoryAttempt] = useState(0);
  const [searchError, setSearchError] = useState("");

  const [suggestOpen, setSuggestOpen] = useState(false);
  const [activeSuggestion, setActiveSuggestion] = useState(-1);
  const inputRef = useRef(null);

  useEffect(() => {
    if (payloadDiscovery.length) setDiscovery(payloadDiscovery);
  }, [payloadDiscovery]);

  // --- load dynamic aesthetic discovery rows ---
  useEffect(() => {
    let alive = true;

    (async () => {
      setLoadingDiscovery(true);
      setDiscoveryError("");
      try {
        const res = await axios.get(cfg.endpoints.discovery, {
          params: {
            verseType,
            verseId,
            limit: discoveryFetchLimit,
          },
        });

        const rows = normalizeDiscoveryList(
          res.data?.discovery ?? res.data?.items ?? []
        );

        if (!alive) return;

        if (rows.length) {
          setDiscovery(rows);
        } else if (!payloadDiscovery.length) {
          setDiscovery([]);
        }
      } catch (e) {
        if (!alive) return;
        setDiscoveryError(e?.response?.data?.error || "Discovery is unavailable right now.");
      } finally {
        if (alive) setLoadingDiscovery(false);
      }
    })();

    return () => {
      alive = false;
    };
  }, [cfg.endpoints.discovery, discoveryAttempt, discoveryFetchLimit, verseId, verseType, payloadDiscovery.length]);

  // --- load history ---
  useEffect(() => {
    if (!saveSearchHistory) {
      setHistory([]);
      setLoadingHist(false);
      return undefined;
    }

    let alive = true;
    (async () => {
      setLoadingHist(true);
      setHistoryError("");
      try {
        const res = await axios.get(cfg.endpoints.historyList, {
          params: { verseType, verseId, limit: 60 },
        });
        const rows = Array.isArray(res.data?.items) ? res.data.items : [];
        if (alive) setHistory(rows.map(normHist));
      } catch (e) {
        if (alive) setHistoryError(e?.response?.data?.error || "Search history could not load.");
      } finally {
        if (alive) setLoadingHist(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, [cfg.endpoints.historyList, historyAttempt, saveSearchHistory, verseId, verseType]);

  // --- suggestions (typeahead over history) ---
  const suggestions = useMemo(() => {
    const s = query.trim().toLowerCase();
    if (!s) return [];
    return history
      .filter((h) => String(h.query || "").toLowerCase().includes(s))
      .slice(0, cfg.maxSuggest);
  }, [query, history, cfg.maxSuggest]);

  const openSuggest = useCallback(() => {
    if (suggestions.length) setSuggestOpen(true);
  }, [suggestions.length]);

  const closeSuggest = useCallback(() => {
    setSuggestOpen(false);
    setActiveSuggestion(-1);
  }, []);

  // --- helper: apply seed to feed (shared state) ---
  const applyFeedSeed = useCallback(
    (seed) => {
      // IMPORTANT: search should override aesthetic filter
      emitIntent({
        type: "SET_FEED_SEED",
        from: "AestheticDiscoveryBlock",
        payload: { seed },
        meta: {},
      });
    },
    [emitIntent]
  );

  // --- run a search (backend builds vector + returns seed) ---
  const runSearch = useCallback(
    async (q) => {
      const trimmed = String(q || "").trim();
      if (!trimmed || busy) return;

      setBusy(true);
      setSearchError("");
      try {
        const res = await axios.post(cfg.endpoints.search, {
          verseType,
          verseId,
          query: trimmed,
        });

        // expected:
        // res.data.seed = { kind:"search", title, seedText, seedTags, seedId? }
        // res.data.historyItem = { id, query, seedText, seedTags, createdAt }
        const seed = res.data?.seed;
        const entry = res.data?.historyItem ?? res.data?.entry;
        const historyItem = entry ? normHist(entry) : null;

        if (seed) {
          // Only replace the current feed after the search succeeded. A failed
          // request must leave the active filter and results untouched.
          emitIntent({
            type: "SET_AESTHETIC_FILTER",
            from: "AestheticDiscoveryBlock",
            payload: { aestheticId: null },
            meta: {},
          });
          applyFeedSeed(seed);
        }

        if (saveSearchHistory) {
          if (historyItem?.id) {
            setHistory((prev) => {
              const next = prev.filter((x) => x.id !== historyItem.id);
              return [historyItem, ...next];
            });
          } else {
            // fallback: keep a local-only entry if backend doesn't return one
            setHistory((prev) => {
              const exists = prev.find((x) => String(x.query).toLowerCase() === trimmed.toLowerCase());
              if (exists) return [exists, ...prev.filter((x) => x !== exists)];
              return [{ id: `local-${Date.now()}`, query: trimmed }, ...prev];
            });
          }
        }
      } catch (e) {
        setSearchError(e?.response?.data?.error || "Search could not run. Your current feed is unchanged.");
      } finally {
        setBusy(false);
      }
    },
    [applyFeedSeed, busy, cfg.endpoints.search, emitIntent, saveSearchHistory, verseId, verseType]
  );

  // --- remove history entry ---
  const removeHistory = useCallback(
    async (item) => {
      if (!saveSearchHistory) return;
      if (!item?.id) return;
      const id = item.id;
      const previousHistory = history;

      // optimistic
      setHistory((prev) => prev.filter((x) => x.id !== id));

      // only hit backend for non-local ids
      if (String(id).startsWith("local-")) return;

      try {
        await axios.delete(`${cfg.endpoints.historyDelete}/${id}`, {
          params: { verseType, verseId },
        });
      } catch (e) {
        setHistory(previousHistory);
        setHistoryError(e?.response?.data?.error || "That history item could not be removed.");
      }
    },
    [cfg.endpoints.historyDelete, history, saveSearchHistory, verseId, verseType]
  );

  // --- clicking a history entry: re-apply without rebuilding (if it has seedText/tags), else rebuild ---
  const onPickHistory = useCallback(
    async (h) => {
      closeSuggest();
      setQuery(h.query || "");
      const hasSeedSignals =
        (typeof h.seedText === "string" && h.seedText.trim()) ||
        (Array.isArray(h.seedTags) && h.seedTags.length);

      if (hasSeedSignals) {
        applyFeedSeed({
          kind: "search",
          title: h.query || "Search",
          seedId: h.id,
          seedText: h.seedText || h.query || "",
          seedTags: Array.isArray(h.seedTags) ? h.seedTags : [],
        });
      } else {
        await runSearch(h.query);
      }
    },
    [applyFeedSeed, runSearch, closeSuggest]
  );

  // --- image seed click still works like before (filter/focus) ---
  const pickAesthetic = useCallback(
    (aestheticId) => {
      if (!aestheticId) return;
      const type = mode === "filter" ? "SET_AESTHETIC_FILTER" : "FOCUS_AESTHETIC";
      emitIntent({
        type,
        from: "AestheticDiscoveryBlock",
        payload: { aestheticId },
        meta: {},
      });
    },
    [emitIntent, mode]
  );

  const isRail = cfg.variant === "rail" || cfg.columns === 1;
  const onKeyDown = (e) => {
    if (e.key === "ArrowDown" && suggestions.length) {
      e.preventDefault();
      setSuggestOpen(true);
      setActiveSuggestion((current) => (current + 1 + suggestions.length) % suggestions.length);
      return;
    }
    if (e.key === "ArrowUp" && suggestions.length) {
      e.preventDefault();
      setSuggestOpen(true);
      setActiveSuggestion((current) => (current - 1 + suggestions.length) % suggestions.length);
      return;
    }
    if (e.key === "Enter") {
      e.preventDefault();
      if (suggestOpen && activeSuggestion >= 0 && suggestions[activeSuggestion]) {
        void onPickHistory(suggestions[activeSuggestion]);
        return;
      }
      closeSuggest();
      void runSearch(query);
    }
    if (e.key === "Escape") {
      closeSuggest();
    }
  };

  return (
    <div
      className={[
        "aest-disc",
        `aest-disc--${isRail ? "rail" : "masonry"}`,
        `aest-disc--${cfg.density}`,
      ].join(" ")}
      style={{
        "--aest-disc-radius": `${cfg.cardRadius}px`,
        "--aest-disc-cols": String(cfg.columns || 1),
      }}
    >
      {!isTabletDrawer && isRail && !usesUnifiedNavbarSearch ? (
        <div className="aest-disc__search">
          <div className="aest-disc__searchWrap">
            <input
              ref={inputRef}
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setSuggestOpen(true);
                setActiveSuggestion(-1);
                setSearchError("");
              }}
              onFocus={openSuggest}
              onBlur={() => setTimeout(closeSuggest, 120)}
              onKeyDown={onKeyDown}
              placeholder={cfg.placeholder}
              aria-label="Search vibes"
              role="combobox"
              aria-autocomplete="list"
              aria-expanded={suggestOpen && suggestions.length > 0}
              aria-controls="aesthetic-discovery-suggestions"
              aria-activedescendant={activeSuggestion >= 0 ? `aesthetic-discovery-suggestion-${activeSuggestion}` : undefined}
              autoComplete="off"
            />

            {query ? (
              <button
                type="button"
                className="aest-disc__clear"
                onClick={() => {
                  setQuery("");
                  closeSuggest();
                }}
                aria-label="Clear search"
              >
                <XI size={12} />
              </button>
            ) : null}

            {suggestOpen && suggestions.length > 0 ? (
              <div className="aest-disc__suggest" role="listbox" id="aesthetic-discovery-suggestions">
                {suggestions.map((h, index) => (
                  <button
                    key={h.id}
                    type="button"
                    className="aest-disc__suggestItem"
                    id={`aesthetic-discovery-suggestion-${index}`}
                    role="option"
                    aria-selected={activeSuggestion === index}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => onPickHistory(h)}
                    onMouseEnter={() => setActiveSuggestion(index)}
                    title={h.query}
                  >
                    {h.query}
                  </button>
                ))}
              </div>
            ) : null}
          </div>

          <button
            type="button"
            className="aest-disc__go"
            onClick={() => runSearch(query)}
            disabled={busy || !query.trim()}
            title="Search"
          >
            {busy ? "…" : "Enter"}
          </button>
        </div>
      ) : null}

      {searchError ? (
        <div className="aest-disc__notice is-error" role="alert">
          <span>{searchError}</span>
          <button type="button" onClick={() => setSearchError("")}>Dismiss</button>
        </div>
      ) : null}

      {saveSearchHistory ? (
      <div className="aest-disc__sectionHead">
        <div className="aest-disc__sectionTitle">Search history</div>
        {loadingHist ? <LoadingState compact className="aest-disc__sectionHint" /> : null}

        {historyError ? (
          <div className="aest-disc__notice is-error" role="alert">
            <span>{historyError}</span>
            <button type="button" onClick={() => setHistoryAttempt((value) => value + 1)}>Try again</button>
          </div>
        ) : null}

        {history.length ? (
          <div className="aest-disc__history">
            {history.map((h) => (
              <div key={h.id} className="aest-disc__historyRow">
                <button
                  type="button"
                  className="aest-disc__historyX"
                  onClick={() => removeHistory(h)}
                  aria-label={`Remove search: ${h.query}`}
                  title="Remove"
                >
                  <XI size={12} />
                </button>

                <button
                  type="button"
                  className="aest-disc__historyBtn"
                  onClick={() => onPickHistory(h)}
                  title={h.query}
                >
                  {h.query}
                </button>
              </div>
            ))}
          </div>
        ) : !loadingHist && !historyError ? (
          <div className="aest-disc__empty">
            <p>No searches yet.</p>
            <span>Type something and hit Enter.</span>
          </div>
        ) : null}
      </div>
      ) : null}

      {/* Dynamic aesthetic rows */}
      <div className={`aest-disc__sectionT${isTabletDrawer ? " is-tabletDrawer" : ""}`}>
        {isTabletDrawer ? (
          <div className="aest-disc__drawerHeader">
            <span className="aest-disc__drawerHeaderGhost" aria-hidden="true" />
            <div className="aest-disc__drawerHeaderCopy">
              <div className="aest-disc__sectionTitle">Aesthetic filters</div>
              <div className="aest-disc__sectionHint">
                {loadingDiscovery ? "Refreshing…" : "Click to explore"}
              </div>
            </div>
            <button
              type="button"
              className="aest-disc__drawerPostBtn"
              onClick={() => emitIntent({ type: "OPEN_POST_MODAL", from: "AestheticDiscoveryBlock", payload: {}, meta: {} })}
              aria-label="Create post"
              title="Post"
            >
              <span className="aest-disc__drawerPostBtnIcon" aria-hidden="true">
                <PostI />
              </span>
            </button>
          </div>
        ) : (
          <div className="aest-disc__sectionTitle">Aesthetic filters</div>
        )}
        {!isTabletDrawer ? (
          <div className="aest-disc__sectionHint">
            {loadingDiscovery ? "Refreshing…" : "Click to explore"}
          </div>
        ) : null}
      </div>

      {discoveryError ? (
        <div className="aest-disc__notice is-error" role="alert">
          <span>{discoveryError}{discovery.length ? " Your last filters are still available." : ""}</span>
          <button type="button" onClick={() => setDiscoveryAttempt((value) => value + 1)}>Try again</button>
        </div>
      ) : null}

      <div className="aest-disc__list">
        {loadingDiscovery && discovery.length === 0 ? (
          Array.from({ length: 5 }).map((_, i) => (
            <div key={`disc-skeleton-${i}`} className="aest-disc__card aest-disc__skeleton" />
          ))
        ) : discovery.length === 0 && !discoveryError ? (
          <div className="aest-disc__empty">
            <p>No aesthetic filters are available yet.</p>
            <span>New filters will appear here as the Verse grows.</span>
          </div>
        ) : discovery.map((item) => {
          const itemId = nonEmptyString(item.id);
          const isActive =
            nonEmptyString(activeAestheticId).toLowerCase() === itemId.toLowerCase();

          return (
            <button
              key={item.key}
              type="button"
              className={`aest-disc__card ${isActive ? "is-active" : ""}`}
              onClick={() => pickAesthetic(itemId)}
              title={item.label}
              aria-pressed={isActive}
              disabled={!itemId}
            >
              <span className="aest-disc__thumb" aria-hidden="true">
                <AestheticThumbnail image={item.image} label={item.label} />
              </span>

              {cfg.showLabels ? (
                <span className="aest-disc__label">
                  <span className="aest-disc__labelText">{item.label}</span>
                  {isActive ? <em className="aest-disc__pill">Active</em> : null}
                </span>
              ) : null}
            </button>
          );
        })}
      </div>
    </div>
  );
}

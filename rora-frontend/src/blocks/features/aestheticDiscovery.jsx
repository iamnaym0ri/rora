import { useEffect, useMemo, useRef, useState, useCallback } from "react";
import axios from "../../axios.jsx";
import { PostI, XI } from "../../assets/svg.jsx";
import { useVerse, useVerseRuntime, useVerseBehavior } from "../../verseContext.js";
import LoadingState from "../../components/LoadingState.jsx";
import { normalizeVerseAvailabilityKey } from "../../main/utils/verseAvailability.js";
import "../../verse.css";

const FALLBACK_IMAGE_SEEDS = [
  { id: "grunge", label: "Grunge Aesthetic", image: "https://i.pinimg.com/736x/b7/e4/63/b7e4634c91d5e9e5f39130c671bca31b.jpg" },
  { id: "y2k", label: "Y2K Aesthetic", image: "https://i.pinimg.com/736x/06/0a/58/060a58eeae55e536397645f0e2931cbe.jpg" },
  { id: "softgirl", label: "Soft Girl Aesthetic", image: "https://i.pinimg.com/736x/af/41/bf/af41bfe8954eafaa0c203085e1abf31f.jpg" },
  { id: "scene", label: "Scene Aesthetic", image: "https://i.pinimg.com/736x/73/05/7d/73057dde92e4d44533c4a730ec032b52.jpg" },
  { id: "pink", label: "Pink Aesthetic", image: "https://i.pinimg.com/736x/12/df/be/12dfbefee9f0933e38c607d983613ebd.jpg" },
  { id: "goth", label: "Goth Aesthetic", image: "https://i.pinimg.com/736x/70/6e/fb/706efbf7f7c9a3f4051b6aba3f1bf67f.jpg" },
];

const FALLBACK_IMAGE_BY_ID = Object.fromEntries(
  FALLBACK_IMAGE_SEEDS.map((x) => [String(x.id).toLowerCase(), x.image])
);

const FALLBACK_DISCOVERY = FALLBACK_IMAGE_SEEDS.map((x, i) => ({
  key: `fallback-${x.id}-${i}`,
  id: x.id,
  label: x.label,
  image: x.image,
  seedText: x.id,
  seedTags: [x.id],
}));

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

function pickDiscoveryImage(row, aestheticId, index) {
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

  if (candidates.length) return candidates[0];

  const idKey = nonEmptyString(aestheticId).toLowerCase();
  if (idKey && FALLBACK_IMAGE_BY_ID[idKey]) return FALLBACK_IMAGE_BY_ID[idKey];

  return FALLBACK_IMAGE_SEEDS[index % FALLBACK_IMAGE_SEEDS.length]?.image || "";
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
        image: pickDiscoveryImage(row, id, index),
        seedText:
          nonEmptyString(row?.seedText) ||
          nonEmptyString(row?.seed_text) ||
          nonEmptyString(row?.meta?.seedText) ||
          nonEmptyString(row?.meta?.seed_text) ||
          id,
        seedTags: normalizeSeedTags(row),
      };
    })
    .filter((item) => item.image && item.label);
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
  const saveSearchHistory = !isTabletDrawer && verseSettings?.discovery?.saveSearchHistory !== false;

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
  const [discovery, setDiscovery] = useState(
    payloadDiscovery.length ? payloadDiscovery : FALLBACK_DISCOVERY
  );
  const [loadingDiscovery, setLoadingDiscovery] = useState(false);
  const [discoveryError, setDiscoveryError] = useState("");

  const [suggestOpen, setSuggestOpen] = useState(false);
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
            limit: Number(cfg.discoveryLimit) || 8,
          },
        });

        const rows = normalizeDiscoveryList(
          res.data?.discovery ?? res.data?.items ?? []
        );

        if (!alive) return;

        if (rows.length) {
          setDiscovery(rows);
        } else if (!payloadDiscovery.length) {
          setDiscovery(FALLBACK_DISCOVERY);
        }
      } catch (e) {
        console.warn("aesthetic discovery failed:", e);
        if (!alive) return;
        setDiscoveryError(e?.response?.data?.error || "Discovery unavailable");
        if (!payloadDiscovery.length) setDiscovery(FALLBACK_DISCOVERY);
      } finally {
        if (alive) setLoadingDiscovery(false);
      }
    })();

    return () => {
      alive = false;
    };
  }, [cfg.endpoints.discovery, cfg.discoveryLimit, verseId, verseType, payloadDiscovery.length]);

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
      try {
        const res = await axios.get(cfg.endpoints.historyList, {
          params: { verseType, verseId, limit: 60 },
        });
        const rows = Array.isArray(res.data?.items) ? res.data.items : [];
        if (alive) setHistory(rows.map(normHist));
      } catch (e) {
        console.warn("historyList failed:", e);
        if (alive) setHistory([]);
      } finally {
        if (alive) setLoadingHist(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, [cfg.endpoints.historyList, saveSearchHistory, verseId, verseType]);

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

  const closeSuggest = useCallback(() => setSuggestOpen(false), []);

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
      if (!trimmed) return;

      setBusy(true);
      try {
        // clear aesthetic filter if your VerseNav doesn't do this inside SET_FEED_SEED
        emitIntent({
          type: "SET_AESTHETIC_FILTER",
          from: "AestheticDiscoveryBlock",
          payload: { aestheticId: null },
          meta: {},
        });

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

        if (seed) applyFeedSeed(seed);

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
        console.error("search failed:", e);
      } finally {
        setBusy(false);
      }
    },
    [cfg.endpoints.search, verseId, verseType, emitIntent, applyFeedSeed, saveSearchHistory]
  );

  // --- remove history entry ---
  const removeHistory = useCallback(
    async (item) => {
      if (!saveSearchHistory) return;
      if (!item?.id) return;
      const id = item.id;

      // optimistic
      setHistory((prev) => prev.filter((x) => x.id !== id));

      // only hit backend for non-local ids
      if (String(id).startsWith("local-")) return;

      try {
        await axios.delete(`${cfg.endpoints.historyDelete}/${id}`, {
          params: { verseType, verseId },
        });
      } catch (e) {
        console.warn("delete history failed:", e);
      }
    },
    [cfg.endpoints.historyDelete, saveSearchHistory, verseId, verseType]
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
    if (e.key === "Enter") {
      e.preventDefault();
      closeSuggest();
      runSearch(query);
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
      {!isTabletDrawer && isRail ? (
        <div className="aest-disc__search">
          <div className="aest-disc__searchWrap">
            <input
              ref={inputRef}
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setSuggestOpen(true);
              }}
              onFocus={openSuggest}
              onBlur={() => setTimeout(closeSuggest, 120)}
              onKeyDown={onKeyDown}
              placeholder={cfg.placeholder}
              aria-label="Search vibes"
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
              <div className="aest-disc__suggest" role="listbox">
                {suggestions.map((h) => (
                  <button
                    key={h.id}
                    type="button"
                    className="aest-disc__suggestItem"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => onPickHistory(h)}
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

      {saveSearchHistory ? (
      <div className="aest-disc__sectionHead">
        <div className="aest-disc__sectionTitle">Search history</div>
        {loadingHist ? <LoadingState compact className="aest-disc__sectionHint" /> : null}

        {history.length === 0 && !loadingHist ? (
          <div className="aest-disc__empty">
            <p>No searches yet.</p>
            <span>Type something and hit Enter.</span>
          </div>
        ) : (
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
        )}
      </div>
      ) : null}

      {/* Dynamic aesthetic rows */}
      <div className={`aest-disc__sectionT${isTabletDrawer ? " is-tabletDrawer" : ""}`}>
        {isTabletDrawer ? (
          <div className="aest-disc__drawerHeader">
            <span className="aest-disc__drawerHeaderGhost" aria-hidden="true" />
            <div className="aest-disc__drawerHeaderCopy">
              <div className="aest-disc__sectionTitle">Aesthetics Filters</div>
              <div className="aest-disc__sectionHint">
                {loadingDiscovery ? "Refreshing…" : "Click to explore"}
                {discoveryError ? " (showing fallback list)" : ""}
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
          <div className="aest-disc__sectionTitle">Aesthetics Filters</div>
        )}
        {!isTabletDrawer ? (
          <div className="aest-disc__sectionHint">
            {loadingDiscovery ? "Refreshing…" : "Click to explore"}
            {discoveryError ? " (showing fallback list)" : ""}
          </div>
        ) : null}
      </div>

      <div className="aest-disc__list" role="list">
        {loadingDiscovery && discovery.length === 0 ? (
          Array.from({ length: 5 }).map((_, i) => (
            <div key={`disc-skeleton-${i}`} className="aest-disc__card aest-disc__skeleton" />
          ))
        ) : discovery.map((item, index) => {
          const itemId = nonEmptyString(item.id);
          const fallbackImage = pickDiscoveryImage(item, itemId, index);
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
                <img
                  src={item.image || fallbackImage}
                  alt=""
                  loading="lazy"
                  draggable={false}
                  onError={(e) => {
                    if (e.currentTarget.src !== fallbackImage) {
                      e.currentTarget.onerror = null;
                      e.currentTarget.src = fallbackImage;
                    }
                  }}
                />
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

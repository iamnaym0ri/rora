import { useEffect, useMemo, useRef, useState, useCallback } from "react";
import axios from "../../axios.jsx";
import { useVerse } from "../../verseContext.js";
import "../../verse.css";

const IMAGE_SEEDS = [
  { id: "grunge", label: "Grunge Aesthetic", image: "https://images.unsplash.com/photo-1520975916090-3105956dac38?auto=format&fit=crop&w=240&h=240&q=60" },
  { id: "y2k", label: "Y2K Aesthetic", image: "https://images.unsplash.com/photo-1520975682034-5c0e6a27cfd8?auto=format&fit=crop&w=240&h=240&q=60" },
  { id: "soft-girl", label: "Soft Girl Aesthetic", image: "https://images.unsplash.com/photo-1490481651871-ab68de25d43d?auto=format&fit=crop&w=240&h=240&q=60" },
  { id: "scene", label: "Scene Aesthetic", image: "https://images.unsplash.com/photo-1507874457470-272b3c8d8ee2?auto=format&fit=crop&w=240&h=240&q=60" },
  { id: "pink", label: "Pink Aesthetic", image: "https://images.unsplash.com/photo-1521334884684-d80222895322?auto=format&fit=crop&w=240&h=240&q=60" },
  { id: "goth", label: "Goth Aesthetic", image: "https://images.unsplash.com/photo-1506157786151-b8491531f063?auto=format&fit=crop&w=240&h=240&q=60" },
];

export default function AestheticDiscoveryBlock({ mode = "filter", data, ui, behavior }) {
  const { emitIntent, routeState, userSubAccount, verseName } = useVerse();

  const verseType =
    behavior?.verseType ||
    data?.verseType ||
    userSubAccount?.versetype ||
    verseName ||
    "aesthetics";

  const cfg = useMemo(
    () => ({
      columns: 1,
      cardRadius: 14,
      showLabels: true,
      density: "compact",
      variant: "rail",
      placeholder: "Search vibes…",
      maxSuggest: 8,
      endpoints: {
        historyList: "/verses/search/history",
        search: "/verses/search/submit",
        historyDelete: "/verses/search/history", // will call `${historyDelete}/${id}`
      },
      ...ui,
      ...(behavior || {}),
    }),
    [ui, behavior, verseType]
  );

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

  const [query, setQuery] = useState("");
  const [history, setHistory] = useState([]); // [{id, query, seedText, seedTags, createdAt}]
  const [loadingHist, setLoadingHist] = useState(true);
  const [busy, setBusy] = useState(false);

  const [suggestOpen, setSuggestOpen] = useState(false);
  const inputRef = useRef(null);

  // --- load history ---
  useEffect(() => {
    let alive = true;
    (async () => {
      setLoadingHist(true);
      try {
        const res = await axios.get(cfg.endpoints.historyList, {
          params: { verseType, limit: 60 },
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
  }, [cfg.endpoints.historyList, verseType]);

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
          query: trimmed,
        });

        // expected:
        // res.data.seed = { kind:"search", title, seedText, seedTags, seedId? }
        // res.data.historyItem = { id, query, seedText, seedTags, createdAt }
        const seed = res.data?.seed;
        const entry = res.data?.historyItem ?? res.data?.entry;
        const historyItem = entry ? normHist(entry) : null;

        if (seed) applyFeedSeed(seed);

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
      } catch (e) {
        console.error("search failed:", e);
      } finally {
        setBusy(false);
      }
    },
    [cfg.endpoints.search, verseType, emitIntent, applyFeedSeed]
  );

  // --- remove history entry ---
  const removeHistory = useCallback(
    async (item) => {
      if (!item?.id) return;
      const id = item.id;

      // optimistic
      setHistory((prev) => prev.filter((x) => x.id !== id));

      // only hit backend for non-local ids
      if (String(id).startsWith("local-")) return;

      try {
        await axios.delete(`${cfg.endpoints.historyDelete}/${id}`);
      } catch (e) {
        console.warn("delete history failed:", e);
      }
    },
    [cfg.endpoints.historyDelete]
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
      {isRail && (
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
                ×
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
            {busy ? "…" : "Go"}
          </button>
        </div>
      )}

      <div className="aest-disc__list" role="list">
        {/* HISTORY SECTION (top, no image, has X) */}
        <div className="aest-disc__sectionHead">
          <div className="aest-disc__sectionTitle">Search history</div>
          {loadingHist ? <div className="aest-disc__sectionHint">Loading…</div> : null}
        </div>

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
                  ×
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

        <div className="aest-disc__divider" />

        {/* IMAGE SEEDS (below) */}
        <div className="aest-disc__sectionHead">
          <div className="aest-disc__sectionTitle">Vibes</div>
          <div className="aest-disc__sectionHint">Click to filter</div>
        </div>

        {IMAGE_SEEDS.map((item) => {
          const isActive = activeAestheticId === item.id;

          return (
            <button
              key={item.id}
              type="button"
              className={`aest-disc__card ${isActive ? "is-active" : ""}`}
              onClick={() => pickAesthetic(item.id)}
              title={item.label}
              aria-pressed={isActive}
            >
              <span className="aest-disc__thumb" aria-hidden="true">
                <img src={item.image} alt="" loading="lazy" draggable={false} />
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

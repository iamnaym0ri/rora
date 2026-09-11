import { useEffect, useMemo, useState } from "react";
import { useVerse } from "../../../verseContext.js";
import "../../../verse.css";

/**
 * OutfitRegistryBlock
 * - Displays the registry supplied by the Verse payload
 * - Uses active board’s tags to score items
 * - Filters by slot + search
 *
 * data (optional):
 * data = {
 *   registry: [ {id, slot, name, thumb, layerSrc, tags:[]} ],
 *   boards: [ {id, name, items:[{id,tags:[]}]} ] // if not in routeState
 * }
 */
export default function OutfitRegistryBlock({ data, ui, behavior }) {
  const { routeState } = useVerse();

  const cfg = useMemo(
    () => ({
      title: ui?.title ?? "Outfit Registry",
      showTopTags: ui?.showTopTags ?? true,
      maxTopTags: ui?.maxTopTags ?? 8,
      slots: ui?.slots ?? ["hair", "top", "bottom", "shoes", "accessory", "aura"],
      defaultSlot: ui?.defaultSlot ?? "all",
      ...behavior,
    }),
    [ui, behavior]
  );

  const [slot, setSlot] = useState(cfg.defaultSlot);
  const [query, setQuery] = useState("");

  const registry = Array.isArray(data?.registry) ? data.registry : [];

  // boards come from routeState if you keep them there; otherwise from data
  const boards = routeState?.boards ?? data?.boards ?? [];
  const activeBoardId = routeState?.activeBoardId ?? boards?.[0]?.id ?? null;
  const activeBoard = (boards || []).find((b) => b.id === activeBoardId) ?? boards?.[0] ?? null;

  const weights = useMemo(() => tasteWeights(activeBoard), [activeBoard]);

  const topTags = useMemo(() => {
    const entries = Object.entries(weights).sort((a, b) => b[1] - a[1]);
    return entries.slice(0, cfg.maxTopTags).map(([tag]) => tag);
  }, [weights, cfg.maxTopTags]);

  const scored = useMemo(() => {
    const q = query.trim().toLowerCase();

    let list = registry;

    if (slot && slot !== "all") list = list.filter((it) => it.slot === slot);

    if (q) {
      list = list.filter((it) => {
        const name = (it.name || "").toLowerCase();
        const tags = (it.tags || []).join(" ").toLowerCase();
        return name.includes(q) || tags.includes(q) || (it.id || "").toLowerCase().includes(q);
      });
    }

    const withScore = list.map((it) => ({
      ...it,
      _score: scoreItem(it, weights),
    }));

    // If the board is empty (no weights), keep a stable order
    const hasSignal = Object.keys(weights).length > 0;
    if (!hasSignal) return withScore;

    // Score desc, then name
    withScore.sort((a, b) => (b._score - a._score) || String(a.name).localeCompare(String(b.name)));
    return withScore;
  }, [registry, slot, query, weights]);

  const suggested = useMemo(() => scored.filter((x) => (x._score || 0) > 0).slice(0, 40), [scored]);
  const rest = useMemo(() => scored.filter((x) => (x._score || 0) === 0).slice(0, 80), [scored]);

  // keep slot in sync if UI changes
  useEffect(() => {
    if (cfg.defaultSlot && slot === undefined) setSlot(cfg.defaultSlot);
  }, [cfg.defaultSlot, slot]);

  return (
    <div className="outfit-registry-block aest-reg">
      <div className="aest-reg__top">
        <div className="aest-reg__title">{cfg.title}</div>
        <div className="aest-reg__sub">
          {activeBoard?.name ? (
            <>
              <span className="aest-reg__muted">Board:</span> <strong>{activeBoard.name}</strong>
            </>
          ) : (
            <span className="aest-reg__muted">Browse the available catalog.</span>
          )}
        </div>

        {cfg.showTopTags && topTags.length > 0 && (
          <div className="aest-reg__tags">
            {topTags.map((t) => (
              <button
                key={t}
                type="button"
                className="aest-reg__tag"
                onClick={() => setQuery(t)}
                title={`Search: ${t}`}
              >
                {t}
              </button>
            ))}
          </div>
        )}

        <div className="aest-reg__controls">
          <select
            className="aest-reg__select"
            value={slot}
            onChange={(e) => setSlot(e.target.value)}
            aria-label="Filter by slot"
          >
            <option value="all">All slots</option>
            {cfg.slots.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>

          <input
            className="aest-reg__search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search items or tags…"
            aria-label="Search registry"
          />

          {query ? (
            <button type="button" className="aest-reg__clear" onClick={() => setQuery("")} aria-label="Clear search">
              ×
            </button>
          ) : null}
        </div>
      </div>

      <div className="aest-reg__list">
        {suggested.length > 0 && (
          <>
            <div className="aest-reg__section">
              <span>Suggested</span>
              <em>Based on your board</em>
            </div>

            <div className="aest-reg__grid">
              {suggested.map((it) => (
                <RegistryCard key={it.id} item={it} />
              ))}
            </div>
          </>
        )}

        <div className="aest-reg__section">
          <span>All</span>
          <em>{scored.length} items</em>
        </div>

        {scored.length === 0 ? (
          <div className="aest-reg__empty">
            <p>No matches.</p>
            <span>{registry.length ? "Try a different slot or keyword." : "Items will appear when they are added to this Verse."}</span>
          </div>
        ) : (
          <div className="aest-reg__grid">
            {(suggested.length ? rest : scored).map((it) => (
              <RegistryCard key={it.id} item={it} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function RegistryCard({ item }) {
  return (
    <div className="aest-reg__card">
      <div className="aest-reg__thumb">
        {/* use thumb if provided, otherwise just a placeholder */}
        {item.thumb ? <img src={item.thumb} alt={item.name || "Outfit item"} loading="lazy" draggable={false} /> : <span className="aest-reg__ph" />}
      </div>

      <div className="aest-reg__meta">
        <div className="aest-reg__name">{item.name}</div>
        <div className="aest-reg__row">
          <span className="aest-reg__slot">{item.slot}</span>
          {typeof item._score === "number" && item._score > 0 ? <span className="aest-reg__score">+{item._score}</span> : null}
        </div>

        {Array.isArray(item.tags) && item.tags.length > 0 && (
          <div className="aest-reg__chips">
            {item.tags.slice(0, 4).map((t) => (
              <span key={t} className="aest-reg__chip">
                {t}
              </span>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function tasteWeights(board) {
  const w = {};
  const items = board?.items;
  if (!Array.isArray(items)) return w;

  for (const it of items) {
    const tags = Array.isArray(it.tags) ? it.tags : [];
    for (const t of tags) {
      const k = String(t || "").trim().toLowerCase();
      if (!k) continue;
      w[k] = (w[k] || 0) + 1;
    }
  }
  return w;
}

function scoreItem(item, w) {
  let s = 0;
  const tags = Array.isArray(item?.tags) ? item.tags : [];
  for (const t of tags) {
    const k = String(t || "").trim().toLowerCase();
    if (!k) continue;
    s += w[k] || 0;
  }
  return s;
}

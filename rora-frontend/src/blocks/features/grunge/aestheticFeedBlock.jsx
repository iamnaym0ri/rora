import FeedBlock from "../feedBlock.jsx";
import { useMemo, useState, useCallback, useEffect } from "react";
import { createPortal } from "react-dom";
import axios from "../../../axios.jsx";
import { ImageI, EyeOffI, SparklesI, PostI, XI, ActivityI } from "../../../assets/svg.jsx";
import { SearchIcon } from "../../../assets/svg.jsx";
import { useVerse } from "../../../verseContext.js";
import AestheticDiscoveryBlock from "../aestheticDiscovery.jsx";
import AestheticTrackerCard from "../aestheticTrackerCard.jsx";
import "../../../verse.css";

const TABLET_MQ = "(min-width: 600px) and (max-width: 1399px) and (pointer: coarse), (min-width: 600px) and (max-width: 1399px) and (hover: none)";

export default function AestheticFeedBlock({ aestheticId: aestheticIdProp, data, ui, behavior }) {
  const { emitIntent, routeState } = useVerse();

  const [hideMode, setHideMode] = useState(false);
  const [hiddenIds, setHiddenIds] = useState([]);

  // Tablet detection
  const [isTablet, setIsTablet] = useState(false);
  useEffect(() => {
    const mql = window.matchMedia(TABLET_MQ);
    const sync = () => setIsTablet(mql.matches);
    sync();
    mql.addEventListener("change", sync);
    return () => mql.removeEventListener("change", sync);
  }, []);

  // Drawer state
  const [discoveryOpen, setDiscoveryOpen] = useState(false);
  const [trackerOpen, setTrackerOpen] = useState(false);

  const activeAestheticId = aestheticIdProp ?? routeState?.aestheticFilter ?? null;
  const feedSeed = routeState?.feedSeed || null;
  const feedNonce = routeState?.feedNonce || 0;

  // Auto-close discovery drawer when filter changes
  useEffect(() => {
    if (isTablet) setDiscoveryOpen(false);
  }, [activeAestheticId, isTablet]);

  const handleIntent = (type, payload = {}, meta = {}) =>
    emitIntent({ type, from: "AestheticFeedBlock", payload, meta });

  const clearFeedSeed = useCallback(() => {
    emitIntent({ type: "CLEAR_FEED_SEED", from: "AestheticFeedBlock", payload: {}, meta: {} });
  }, [emitIntent]);

  const openExplore = useCallback(() => {
    emitIntent({ type: "OPEN_EXPLORE", from: "AestheticFeedBlock", payload: {}, meta: {} });
  }, [emitIntent]);

  const filters = useMemo(() => {
    const base = { ...(behavior?.filters || {}) };
    if (hiddenIds.length) base.excludeIds = hiddenIds.join(",");
    return base;
  }, [behavior?.filters, hiddenIds]);

  const onHidePost = useCallback(async (post) => {
    if (!post?.id) return;
    const id = String(post.id);
    setHiddenIds((prev) => (prev.includes(id) ? prev : [...prev, id]));

    try {
      await axios.post("/verses/feed/event", {
        verseType: behavior?.verseType || "aesthetics",
        postId: post.id,
        eventType: "hide",
      });
    } catch {
      // Hide analytics is best-effort; local hide state is already updated.
    }
  }, [behavior?.verseType]);

  const title = ui?.title || "Aesthetic Feed";
  const showExploreChip = !activeAestheticId && feedSeed?.title;

  const closeAllDrawers = useCallback(() => {
    setDiscoveryOpen(false);
    setTrackerOpen(false);
  }, []);

  const anyDrawerOpen = discoveryOpen || trackerOpen;

  return (
    <div className="aesthetic-feed-block">
      <div className="af-toolbar">
        <div className="af-left">
          {isTablet && (
            <button
              type="button"
              className="aest-tablet-fab"
              onClick={() => { setTrackerOpen(false); setDiscoveryOpen(true); }}
              title="Discovery"
              aria-label="Open discovery panel"
            >
              <SearchIcon />
            </button>
          )}

          {activeAestheticId ? (
            <span className="af-chip" title={activeAestheticId}>
              <span className="af-chip-label">{activeAestheticId}</span>
              <button
                type="button"
                className="af-chip-x"
                onClick={() => handleIntent("SET_AESTHETIC_FILTER", { aestheticId: null })}
                aria-label="Clear aesthetic filter"
              >
                <XI size={10} />
              </button>
            </span>
          ) : showExploreChip ? (
            <span className="af-chip" title={feedSeed.title}>
              <span className="af-chip-label">Exploring: {feedSeed.title}</span>
              <button type="button" className="af-chip-x" onClick={clearFeedSeed}>
                <XI size={10} />
              </button>
            </span>
          ) : (
            <button type="button" className="af-btn af-btnIcon" onClick={openExplore} title="Explore">
              Explore <SparklesI />
            </button>
          )}
        </div>

        <div className="af-center">
          <div className="af-title">{title}</div>
        </div>

        <div className="af-right">
          <button
            type="button"
            className="af-btn af-btnIcon"
            onClick={() => emitIntent({ type: "OPEN_POST_MODAL", from: "AestheticFeedBlock", payload: {}, meta: {} })}
            title="Post"
          >
            <PostI />
          </button>

          <button
            type="button"
            className={`af-btn af-btnIcon ${hideMode ? "is-on" : ""}`}
            onClick={() => setHideMode((x) => !x)}
            title="Hide mode"
          >
            <EyeOffI />
          </button>

          {isTablet && (
            <button
              type="button"
              className="aest-tablet-fab"
              onClick={() => { setDiscoveryOpen(false); setTrackerOpen(true); }}
              title="Tracker"
              aria-label="Open tracker panel"
            >
              <ActivityI />
            </button>
          )}
        </div>
      </div>

      <FeedBlock
        key={`feed-${feedNonce}`}
        mode={behavior?.mode || "media"}
        data={data}
        ui={{ title: "", dense: true, variant: "masonry", card: "media" }}
        behavior={{ ...behavior, filters }}
        interaction={{ mode: hideMode ? "hide" : "open", hiddenIds, onHide: onHidePost }}
      />

      {isTablet && createPortal(
        <>
          {/* Backdrop */}
          <div
            className={`aest-tablet-backdrop ${anyDrawerOpen ? "is-visible" : ""}`}
            onClick={closeAllDrawers}
          />

          {/* Discovery drawer (left) */}
          <div className={`aest-tablet-drawer-left ${discoveryOpen ? "is-open" : ""}`}>
            <button
              type="button"
              className="aest-tablet-drawer-close"
              onClick={() => setDiscoveryOpen(false)}
              aria-label="Close discovery"
            >
              <XI size={14} />
            </button>
            <AestheticDiscoveryBlock mode="filter" data={data} ui={ui} behavior={behavior} />
          </div>

          {/* Tracker drawer (right) */}
          <div className={`aest-tablet-drawer-right ${trackerOpen ? "is-open" : ""}`}>
            <button
              type="button"
              className="aest-tablet-drawer-close"
              onClick={() => setTrackerOpen(false)}
              aria-label="Close tracker"
            >
              <XI size={14} />
            </button>
            <AestheticTrackerCard variant="discover" />
          </div>
        </>,
        document.body
      )}
    </div>
  );
}

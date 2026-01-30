// Replace your block with this updated version
// (or merge changes) — file also included as download.

import FeedBlock from "../feedBlock.jsx";
import { useMemo, useState, useCallback } from "react";
import axios from "../../../axios.jsx";
import { ImageI, EyeOffI, SparklesI, PostI, XI } from "../../../assets/svg.jsx";
import { useVerse } from "../../../verseContext.js";
import "../../../verse.css";

export default function AestheticFeedBlock({ aestheticId: aestheticIdProp, data, ui, behavior }) {
  const { emitIntent, routeState } = useVerse();

  const [hideMode, setHideMode] = useState(false);
  const [hiddenIds, setHiddenIds] = useState([]);

  const activeAestheticId = aestheticIdProp ?? routeState?.aestheticFilter ?? null;
  const feedSeed = routeState?.feedSeed || null;
  const feedNonce = routeState?.feedNonce || 0;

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

    if (activeAestheticId) {
      base.aestheticId = activeAestheticId;
    } else {
      if (feedSeed?.seedText) base.seedText = feedSeed.seedText;
      if (Array.isArray(feedSeed?.seedTags) && feedSeed.seedTags.length) {
        base.seedTags = feedSeed.seedTags.join(",");
      }

      // optional: Explore sends this
      if (feedSeed?.seedVec && typeof feedSeed.seedVec === "object") {
        try {
          base.seedVec = JSON.stringify(feedSeed.seedVec);
        } catch (_) {}
      }
    }

    if (hiddenIds.length) base.excludeIds = hiddenIds.join(",");
    base._nonce = feedNonce;
    return base;
  }, [behavior?.filters, activeAestheticId, feedSeed, hiddenIds, feedNonce]);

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
    } catch (_) {}
  }, [behavior?.verseType]);

  const title = ui?.title || "Aesthetic Feed";
  const showExploreChip = !activeAestheticId && feedSeed?.title;

  return (
    <div className="aesthetic-feed-block">
      <div className="af-toolbar">
        <div className="af-left">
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

          <button type="button" className="af-btn" title="Boards" onClick={() => handleIntent("OPEN_GRUNGE_BOARD")}>
            <ImageI />
          </button>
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
    </div>
  );
}

import FeedBlock from "./feedBlock.jsx";
import { useMemo, useState, useCallback } from "react";
import axios from "../../axios.jsx";
import { ImageI, EyeOffI, SparklesI, PostI } from "../../assets/svg.jsx";
import { useVerse } from "../../verseContext.js";
import "../../verse.css";

const EXPLORE_SEEDS = [
  {
    id: "goth",
    title: "Goth",
    subtitle: "Black lace, silver, cathedrals",
    image: "https://images.unsplash.com/photo-1520975661595-6453be3f7070?auto=format&fit=crop&w=1400&q=60",
    seedText: "goth black lace cathedral silver dark",
    seedTags: ["goth", "dark", "black", "lace", "cathedral"],
  },
  {
    id: "y2k",
    title: "Y2K",
    subtitle: "Chrome pop, cyber-glam, flash",
    image: "https://images.unsplash.com/photo-1506157786151-b8491531f063?auto=format&fit=crop&w=1400&q=60",
    seedText: "y2k chrome glossy cyber glam flash",
    seedTags: ["y2k", "chrome", "glossy", "cyber", "flash"],
  },
  {
    id: "softgirl",
    title: "Soft Girl",
    subtitle: "Pastels, cozy minimal, cute",
    image: "https://images.unsplash.com/photo-1521334884684-d80222895322?auto=format&fit=crop&w=1400&q=60",
    seedText: "soft girl pastel cozy minimal cute blush",
    seedTags: ["softgirl", "pastel", "cozy", "cute"],
  },
  {
    id: "grunge",
    title: "Grunge",
    subtitle: "Rust, chains, flash, distortion",
    image: "https://images.unsplash.com/photo-1520975958225-8fbf1b1a4c8a?auto=format&fit=crop&w=1400&q=60",
    seedText: "grunge rust chains flash distortion band merch",
    seedTags: ["grunge", "rust", "chains", "distortion"],
  },
  {
    id: "pink",
    title: "Pink",
    subtitle: "Sweet, dreamy, glossy charm",
    image: "https://images.unsplash.com/photo-1496307653780-42ee777d4833?auto=format&fit=crop&w=1400&q=60",
    seedText: "pink dreamy glossy bows blush sweet",
    seedTags: ["pink", "dreamy", "glossy", "sweet"],
  },
];

export default function AestheticFeedBlock({ aestheticId: aestheticIdProp, data, ui, behavior }) {
  const { emitIntent, routeState } = useVerse();

  const [view, setView] = useState("feed"); // "feed" | "explore"
  const [hideMode, setHideMode] = useState(false);
  const [hiddenIds, setHiddenIds] = useState([]); // session-only MVP
  const [exploreSeed, setExploreSeed] = useState(null); // {id,title,seedText,seedTags}

  const activeAestheticId = aestheticIdProp ?? routeState?.aestheticFilter ?? null;
  
  const handleIntent = (type, payload = {}, meta = {}) =>
    emitIntent({ type, from: "AestheticFeedBlock", payload, meta });

  const clearExploreSeed = useCallback(() => setExploreSeed(null), []);

  const feedSeed = routeState?.feedSeed || null;
  const feedNonce = routeState?.feedNonce || 0;

  const clearFeedSeed = useCallback(() => {
    emitIntent({ type: "CLEAR_FEED_SEED", from: "AestheticFeedBlock", payload: {}, meta: {} });
  }, [emitIntent]);

  const onPickExplore = useCallback(async (seed) => {
    setView("feed");

    emitIntent({
      type: "SET_FEED_SEED",
      from: "AestheticFeedBlock",
      payload: {
        seed: {
          kind: "explore",
          title: seed.title,
          seedId: seed.id,
          seedText: seed.seedText,
          seedTags: seed.seedTags,
        }
      },
      meta: {},
    });

    // best-effort taste update
    try {
      await axios.post("/verses/feed/event", {
        verseType: behavior?.verseType || "aesthetics",
        eventType: "explore_pick",
        meta: { seedId: seed.id, seedText: seed.seedText, seedTags: seed.seedTags },
      });
    } catch (_) {}
  }, [emitIntent, behavior?.verseType]);

 const filters = useMemo(() => {
    const base = { ...(behavior?.filters || {}) };

    if (activeAestheticId) {
      base.aestheticId = activeAestheticId;
    } else {
      if (feedSeed?.seedText) base.seedText = feedSeed.seedText;
      if (Array.isArray(feedSeed?.seedTags) && feedSeed.seedTags.length) {
        base.seedTags = feedSeed.seedTags.join(",");
      }
    }

    if (hiddenIds.length) base.excludeIds = hiddenIds.join(",");

    // 🔥 this is the whole point: force FeedBlock to see "new filters" after posting
    base._nonce = feedNonce;

    return base;
  }, [behavior?.filters, activeAestheticId, feedSeed, hiddenIds, feedNonce]);

  const onHidePost = useCallback(async (post) => {
    if (!post?.id) return;
    const id = String(post.id);
    setHiddenIds((prev) => (prev.includes(id) ? prev : [...prev, id]));

    // Optional log
    try {
      await axios.post("/verses/feed/event", {
        verseType: behavior?.verseType || "aesthetics",
        postId: post.id,
        eventType: "hide",
      });
    } catch (_) {}
  }, []);

  const title = ui?.title || post?.author?.name || "Post";

  return (
    <div className="aesthetic-feed-block">
      {/* Sticky toolbar */}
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
                ×
              </button>
            </span>
          ) : exploreSeed ? (
            <span className="af-chip" title={exploreSeed.title}>
              <span className="af-chip-label">Exploring: {exploreSeed.title}</span>
              <button
                type="button"
                className="af-chip-x"
                onClick={clearExploreSeed}
                aria-label="Clear explore"
              >
                ×
              </button>
            </span>
          ) : (
            <button
              type="button"
              className={`af-btn af-btnIcon ${view === "explore" ? "is-on" : ""}`}
              onClick={() => setView((v) => (v === "explore" ? "feed" : "explore"))}
              title="Explore"
            >
              Explore
              <SparklesI />
            </button>
          )}
        </div>

        <div className="af-center">
          <div className="af-title">{title}</div>
        </div>

        <div className="af-right">
          <button
            type="button"
            className={`af-btn af-btnIcon ${view === "explore" ? "is-on" : ""}`}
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

          <button
            type="button"
            className="af-btn"
            title="Boards"
            onClick={() => handleIntent("OPEN_GRUNGE_BOARD")}
          >
            <ImageI />
          </button>
        </div>
      </div>

      {/* Explore page */}
      {view === "explore" ? (
        <ExploreView seeds={EXPLORE_SEEDS} onPick={onPickExplore} />
      ) : (
        <FeedBlock
          key={`feed-${feedNonce}`}
          mode={behavior?.mode || "media"}
          data={data}
          ui={{
            title: "",
            dense: true,
            variant: "masonry",
            card: "media",
          }}
          behavior={{ ...behavior, filters }}
          interaction={{
            mode: hideMode ? "hide" : "open",
            hiddenIds,
            onHide: onHidePost,
          }}
        />
      )}
    </div>
  );
}

function ExploreView({ seeds, onPick }) {
  const hero = seeds.slice(0, 3);
  const gridA = seeds.slice(0, 4);
  const gridB = seeds.slice(1, 5);

  return (
    <div className="af-explore">
      <div className="af-exploreHero">
        <div className="af-exploreTitle">Explore</div>
        <div className="af-exploreSub">Tap a theme to re-tune the feed.</div>

        <div className="af-carousel">
          {hero.map((s) => (
            <button
              key={s.id}
              type="button"
              className="af-heroCard"
              onClick={() => onPick(s)}
              title={s.title}
            >
              <img src={s.image} alt="" loading="lazy" />
              <div className="af-heroOverlay">
                <div className="af-heroName">{s.title}</div>
                <div className="af-heroDesc">{s.subtitle}</div>
              </div>
            </button>
          ))}
        </div>
      </div>

      <ExploreSection title="Trending" items={gridA} onPick={onPick} />
      <ExploreSection title="Styles" items={gridB} onPick={onPick} />
    </div>
  );
}

function ExploreSection({ title, items, onPick }) {
  return (
    <div className="af-exploreSection">
      <div className="af-exploreSectionHead">
        <div className="af-exploreSectionTitle">{title}</div>
      </div>

      <div className="af-exploreGrid">
        {items.map((s) => (
          <button
            key={s.id}
            type="button"
            className="af-exploreTile"
            onClick={() => onPick(s)}
            title={s.title}
          >
            <img src={s.image} alt="" loading="lazy" />
            <div className="af-exploreTileOverlay">
              <div className="af-exploreTileTitle">{s.title}</div>
              <div className="af-exploreTileSub">{s.subtitle}</div>
            </div>
          </button>
        ))}
      </div>
    </div>
  );
}

import FeedBlock from "../feedBlock.jsx";
import { useMemo, useState, useCallback, useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import axios from "../../../axios.jsx";
import { EyeOffI, SparklesI, PostI, XI } from "../../../assets/svg.jsx";
import { SearchIcon } from "../../../assets/svg.jsx";
import { useVerse } from "../../../verseContext.js";
import { normalizeVerseAvailabilityKey } from "../../../main/utils/verseAvailability.js";
import AestheticDiscoveryBlock from "../aestheticDiscovery.jsx";
import { AestheticLargeDiscoveryDrawer, AestheticLargeHideMenu } from "../../../verses/aestheticLarge/AestheticLargeTabletLayers.jsx";
import "../../../verse.css";

const AESTHETIC_TABLET_CLOSE_UI_EVENT = "rora:aesthetic-tablet-close-ui";
const SEED_ASSET_CONTENT_ORIGIN = "editorial_seed";
const SEED_ASSET_SUPPRESSED_EVENT = "rora:seed-asset-suppressed";

function normalizeSeedTitle(value) {
  return String(value || "")
    .trim()
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .replace(/\b[a-z]/g, (char) => char.toUpperCase());
}

// AESTHETIC DESKTOP/TABLET refinement (2026-10-09) — the heading reads
// "For you" on every large screen, exactly as the phone feed does, and only
// becomes the filter/seed title when the feed is narrowed. (This file never
// renders on the phone; the phone has its own feed. A phone held in landscape
// does render it, through the tablet branch, and keeps R2's "Aesthetic Feed".)
const DEFAULT_FEED_HEADING = "For you";

function resolveTabletFeedTitle(feedSeed, defaultTitle = "Aesthetic Feed") {
  if (!feedSeed || typeof feedSeed !== "object") return defaultTitle;

  const seedKind = String(feedSeed.kind || "").trim().toLowerCase();
  if (seedKind === "aesthetic") {
    const baseTitle = normalizeSeedTitle(
      feedSeed.title ||
      (Array.isArray(feedSeed.seedTags) ? feedSeed.seedTags[0] : "") ||
      feedSeed.seedId
    );

    if (!baseTitle) return defaultTitle;
    return /\baesthetic\b/i.test(baseTitle) ? baseTitle : `${baseTitle} Aesthetic`;
  }

  const mixedTitle = String(feedSeed.title || "").trim();
  return mixedTitle || defaultTitle;
}

export default function AestheticFeedBlock({ aestheticId: aestheticIdProp, data, ui, behavior }) {
  const { emitIntent, routeState, isAestheticTablet, tabletSection, verseId, aestheticLargeScreen } = useVerse();

  const [hideMode, setHideMode] = useState(false);
  const [hiddenIds, setHiddenIds] = useState([]);
  const [discoveryOpen, setDiscoveryOpen] = useState(false);
  const [hideMenu, setHideMenu] = useState(null);
  const isTabletFeed = isAestheticTablet && tabletSection === "feed";
  // AESTHETIC DESKTOP/TABLET refinement — every change in this block is gated
  // on the large-screen marker, which is absent on a phone held in landscape.
  const isLargeFeed = Boolean(aestheticLargeScreen);
  const isLargeTabletFeed = isTabletFeed && aestheticLargeScreen === "tablet";
  const discoveryFabRef = useRef(null);

  const activeAestheticId = aestheticIdProp ?? routeState?.aestheticFilter ?? null;
  const verseType = useMemo(
    () => normalizeVerseAvailabilityKey(behavior?.verseType) || "aesthetics",
    [behavior?.verseType]
  );
  const feedSeed = routeState?.feedSeed || null;
  const feedNonce = routeState?.feedNonce || 0;
  const tabletTitleSeed =
    feedSeed ||
    (activeAestheticId
      ? {
          kind: "aesthetic",
          title: activeAestheticId,
          seedId: activeAestheticId,
          seedTags: [activeAestheticId],
        }
      : null);

  // Auto-close discovery drawer when filter changes
  useEffect(() => {
    if (isTabletFeed) setDiscoveryOpen(false);
  }, [activeAestheticId, isTabletFeed]);

  useEffect(() => {
    if (!isTabletFeed) {
      setDiscoveryOpen(false);
      setHideMenu(null);
    }
  }, [isTabletFeed]);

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

  const onHidePost = useCallback(async (item) => {
    if (!item?.id) return;
    const id = String(item.id);
    setHiddenIds((prev) => (prev.includes(id) ? prev : [...prev, id]));

    try {
      if (item?.contentOrigin === SEED_ASSET_CONTENT_ORIGIN) {
        await axios.post("/verses/feed/seed-event", {
          verseType,
          verseId,
          assetId: item.seedAssetId,
          eventType: "hide",
          metadata: { surface: "feed_hide_mode" },
        });
        return;
      }

      await axios.post("/verses/feed/event", {
        verseType,
        verseId,
        postId: item.id,
        eventType: "hide",
      });
    } catch {
      // Hide analytics is best-effort; local hide state is already updated.
    }
  }, [verseType, verseId]);

  useEffect(() => {
    const onSuppressed = (event) => {
      const assetId = String(event?.detail?.assetId || "").trim();
      if (!assetId) return;
      const hiddenKey = `seed:${assetId}`;
      setHiddenIds((prev) => (prev.includes(hiddenKey) ? prev : [...prev, hiddenKey]));
    };

    window.addEventListener(SEED_ASSET_SUPPRESSED_EVENT, onSuppressed);
    return () => window.removeEventListener(SEED_ASSET_SUPPRESSED_EVENT, onSuppressed);
  }, []);

  // Desktop and tablet share the phone's heading rule: "For you" unless the
  // feed is narrowed to one aesthetic or a search seed. Without the marker the
  // title is R2's.
  const title = isLargeFeed
    ? resolveTabletFeedTitle(tabletTitleSeed, DEFAULT_FEED_HEADING)
    : isTabletFeed
      ? resolveTabletFeedTitle(tabletTitleSeed)
      : (ui?.title || "Aesthetic Feed");
  const showExploreChip = !activeAestheticId && feedSeed?.title;
  const showTabletClearButton = isTabletFeed && (Boolean(activeAestheticId) || Boolean(feedSeed));

  const closeAllDrawers = useCallback(() => {
    setDiscoveryOpen(false);
    setHideMenu(null);
  }, []);

  const clearTabletFeed = useCallback(() => {
    closeAllDrawers();

    if (activeAestheticId) {
      emitIntent({
        type: "SET_AESTHETIC_FILTER",
        from: "AestheticFeedBlock",
        payload: { aestheticId: null },
        meta: { source: "tablet_header_clear" },
      });
      return;
    }

    if (feedSeed) {
      emitIntent({
        type: "CLEAR_FEED_SEED",
        from: "AestheticFeedBlock",
        payload: {},
        meta: { source: "tablet_header_clear" },
      });
    }
  }, [activeAestheticId, closeAllDrawers, emitIntent, feedSeed]);

  useEffect(() => {
    const closeTabletUi = () => closeAllDrawers();
    window.addEventListener("rora:aesthetic-tablet-close-ui", closeTabletUi);
    return () => window.removeEventListener("rora:aesthetic-tablet-close-ui", closeTabletUi);
  }, [closeAllDrawers]);

  useEffect(() => {
    if (routeState?.overlayOverride) {
      closeAllDrawers();
    }
  }, [closeAllDrawers, routeState?.overlayOverride]);

  return (
    <div className="aesthetic-feed-block">
      <div className="af-toolbar">
        <div className="af-left">
          {!isTabletFeed && activeAestheticId ? (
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
          ) : !isTabletFeed && showExploreChip ? (
            <span className="af-chip" title={feedSeed.title}>
              <span className="af-chip-label">Exploring: {feedSeed.title}</span>
              <button type="button" className="af-chip-x" onClick={clearFeedSeed}>
                <XI size={10} />
              </button>
            </span>
          ) : !isTabletFeed && isLargeFeed ? (
            <button
              type="button"
              className="af-btn af-btnIcon af-btnExplore"
              onClick={openExplore}
              title="Explore"
              aria-label="Find a vibe — open Explore"
            >
              <SearchIcon /> Find a vibe
            </button>
          ) : !isTabletFeed ? (
            <button type="button" className="af-btn af-btnIcon" onClick={openExplore} title="Explore">
              Explore <SparklesI />
            </button>
          ) : null}
        </div>

        <div className="af-center">
          {isLargeFeed ? (
            <h2 className="af-title">{title}</h2>
          ) : (
            <div className="af-title">{title}</div>
          )}
        </div>

        <div className="af-right">
          {showTabletClearButton ? (
            <button
              type="button"
              className="af-btn af-btnIcon af-btnClear"
              onClick={clearTabletFeed}
              title="Back to mixed feed"
              aria-label="Back to mixed feed"
            >
              <XI size={14} />
            </button>
          ) : !isTabletFeed ? (
            <>
              <button
                type="button"
                className={isLargeFeed ? "af-btn af-btnIcon af-btnPost" : "af-btn af-btnIcon"}
                onClick={() => emitIntent({ type: "OPEN_POST_MODAL", from: "AestheticFeedBlock", payload: {}, meta: {} })}
                title="Post"
                aria-label={isLargeFeed ? "Create post" : undefined}
              >
                <PostI />
              </button>

              <button
                type="button"
                className={`af-btn af-btnIcon ${hideMode ? "is-on" : ""}`}
                onClick={() => setHideMode((x) => !x)}
                title="Hide mode"
                aria-label={isLargeFeed ? "Toggle hide mode" : undefined}
                aria-pressed={isLargeFeed ? hideMode : undefined}
              >
                <EyeOffI />
              </button>
            </>
          ) : null}
        </div>
      </div>

      <FeedBlock
        key={`feed-${feedNonce}`}
        mode={behavior?.mode || "media"}
        data={data}
        ui={{ title: "", dense: true, variant: "masonry", displayMode: "masonry", card: "media" }}
        behavior={{ ...behavior, verseType, filters }}
        interaction={{
          mode: hideMode ? "hide" : "open",
          hiddenIds,
          onHide: onHidePost,
          onLongPress: isTabletFeed
            ? (post, meta = {}) => setHideMenu({ post, anchorRect: meta?.anchorRect || null })
            : null,
          longPressMs: 450,
        }}
      />

      {isTabletFeed && createPortal(
        <>
          {discoveryOpen ? (
            <div
              className="aest-tablet-backdrop is-visible"
              onClick={closeAllDrawers}
            />
          ) : null}

          {!discoveryOpen ? (
            <div className="aest-tablet-feed-fab-shell">
              <button
                ref={isLargeTabletFeed ? discoveryFabRef : undefined}
                type="button"
                className="aest-tablet-feed-fab"
                onClick={() => {
                  window.dispatchEvent(new Event(AESTHETIC_TABLET_CLOSE_UI_EVENT));
                  setDiscoveryOpen(true);
                }}
                title="Discovery"
                aria-label="Open discovery panel"
              >
                <SearchIcon />
              </button>
            </div>
          ) : null}

          {discoveryOpen && isLargeTabletFeed ? (
            // L-19 (2026-10-10): a labelled modal dialog with Escape, a focus
            // trap and focus return to the discovery button. Target tablet only.
            <AestheticLargeDiscoveryDrawer
              onClose={() => setDiscoveryOpen(false)}
              closeIcon={<XI size={14} />}
              returnFocusRef={discoveryFabRef}
            >
              <AestheticDiscoveryBlock mode="filter" data={data} ui={ui} behavior={{ ...behavior, verseType }} tabletDrawer />
            </AestheticLargeDiscoveryDrawer>
          ) : null}

          {discoveryOpen && !isLargeTabletFeed ? (
            <div className="aest-tablet-drawer-left is-open">
              <button
                type="button"
                className="aest-tablet-drawer-close"
                onClick={() => setDiscoveryOpen(false)}
                aria-label="Close discovery"
              >
                <XI size={14} />
              </button>
              <AestheticDiscoveryBlock mode="filter" data={data} ui={ui} behavior={{ ...behavior, verseType }} tabletDrawer />
            </div>
          ) : null}

          {hideMenu?.post && isLargeTabletFeed ? (
            // L-18 (2026-10-10): Escape, an outside tap and a labelled menu.
            // Target tablet only.
            <AestheticLargeHideMenu
              style={{
                left: `${Math.max(16, (hideMenu.anchorRect?.x || 0) + ((hideMenu.anchorRect?.w || 0) / 2) - 90)}px`,
                top: `${Math.max(90, (hideMenu.anchorRect?.y || 0) + 18)}px`,
              }}
              hideIcon={<EyeOffI size={16} />}
              onHide={() => {
                onHidePost(hideMenu.post);
                setHideMenu(null);
              }}
              onClose={() => setHideMenu(null)}
            />
          ) : null}

          {hideMenu?.post && !isLargeTabletFeed ? (
            <div
              className="aest-tablet-hideMenu"
              style={{
                left: `${Math.max(16, (hideMenu.anchorRect?.x || 0) + ((hideMenu.anchorRect?.w || 0) / 2) - 90)}px`,
                top: `${Math.max(90, (hideMenu.anchorRect?.y || 0) + 18)}px`,
              }}
            >
              <button
                type="button"
                className="aest-tablet-hideMenu__action"
                onClick={() => {
                  onHidePost(hideMenu.post);
                  setHideMenu(null);
                }}
              >
                <EyeOffI size={16} />
                <span>Hide</span>
              </button>
            </div>
          ) : null}
        </>,
        document.body
      )}
    </div>
  );
}

// Desktop presentation of src/blocks/features/exploreBlock.jsx.
// Based on current main 99026d7c2; only the saved large-screen presentation
// is applied. The shared implementation and phone bundle remain untouched.
import VersePostCount from "../../verses/VersePostCount.jsx";
//exploreBlock.jsx
import { useEffect, useMemo, useCallback, useState, useRef } from "react";
import axios from "../../axios.jsx";
import { SparklesI, XI } from "../../assets/svg.jsx";
import { useVerse, useVerseRuntime } from "../../verseContext.js";
import { normalizeVerseAvailabilityKey } from "../../main/utils/verseAvailability.js";
import "../../verse.css";

// Explore section states. A section is in exactly one of these, and three of
// them carry NO content — which is the whole point. Previously this file kept a
// hard-coded FALLBACK_SEEDS list and rendered it whenever the taste row was
// empty, which included while still loading, on a successful empty response,
// AND on request failure. All three looked like real data. A viewer could not
// tell "still loading" from "nothing here" from "the request failed", and in
// every case was shown fabricated aesthetics that do not exist in this Verse.
const SECTION_STATE = {
  LOADING: "loading",
  SUCCESS: "success",
  SUCCESS_EMPTY: "success_empty",
  ERROR: "error",
  STALE_REFRESH: "stale_refresh",
};

const CONTENT_BEARING = new Set([SECTION_STATE.SUCCESS, SECTION_STATE.STALE_REFRESH]);
const mayRenderContent = (state) => CONTENT_BEARING.has(state);

function deriveSectionState({ loading, error, items, hasPrevious }) {
  if (error) return SECTION_STATE.ERROR;
  if (loading) return hasPrevious ? SECTION_STATE.STALE_REFRESH : SECTION_STATE.LOADING;
  if (!Array.isArray(items)) return SECTION_STATE.LOADING;
  return items.length ? SECTION_STATE.SUCCESS : SECTION_STATE.SUCCESS_EMPTY;
}


function pickPostImage(p) {
  return (
    p?.media?.[0]?.url ||
    p?.media?.[0]?.publicUrl ||
    p?.media_url ||
    p?.image ||
    null
  );
}

function resolveMediaUrl(url, baseUrl = "") {
  if (!url) return "";
  const u = String(url);
  if (/^https?:\/\//i.test(u) || u.startsWith("data:") || u.startsWith("blob:")) return u;
  if (!baseUrl) return u;
  if (u.startsWith("/")) return `${baseUrl}${u}`;
  return `${baseUrl}/${u}`;
}

const BASE_URL = import.meta.env.VITE_API_BASE_URL;

export default function ExploreBlock({ data, ui, behavior }) {
  const { emitIntent, verseSettings, isAestheticTablet } = useVerse();
  const runtime = useVerseRuntime();

  const rawVerseType =
    behavior?.verseType ||
    data?.verseType ||
    runtime.verseType ||
    "aesthetics";
  const verseType = normalizeVerseAvailabilityKey(rawVerseType) || "aesthetics";
  const verseId = runtime.verseId;

  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState(null);

  const [tasteRow, setTasteRow] = useState([]);
  const [trending, setTrending] = useState([]);
  const [emergent, setEmergent] = useState([]);
  const [sections, setSections] = useState(null);

  const requestSeqRef = useRef(0);
  const abortRef = useRef(null);
  const loadedOnceRef = useRef(false);

  const endpointBase = behavior?.endpointBase || "/verses";
  const endpoints = {
    explore: behavior?.endpoints?.explore || `${endpointBase}/aesthetics/explore`,
    feedEvent: behavior?.endpoints?.feedEvent || `${endpointBase}/feed/event`,
  };

  const refresh = useCallback(async () => {
    // Monotonic sequencing + abort. Without these an older in-flight response
    // could land after a newer one and overwrite it — desktop Explore had no
    // guard at all, while the Tracker card and phone Tracker already do this
    // correctly. The abort saves the work; the ticket prevents a late response
    // from being applied.
    const ticket = ++requestSeqRef.current;
    if (abortRef.current) abortRef.current.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setLoading(true);
    setErr(null);

    try {
      const r = await axios.get(endpoints.explore, {
        signal: controller.signal,
        params: {
          verseType,
          verseId,
          limitTrending: behavior?.limitTrending ?? 18,
          limitEmergent: behavior?.limitEmergent ?? 8,
        },
      });

      if (ticket !== requestSeqRef.current) return; // superseded

      const payload = r?.data || {};
      setTasteRow(Array.isArray(payload.tasteRow) ? payload.tasteRow : []);
      setTrending(Array.isArray(payload.trending) ? payload.trending : []);
      setEmergent(Array.isArray(payload.emergent) ? payload.emergent : []);
      // Per-section status from the backend, when it sends one. `trending` can
      // legitimately be empty because there is not enough activity to claim a
      // trend, which is a different thing from an error or a slow load.
      setSections(payload.sections && typeof payload.sections === "object" ? payload.sections : null);
    } catch (e) {
      if (e?.name === "CanceledError" || e?.code === "ERR_CANCELED") return;
      if (ticket !== requestSeqRef.current) return;

      // An error is an error. It must NOT be dressed as content: previously
      // this substituted hard-coded seeds, so a failed request rendered as a
      // successful-looking row of aesthetics that do not exist here.
      setErr(e?.response?.data?.error || "Failed to load explore");
      setTasteRow([]);
      setTrending([]);
      setEmergent([]);
      setSections(null);
    } finally {
      if (ticket === requestSeqRef.current) setLoading(false);
    }
  }, [verseId, verseType, behavior?.limitTrending, behavior?.limitEmergent, endpoints.explore]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const onClose = useCallback(() => {
    emitIntent({ type: "CLOSE_EXPLORE", from: "AestheticExploreBlock", payload: {}, meta: {} });
  }, [emitIntent]);

  const onPickSeed = useCallback(
    async (seed) => {
      if (!seed?.id) return;

      if (isAestheticTablet) {
        emitIntent({
          type: "OPEN_AESTHETIC_TABLET_FEED_SEED",
          from: "AestheticExploreBlock",
          payload: {
            seed: {
              kind: seed.kind || "aesthetic",
              title: seed.title,
              seedId: seed.id,
              seedText: seed.seedText,
              seedTags: seed.seedTags,
              seedVec: seed.seedVec || null,
            },
          },
          meta: {},
        });
        return;
      }

      emitIntent({ type: "CLOSE_EXPLORE", from: "AestheticExploreBlock", payload: {}, meta: {} });

      emitIntent({
        type: "SET_FEED_SEED",
        from: "AestheticExploreBlock",
        payload: {
          seed: {
            kind: seed.kind || "aesthetic",
            title: seed.title,
            seedId: seed.id,
            seedText: seed.seedText,
            seedTags: seed.seedTags,
            seedVec: seed.seedVec || null,
          },
        },
        meta: {},
      });

      try {
        await axios.post(endpoints.feedEvent, {
          verseType,
          verseId,
          eventType: "explore_pick",
          meta: {
            seedId: seed.id,
            kind: seed.kind || "aesthetic",
            seedText: seed.seedText || "",
            seedTags: seed.seedTags || [],
          },
        });

      } catch (e) {console.error("error sending request in explore block: ", e.message);}
    },
    [emitIntent, endpoints.feedEvent, isAestheticTablet, verseId, verseType]
  );

  const onOpenPost = useCallback(
    (post) => {
      if (!post?.id) return;

      axios.post(endpoints.feedEvent, {
        verseType,
        verseId,
        postId: post.id,
        eventType: "open",
      }).catch(() => {});

      if (isAestheticTablet) {
        emitIntent({
          type: "OPEN_AESTHETIC_TABLET_POST_FOCUS",
          from: "AestheticExploreBlock",
          payload: { postId: post.id, verseType },
          meta: { src: "explore_trending" },
        });
        return;
      }

      emitIntent({ type: "CLOSE_EXPLORE", from: "AestheticExploreBlock", payload: {}, meta: {} });

      // swap intent name if yours differs
      emitIntent({
        type: "OPEN_POST_FOCUS",
        from: "AestheticExploreBlock",
        payload: { postId: post.id },
        meta: { src: "explore_trending" },
      });
    },
    [emitIntent, endpoints.feedEvent, isAestheticTablet, verseId, verseType]
  );

  const title = ui?.title || "Explore";
  const toolbarTitle = title;
  const tasteRowTitle = isAestheticTablet ? "Your top 3 aesthetics" : "Explore";
  const tasteRowCopy = isAestheticTablet
    ? "Tap an aesthetic to re-tune the feed."
    : "Tap a theme to re-tune the feed.";
  const stylesTitle = isAestheticTablet ? "New Styles" : "Styles";

  // No fabricated hero. An empty taste row renders an empty hero, and the
  // section state below says why it is empty.
  const hero = useMemo(() => (Array.isArray(tasteRow) ? tasteRow.slice(0, 3) : []), [tasteRow]);

  const trendingState = deriveSectionState({
    loading, error: err, items: trending, hasPrevious: loadedOnceRef.current,
  });
  const stylesState = deriveSectionState({
    loading, error: err, items: emergent, hasPrevious: loadedOnceRef.current,
  });
  // The backend's own reason, when it sent one — e.g. there is genuinely not
  // enough activity to claim a trend yet.
  const trendingReason = sections?.trending?.reason || null;

  useEffect(() => {
    if (!loading && !err) loadedOnceRef.current = true;
  }, [loading, err]);

  return (
    <div className="aesthetic-explore-block">
      <div className="af-toolbar">
        {!isAestheticTablet ? (
          <div className="af-left">
            <span className="af-chip-ex" title={title}>
              <span className="af-chip-label">{title}</span>
              <SparklesI />
            </span>
          </div>
        ) : null}

        <div className="af-center">
          <div className="af-title">{toolbarTitle}</div>
        </div>

        <div className="af-right">
          <button type="button" className="af-btn" onClick={refresh} title="Refresh">
            Refresh
          </button>
          {!isAestheticTablet ? (
            <button type="button" className="af-btn af-btnIcon" onClick={onClose} title="Close">
              <XI size={20} />
            </button>
          ) : null}
        </div>
      </div>

      <div className="af-explore">
        {verseSettings?.discovery?.showTasteRow !== false && (
        <div className="af-exploreHero af-ex">
          <div className="af-exploreTitle">{tasteRowTitle}</div>
          <div className="af-exploreSub">
            {tasteRowCopy}
            {err ? <span style={{ marginLeft: 10, opacity: 0.7 }}>({err})</span> : null}
          </div>

          <div className="af-carousel">
            {hero.map((s) => (
              <button
                key={s.id}
                type="button"
                className="af-heroCard"
                onClick={() => onPickSeed(s)}
                title={s.title}
                disabled={loading}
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
        )}

        <ExploreTrending
          loading={loading}
          items={trending}
          onOpen={onOpenPost}
          state={trendingState}
          reason={trendingReason}
          onRetry={refresh}
        />
        {verseSettings?.discovery?.showEmergentStyles !== false && (
          <ExploreStyles
            loading={loading}
            items={emergent}
            onPick={onPickSeed}
            title={stylesTitle}
            state={stylesState}
            onRetry={refresh}
          />
        )}
      </div>
    </div>
  );
}

function ExploreTrending({ loading, items, onOpen, state, reason, onRetry }) {
  // The heading no longer says "For You": Trending does not take viewer taste
  // as an input. A personalized popular rail is a legitimate surface, but it
  // needs its own name rather than borrowing this one.
  return (
    <div className="af-exploreSection af-ex" data-section-state={state}>
      <div className="af-exploreSectionHead">
        <div className="af-exploreTitle">Trending</div>
        <p style={{ opacity: 0.7 }}>Posts gaining momentum across this Verse right now.</p>
      </div>

      {state === SECTION_STATE.ERROR ? (
        <div className="af-exploreNotice">
          <span>Trending could not be loaded.</span>
          {onRetry ? (
            <button type="button" className="af-exploreRetry" onClick={onRetry}>Retry</button>
          ) : null}
        </div>
      ) : state === SECTION_STATE.SUCCESS_EMPTY ? (
        <div className="af-exploreNotice">
          {/* An honest empty. `not_enough_distinct_actors` is the live case:
              plenty of posts carry events, but from a single person, which is
              not a trend and must not be presented as one. */}
          <span>
            {reason === "not_enough_distinct_actors" || reason === "not_enough_eligible_posts"
              ? "Not enough activity yet to show what's trending."
              : "Nothing is trending right now."}
          </span>
        </div>
      ) : loading ? (
        <div className="af-postCarousel">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="af-trendingCard is-skeleton" />
          ))}
        </div>
      ) : mayRenderContent(state) && items?.length ? (
        <div className="af-postCarousel">
          {items.map((p) => {
            const img = resolveMediaUrl(pickPostImage(p), BASE_URL );
            return (
              <button
                key={p.id}
                type="button"
                className="af-trendingCard"
                onClick={() => onOpen(p)}
                title="Open post"
              >
                {img ? <img src={img} alt="" loading="lazy" /> : null}
                <div className="af-trendingOverlay">
                  <div className="af-trendingTitle">
                    {p?.aesthetic_id || p?.aestheticId || p?.top_aesthetics?.[0]?.id || "Trending"}
                  </div>
                  <div className="af-trendingMeta">
                    <span>❤ <VersePostCount item={p} field="likeCount" value={Number(p?.like_count ?? p?.likes_count ?? 0) || 0} /></span>
                    <span>💬 <VersePostCount item={p} field="commentCount" value={Number(p?.comment_count ?? 0) || 0} /></span>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      ) : (
        <div className="af-exploreEmpty" style={{ opacity: 0.7 }}>
          <p>No posts yet bro :(</p>
        </div>
      )}
    </div>
  );
}

function ExploreStyles({ loading, items, onPick, title = "Styles" }) {
  return (
    <div className="af-exploreSection af-ex">
      <div className="af-exploreSectionHead">
        <div className="af-exploreTitle">{title}</div>
        <p style={{ opacity: 0.7 }}>
          Auto-named style clusters ranked by how well they match your vibe profile.
        </p>
      </div>

      {loading ? (
        <div className="af-exploreGrid">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="af-exploreTile is-skeleton" />
          ))}
        </div>
      ) : (
        <div className="af-exploreGrid">
          {(items || []).map((s) => (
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
      )}
    </div>
  );
}

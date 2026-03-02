import { useCallback, useEffect, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Loader2 } from "lucide-react";
import toast from "react-hot-toast";
import { useNavigate } from "react-router-dom";
import axios from "../../axios.jsx";
import { HeartI } from "../../assets/svg.jsx";
import { resolveRecommendationRenderer } from "../contracts/rendererRegistry.js";
import {
  getVerseMeta,
  mergeVerseMetadata,
  normalizeVerseKey,
  resolveHeroAsset,
  titleCaseVerse,
} from "../utils/verseVisuals.js";
import { useMain } from "../useMain.js";

const PLACEHOLDER_VERSE_DESCRIPTIONS = {
  aesthetics: "A visual-first lane for style studies, moodboards, creator spotlights, and aesthetic culture. Track references, collect palettes, and share visual notes that turn inspiration into finished identity.",
  tech: "A build-focused lane for product ideas, engineering notes, practical shipping strategy, and technical exchange. Surface what is trending, compare implementation paths, and keep teams moving from concept to release.",
  anime: "A fandom-forward lane for anime highlights, scenes, character arcs, and watchlist chatter. Follow weekly momentum, discuss episode drops, and keep franchise conversations organized across genres and eras.",
  car: "An automotive lane for builds, meets, tuning culture, and design-first storytelling. Compare platform trends, follow community favorites, and collect references for performance, fitment, and visual execution.",
};

function dedupeByVerse(rows = []) {
  const map = new Map();
  for (const row of rows || []) {
    const key = normalizeVerseKey(row?.verseType || row?.verseKey || row?.name);
    if (!key || map.has(key)) continue;
    map.set(key, { ...row, verseType: key });
  }
  return [...map.values()];
}

function verseTitleCore(label) {
  const clean = String(label || "Verse").trim();
  return clean.replace(/\s+verse$/i, "").trim() || clean;
}

export default function VersesSection() {
  const navigate = useNavigate();
  const {
    user,
    verseHubIntent,
    clearVerseHubIntent,
    verseBrowseMode,
  } = useMain();

  const [metaMap, setMetaMap] = useState(mergeVerseMetadata());
  const [hub, setHub] = useState({
    joined: [],
    recommended: [],
    directory: [],
    buckets: { likelyNext: [], friendRelevant: [], trending: [] },
    hiddenRecommendations: [],
  });
  const [likesSet, setLikesSet] = useState(new Set());
  const [loadingHub, setLoadingHub] = useState(true);
  const [hubError, setHubError] = useState("");
  const [focusVerseKey, setFocusVerseKey] = useState("");
  const [updatingVerse, setUpdatingVerse] = useState("");

  const [browseVerses, setBrowseVerses] = useState([]);
  const [browseStatsMap, setBrowseStatsMap] = useState({});
  const [browseIndex, setBrowseIndex] = useState(0);
  const [loadingBrowse, setLoadingBrowse] = useState(false);

  const loadMetadata = useCallback(async () => {
    try {
      const res = await axios.get("/rora/main/verses/metadata");
      setMetaMap(mergeVerseMetadata(res.data?.metadata || {}));
    } catch {
      setMetaMap(mergeVerseMetadata());
    }
  }, []);

  const loadLikes = useCallback(async () => {
    try {
      const res = await axios.get("/rora/main/verses/likes");
      const likes = new Set((res.data?.likes || []).map((row) => normalizeVerseKey(row.verse_key)));
      setLikesSet(likes);
    } catch {
      setLikesSet(new Set());
    }
  }, []);

  const pickFocus = useCallback((nextHub) => {
    const all = dedupeByVerse([...(nextHub.joined || []), ...(nextHub.directory || [])]);
    if (all.length === 0) return "";
    if (verseHubIntent?.verseKey) {
      const hit = all.find((row) => normalizeVerseKey(row.verseType) === verseHubIntent.verseKey);
      if (hit) {
        clearVerseHubIntent();
        return hit.verseType;
      }
    }
    return normalizeVerseKey(all[0].verseType);
  }, [verseHubIntent?.verseKey, clearVerseHubIntent]);

  const loadHub = useCallback(async () => {
    setLoadingHub(true);
    setHubError("");
    try {
      const res = await axios.get("/rora/main/verses/hub");
      const nextHub = {
        joined: dedupeByVerse(res.data?.joined || []),
        recommended: dedupeByVerse(res.data?.recommended || []),
        directory: dedupeByVerse(res.data?.directory || []),
        buckets: {
          likelyNext: dedupeByVerse(res.data?.buckets?.likelyNext || []),
          friendRelevant: dedupeByVerse(res.data?.buckets?.friendRelevant || []),
          trending: dedupeByVerse(res.data?.buckets?.trending || []),
        },
        hiddenRecommendations: dedupeByVerse(res.data?.hiddenRecommendations || []),
      };
      setHub(nextHub);
      setFocusVerseKey((prev) => prev || pickFocus(nextHub));
    } catch (error) {
      setHubError(error?.response?.data?.message || "Failed to load Verse Hub.");
    } finally {
      setLoadingHub(false);
    }
  }, [pickFocus]);

  const loadBrowse = useCallback(async () => {
    setLoadingBrowse(true);
    try {
      const [browseRes, statsRes] = await Promise.all([
        axios.get("/rora/main/verses/browse"),
        axios.get("/rora/main/verses/browse-stats"),
      ]);

      const rows = dedupeByVerse(browseRes.data?.verses || []);
      const allKnownRows = dedupeByVerse([
        ...rows,
        ...(hub.directory || []),
        ...(hub.joined || []),
        ...Object.values(metaMap).map((row) => ({
          ...row,
          verseType: row.verseKey || row.verseType,
          title: row.displayName || row.title,
        })),
      ]);
      const stats = statsRes.data?.stats || [];
      const statsMap = Object.fromEntries(stats.map((row) => [normalizeVerseKey(row.verseKey), row]));
      const nextRows = allKnownRows.length > 0
        ? allKnownRows
        : dedupeByVerse(Object.values(metaMap).map((row) => ({ ...row, verseType: row.verseKey })));

      setBrowseVerses(nextRows);
      setBrowseStatsMap(statsMap);

      const preferredKey = normalizeVerseKey(focusVerseKey);
      const preferredIndex = nextRows.findIndex((row) => normalizeVerseKey(row.verseType) === preferredKey);
      setBrowseIndex(preferredIndex >= 0 ? preferredIndex : 0);
    } catch {
      setBrowseVerses(dedupeByVerse(Object.values(metaMap).map((row) => ({ ...row, verseType: row.verseKey }))));
      setBrowseStatsMap({});
      setBrowseIndex(0);
    } finally {
      setLoadingBrowse(false);
    }
  }, [focusVerseKey, hub.directory, hub.joined, metaMap]);

  useEffect(() => {
    loadMetadata();
    loadLikes();
    loadHub();
  }, [loadHub, loadLikes, loadMetadata]);

  useEffect(() => {
    if (!verseBrowseMode) return;
    loadBrowse();
  }, [verseBrowseMode, loadBrowse]);

  const allRecommendations = useMemo(() => (
    dedupeByVerse([
      ...(hub.buckets?.likelyNext || []),
      ...(hub.buckets?.friendRelevant || []),
      ...(hub.buckets?.trending || []),
      ...(hub.recommended || []),
    ])
  ), [hub]);

  const joinedCarousel = useMemo(() => {
    const joined = dedupeByVerse(hub.joined || []);
    if (joined.length > 0) return joined;
    return dedupeByVerse(hub.directory || []);
  }, [hub.joined, hub.directory]);

  const focusVerse = useMemo(() => {
    const key = normalizeVerseKey(focusVerseKey);
    return joinedCarousel.find((row) => normalizeVerseKey(row.verseType) === key) || joinedCarousel[0] || null;
  }, [joinedCarousel, focusVerseKey]);

  const browseVerse = useMemo(() => browseVerses[browseIndex] || null, [browseVerses, browseIndex]);
  const activeVerse = verseBrowseMode ? (browseVerse || focusVerse) : focusVerse;
  const activeVerseKey = normalizeVerseKey(activeVerse?.verseType);
  const activeMeta = getVerseMeta(activeVerseKey, metaMap);
  const activeBrowseStats = activeVerseKey ? (browseStatsMap[activeVerseKey] || null) : null;
  const activeLiked = activeVerseKey ? likesSet.has(activeVerseKey) : false;
  const joinedVerseSet = useMemo(
    () => new Set((hub.joined || []).map((row) => normalizeVerseKey(row.verseType))),
    [hub.joined]
  );
  const activeJoined = activeVerseKey ? joinedVerseSet.has(activeVerseKey) : false;
  const placeholderDescription = PLACEHOLDER_VERSE_DESCRIPTIONS[activeVerseKey] || "";

  const sectionBackground = (verseBrowseMode ? activeBrowseStats?.heroBackgroundUrl : null) || resolveHeroAsset(activeMeta);
  const heroImage = (verseBrowseMode ? activeBrowseStats?.heroImageUrl : null) || activeMeta?.heroImageUrl || activeVerse?.image || null;

  const defaultOverlayDescription = useMemo(() => {
    if (verseBrowseMode) return "";
    return (
      placeholderDescription ||
      activeVerse?.description ||
      activeMeta?.description ||
      "Joined verse context with current highlights, style notes, and active community direction."
    );
  }, [verseBrowseMode, placeholderDescription, activeVerse?.description, activeMeta?.description]);

  const browseDescription = useMemo(() => {
    const base = activeBrowseStats?.description || activeMeta?.description || "";
    if (!placeholderDescription) {
      return base || "Verse description unavailable.";
    }
    if (!base) {
      return placeholderDescription;
    }
    return `${placeholderDescription} ${base}`;
  }, [activeBrowseStats?.description, activeMeta?.description, placeholderDescription]);

  const subtitleUsername = user?.username || user?.name || "user";
  const headerTitle = verseBrowseMode
    ? `The ${verseTitleCore(activeBrowseStats?.displayName || activeMeta?.displayName || activeVerse?.title || "Verse")} Verse`
    : "Verse Hub";

  const enterVerse = useCallback(async (verse) => {
    const key = normalizeVerseKey(verse?.verseType);
    if (!key) return;
    try {
      await axios.post("/rora/main/verses/feedback", { verseType: key, action: "enter" });
    } catch {
      // no-op
    }
    navigate(`/verse/${key}`);
  }, [navigate]);

  const joinVerse = useCallback(async (verse) => {
    const key = normalizeVerseKey(verse?.verseType);
    if (!key) return;
    setUpdatingVerse(`join:${key}`);
    try {
      await axios.post("/rora/main/verses/join", { verseType: key });
      toast.success(`Joined ${verse?.title || titleCaseVerse(key)}`);
      await loadHub();
    } catch (error) {
      toast.error(error?.response?.data?.message || "Failed to join verse.");
    } finally {
      setUpdatingVerse("");
    }
  }, [loadHub]);

  const toggleLike = useCallback(async (verse) => {
    const key = normalizeVerseKey(verse?.verseType);
    if (!key) return;
    try {
      const res = await axios.post("/rora/main/verses/like", { verseKey: key });
      const liked = !!res.data?.liked;
      setLikesSet((prev) => {
        const next = new Set(prev);
        if (liked) next.add(key);
        else next.delete(key);
        return next;
      });
    } catch {
      toast.error("Could not update verse like.");
    }
  }, []);

  const toggleDismiss = useCallback(async (verse) => {
    const key = normalizeVerseKey(verse?.verseType);
    if (!key) return;
    const isHidden = !!verse?.isHiddenByUser;
    const action = isHidden ? "undismiss" : "dismiss";
    setUpdatingVerse(`${action}:${key}`);
    try {
      await axios.post("/rora/main/verses/feedback", { verseType: key, action });
      await loadHub();
    } catch {
      toast.error("Failed to update recommendation state.");
    } finally {
      setUpdatingVerse("");
    }
  }, [loadHub]);

  const stepCarousel = useCallback((direction) => {
    if (verseBrowseMode) {
      if (browseVerses.length < 2) return;
      setBrowseIndex((prev) => (prev + direction + browseVerses.length) % browseVerses.length);
      return;
    }

    if (joinedCarousel.length < 2) return;
    const current = joinedCarousel.findIndex(
      (row) => normalizeVerseKey(row.verseType) === normalizeVerseKey(focusVerse?.verseType)
    );
    const at = current >= 0 ? current : 0;
    const next = (at + direction + joinedCarousel.length) % joinedCarousel.length;
    setFocusVerseKey(normalizeVerseKey(joinedCarousel[next]?.verseType));
  }, [verseBrowseMode, browseVerses.length, joinedCarousel, focusVerse?.verseType]);

  if (loadingHub) {
    return (
      <section className="main-section main-verses-section">
        <div className="main-empty-state">
          <Loader2 size={16} className="spin" />
          <p>Loading Verse Hub...</p>
        </div>
      </section>
    );
  }

  if (hubError) {
    return (
      <section className="main-section main-verses-section">
        <div className="main-empty-state is-error">
          <p>{hubError}</p>
          <button type="button" onClick={loadHub}>Retry</button>
        </div>
      </section>
    );
  }

  const sectionStyle = sectionBackground
    ? { backgroundImage: `linear-gradient(120deg, rgba(0,0,0,0.46), rgba(0,0,0,0.76)), url(${sectionBackground})` }
    : undefined;

  return (
    <section className={`main-section main-verses-section${verseBrowseMode ? " is-browse" : ""}`} style={sectionStyle}>
      <div className="main-section-head main-verse-hub-head">
        <h2 className="main-verse-hub-title">{headerTitle}</h2>
        {!verseBrowseMode ? (
          <p className="main-verse-hub-subtitle">{`${subtitleUsername}'s joined verses`}</p>
        ) : null}
      </div>

      <div className="main-verse-hub-grid">
        <div className="main-verse-hero-column">
          {!activeVerse ? (
            <div className="main-empty-state">
              <p>No verse available.</p>
            </div>
          ) : (
            <div className="main-hero-shell">
              <button type="button" className="main-hero-nav-btn is-left" onClick={() => stepCarousel(-1)} aria-label="Previous verse">
                <ChevronLeft size={18} />
              </button>

              <article className="main-hero-box" style={heroImage ? { backgroundImage: `url(${heroImage})` } : undefined}>
                {!verseBrowseMode ? (
                  <>
                    <div className="main-hero-title-overlay">
                      <h3 className={activeMeta?.fontClass || ""}>
                        {activeVerse?.title || activeMeta?.displayName || "Verse"}
                      </h3>
                      <button type="button" className="main-enter-verse-btn" onClick={() => enterVerse(activeVerse)}>
                        Enter
                      </button>
                    </div>

                    <aside className="main-hero-description-overlay">
                      <p>{defaultOverlayDescription}</p>
                    </aside>
                  </>
                ) : (
                  <div className="main-hero-actions-browse">
                    <button
                      type="button"
                      className={`main-browse-join-btn${activeJoined ? " is-joined" : ""}`}
                      onClick={() => joinVerse({ verseType: activeVerseKey, title: activeBrowseStats?.displayName || activeMeta?.displayName })}
                      disabled={activeJoined || updatingVerse === `join:${activeVerseKey}`}
                    >
                      {activeJoined ? "Joined" : updatingVerse === `join:${activeVerseKey}` ? "Joining..." : "Join"}
                    </button>
                    <button
                      type="button"
                      className={`main-like-btn main-hero-like-btn${activeLiked ? " is-on" : ""}`}
                      onClick={() => toggleLike({ verseType: activeVerseKey })}
                      aria-label={activeLiked ? "Unlike verse" : "Like verse"}
                      title={activeLiked ? "Unlike verse" : "Like verse"}
                    >
                      <HeartI liked={activeLiked} size={17} />
                    </button>
                  </div>
                )}
              </article>

              <button type="button" className="main-hero-nav-btn is-right" onClick={() => stepCarousel(1)} aria-label="Next verse">
                <ChevronRight size={18} />
              </button>
            </div>
          )}
        </div>

        <aside className={`main-verse-recommendation-column${verseBrowseMode ? " is-browse-override" : ""}`}>
          {!verseBrowseMode ? (
            <>
              <div className="main-section-head">
                <h3>Recommendations</h3>
                <p>Verse-native widgets with feedback + like flows.</p>
              </div>
              <div className="main-rec-list">
                {allRecommendations.map((verse) => {
                  const key = normalizeVerseKey(verse.verseType);
                  const liked = likesSet.has(key);
                  const meta = getVerseMeta(key, metaMap);
                  const Renderer = resolveRecommendationRenderer(key);
                  const pending = updatingVerse.includes(key);
                  return (
                    <div key={`rec-${key}`} onMouseEnter={() => setFocusVerseKey(key)}>
                      <Renderer
                        verse={verse}
                        meta={meta}
                        liked={liked}
                        onLike={toggleLike}
                        onJoin={joinVerse}
                        onEnter={enterVerse}
                        onDismiss={toggleDismiss}
                        pending={pending}
                      />
                    </div>
                  );
                })}
                {hub.hiddenRecommendations.length > 0 ? (
                  <div className="main-hidden-rec-block">
                    <p>Dismissed</p>
                    {hub.hiddenRecommendations.map((verse) => (
                      <button
                        key={`hidden-${verse.verseType}`}
                        type="button"
                        className="main-inline-btn"
                        onClick={() => toggleDismiss({ ...verse, isHiddenByUser: true })}
                      >
                        Restore {verse.title || titleCaseVerse(verse.verseType)}
                      </button>
                    ))}
                  </div>
                ) : null}
              </div>
            </>
          ) : (
            <div className="main-browse-side-panels">
              <div className="main-browse-override-card">
                <h3>{activeBrowseStats?.displayName || activeMeta?.displayName || "Verse"}</h3>
                <p>{browseDescription}</p>
              </div>
              <div className="main-browse-override-stats">
                <p><span>Weekly traffic</span><strong>{activeBrowseStats?.activeUserCount ?? 0}</strong></p>
                <p><span>Members</span><strong>{activeBrowseStats?.memberCount ?? 0}</strong></p>
                <p><span>Public likes</span><strong>{activeBrowseStats?.likeCount ?? 0}</strong></p>
                <p><span>7d posts</span><strong>{activeBrowseStats?.recentPostCount ?? 0}</strong></p>
              </div>
            </div>
          )}
        </aside>
      </div>

      {verseBrowseMode && loadingBrowse ? (
        <div className="main-inline-loader">
          <Loader2 size={14} className="spin" />
          <span>Loading browse data...</span>
        </div>
      ) : null}
    </section>
  );
}

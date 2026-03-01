import { useCallback, useEffect, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Heart, Loader2, LibraryBig } from "lucide-react";
import toast from "react-hot-toast";
import { useNavigate } from "react-router-dom";
import axios from "../../axios.jsx";
import {
  resolveHeroRenderer,
  resolveRecommendationRenderer,
} from "../contracts/rendererRegistry.js";
import {
  getVerseMeta,
  mergeVerseMetadata,
  normalizeVerseKey,
  resolveHeroAsset,
  titleCaseVerse,
} from "../utils/verseVisuals.js";
import { useMain } from "../useMain.js";

function dedupeByVerse(rows = []) {
  const map = new Map();
  for (const row of rows || []) {
    const key = normalizeVerseKey(row?.verseType || row?.verseKey || row?.name);
    if (!key || map.has(key)) continue;
    map.set(key, { ...row, verseType: key });
  }
  return [...map.values()];
}

export default function VersesSection() {
  const navigate = useNavigate();
  const { verseHubIntent, clearVerseHubIntent } = useMain();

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

  const [browseMode, setBrowseMode] = useState(false);
  const [browseVerses, setBrowseVerses] = useState([]);
  const [browseStatsMap, setBrowseStatsMap] = useState({});
  const [browseIndex, setBrowseIndex] = useState(0);
  const [loadingBrowse, setLoadingBrowse] = useState(false);
  const [preBrowseFocusKey, setPreBrowseFocusKey] = useState("");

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
    const all = dedupeByVerse([
      ...(nextHub.joined || []),
      ...(nextHub.recommended || []),
      ...(nextHub.directory || []),
    ]);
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
      const stats = statsRes.data?.stats || [];
      const statsMap = Object.fromEntries(stats.map((row) => [normalizeVerseKey(row.verseKey), row]));
      const withFallback = rows.length > 0 ? rows : dedupeByVerse(Object.values(metaMap).map((row) => ({ ...row, verseType: row.verseKey })));

      setBrowseVerses(withFallback);
      setBrowseStatsMap(statsMap);

      const focusIndex = withFallback.findIndex((row) => normalizeVerseKey(row.verseType) === normalizeVerseKey(focusVerseKey));
      setBrowseIndex(focusIndex >= 0 ? focusIndex : 0);
    } catch {
      setBrowseVerses(dedupeByVerse(Object.values(metaMap).map((row) => ({ ...row, verseType: row.verseKey }))));
      setBrowseStatsMap({});
      setBrowseIndex(0);
    } finally {
      setLoadingBrowse(false);
    }
  }, [focusVerseKey, metaMap]);

  useEffect(() => {
    loadMetadata();
    loadLikes();
    loadHub();
  }, [loadHub, loadLikes, loadMetadata]);

  const allRecommendations = useMemo(() => (
    dedupeByVerse([
      ...(hub.buckets?.likelyNext || []),
      ...(hub.buckets?.friendRelevant || []),
      ...(hub.buckets?.trending || []),
      ...(hub.recommended || []),
    ])
  ), [hub]);

  const heroPool = useMemo(() => (
    dedupeByVerse([...(hub.joined || []), ...(hub.directory || [])])
  ), [hub.joined, hub.directory]);

  const focusVerse = useMemo(() => {
    const key = normalizeVerseKey(focusVerseKey);
    return heroPool.find((row) => normalizeVerseKey(row.verseType) === key) || heroPool[0] || null;
  }, [heroPool, focusVerseKey]);

  const focusMeta = getVerseMeta(focusVerse?.verseType, metaMap);
  const defaultBackground = resolveHeroAsset(focusMeta);

  const browseVerse = useMemo(() => browseVerses[browseIndex] || null, [browseVerses, browseIndex]);
  const browseStats = browseVerse ? browseStatsMap[normalizeVerseKey(browseVerse.verseType)] || null : null;
  const browseMeta = getVerseMeta(browseVerse?.verseType, metaMap);
  const browseBackground = browseStats?.heroBackgroundUrl || resolveHeroAsset(browseMeta);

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

  const stepHero = useCallback((direction) => {
    if (heroPool.length < 2) return;
    const current = heroPool.findIndex((row) => normalizeVerseKey(row.verseType) === normalizeVerseKey(focusVerse?.verseType));
    const at = current >= 0 ? current : 0;
    const next = (at + direction + heroPool.length) % heroPool.length;
    setFocusVerseKey(normalizeVerseKey(heroPool[next]?.verseType));
  }, [heroPool, focusVerse?.verseType]);

  const toggleBrowseMode = useCallback(async () => {
    if (browseMode) {
      setBrowseMode(false);
      if (preBrowseFocusKey) setFocusVerseKey(preBrowseFocusKey);
      return;
    }
    setPreBrowseFocusKey(normalizeVerseKey(focusVerse?.verseType));
    setBrowseMode(true);
    await loadBrowse();
  }, [browseMode, focusVerse?.verseType, loadBrowse, preBrowseFocusKey]);

  const stepBrowse = useCallback((direction) => {
    if (browseVerses.length < 2) return;
    setBrowseIndex((prev) => (prev + direction + browseVerses.length) % browseVerses.length);
  }, [browseVerses.length]);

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

  if (browseMode) {
    const browseKey = normalizeVerseKey(browseVerse?.verseType);
    const liked = likesSet.has(browseKey);
    return (
      <section
        className="main-section main-verses-section is-browse"
        style={browseBackground ? { backgroundImage: `linear-gradient(130deg, rgba(6,8,14,0.62), rgba(6,8,14,0.86)), url(${browseBackground})` } : undefined}
      >
        <div className="main-section-head">
          <h2>Verse Browse Mode</h2>
          <p>Explore verse profiles with live browse metrics.</p>
        </div>

        <div className="main-browse-layout">
          <div className="main-browse-hero">
            <button type="button" className="main-arrow-btn" onClick={() => stepBrowse(-1)}>
              <ChevronLeft size={18} />
            </button>
            <div className="main-browse-hero-card">
              {(browseStats?.heroImageUrl || browseMeta?.heroImageUrl) ? (
                <img src={browseStats?.heroImageUrl || browseMeta?.heroImageUrl} alt={browseVerse?.displayName || browseMeta?.displayName} />
              ) : null}
              <div className="main-browse-hero-overlay">
                <h3 className={browseMeta?.fontClass || ""}>{browseStats?.displayName || browseMeta?.displayName}</h3>
                <p>{browseStats?.description || browseMeta?.description || "No description available."}</p>
                <div className="main-browse-hero-actions">
                  <button type="button" onClick={() => joinVerse({ verseType: browseKey, title: browseStats?.displayName || browseMeta?.displayName })}>
                    Join
                  </button>
                  <button type="button" onClick={() => enterVerse({ verseType: browseKey })}>Enter</button>
                  <button type="button" className={`main-like-btn${liked ? " is-on" : ""}`} onClick={() => toggleLike({ verseType: browseKey })}>
                    <Heart size={14} /> {liked ? "Liked" : "Like"}
                  </button>
                </div>
              </div>
            </div>
            <button type="button" className="main-arrow-btn" onClick={() => stepBrowse(1)}>
              <ChevronRight size={18} />
            </button>
          </div>

          <div className="main-browse-stats">
            <h4>{browseStats?.tagline || browseMeta?.browseMetadata?.tagline || "Browse details"}</h4>
            <p>{browseStats?.category || browseMeta?.browseMetadata?.category || "general"}</p>
            <ul>
              <li>Public likes: {browseStats?.likeCount ?? 0}</li>
              <li>Members: {browseStats?.memberCount ?? 0}</li>
              <li>Recent posts: {browseStats?.recentPostCount ?? 0}</li>
              <li>Active users: {browseStats?.activeUserCount ?? 0}</li>
              <li>Status: {browseStats?.status || browseMeta?.status || "unknown"}</li>
            </ul>
          </div>
        </div>

        {loadingBrowse ? (
          <div className="main-inline-loader">
            <Loader2 size={14} className="spin" />
            <span>Loading browse data...</span>
          </div>
        ) : null}

        <button type="button" className="main-toggle-browse" onClick={toggleBrowseMode}>
          Exit Browse Mode
        </button>
      </section>
    );
  }

  const HeroRenderer = resolveHeroRenderer(focusVerse?.verseType);

  return (
    <section
      className="main-section main-verses-section"
      style={defaultBackground ? { backgroundImage: `linear-gradient(125deg, rgba(6,9,16,0.58), rgba(6,9,16,0.86)), url(${defaultBackground})` } : undefined}
    >
      <div className="main-section-head">
        <h2>Verse Hub</h2>
        <p>Recommendation theater + joined-verse command surface.</p>
      </div>

      <div className="main-verse-hub-grid">
        <div className="main-verse-hero-column">
          {focusVerse ? (
            <HeroRenderer verse={focusVerse} meta={focusMeta} onEnter={enterVerse} />
          ) : (
            <div className="main-empty-state">
              <p>No joined verse available.</p>
            </div>
          )}

          <div className="main-hero-controls">
            <button type="button" className="main-arrow-btn" onClick={() => stepHero(-1)}>
              <ChevronLeft size={16} />
            </button>
            <div className="main-hero-copy">
              <h3 className={focusMeta?.fontClass || ""}>{focusVerse?.title || focusMeta?.displayName}</h3>
              <p>{focusVerse?.description || focusMeta?.description}</p>
            </div>
            <button type="button" className="main-arrow-btn" onClick={() => stepHero(1)}>
              <ChevronRight size={16} />
            </button>
          </div>
          <button type="button" className="main-toggle-browse" onClick={toggleBrowseMode}>
            <LibraryBig size={14} />
            Browse Library
          </button>
        </div>

        <aside className="main-verse-recommendation-column">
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
        </aside>
      </div>
    </section>
  );
}

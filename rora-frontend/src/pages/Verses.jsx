import { useCallback, useEffect, useMemo, useState } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import axios from "../axios.jsx";
import Contain from "../MainComponents/Contain.jsx";
import ConfirmModal from "./Components/confirm.jsx";
import { useAuth } from "../useAuth.js";
import "../main/main.css";
import { getVersePreviews } from "../../previews.js";
import LoadingState from "../components/LoadingState.jsx";

function toVisualIndex(previews = []) {
  return (previews || []).reduce((acc, preview) => {
    const key = String(preview?.name || "").trim().toLowerCase();
    if (!key) return acc;
    acc[key] = {
      image: preview.image || null,
      background: preview.backGroundSearch || null,
    };
    return acc;
  }, {});
}

function formatLabel(value) {
  const text = String(value || "").trim();
  if (!text) return "";
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function normalizeVerse(verse, visuals) {
  const verseType = String(verse?.verseType || verse?.name || "").trim().toLowerCase();
  const visual = visuals?.[verseType] || {};
  return {
    ...verse,
    verseType,
    title: verse?.title || `${formatLabel(verseType)} Verse`,
    quickSwitchPath: verse?.quickSwitchPath || `/verse/${verseType}`,
    image: visual.image || null,
    background: visual.background || null,
  };
}

function mergeUniqueVerses(...lists) {
  const seen = new Set();
  const out = [];
  for (const list of lists) {
    for (const row of list || []) {
      const key = String(row?.verseType || "").trim().toLowerCase();
      if (!key || seen.has(key)) continue;
      seen.add(key);
      out.push(row);
    }
  }
  return out;
}

export default function Verses({ open, close, clear, versename, versetitle }) {
  const navigate = useNavigate();
  const { user, loading } = useAuth();

  const [hub, setHub] = useState({
    joined: [],
    recommended: [],
    directory: [],
    buckets: { likelyNext: [], friendRelevant: [], trending: [] },
    hiddenRecommendations: [],
    subaccounts: [],
    settingsContext: {},
    signals: {},
  });
  const [isLoadingHub, setIsLoadingHub] = useState(true);
  const [query, setQuery] = useState("");
  const [matches, setMatches] = useState([]);
  const [isSearching, setIsSearching] = useState(false);
  const [joinPending, setJoinPending] = useState("");
  const [confirmVerse, setConfirmVerse] = useState(null);
  const [updatingVerse, setUpdatingVerse] = useState("");

  const previews = useMemo(() => {
    if (!user) return [];
    return getVersePreviews(user);
  }, [user]);

  const visualIndex = useMemo(() => toVisualIndex(previews), [previews]);

  const sendFeedback = useCallback(async (verseType, action) => {
    try {
      await axios.post("/rora/main/verses/feedback", { verseType, action });
    } catch (error) {
      console.warn("Verse feedback failed:", { verseType, action, error: error?.message });
    }
  }, []);

  const loadHub = useCallback(async () => {
    if (!user) return;
    setIsLoadingHub(true);
    try {
      const res = await axios.get("/rora/main/verses/hub");
      const payload = {
        joined: (res.data.joined || []).map((x) => normalizeVerse(x, visualIndex)),
        recommended: (res.data.recommended || []).map((x) => normalizeVerse(x, visualIndex)),
        directory: (res.data.directory || []).map((x) => normalizeVerse(x, visualIndex)),
        buckets: {
          likelyNext: (res.data.buckets?.likelyNext || []).map((x) => normalizeVerse(x, visualIndex)),
          friendRelevant: (res.data.buckets?.friendRelevant || []).map((x) => normalizeVerse(x, visualIndex)),
          trending: (res.data.buckets?.trending || []).map((x) => normalizeVerse(x, visualIndex)),
        },
        hiddenRecommendations: (res.data.hiddenRecommendations || []).map((x) => normalizeVerse(x, visualIndex)),
        subaccounts: (res.data.subaccounts || []).map((x) => normalizeVerse(x, visualIndex)),
        settingsContext: res.data.settingsContext || {},
        signals: res.data.signals || {},
      };
      setHub(payload);
      if (!query.trim()) setMatches(payload.directory);
    } catch (error) {
      const status = error?.response?.status || null;
      const message =
        error?.response?.data?.message ||
        error?.message ||
        "Failed to load verse hub";
      console.error("Verse hub fetch failed:", {
        status,
        message,
        data: error?.response?.data || null,
      });
      toast.error(message);
    } finally {
      setIsLoadingHub(false);
    }
  }, [query, user, visualIndex]);

  useEffect(() => {
    if (!user) return;
    loadHub();
  }, [user, loadHub]);

  useEffect(() => {
    if (!open) return;
    const verseName = String(versename || "").trim().toLowerCase();
    const verseTitle = String(versetitle || "").trim().toLowerCase();

    const source = [...hub.joined, ...hub.recommended, ...hub.directory];
    const found = source.find((verse) => {
      const byType = String(verse.verseType || "").toLowerCase() === verseName;
      const byTitle = String(verse.title || "").toLowerCase() === verseTitle;
      return byType || byTitle;
    });

    if (found) {
      setConfirmVerse(found);
      return;
    }

    if (verseName) {
      setConfirmVerse({
        verseType: verseName,
        title: versetitle || `${formatLabel(verseName)} Verse`,
        quickSwitchPath: `/verse/${verseName}`,
      });
    }
  }, [open, versename, versetitle, hub.directory, hub.joined, hub.recommended]);

  useEffect(() => {
    if (!user) return;
    const clean = query.trim();
    if (!clean) {
      setMatches(hub.directory);
      return;
    }

    let alive = true;
    setIsSearching(true);
    const timer = setTimeout(async () => {
      try {
        const res = await axios.get("/rora/main/verses/search", {
          params: { q: clean },
        });
        if (!alive) return;
        const rows = (res.data.matches || []).map((x) => normalizeVerse(x, visualIndex));
        setMatches(rows);
      } catch (error) {
        if (!alive) return;
        console.error("Verse search failed:", error);
        toast.error("Verse search failed");
      } finally {
        if (alive) setIsSearching(false);
      }
    }, 220);

    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [hub.directory, query, user, visualIndex]);

  const handleJoin = async (verseType) => {
    const clean = String(verseType || "").trim().toLowerCase();
    if (!clean) return;

    try {
      setJoinPending(clean);
      await axios.post("/rora/main/verses/join", { verseType: clean });
      toast.success(`Joined ${formatLabel(clean)} verse`);
      await loadHub();
    } catch (error) {
      console.error("Join verse failed:", {
        status: error?.response?.status || null,
        message: error?.response?.data?.message || error?.message || null,
        detail: error?.response?.data?.detail || null,
        code: error?.response?.data?.code || null,
        data: error?.response?.data || null,
      });
      const message = error?.response?.data?.message || "Failed to join verse";
      toast.error(message);
    } finally {
      setJoinPending("");
    }
  };

  const handleDismiss = async (verseType, dismiss = true) => {
    const clean = String(verseType || "").trim().toLowerCase();
    if (!clean) return;
    try {
      setUpdatingVerse(clean);
      await axios.post("/rora/main/verses/feedback", {
        verseType: clean,
        action: dismiss ? "dismiss" : "undismiss",
      });
      await loadHub();
    } catch (error) {
      console.error("Dismiss update failed:", error);
      toast.error("Failed to update recommendation visibility");
    } finally {
      setUpdatingVerse("");
    }
  };

  const handleSetDefault = async (verseType) => {
    const clean = String(verseType || "").trim().toLowerCase();
    if (!clean) return;
    try {
      setUpdatingVerse(clean);
      await axios.post("/rora/main/verses/subaccounts/default", { verseType: clean });
      toast.success(`${formatLabel(clean)} set as default verse`);
      await loadHub();
    } catch (error) {
      console.error("Set default verse failed:", error);
      toast.error(error?.response?.data?.message || "Failed to set default verse");
    } finally {
      setUpdatingVerse("");
    }
  };

  const handleTogglePin = async (verseType, currentlyPinned) => {
    const clean = String(verseType || "").trim().toLowerCase();
    if (!clean) return;
    try {
      setUpdatingVerse(clean);
      await axios.post("/rora/main/verses/subaccounts/pin", {
        verseType: clean,
        pinned: !currentlyPinned,
      });
      await loadHub();
    } catch (error) {
      console.error("Pin update failed:", error);
      toast.error(error?.response?.data?.message || "Failed to update quick-switch pin");
    } finally {
      setUpdatingVerse("");
    }
  };

  const handleEnterPrompt = async (verse) => {
    const verseType = String(verse?.verseType || "").trim().toLowerCase();
    if (verseType) {
      await sendFeedback(verseType, "click");
    }
    setConfirmVerse(verse);
  };

  const handleConfirm = async () => {
    const verseType = String(confirmVerse?.verseType || "").trim().toLowerCase();
    if (!verseType) {
      toast.error("Invalid verse selection");
      return;
    }
    await sendFeedback(verseType, "enter");
    setConfirmVerse(null);
    clear?.();
    close?.();
    navigate(`/verse/${verseType}`);
  };

  const quickSwitchPool = useMemo(
    () =>
      mergeUniqueVerses(
        hub.subaccounts,
        hub.joined.filter((row) => row.isDefault || row.isPinned),
        hub.joined
      ).slice(0, 6),
    [hub.joined, hub.subaccounts]
  );

  if (loading) return <LoadingState fullScreen />;
  if (!user) return <Navigate to="/" replace />;

  return (
    <Contain classN="alignment main-verse-hub" width="100%" height="100%">
      {confirmVerse && (
        <ConfirmModal
          onConfirm={handleConfirm}
          onCancel={() => {
            setConfirmVerse(null);
            close?.();
          }}
          message={`Do you want to enter ${confirmVerse.title || confirmVerse.verseType}?`}
        />
      )}

      <div className="main-dashboard-header">
        <h1 className="main-dashboard-title">Verse Hub</h1>
        <p className="main-dashboard-subtitle">
          Command center for verse discovery, recommendations, and cross-verse identity control.
        </p>
      </div>

      <div className="main-verse-toolbar">
        <input
          className="main-verse-search-input"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search verses"
        />
        <div className="main-verse-chip-row">
          <span className="main-verse-chip">Joined: {hub.joined.length}</span>
          <span className="main-verse-chip">Recommended: {hub.recommended.length}</span>
          {hub.settingsContext?.defaultVerse && (
            <span className="main-verse-chip">
              Default: {formatLabel(hub.settingsContext.defaultVerse)}
            </span>
          )}
          {(hub.settingsContext?.pinnedVerses || []).length > 0 && (
            <span className="main-verse-chip">
              Pinned: {hub.settingsContext.pinnedVerses.length}
            </span>
          )}
        </div>
      </div>

      {quickSwitchPool.length > 0 && (
        <section className="main-verse-hub-section">
          <h3 className="main-verse-hub-section-title">Quick Switch</h3>
          <div className="main-quick-actions">
            {quickSwitchPool.map((verse) => (
              <button
                key={`quick-${verse.verseType}`}
                className="main-quick-btn"
                onClick={() => handleEnterPrompt(verse)}
              >
                {verse.isDefault ? "Default: " : ""}
                {verse.title || formatLabel(verse.verseType)}
              </button>
            ))}
          </div>
        </section>
      )}

      {isLoadingHub ? (
        <div className="main-dashboard-card">
          <LoadingState />
        </div>
      ) : (
        <>
          <section className="main-verse-hub-section">
            <h3 className="main-verse-hub-section-title">Subaccount Control</h3>
            {hub.subaccounts.length === 0 ? (
              <div className="main-dashboard-card">
                <p className="main-dashboard-card-detail">No subaccounts yet.</p>
              </div>
            ) : (
              <div className="main-verse-grid">
                {hub.subaccounts.map((sub) => (
                  <article key={`sub-${sub.verseType}`} className="main-verse-card">
                    <div className="main-verse-card-head">
                      <h4>{sub.title || formatLabel(sub.verseType)}</h4>
                      <span className="main-verse-score">Activity {sub.activityScore ?? 0}</span>
                    </div>
                    <p className="main-dashboard-card-detail">
                      @{sub.profile?.username || "subaccount"} {sub.isDefault ? "• default" : ""}
                    </p>
                    <p className="main-dashboard-card-detail">
                      Last used: {sub.lastUsedAt ? new Date(sub.lastUsedAt).toLocaleDateString() : "n/a"}
                    </p>
                    <div className="main-verse-actions">
                      <button
                        className="main-verse-btn main-verse-btn-primary"
                        onClick={() => handleEnterPrompt(sub)}
                      >
                        Enter
                      </button>
                      <button
                        className="main-verse-btn"
                        disabled={updatingVerse === sub.verseType || sub.isDefault}
                        onClick={() => handleSetDefault(sub.verseType)}
                      >
                        {sub.isDefault ? "Default" : "Set Default"}
                      </button>
                      <button
                        className="main-verse-btn"
                        disabled={updatingVerse === sub.verseType}
                        onClick={() => handleTogglePin(sub.verseType, !!sub.isPinned)}
                      >
                        {sub.isPinned ? "Unpin" : "Pin"}
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>

          <section className="main-verse-hub-section">
            <h3 className="main-verse-hub-section-title">Likely Next</h3>
            {(hub.buckets?.likelyNext || []).length === 0 ? (
              <div className="main-dashboard-card">
                <p className="main-dashboard-card-detail">No active recommendations.</p>
              </div>
            ) : (
              <div className="main-verse-grid">
                {hub.buckets.likelyNext.map((verse) => (
                  <article key={`likely-${verse.verseType}`} className="main-verse-card">
                    <div className="main-verse-card-head">
                      <h4>{verse.title}</h4>
                      <span className="main-verse-score">Score {verse.score ?? 0}</span>
                    </div>
                    <p className="main-dashboard-card-detail">{verse.reasonSummary}</p>
                    <div className="main-verse-actions">
                      <button
                        className="main-verse-btn"
                        onClick={() => handleJoin(verse.verseType)}
                        disabled={joinPending === verse.verseType}
                      >
                        {joinPending === verse.verseType ? "Joining..." : "Join"}
                      </button>
                      <button
                        className="main-verse-btn main-verse-btn-primary"
                        onClick={() => handleEnterPrompt(verse)}
                      >
                        Enter
                      </button>
                      <button
                        className="main-verse-btn"
                        disabled={updatingVerse === verse.verseType}
                        onClick={() => handleDismiss(verse.verseType, true)}
                      >
                        Dismiss
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>

          <section className="main-verse-hub-section">
            <h3 className="main-verse-hub-section-title">Friend-Relevant + Trending</h3>
            <div className="main-verse-grid">
              {mergeUniqueVerses(hub.buckets?.friendRelevant, hub.buckets?.trending)
                .slice(0, 8)
                .map((verse) => (
                  <article key={`ft-${verse.verseType}`} className="main-verse-card">
                    <div className="main-verse-card-head">
                      <h4>{verse.title}</h4>
                      <span className="main-verse-score">{verse.friendCount || 0} friends</span>
                    </div>
                    <p className="main-dashboard-card-detail">{verse.reasonSummary || "Platform relevant"}</p>
                    <div className="main-verse-actions">
                      <button
                        className="main-verse-btn"
                        onClick={() => handleJoin(verse.verseType)}
                        disabled={joinPending === verse.verseType}
                      >
                        {joinPending === verse.verseType ? "Joining..." : "Join"}
                      </button>
                      <button
                        className="main-verse-btn main-verse-btn-primary"
                        onClick={() => handleEnterPrompt(verse)}
                      >
                        Preview
                      </button>
                    </div>
                  </article>
                ))}
            </div>
          </section>

          {hub.hiddenRecommendations.length > 0 && (
            <section className="main-verse-hub-section">
              <h3 className="main-verse-hub-section-title">Dismissed Recommendations</h3>
              <div className="main-verse-grid">
                {hub.hiddenRecommendations.map((verse) => (
                  <article key={`hidden-${verse.verseType}`} className="main-verse-card">
                    <div className="main-verse-card-head">
                      <h4>{verse.title}</h4>
                      <span className="main-verse-score">Hidden</span>
                    </div>
                    <p className="main-dashboard-card-detail">You dismissed this recently.</p>
                    <div className="main-verse-actions">
                      <button
                        className="main-verse-btn"
                        disabled={updatingVerse === verse.verseType}
                        onClick={() => handleDismiss(verse.verseType, false)}
                      >
                        Restore
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            </section>
          )}

          <section className="main-verse-hub-section">
            <h3 className="main-verse-hub-section-title">Verse Directory</h3>
            {isSearching ? (
              <div className="main-dashboard-card">
                <p className="main-dashboard-card-detail">Searching...</p>
              </div>
            ) : matches.length === 0 ? (
              <div className="main-dashboard-card">
                <p className="main-dashboard-card-detail">No verses matched your search.</p>
              </div>
            ) : (
              <div className="main-verse-grid">
                {matches.map((verse) => (
                  <article key={`dir-${verse.verseType}`} className="main-verse-card">
                    <div className="main-verse-card-head">
                      <h4>{verse.title}</h4>
                      <span className={`main-verse-tag ${verse.joined ? "joined" : "discover"}`}>
                        {verse.joined ? "Joined" : "Discover"}
                      </span>
                    </div>
                    <p className="main-dashboard-card-detail">{verse.description || "Verse"}</p>
                    <div className="main-verse-actions">
                      {verse.joined ? (
                        <button
                          className="main-verse-btn main-verse-btn-primary"
                          onClick={() => handleEnterPrompt(verse)}
                        >
                          Quick Switch
                        </button>
                      ) : (
                        <button
                          className="main-verse-btn"
                          onClick={() => handleJoin(verse.verseType)}
                          disabled={joinPending === verse.verseType}
                        >
                          {joinPending === verse.verseType ? "Joining..." : "Join"}
                        </button>
                      )}
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>
        </>
      )}
    </Contain>
  );
}

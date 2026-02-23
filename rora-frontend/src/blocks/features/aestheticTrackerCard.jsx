import { useEffect, useMemo, useState } from "react";
import axios from "../../axios.jsx";
import { useVerse } from "../../verseContext.js";
import "../../verse.css";

function pct(v) {
  return `${Math.round((Number(v || 0) * 100))}%`;
}

function readCachedTracker(userSubAccount) {
  const acc = userSubAccount?.acc_settings || {};
  return acc.aesthetic_tracker || acc.aestheticTracker || null;
}

function compactIdentity(summary) {
  const identity = summary?.identity || null;
  if (!identity) return "Forming";

  if (Array.isArray(identity.blend) && identity.blend.length > 1) {
    return identity.blend.slice(0, 2).map((x) => x.label || x.id).join(" + ");
  }

  return identity.label || identity.primaryAestheticId || "Forming";
}

export default function AestheticTrackerCard({ variant = "profile", className = "" }) {
  const { emitIntent, userSubAccount } = useVerse();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [summary, setSummary] = useState(null);
  const [snapshot, setSnapshot] = useState(readCachedTracker(userSubAccount));
  const [stale, setStale] = useState(false);

  const status = summary?.status || snapshot?.status || "forming";

  const quick = summary?.quickSignal || null;
  const identityName = useMemo(
    () => compactIdentity(summary || { identity: snapshot?.identity || null }),
    [summary, snapshot]
  );

  const fetchTracker = async (forceRefresh = false) => {
    setLoading(true);
    setError("");
    try {
      const res = await axios.get("/verses/aesthetic/tracker", {
        params: {
          verseType: "aesthetics",
          detail: 0,
          forceRefresh: forceRefresh ? 1 : 0,
        },
      });

      const nextSummary = res.data?.tracker?.summary || null;
      const nextSnapshot = res.data?.tracker?.snapshot || null;

      if (nextSummary) setSummary(nextSummary);
      if (nextSnapshot) setSnapshot(nextSnapshot);
      setStale(Boolean(res.data?.stale));
    } catch (err) {
      setError("Tracker unavailable right now.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchTracker(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const openTracker = () => {
    emitIntent({
      type: "OPEN_AESTHETIC_TRACKER",
      from: "AestheticTrackerCard",
      payload: { verseType: "aesthetics", source: variant },
    });
  };

  const theme = snapshot?.theme || {
    bg: "#12151a",
    border: "#3d4757",
    accent: "#9cb5d8",
  };

  const formingCopy =
    variant === "discover"
      ? "Your aesthetic is still being assigned. Keep interacting with your feed to sharpen your taste mirror."
      : "Your taste identity is still forming. Keep interacting with the feed.";

  return (
    <section
      className={`atrk-card variant-${variant} status-${status} ${className}`.trim()}
      style={{
        "--atrk-bg": theme.bg,
        "--atrk-border": theme.border,
        "--atrk-accent": theme.accent,
      }}
    >
      <div className="atrk-head">
        <div>
          <div className="atrk-kicker">Aesthetic Tracker</div>
          <div className="atrk-title">{status === "ready" ? identityName : "Assigning your aesthetic"}</div>
        </div>
        {stale ? <div className="atrk-pill is-stale">Updating</div> : null}
      </div>

      {error ? <div className="atrk-message is-error">{error}</div> : null}

      {!error && status !== "ready" ? (
        <div className="atrk-message">{formingCopy}</div>
      ) : null}

      {!error && status === "ready" ? (
        <div className="atrk-metrics">
          <div className="atrk-metric">
            <span className="atrk-metricLabel">Confidence</span>
            <span className="atrk-metricValue">{pct(quick?.confidence)}</span>
          </div>
          <div className="atrk-metric">
            <span className="atrk-metricLabel">Distinctiveness</span>
            <span className="atrk-metricValue">{pct(quick?.distinctiveness)}</span>
          </div>
          <div className="atrk-metric">
            <span className="atrk-metricLabel">Status</span>
            <span className="atrk-metricValue">{quick?.evolutionStatus || "evolving"}</span>
          </div>
        </div>
      ) : null}

      <div className="atrk-actions">
        <button type="button" className="atrk-openBtn" onClick={openTracker}>
          Open Tracker
        </button>
        <button
          type="button"
          className="atrk-refreshBtn"
          disabled={loading}
          onClick={() => fetchTracker(true)}
        >
          {loading ? "Refreshing..." : "Refresh"}
        </button>
      </div>
    </section>
  );
}


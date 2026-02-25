import { useEffect, useMemo, useState } from "react";
import axios from "../../axios.jsx";
import { useVerse } from "../../verseContext.js";
import "../../verse.css";

function clamp01(v) {
  const n = Number(v);
  if (!Number.isFinite(n)) return 0;
  if (n < 0) return 0;
  if (n > 1) return 1;
  return n;
}

function pct(v) {
  return `${Math.round(clamp01(v) * 100)}%`;
}

function getLocalTimeZone() {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  } catch (_) {
    return "UTC";
  }
}

function readCachedTracker(userSubAccount) {
  const acc = userSubAccount?.acc_settings || {};
  return acc.aesthetic_tracker || acc.aestheticTracker || null;
}

function compactIdentity(identity) {
  if (!identity) return "Forming";

  if (Array.isArray(identity.blend) && identity.blend.length > 1) {
    return identity.blend
      .slice(0, 2)
      .map((x) => x.label || x.id)
      .join(" + ");
  }

  return identity.label || identity.primaryAestheticId || "Forming";
}

function pulsePointsFromSnapshot(snapshot) {
  const points = snapshot?.timelines?.lately || snapshot?.histories?.lately || [];
  if (!Array.isArray(points) || !points.length) return [];
  return points
    .slice(-8)
    .map((pt) => ({
      confidence: clamp01(pt?.confidence || 0),
      status: String(pt?.status || "forming"),
      label: pt?.label || null,
    }));
}

function blendItems(identity) {
  const blend = Array.isArray(identity?.blend) ? identity.blend : [];
  return blend
    .slice(0, 3)
    .map((x) => ({
      id: x?.id || String(x?.label || "blend"),
      label: x?.label || x?.id || "Blend",
      share: clamp01(x?.share || 0),
    }))
    .filter((x) => x.share > 0);
}

export default function AestheticTrackerCard({ variant = "profile", className = "" }) {
  const { emitIntent, userSubAccount } = useVerse();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [summary, setSummary] = useState(null);
  const [snapshot, setSnapshot] = useState(readCachedTracker(userSubAccount));
  const [stale, setStale] = useState(false);

  const coreLayer = summary?.layers?.core || snapshot?.layers?.core || null;
  const latelyLayer = summary?.layers?.lately || snapshot?.layers?.lately || null;
  const relationship = summary?.layers?.relationship || snapshot?.layers?.relationship || null;
  const widget = summary?.widget || snapshot?.widget || null;

  const coreStatus = coreLayer?.status || summary?.status || snapshot?.status || "forming";
  const latelyStatus = latelyLayer?.status || "forming";
  const quick = summary?.quickSignal || null;

  const coreIdentityName = useMemo(
    () => compactIdentity(coreLayer?.identity || summary?.identity || snapshot?.identity || null),
    [coreLayer, summary, snapshot]
  );
  const latelyIdentityName = useMemo(
    () => compactIdentity(latelyLayer?.identity || null),
    [latelyLayer]
  );

  const coreBlend = useMemo(
    () => blendItems(coreLayer?.identity || summary?.identity || snapshot?.identity || null),
    [coreLayer, summary, snapshot]
  );
  const latelyBlend = useMemo(
    () => blendItems(latelyLayer?.identity || null),
    [latelyLayer]
  );
  const pulsePoints = useMemo(() => pulsePointsFromSnapshot(snapshot), [snapshot]);

  const fetchTracker = async (forceRefresh = false) => {
    setLoading(true);
    setError("");
    try {
      const res = await axios.get("/verses/aesthetic/tracker", {
        params: {
          verseType: "aesthetics",
          detail: 0,
          forceRefresh: forceRefresh ? 1 : 0,
          timezone: getLocalTimeZone(),
        },
      });

      const nextSummary = res.data?.tracker?.summary || null;
      const nextSnapshot = res.data?.tracker?.snapshot || null;

      if (nextSummary) setSummary(nextSummary);
      if (nextSnapshot) setSnapshot(nextSnapshot);
      setStale(Boolean(res.data?.stale));
    } catch (_) {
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

  const titleText =
    widget?.headline ||
    (latelyStatus === "ready"
      ? `Lately: ${latelyIdentityName}`
      : coreStatus === "ready"
      ? `Core: ${coreIdentityName}`
      : "Assigning your aesthetic");

  const subtitleText =
    widget?.subline ||
    (latelyStatus === "ready"
      ? "Your short-term pulse updates continuously."
      : "Your identity is still forming. Keep interacting with your feed.");

  const eventType =
    widget?.eventType ||
    (coreStatus === "ready" ? "core_update" : "forming");
  const statusForClass =
    widget?.priority === "core"
      ? "core"
      : latelyStatus === "ready"
      ? "lately"
      : coreStatus;

  return (
    <section
      className={`atrk-card atrk-card--v3 variant-${variant} status-${statusForClass} ${className}`.trim()}
      style={{
        "--atrk-bg": theme.bg,
        "--atrk-border": theme.border,
        "--atrk-accent": theme.accent,
      }}
    >
      <div className="atrkV3__glow" aria-hidden />

      <div className="atrk-head atrkV3__head">
        <div>
          <div className="atrk-kicker">Aesthetic Tracker V2</div>
          <div className="atrk-title">{titleText}</div>
          <div className="atrkV3__eventType">{eventType.replace(/_/g, " ")}</div>
        </div>
        <div className="atrkV3__status">
          {stale ? <div className="atrk-pill is-stale">Updating</div> : null}
          <div className="atrk-pill">{relationship?.state || quick?.relationshipState || "forming"}</div>
        </div>
      </div>

      {error ? <div className="atrk-message is-error">{error}</div> : null}

      {!error ? (
        <>
          <div className="atrk-message atrkV3__message">{subtitleText}</div>

          <div className="atrkV3__identityGrid">
            <div className="atrkV3__identityPanel">
              <div className="atrkV3__identityKicker">Core</div>
              <div className="atrkV3__identityValue">
                {coreStatus === "ready" ? coreIdentityName : "Forming"}
              </div>
              <div className="atrkV3__identityMeta">
                <span>Confidence {pct(coreLayer?.identity?.confidence || quick?.confidence)}</span>
                <span>Distinctive {pct(quick?.distinctiveness)}</span>
              </div>
              {coreBlend.length ? (
                <div className="atrkV3__blendList">
                  {coreBlend.map((b) => (
                    <span key={`core-${b.id}`} className="atrkV3__blendChip">
                      {b.label} {pct(b.share)}
                    </span>
                  ))}
                </div>
              ) : null}
            </div>

            <div className="atrkV3__identityPanel is-lately">
              <div className="atrkV3__identityKicker">Lately</div>
              <div className="atrkV3__identityValue">
                {latelyStatus === "ready" ? latelyIdentityName : "Forming"}
              </div>
              <div className="atrkV3__identityMeta">
                <span>Confidence {pct(latelyLayer?.identity?.confidence || quick?.latelyConfidence)}</span>
                <span>{quick?.evolutionStatus || coreStatus}</span>
              </div>
              {latelyBlend.length ? (
                <div className="atrkV3__blendList">
                  {latelyBlend.map((b) => (
                    <span key={`lately-${b.id}`} className="atrkV3__blendChip">
                      {b.label} {pct(b.share)}
                    </span>
                  ))}
                </div>
              ) : null}
            </div>
          </div>

          <div className="atrkV3__pulse">
            <div className="atrkV3__pulseTitle">Lately pulse</div>
            <div className="atrkV3__sparkline" aria-hidden>
              {(pulsePoints.length ? pulsePoints : new Array(8).fill({ confidence: 0.08, status: "forming" }))
                .map((pt, idx) => (
                  <div
                    key={`pulse-${idx}`}
                    className={`atrkV3__sparkBar ${pt?.status === "ready" ? "is-ready" : "is-forming"}`}
                    style={{ "--h": `${Math.max(12, Math.round((pt?.confidence || 0.08) * 52))}px` }}
                    title={pt?.label ? `${pt.label} (${pct(pt.confidence)})` : `Pulse ${idx + 1}`}
                  />
                ))}
            </div>
          </div>
        </>
      ) : null}

      {!error && Array.isArray(widget?.badges) && widget.badges.length ? (
        <div className="atrk-badges atrkV3__badges">
          {widget.badges.slice(0, 4).map((b, idx) => (
            <span key={`badge-${idx}`} className="atrk-badge">{b}</span>
          ))}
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
          {loading ? (
            <span className="atrkV3ov__refreshBusy">
              <span className="atrkV3ov__btnSpinner" aria-hidden />
              Refreshing
            </span>
          ) : "Refresh"}
        </button>
      </div>
    </section>
  );
}

import { useEffect, useMemo, useState, useCallback, useRef } from "react";
import { projectTrackerSnapshot } from "../../verses/trackerStore.js";
import { Send as Share2 } from "lucide-react";
import axios from "../../axios.jsx";
import { useVerse } from "../../verseContext.js";
import { normalizeVerseAvailabilityKey } from "../../main/utils/verseAvailability.js";
import { useTrackerChangeIndicator } from "../../verses/aestheticTrackerSignal.js";
import "../../verse.css";

const DEFAULT_TRACKER_THEME = Object.freeze({
  bg: "#12151a",
  border: "#3d4757",
  accent: "#9cb5d8",
});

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

function statusDisplayLabel(status) {
  const raw = String(status || "forming").trim().toLowerCase();
  if (!raw) return "forming";
  if (raw === "ready") return "formed";
  return raw;
}

function getLocalTimeZone() {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  } catch {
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
      interactionCount: Math.max(0, Number(pt?.interactionCount || 0)),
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

// Backend-authored when available. This local implementation is the
// bridge for snapshots written before the presentation contract, and
// for per-point historical series, which the backend does not author.
// It is a COPY of the backend formula, not a second opinion: when
// `metrics` is present the authored value wins, so surfaces cannot
// drift apart again.
function coreTrustForDisplay({
  status = "forming",
  rawConfidence = 0,
  interactionCount = 0,
  stabilityStatus = "forming",
}) {
  const raw = clamp01(rawConfidence);
  const support = clamp01(Math.log1p(Math.max(0, Number(interactionCount || 0))) / Math.log1p(40));
  const stability =
    stabilityStatus === "stable"
      ? 1
      : stabilityStatus === "evolving"
      ? 0.72
      : stabilityStatus === "changed" || stabilityStatus === "changing"
      ? 0.52
      : 0.45;

  let display = clamp01((raw * 0.2) + (support * 0.45) + (stability * 0.35));
  if (String(status) === "ready" && support >= 0.75 && stability >= 0.8) {
    display = Math.max(display, 0.9);
  }
  return display;
}

// Backend-authored when available. This local implementation is the
// bridge for snapshots written before the presentation contract, and
// for per-point historical series, which the backend does not author.
// It is a COPY of the backend formula, not a second opinion: when
// `metrics` is present the authored value wins, so surfaces cannot
// drift apart again.
function latelyTrustForDisplay({
  status = "forming",
  rawConfidence = 0,
  interactionCount = 0,
  evolutionStatus = "forming",
  alignment = 0,
}) {
  const raw = clamp01(rawConfidence);
  const support = clamp01(Math.log1p(Math.max(0, Number(interactionCount || 0))) / Math.log1p(18));
  const align = clamp01(alignment);
  const evo =
    evolutionStatus === "stable"
      ? 1
      : evolutionStatus === "evolving"
      ? 0.72
      : evolutionStatus === "changing" || evolutionStatus === "changed"
      ? 0.58
      : 0.45;

  let display = clamp01((raw * 0.34) + (support * 0.42) + (align * 0.12) + (evo * 0.12));
  if (String(status).toLowerCase() === "ready") {
    display = Math.max(display, support >= 0.45 ? 0.62 : 0.52);
  } else {
    display = Math.max(display, 0.34);
  }
  return display;
}

function blendChipLabel(item, idx, lane = "core") {
  const lead =
    lane === "core"
      ? (idx === 0 ? "Core anchor" : "Core blend")
      : (idx === 0 ? "Lately signal" : "Lately blend");
  return `${lead}: ${item?.label || "Blend"} ${pct(item?.share || 0)}`;
}

function normalizeAestheticKey(value) {
  return String(value || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function aestheticTitleTheme(identityLabel = "") {
  const key = normalizeAestheticKey(identityLabel);

  if (/soft|coquette|cute|fairy|pastel|kawaii/.test(key)) {
    return {
      fontFamily: "\"Segoe Script\", \"Brush Script MT\", cursive",
      color: "color-mix(in oklab, var(--atrk-accent, #9cb5d8) 52%, #ffd9e9 48%)",
      textShadow: "0 0 18px rgba(255, 194, 218, 0.2)",
    };
  }

  if (/goth|dark|alt|noir/.test(key)) {
    return {
      fontFamily: "\"Cinzel Decorative\", \"Georgia\", serif",
      color: "color-mix(in oklab, var(--atrk-accent, #9cb5d8) 45%, #ddd7eb 55%)",
      textShadow: "0 0 18px rgba(216, 210, 233, 0.18)",
    };
  }

  if (/grunge|street|punk/.test(key)) {
    return {
      fontFamily: "\"Trebuchet MS\", \"Franklin Gothic Medium\", sans-serif",
      color: "color-mix(in oklab, var(--atrk-accent, #9cb5d8) 62%, #ffd6b5 38%)",
      textShadow: "0 0 16px rgba(255, 204, 160, 0.16)",
    };
  }

  if (/dream|ethereal|angel|cloud/.test(key)) {
    return {
      fontFamily: "\"Palatino Linotype\", \"Book Antiqua\", serif",
      color: "color-mix(in oklab, var(--atrk-accent, #9cb5d8) 62%, #e6f2ff 38%)",
      textShadow: "0 0 16px rgba(198, 222, 255, 0.2)",
    };
  }

  if (/cottage|nature|forest|vintage|retro/.test(key)) {
    return {
      fontFamily: "\"Cambria\", \"Times New Roman\", serif",
      color: "color-mix(in oklab, var(--atrk-accent, #9cb5d8) 58%, #ebddb8 42%)",
      textShadow: "0 0 16px rgba(232, 217, 177, 0.18)",
    };
  }

  if (/cyber|tech|future|synth|y2k/.test(key)) {
    return {
      fontFamily: "\"Consolas\", \"Lucida Console\", monospace",
      color: "color-mix(in oklab, var(--atrk-accent, #9cb5d8) 74%, #dff4ff 26%)",
      textShadow: "0 0 16px rgba(189, 233, 255, 0.18)",
    };
  }

  return {
    fontFamily: "\"Trebuchet MS\", \"Segoe UI\", sans-serif",
    color: "color-mix(in oklab, var(--atrk-accent, #9cb5d8) 76%, #ffffff 24%)",
    textShadow: "0 0 14px rgba(197, 208, 238, 0.16)",
  };
}

function normalizeWidgetBadge(label) {
  const raw = String(label || "").trim();
  if (!raw) return "";

  const coreMatch = raw.match(/^core\s+(\d+)%$/i);
  if (coreMatch) return `Core trust ${coreMatch[1]}%`;

  const latelyMatch = raw.match(/^lately\s+(\d+)%$/i);
  if (latelyMatch) return `Lately trust ${latelyMatch[1]}%`;

  if (/^core stable$/i.test(raw)) return "Core status stable";
  if (/^core evolving$/i.test(raw)) return "Core status evolving";
  if (/core forming/i.test(raw)) return "Core status forming";
  if (/lately forming/i.test(raw)) return "Lately status forming";

  return raw.replace(/\bready\b/gi, "formed");
}

function pulseDirection(delta) {
  const d = Number(delta) || 0;
  if (d >= 0.08) {
    return {
      label: "Rising",
      note: "Recent activity is strengthening this vibe.",
    };
  }
  if (d <= -0.08) {
    return {
      label: "Shifting",
      note: "Recent activity is moving toward another vibe.",
    };
  }
  return {
    label: "Steady",
    note: "Recent activity is consistent.",
  };
}

function hasTrackerData(summary, snapshot) {
  const hasSummary = Boolean(
    summary && typeof summary === "object" && Object.keys(summary).length
  );
  const hasSnapshot = Boolean(
    snapshot && typeof snapshot === "object" && Object.keys(snapshot).length
  );
  return hasSummary || hasSnapshot;
}

function TrackerCardState({ kind, busy = false, onRetry = null, compact = false }) {
  const copy = {
    loading: {
      title: "Loading your aesthetic tracker",
      detail: "Gathering your latest taste signals.",
    },
    error: {
      title: "Your tracker could not load",
      detail: "Your taste data is safe. Try the request again.",
    },
    empty: {
      title: "Your tracker is still empty",
      detail: "Interact with the verse, then check again to begin shaping your signal.",
    },
  }[kind];

  if (!copy) return null;

  return (
    <div
      className={`atrk-requestState is-${kind} ${compact ? "is-compact" : ""}`.trim()}
      role={kind === "error" ? "alert" : "status"}
      aria-live={kind === "error" ? "assertive" : "polite"}
      aria-busy={busy ? "true" : undefined}
    >
      <strong>{copy.title}</strong>
      <span>{copy.detail}</span>
      {onRetry && kind !== "loading" ? (
        <button type="button" onClick={onRetry} disabled={busy}>
          {busy ? "Retrying…" : "Retry"}
        </button>
      ) : null}
    </div>
  );
}

function TrackerRefreshNotice({ message, busy, onRetry, compact = false }) {
  return (
    <div
      className={`atrk-refreshNotice ${compact ? "is-compact" : ""}`.trim()}
      role="status"
      aria-live="polite"
    >
      <span>{message} Showing your last saved snapshot.</span>
      <button type="button" onClick={onRetry} disabled={busy}>
        {busy ? "Retrying…" : "Retry"}
      </button>
    </div>
  );
}

export default function AestheticTrackerCard({ variant = "profile", className = "", onThemeChange = null }) {
  const { emitIntent, userSubAccount, verseSettings, verseName, verseId } = useVerse();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [summary, setSummary] = useState(null);
  const [snapshot, setSnapshot] = useState(readCachedTracker(userSubAccount));
  const [stale, setStale] = useState(false);
  const [hasLoaded, setHasLoaded] = useState(false);
  const requestSequenceRef = useRef(0);

  const verseType = normalizeVerseAvailabilityKey(userSubAccount?.versetype || verseName) || "aesthetics";
  const { hasChange: trackerHasChange, markSeen: markTrackerSeen } = useTrackerChangeIndicator({
    userSubAccount,
    verseType,
  });
  const trackerSettings = verseSettings?.tracker || {};
  const showWidget = trackerSettings?.showWidget !== false;
  const autoRefresh = trackerSettings?.autoRefresh !== false;
  const refreshIntervalSec = Math.max(15, Math.min(300, Number(trackerSettings?.refreshIntervalSec || 45)));
  const showPulse = trackerSettings?.showPulse !== false;
  const showExplanations = trackerSettings?.showExplanations !== false;
  const showBadges = trackerSettings?.showBadges !== false;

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

  const coreInteractionCount = Math.max(
    0,
    Number(coreLayer?.stats?.interactionCount ?? snapshot?.stats?.interactionCount ?? 0)
  );
  const latelyInteractionCount = Math.max(0, Number(latelyLayer?.stats?.interactionCount ?? 0));
  const relationState = relationship?.state || quick?.relationshipState || "forming";
  const relationAlignment = clamp01(relationship?.alignment ?? 0);
  const evolutionStatus = quick?.evolutionStatus || coreLayer?.signals?.evolutionStatus || coreStatus;

  // ONE authority for the displayed numbers. `projectTrackerSnapshot` returns
  // the backend-authored metrics when the snapshot carries them, and falls back
  // to the local copy only for pre-contract snapshots. Recomputing here is what
  // let four surfaces show four different percentages for one snapshot.
  const projected = projectTrackerSnapshot(snapshot);
  const coreTrust = projected.metrics?.core?.displayed != null
    ? projected.metrics.core.displayed / 100
    : coreTrustForDisplay({
        status: coreStatus,
        rawConfidence: coreLayer?.identity?.confidence ?? quick?.confidence ?? 0,
        interactionCount: coreInteractionCount,
        stabilityStatus: evolutionStatus,
      });
  const coreUniqueness = clamp01(
    quick?.distinctiveness ??
      coreLayer?.signals?.distinctiveness ??
      snapshot?.signals?.distinctiveness ??
      0
  );

  const latelyTrust = projected.metrics?.lately?.displayed != null
    ? projected.metrics.lately.displayed / 100
    : latelyTrustForDisplay({
        status: latelyStatus,
        rawConfidence: latelyLayer?.identity?.confidence ?? quick?.latelyConfidence ?? 0,
        interactionCount: latelyInteractionCount,
        evolutionStatus,
        alignment: relationAlignment,
      });

  const pulseSeries = useMemo(() => {
    const fallbackPoint = {
      confidence: 0.08,
      status: "forming",
      label: null,
      interactionCount: 0,
    };
    const source = pulsePoints.length ? pulsePoints : new Array(8).fill(fallbackPoint);
    return source.map((pt) => {
      const trust = latelyTrustForDisplay({
        status: pt?.status || "forming",
        rawConfidence: pt?.confidence || 0,
        interactionCount: pt?.interactionCount || 0,
        evolutionStatus,
        alignment: relationAlignment,
      });
      return { ...pt, trust };
    });
  }, [pulsePoints, evolutionStatus, relationAlignment]);

  const latestPulseTrust =
    pulseSeries[pulseSeries.length - 1]?.trust ?? latelyTrust;
  const firstPulseTrust =
    pulseSeries[0]?.trust ?? latestPulseTrust;
  const pulseTrend = useMemo(
    () => pulseDirection(latestPulseTrust - firstPulseTrust),
    [latestPulseTrust, firstPulseTrust]
  );
  const pulseImpact = useMemo(() => {
    const rel = String(relationState || "").toLowerCase();
    if (rel === "aligned") {
      return "Your feed should stay consistent with your core vibe.";
    }
    if (rel === "drifting" || rel === "changing" || rel === "diverging") {
      return "Recommendations may pivot toward this newer direction.";
    }
    if (latelyStatus === "ready") {
      return "This influences what your feed prioritizes right now.";
    }
    return "As this forms, your recommendations become more personalized.";
  }, [relationState, latelyStatus]);

  const footerBadges = useMemo(() => {
    const base = (Array.isArray(widget?.badges) ? widget.badges : [])
      .map((b) => normalizeWidgetBadge(b))
      .filter(Boolean);
    if (base.length) return base.slice(0, 4);
    return [
      `Lately trust ${pct(latelyTrust)}`,
      `Core trust ${pct(coreTrust)}`,
      `Core status ${statusDisplayLabel(coreStatus)}`,
    ];
  }, [widget, latelyTrust, coreTrust, coreStatus]);

  const fetchTracker = useCallback(async (forceRefresh = false) => {
    const requestSequence = requestSequenceRef.current + 1;
    requestSequenceRef.current = requestSequence;
    setLoading(true);
    setError("");
    try {
      const res = await axios.get("/verses/aesthetic/tracker", {
        params: {
          verseType,
          verseId,
          detail: 0,
          forceRefresh: forceRefresh ? 1 : 0,
          timezone: getLocalTimeZone(),
        },
      });

      const nextSummary = res.data?.tracker?.summary || null;
      const nextSnapshot = res.data?.tracker?.snapshot || null;

      if (requestSequence !== requestSequenceRef.current) return;
      setSummary(nextSummary);
      setSnapshot(nextSnapshot);
      setStale(Boolean(res.data?.stale));
    } catch {
      if (requestSequence !== requestSequenceRef.current) return;
      setError(forceRefresh
        ? "The latest signals could not be refreshed."
        : "Tracker unavailable right now.");
    } finally {
      if (requestSequence === requestSequenceRef.current) {
        setLoading(false);
        setHasLoaded(true);
      }
    }
  }, [verseType, verseId]);

  useEffect(() => {
    fetchTracker(false);
    return () => {
      requestSequenceRef.current += 1;
    };
  }, [fetchTracker]);

  useEffect(() => {
    if (!autoRefresh) return undefined;
    const iv = setInterval(() => {
      fetchTracker(false);
    }, refreshIntervalSec * 1000);
    return () => clearInterval(iv);
  }, [autoRefresh, refreshIntervalSec, fetchTracker]);

  const openTracker = () => {
    markTrackerSeen();
    emitIntent({
      type: "OPEN_AESTHETIC_TRACKER",
      from: "AestheticTrackerCard",
      payload: { verseType, source: variant },
    });
  };

  // Owner-only share entry. This widget always renders the viewer's own seat,
  // so the SHARE_TRACKER intent (external link + internal send) is safe here.
  const shareSubAccId = userSubAccount?.id || null;
  const shareTracker = () => {
    if (!shareSubAccId) return;
    emitIntent({
      type: "SHARE_TRACKER",
      from: "AestheticTrackerCard",
      payload: { subAccId: String(shareSubAccId), verseType },
    });
  };

  const theme = useMemo(
    () => snapshot?.theme || DEFAULT_TRACKER_THEME,
    [snapshot?.theme]
  );

  useEffect(() => {
    if (typeof onThemeChange === "function") {
      onThemeChange(theme);
    }
  }, [onThemeChange, theme]);

  const titleText =
    widget?.headline ||
    (latelyStatus === "ready"
      ? `Lately: ${latelyIdentityName}`
      : coreStatus === "ready"
      ? `Core: ${coreIdentityName}`
      : "Assigning your aesthetic");

  const titleIdentityBase =
    latelyStatus === "ready"
      ? latelyIdentityName
      : coreStatus === "ready"
      ? coreIdentityName
      : "";

  const styledTitle = useMemo(() => {
    if (!titleIdentityBase || String(titleIdentityBase).toLowerCase() === "forming") return null;

    const raw = String(titleText || "").trim();
    const needle = String(titleIdentityBase || "").trim();
    const idx = needle ? raw.toLowerCase().indexOf(needle.toLowerCase()) : -1;

    let lead = "";
    let tail = "";
    if (idx >= 0) {
      lead = raw.slice(0, idx).trim();
      tail = raw.slice(idx + needle.length).trim();
    }

    if (!lead) {
      lead = latelyStatus === "ready" ? "You have been into" : "Your core aesthetic is";
    }

    if (!tail && latelyStatus === "ready") {
      tail = "lately";
    }

    const identity = /\baesthetic\b/i.test(needle) ? needle : `${needle} Aesthetic`;

    return { lead, identity, tail };
  }, [titleIdentityBase, titleText, latelyStatus]);

  const titleIdentityTheme = useMemo(
    () => aestheticTitleTheme(titleIdentityBase),
    [titleIdentityBase]
  );

  if (!showWidget) return null;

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

  const trackerDataAvailable = hasTrackerData(summary, snapshot);
  const initialLoading = loading && !trackerDataAvailable;
  const initialError = Boolean(error) && !trackerDataAvailable;
  const empty = hasLoaded && !loading && !error && !trackerDataAvailable;
  const refreshError = Boolean(error) && trackerDataAvailable;
  const refreshing = loading && trackerDataAvailable;
  const retryTracker = () => fetchTracker(true);

  const miniIdentityText =
    latelyStatus === "ready"
      ? /\baesthetic\b/i.test(latelyIdentityName || "")
        ? latelyIdentityName
        : `${latelyIdentityName} Aesthetic`
      : "Forming";

  if (variant === "tabletMini") {
    return (
      <section
        className={`atrk-card atrk-card--v3 variant-${variant} status-${statusForClass} ${className}`.trim()}
        style={{
          "--atrk-bg": theme.bg,
          "--atrk-border": theme.border,
          "--atrk-accent": theme.accent,
        }}
        aria-busy={loading ? "true" : "false"}
      >
        <div className="atrkV3__glow" aria-hidden />

        <div className="atrkMini__top">
          <div className="atrkMini__eyebrow">Lately Pulse</div>
          <div className="atrkMini__status">
            {refreshing ? <div className="atrk-pill is-stale" role="status">Refreshing</div> : null}
            {!refreshing && stale ? <div className="atrk-pill is-stale">Saved signal</div> : null}
            <div className="atrk-pill">{pct(latestPulseTrust)}</div>
          </div>
        </div>

        {initialLoading ? (
          <TrackerCardState kind="loading" busy compact />
        ) : initialError ? (
          <TrackerCardState kind="error" onRetry={retryTracker} compact />
        ) : empty ? (
          <TrackerCardState kind="empty" onRetry={retryTracker} compact />
        ) : trackerDataAvailable ? (
          <>
            {refreshError ? (
              <TrackerRefreshNotice
                message={error}
                busy={loading}
                onRetry={retryTracker}
                compact
              />
            ) : null}
            <div className="atrkMini__hint">
              This tracks your current mood from recent likes, saves, comments, and board activity.
            </div>

            <div className="atrkMini__stats">
              <div className="atrkMini__stat">
                <span className="atrkMini__statLabel">Now</span>
                <strong>{miniIdentityText}</strong>
                <small>Confidence {pct(latestPulseTrust)}</small>
              </div>
              <div className="atrkMini__stat">
                <span className="atrkMini__statLabel">Direction</span>
                <strong>{pulseTrend.label}</strong>
                <small>{pulseTrend.note}</small>
              </div>
            </div>

            <div className="atrkMini__why">
              <span className="atrkMini__whyLabel">Why it matters</span>
              <p>{pulseImpact}</p>
            </div>

            <div className="atrkMini__sparkWrap">
              <div
                className="atrkV3__sparkline atrkMini__sparkline"
                role="img"
                aria-label={`Lately pulse across ${pulseSeries.length} checkpoints: ${pulseTrend.label}, currently ${pct(latestPulseTrust)} trust.`}
              >
                {pulseSeries.map((pt, idx) => {
                  const pointTrust = clamp01(pt?.trust ?? 0);
                  return (
                    <div
                      key={`mini-pulse-${idx}`}
                      className={`atrkV3__sparkBar ${pt?.status === "ready" ? "is-ready" : "is-forming"}`}
                      style={{ "--h": `${Math.max(12, Math.round(pointTrust * 52))}px` }}
                      aria-hidden="true"
                    />
                  );
                })}
              </div>
              <div className="atrkMini__legend">
                <span>Older activity</span>
                <span>Newer activity</span>
              </div>
            </div>
          </>
        ) : null}
      </section>
    );
  }

  return (
    <section
      className={`atrk-card atrk-card--v3 variant-${variant} status-${statusForClass} ${className}`.trim()}
      style={{
        "--atrk-bg": theme.bg,
        "--atrk-border": theme.border,
        "--atrk-accent": theme.accent,
      }}
      aria-busy={loading ? "true" : "false"}
    >
      <div className="atrkV3__glow" aria-hidden />

      <div className="atrk-head atrkV3__head">
        <div>
          <div className="atrk-kicker">Aesthetic Tracker V2</div>
          <div className={`atrk-title ${styledTitle ? "atrkV3__titleStack" : ""}`}>
            {styledTitle ? (
              <>
                <span className="atrkV3__titleLead">{styledTitle.lead}</span>
                <span className="atrkV3__titleIdentity" style={titleIdentityTheme}>{styledTitle.identity}</span>
                {styledTitle.tail ? <span className="atrkV3__titleTail">{styledTitle.tail}</span> : null}
              </>
            ) : (
              titleText
            )}
          </div>
          <div className="atrkV3__eventType">{eventType.replace(/_/g, " ")}</div>
        </div>
        <div className="atrkV3__status">
          {trackerHasChange ? (
            <div className="atrk-pill is-shift" data-role="tracker-change-indicator">
              <span className="atrk-pill__pulse" aria-hidden="true" />
              Shifted
            </div>
          ) : null}
          {refreshing ? <div className="atrk-pill is-stale" role="status">Refreshing</div> : null}
          {!refreshing && stale ? <div className="atrk-pill is-stale">Saved signal</div> : null}
          <div className="atrk-pill">{relationship?.state || quick?.relationshipState || "forming"}</div>
        </div>
      </div>

      {initialLoading ? <TrackerCardState kind="loading" busy /> : null}
      {initialError ? <TrackerCardState kind="error" onRetry={retryTracker} /> : null}
      {empty ? <TrackerCardState kind="empty" onRetry={retryTracker} /> : null}
      {refreshError ? (
        <TrackerRefreshNotice message={error} busy={loading} onRetry={retryTracker} />
      ) : null}

      {trackerDataAvailable ? (
        <>
          <div className="atrk-message atrkV3__message">{subtitleText}</div>

          <div className="atrkV3__identityGrid">
            <div className="atrkV3__identityPanel">
              <div className="atrkV3__identityKicker">Core</div>
              <div className="atrkV3__identityValue">
                {coreStatus === "ready" ? coreIdentityName : "Forming"}
              </div>
              <div className="atrkV3__identityMeta">
                <span><strong>Trust</strong><em>{pct(coreTrust)}</em></span>
                <span><strong>Uniqueness</strong><em>{pct(coreUniqueness)}</em></span>
                <span><strong>Status</strong><em>{statusDisplayLabel(coreStatus)}</em></span>
              </div>
              {coreBlend.length ? (
                <div className="atrkV3__blendList">
                  {coreBlend.map((b, idx) => (
                    <span key={`core-${b.id}`} className="atrkV3__blendChip">
                      {blendChipLabel(b, idx, "core")}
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
                <span><strong>Trust</strong><em>{pct(latelyTrust)}</em></span>
                <span><strong>Pulse</strong><em>{statusDisplayLabel(latelyStatus)}</em></span>
                <span><strong>Core relation</strong><em>{statusDisplayLabel(relationState)}</em></span>
              </div>
              {latelyBlend.length ? (
                <div className="atrkV3__blendList">
                  {latelyBlend.map((b, idx) => (
                    <span key={`lately-${b.id}`} className="atrkV3__blendChip">
                      {blendChipLabel(b, idx, "lately")}
                    </span>
                  ))}
                </div>
              ) : null}
            </div>
          </div>

          {showPulse ? (
          <div className="atrkV3__pulse">
            <div className="atrkV3__pulseTitleRow">
              <div className="atrkV3__pulseTitle">Lately Pulse</div>
              <div className="atrkV3__pulseNow">{pct(latestPulseTrust)}</div>
            </div>
            <div className="atrkV3__pulseHint">
              This tracks your current mood from recent likes, saves, comments, and board activity.
            </div>

            {showExplanations ? (
            <div className="atrkV3__pulseSummary">
              <div className="atrkV3__pulseStat">
                <span className="atrkV3__pulseStatLabel">Now</span>
                <strong>{latelyStatus === "ready" ? latelyIdentityName : "Forming"}</strong>
                <small>Confidence {pct(latestPulseTrust)}</small>
              </div>
              <div className="atrkV3__pulseStat">
                <span className="atrkV3__pulseStatLabel">Direction</span>
                <strong>{pulseTrend.label}</strong>
                <small>{pulseTrend.note}</small>
              </div>
            </div>
            ) : null}

            {showExplanations ? (
            <div className="atrkV3__pulseWhy">
              <strong>Why it matters</strong>
              <span>{pulseImpact}</span>
            </div>
            ) : null}

            <div
              className="atrkV3__sparkline"
              role="img"
              aria-label={`Lately pulse across ${pulseSeries.length} checkpoints: ${pulseTrend.label}, currently ${pct(latestPulseTrust)} trust.`}
            >
              {pulseSeries.map((pt, idx) => {
                const pointTrust = clamp01(pt?.trust ?? 0);
                return (
                  <div
                    key={`pulse-${idx}`}
                    className={`atrkV3__sparkBar ${pt?.status === "ready" ? "is-ready" : "is-forming"}`}
                    style={{ "--h": `${Math.max(12, Math.round(pointTrust * 52))}px` }}
                    aria-hidden="true"
                  />
                );
              })}
            </div>
            <div className="atrkV3__pulseLegend">
              <span>Older activity</span>
              <span>Newer activity</span>
            </div>
          </div>
          ) : null}
        </>
      ) : null}

      {trackerDataAvailable && showBadges && footerBadges.length ? (
        <div className="atrk-badges atrkV3__badges">
          {footerBadges.map((b, idx) => (
            <span key={`badge-${idx}`} className="atrk-badge">{b}</span>
          ))}
        </div>
      ) : null}

      <div className="atrk-actions">
        <button type="button" className="atrk-openBtn" onClick={openTracker}>
          Open Tracker
        </button>
        {shareSubAccId ? (
          <button
            type="button"
            className="atrk-shareBtn"
            onClick={shareTracker}
            aria-label="Share aesthetic tracker"
          >
            <Share2 size={14} className="atrk-shareBtn__icon" aria-hidden />
            <span>Share</span>
          </button>
        ) : null}
        {trackerDataAvailable ? (
          <button
            type="button"
            className="atrk-refreshBtn"
            disabled={loading}
            onClick={retryTracker}
          >
            {loading ? (
              <span className="atrkV3ov__refreshBusy">
                <span className="atrkV3ov__btnSpinner" aria-hidden />
                Refreshing
              </span>
            ) : "Refresh"}
          </button>
        ) : null}
      </div>
    </section>
  );
}

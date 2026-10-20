import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { projectTrackerSnapshot } from "../../../verses/trackerStore.js";
import { Send as Share2 } from "lucide-react";
import axios from "../../../axios.jsx";
import { useVerse } from "../../../verseContext.js";
import { LeftI, RightI, XI } from "../../../assets/svg.jsx";
import { pickBanner, pickPfp, safeUrl } from "../grunge/aestheticProfileSharedView.jsx";
import "../../../verse.css";

const API_BASE = import.meta.env.VITE_API_BASE_URL || "http://localhost:5000";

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

function compactCount(v) {
  const n = Number(v || 0);
  if (!Number.isFinite(n) || n <= 0) return "0";
  if (n >= 1000000) return `${(n / 1000000).toFixed(1).replace(/\.0$/, "")}m`;
  if (n >= 1000) return `${(n / 1000).toFixed(1).replace(/\.0$/, "")}k`;
  return String(Math.round(n));
}

function statusDisplayLabel(status) {
  const raw = String(status || "forming").trim().toLowerCase();
  if (!raw) return "forming";
  if (raw === "ready") return "formed";
  return raw;
}

function replaceReadyWord(text) {
  return String(text || "").replace(/\bready\b/gi, "formed");
}

function getLocalTimeZone() {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  } catch {
    return "UTC";
  }
}

const MIN_LATE_POSTS = 3;
const MAX_LATE_POSTS = 4;
const MAX_REP_IMAGES = 3;
const TRACKER_HEADING_ID = "aesthetic-tracker-heading";
const EMPTY_TRACKER_AVAILABILITY = Object.freeze({});
const TRACKER_TABS = [
  { id: "aesthetic", label: "Your Aesthetic", availKey: "yourAesthetic" },
  { id: "timeline", label: "Evolution / Timeline", availKey: "evolution" },
  { id: "people", label: "Meet Like-Minded People", availKey: "people" },
  { id: "recs", label: "Stuff You Might Be Into", availKey: "recommendations" },
];

function readCachedTracker(userSubAccount) {
  const settings = userSubAccount?.acc_settings || {};
  return settings.aesthetic_tracker || settings.aestheticTracker || null;
}

function hasTrackerData(tracker) {
  if (!tracker || typeof tracker !== "object") return false;
  const snapshot = tracker.snapshot;
  const details = tracker.details;
  return Boolean(
    (snapshot && typeof snapshot === "object" && Object.keys(snapshot).length) ||
    (details && typeof details === "object" && Object.keys(details).length)
  );
}

function usePrefersReducedMotion() {
  const [reducedMotion, setReducedMotion] = useState(() => (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  ));

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
      return undefined;
    }
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const onChange = (event) => setReducedMotion(event.matches);
    setReducedMotion(media.matches);
    media.addEventListener?.("change", onChange);
    return () => media.removeEventListener?.("change", onChange);
  }, []);

  return reducedMotion;
}

function normalizeAestheticKey(value) {
  return String(value || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function uniquenessCopy(score) {
  const value = clamp01(score);
  if (value >= 0.82) return "Rare signature compared with the broader verse.";
  if (value >= 0.62) return "Distinct profile versus most users in your verse.";
  if (value >= 0.42) return "Balanced uniqueness with recognizable personal flavor.";
  if (value >= 0.24) return "Familiar style shared by many people in your verse.";
  return "Highly mainstream pattern relative to the overall verse.";
}

function aestheticDisplayTheme(identity = null, lane = "core") {
  const label = identityLabel(identity);
  const key = normalizeAestheticKey(identity?.primaryAestheticId || label);

  if (/soft|coquette|cute|fairy|pastel|kawaii/.test(key)) {
    return {
      emoji: "🎀✨",
      fontFamily: "\"Segoe Script\", \"Brush Script MT\", cursive",
      color: "color-mix(in oklab, var(--atrk-accent, #9cb5d8) 52%, #ffd9e9 48%)",
      glow: "0 0 22px rgba(255, 194, 218, 0.24)",
    };
  }

  if (/goth|dark|alt|noir/.test(key)) {
    return {
      emoji: "🕯️🖤",
      fontFamily: "\"Cinzel Decorative\", \"Georgia\", serif",
      color: "color-mix(in oklab, var(--atrk-accent, #9cb5d8) 45%, #ddd7eb 55%)",
      glow: "0 0 22px rgba(216, 210, 233, 0.22)",
    };
  }

  if (/grunge|street|punk/.test(key)) {
    return {
      emoji: "🧷⚡",
      fontFamily: "\"Trebuchet MS\", \"Franklin Gothic Medium\", sans-serif",
      color: "color-mix(in oklab, var(--atrk-accent, #9cb5d8) 62%, #ffd6b5 38%)",
      glow: "0 0 20px rgba(255, 204, 160, 0.2)",
    };
  }

  if (/dream|ethereal|angel|cloud/.test(key)) {
    return {
      emoji: "☁️🫧",
      fontFamily: "\"Palatino Linotype\", \"Book Antiqua\", serif",
      color: "color-mix(in oklab, var(--atrk-accent, #9cb5d8) 62%, #e6f2ff 38%)",
      glow: "0 0 20px rgba(198, 222, 255, 0.25)",
    };
  }

  if (/cottage|nature|forest|vintage|retro/.test(key)) {
    return {
      emoji: "🌿📷",
      fontFamily: "\"Cambria\", \"Times New Roman\", serif",
      color: "color-mix(in oklab, var(--atrk-accent, #9cb5d8) 58%, #ebddb8 42%)",
      glow: "0 0 18px rgba(232, 217, 177, 0.22)",
    };
  }

  if (/cyber|tech|future|synth|y2k/.test(key)) {
    return {
      emoji: "⚡💿",
      fontFamily: "\"Consolas\", \"Lucida Console\", monospace",
      color: "color-mix(in oklab, var(--atrk-accent, #9cb5d8) 74%, #dff4ff 26%)",
      glow: "0 0 20px rgba(189, 233, 255, 0.24)",
    };
  }

  return {
    emoji: lane === "core" ? "🪞✨" : "🌙✨",
    fontFamily: "\"Trebuchet MS\", \"Segoe UI\", sans-serif",
    color: "color-mix(in oklab, var(--atrk-accent, #9cb5d8) 76%, #ffffff 24%)",
    glow: "0 0 18px rgba(197, 208, 238, 0.2)",
  };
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

function timelineTrustForPoint(point, lane = "core") {
  const status = String(point?.status || "forming").toLowerCase();
  const raw = clamp01(point?.confidence || 0);
  const readyLike = status === "ready" || status === "formed" || status === "stable";
  const evolvingLike = status === "evolving" || status === "changing" || status === "changed" || status === "drifting";
  const floor = readyLike
    ? (lane === "core" ? 0.82 : 0.62)
    : evolvingLike
    ? (lane === "core" ? 0.68 : 0.54)
    : (lane === "core" ? 0.44 : 0.38);
  const weighted = clamp01((raw * 0.7) + (floor * 0.3));
  return clamp01(Math.max(raw, floor, weighted));
}

function pointTimeMs(point) {
  if (point?.at) {
    const atMs = new Date(point.at).getTime();
    if (Number.isFinite(atMs)) return atMs;
  }
  if (point?.dayKey) {
    const dayMs = new Date(`${point.dayKey}T00:00:00.000Z`).getTime();
    if (Number.isFinite(dayMs)) return dayMs;
  }
  return NaN;
}

function filterTimelineByCadence(points = [], cadenceHours = 24) {
  const safe = (Array.isArray(points) ? points : []).slice();
  if (safe.length <= 2) return safe;

  const sorted = safe.sort((a, b) => pointTimeMs(a) - pointTimeMs(b));
  const cadenceMs = Math.max(1, Number(cadenceHours) || 24) * 60 * 60 * 1000;
  const out = [];
  let lastKept = null;

  for (let i = 0; i < sorted.length; i += 1) {
    const row = sorted[i];
    if (!lastKept) {
      out.push(row);
      lastKept = row;
      continue;
    }

    const rowMs = pointTimeMs(row);
    const lastMs = pointTimeMs(lastKept);
    const gapOk = Number.isFinite(rowMs) && Number.isFinite(lastMs) && (rowMs - lastMs >= cadenceMs);
    const primaryChanged = (row?.primaryAestheticId || null) !== (lastKept?.primaryAestheticId || null);
    const statusChanged = statusDisplayLabel(row?.status || "forming") !== statusDisplayLabel(lastKept?.status || "forming");

    if (gapOk || primaryChanged || statusChanged) {
      out.push(row);
      lastKept = row;
    }
  }

  const latest = sorted[sorted.length - 1] || null;
  if (latest && out[out.length - 1] !== latest) out.push(latest);
  return out;
}

function enforceCoreTimelineRelativeDensity(corePoints = [], latelyPoints = []) {
  const core = Array.isArray(corePoints) ? corePoints : [];
  const lately = Array.isArray(latelyPoints) ? latelyPoints : [];
  if (!lately.length) return core;
  const targetMax = Math.max(1, lately.length - 1);
  if (core.length <= targetMax) return core;
  return core.slice(-targetMax);
}

function postIdentityKey(post, idx) {
  if (post?.id != null) return `id:${post.id}`;
  if (post?.image) return `img:${post.image}`;
  return `idx:${idx}`;
}

function buildLatelyPostStrip({
  latelyRecentPosts = [],
  latelyRecommendations = [],
  coreRecommendations = [],
  minCount = MIN_LATE_POSTS,
  maxCount = MAX_LATE_POSTS,
  targetKeys = [],
}) {
  const seen = new Set();
  const out = [];
  const keys = targetKeys.filter(Boolean);

  const score = (post) => {
    const topAesthetic = `${normalizeAestheticKey(post?.topAestheticId)} ${normalizeAestheticKey(post?.topAestheticLabel)}`.trim();
    const caption = normalizeAestheticKey(post?.caption || "");
    let affinity = clamp01(post?.score || 0);
    for (const key of keys) {
      if (!key) continue;
      if (topAesthetic.includes(key)) affinity += 0.35;
      else if (caption.includes(key)) affinity += 0.14;
    }
    return affinity;
  };

  const pushList = (rows = [], ranked = false) => {
    const feed = ranked
      ? rows.slice().sort((a, b) => score(b) - score(a))
      : rows;
    for (const post of feed) {
      if (!post) continue;
      const k = postIdentityKey(post, out.length);
      if (seen.has(k)) continue;
      seen.add(k);
      out.push(post);
      if (out.length >= maxCount) return;
    }
  };

  pushList(Array.isArray(latelyRecentPosts) ? latelyRecentPosts : [], false);
  if (out.length < minCount) pushList(Array.isArray(latelyRecommendations) ? latelyRecommendations : [], true);
  if (out.length < minCount) pushList(Array.isArray(coreRecommendations) ? coreRecommendations : [], true);

  return out.slice(0, maxCount);
}

function buildRepresentativeImages({
  base = [],
  corePosts = [],
  latelyPosts = [],
  targetKeys = [],
  limit = MAX_REP_IMAGES,
}) {
  const seen = new Set();
  const out = [];
  const keys = targetKeys.filter(Boolean);

  const pushImage = (url) => {
    const src = String(url || "").trim();
    if (!src || seen.has(src)) return;
    seen.add(src);
    out.push(src);
  };

  const postMatchesTarget = (post) => {
    const top = `${normalizeAestheticKey(post?.topAestheticId)} ${normalizeAestheticKey(post?.topAestheticLabel)}`.trim();
    const caption = normalizeAestheticKey(post?.caption || "");
    return keys.some((key) => top.includes(key) || caption.includes(key));
  };

  (Array.isArray(base) ? base : []).forEach(pushImage);
  const pool = [
    ...(Array.isArray(corePosts) ? corePosts : []),
    ...(Array.isArray(latelyPosts) ? latelyPosts : []),
  ];
  pool.filter((post) => postMatchesTarget(post)).forEach((post) => pushImage(post?.image));
  pool.forEach((post) => pushImage(post?.image));

  return out.slice(0, limit);
}

function buildCorePrediction({ selectedPoint = null, coreIdentity = null, latelyIdentity = null, relationship = null }) {
  const drift = selectedPoint?.driftTargetLabel || relationship?.driftTargetLabel;
  const coreLabel = identityLabel(coreIdentity);
  const latelyLabel = identityLabel(latelyIdentity);

  if (drift) return `Next checkpoint may tilt toward ${drift} if recent behavior persists.`;
  if (relationship?.state === "aligned") return `Next checkpoint is likely to hold ${coreLabel} with minor blend shifts.`;
  if (latelyIdentity?.primaryAestheticId && latelyLabel !== coreLabel) {
    return `Next checkpoint may absorb ${latelyLabel} influence while keeping ${coreLabel} as anchor.`;
  }
  return "Next checkpoint should remain steady unless your daily pulse shifts sharply.";
}

function buildLatelyPrediction({ selectedPoint = null, relationship = null, coreIdentity = null }) {
  const coreLabel = identityLabel(coreIdentity);
  const selectedLabel = selectedPoint?.label || "this vibe";
  if (relationship?.state === "aligned") return `Next pulse likely stays near ${coreLabel}.`;
  if (relationship?.driftTargetLabel) return `Next pulse can lean further toward ${relationship.driftTargetLabel}.`;
  return `Next pulse may refine around ${selectedLabel}.`;
}

function coreConfidenceForDisplay({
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

function relationshipSummaryText(relationship, evolution) {
  if (relationship?.driftTargetLabel) {
    return `Recent behavior is leaning toward ${relationship.driftTargetLabel}.`;
  }
  return evolution?.coreDriftNote || "Core and lately are moving together right now.";
}

function LockMiniIcon({ className = "" }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      width="16"
      height="16"
      fill="none"
      aria-hidden
    >
      <path
        d="M8 10V7a4 4 0 1 1 8 0v3M7 10h10a1 1 0 0 1 1 1v8a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1v-8a1 1 0 0 1 1-1z"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function identityLabel(identity) {
  if (!identity) return "Forming";
  if (Array.isArray(identity.blend) && identity.blend.length > 1) {
    return identity.blend.slice(0, 2).map((x) => x.label || x.id).join(" + ");
  }
  return identity.label || identity.primaryAestheticId || "Forming";
}

function timelinePointKey(point, idx) {
  return `${point?.dayKey || "day"}:${point?.primaryAestheticId || "forming"}:${idx}`;
}

function formatDay(value) {
  if (!value) return "Recent";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "Recent";
  return d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

function describeUserReason(user, lane = "core") {
  if (user?.bucket === "core_match") return "Same core identity";
  if (user?.bucket === "lately_match") return "Same lately pulse";
  if (user?.bucket === "nearby") return "Near your taste edge";
  if (user?.bucket === "contrast") return "Useful contrast";
  if (lane === "lately") return "Close to your current vibe";
  return "Close to your long-term taste";
}

function BlendBar({ blend = [], primaryLabel = null, primaryShare = null }) {
  if (Number.isFinite(Number(primaryShare))) {
    const share = clamp01(primaryShare);
    return (
      <div className="atrkV3ov__blendBar">
        <div className="atrkV3ov__blendRow">
          <div className="atrkV3ov__blendMeta">
            <span>{primaryLabel || "Core trust"}</span>
            <span>{pct(share)}</span>
          </div>
          <div
            className="atrkV3ov__blendTrack"
            role="meter"
            aria-label={primaryLabel || "Core trust"}
            aria-valuemin="0"
            aria-valuemax="100"
            aria-valuenow={Math.round(share * 100)}
            aria-valuetext={pct(share)}
          >
            <div className="atrkV3ov__blendFill" style={{ width: pct(share) }} aria-hidden="true" />
          </div>
        </div>
      </div>
    );
  }

  const safe = (Array.isArray(blend) ? blend : []).slice(0, 3);
  if (!safe.length) return <div className="atrkV3ov__muted">Blend emerges as interactions grow.</div>;

  return (
    <div className="atrkV3ov__blendBar">
      {safe.map((b) => (
        <div key={`blend-${b.id || b.label}`} className="atrkV3ov__blendRow">
          <div className="atrkV3ov__blendMeta">
            <span>{b.label || b.id || "Blend"}</span>
            <span>{pct(b.share)}</span>
          </div>
          <div
            className="atrkV3ov__blendTrack"
            role="meter"
            aria-label={`${b.label || b.id || "Blend"} share`}
            aria-valuemin="0"
            aria-valuemax="100"
            aria-valuenow={Math.round(clamp01(b.share) * 100)}
            aria-valuetext={pct(b.share)}
          >
            <div className="atrkV3ov__blendFill" style={{ width: pct(b.share) }} aria-hidden="true" />
          </div>
        </div>
      ))}
    </div>
  );
}

function TimelineLane({
  title,
  points = [],
  selectedKey,
  onSelect,
  emptyHint,
  lane = "core",
  cadenceHours = null,
  predictionText = "",
}) {
  const safe = Array.isArray(points) ? points : [];
  const selected =
    safe.find((pt, idx) => timelinePointKey(pt, idx) === selectedKey) ||
    safe[safe.length - 1] ||
    null;
  const selectedTrust = timelineTrustForPoint(selected, lane);
  const selectedStatus = statusDisplayLabel(selected?.status || "forming");
  const lanePrediction = replaceReadyWord(
    predictionText ||
      selected?.note ||
      (lane === "core"
        ? "Next checkpoint is still calibrating."
        : "Next pulse updates as your recent behavior changes.")
  );

  return (
    <div className="atrkV3ov__laneCard">
      <div className="atrkV3ov__laneHead">
        <div className="atrkV3ov__sectionTitle">{title}</div>
        <div className="atrkV3ov__tiny">
          {safe.length
            ? `${safe.length} checkpoints${cadenceHours ? ` · ${cadenceHours}h cadence` : ""}`
            : "No checkpoints yet"}
        </div>
      </div>

      {safe.length ? (
        <div className="atrkV3ov__laneWrap">
          <div className="atrkV3ov__laneLine" aria-hidden />
          <div className="atrkV3ov__laneScroller">
            {safe.map((pt, idx) => {
              const key = timelinePointKey(pt, idx);
              const isActive = key === selectedKey;
              const ready = String(pt?.status || "forming") === "ready" || String(pt?.status || "forming") === "formed";
              const nodeStatus = statusDisplayLabel(pt?.status || "forming");
              const nodeTrust = timelineTrustForPoint(pt, lane);
              return (
                <button
                  type="button"
                  key={key}
                  className={`atrkV3ov__node ${isActive ? "is-active" : ""} ${ready ? "is-ready" : "is-forming"} ${lane === "lately" ? "is-lately" : ""}`}
                  onClick={() => onSelect?.(key)}
                  aria-pressed={isActive}
                  aria-label={`${formatDay(pt?.at || pt?.dayKey)}: ${pt?.label || "Forming"}, ${nodeStatus}, ${pct(nodeTrust)} trust`}
                >
                  <span className="atrkV3ov__nodeDot" aria-hidden="true" />
                  <span className="atrkV3ov__nodeDay">{formatDay(pt?.at || pt?.dayKey)}</span>
                  <span className="atrkV3ov__nodeLabel">{pt?.label || "Forming"}</span>
                  <span className="atrkV3ov__nodeSub">
                    {lane === "core" ? `${nodeStatus} · ${pct(nodeTrust)}` : `${pct(nodeTrust)} trust`}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="atrkV3ov__emptyInline">{emptyHint || "Timeline starts once signal becomes available."}</div>
      )}

      {selected ? (
        <div className="atrkV3ov__laneDetail">
          <div className="atrkV3ov__laneDetailTop">
            <strong>{selected?.label || "Forming checkpoint"}</strong>
            <span>{formatDay(selected?.at || selected?.dayKey)}</span>
          </div>
          <div className="atrkV3ov__laneDetailBody atrkV3ov__laneDetailBody--tiles">
            <div className="atrkV3ov__laneMetric">
              <span>Status</span>
              <strong>{selectedStatus}</strong>
            </div>
            <div className="atrkV3ov__laneMetric">
              <span>Trust</span>
              <strong>{pct(selectedTrust)}</strong>
            </div>
            <div className="atrkV3ov__laneMetric atrkV3ov__laneMetric--wide">
              <span>Prediction</span>
              <strong>{lanePrediction}</strong>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function UserCard({ user, lane, onOpen }) {
  if (!user) return null;
  return (
    <button type="button" className="atrkV3ov__userCard" onClick={() => onOpen?.(user)}>
      <div className="atrkV3ov__userAvatar">
        {user?.pfp ? <img src={user.pfp} alt="" /> : <span>{(user.displayName || "U").slice(0, 1)}</span>}
      </div>
      <div className="atrkV3ov__userInfo">
        <div className="atrkV3ov__userTop">
          <strong>{user.displayName || "User"}</strong>
          <span>{pct(user.similarity)}</span>
        </div>
        <div className="atrkV3ov__userHandle">@{user.username || "user"}</div>
        <div className="atrkV3ov__userReason">{describeUserReason(user, lane)}</div>
      </div>
    </button>
  );
}

function PeopleProfileWidget({ user, lane = "core", onOpen }) {
  if (!user) return null;
  const profileData = user?.profiledata || user?.profileData || user?.profile || {};
  const banner = safeUrl(API_BASE, pickBanner(profileData, user));
  const pfp = safeUrl(API_BASE, pickPfp(profileData, user));
  const primary =
    lane === "core"
      ? (user?.primaryAestheticLabel || "Core match")
      : (user?.latelyAestheticLabel || user?.primaryAestheticLabel || "Lately match");
  const secondary =
    lane === "core"
      ? (user?.latelyAestheticLabel || "Current pulse pending")
      : (user?.primaryAestheticLabel || "Core profile pending");

  return (
    <button type="button" className="atrkV3ov__matchWidget" onClick={() => onOpen?.(user)}>
      <div className="atrkV3ov__matchBanner">
        {banner ? <img src={banner} alt="" loading="lazy" /> : <span className="atrkV3ov__matchBannerFallback" aria-hidden />}
      </div>
      <div className="atrkV3ov__matchBody">
        <div className="atrkV3ov__matchAvatar">
          {pfp ? <img src={pfp} alt="" loading="lazy" /> : <span>{(user.displayName || "U").slice(0, 1)}</span>}
        </div>
        <div className="atrkV3ov__matchMain">
          <div className="atrkV3ov__matchTop">
            <strong className="atrkV3ov__matchDisplayName">{user.displayName || "User"}</strong>
            <span>{pct(user.similarity)}</span>
          </div>
          <div className="atrkV3ov__matchHandle">@{user.username || "user"}</div>
          <div className="atrkV3ov__matchMeta">
            <span>{primary}</span>
            <span>{secondary}</span>
          </div>
          <div className="atrkV3ov__matchReason">{describeUserReason(user, lane)}</div>
          {user?.bio ? <div className="atrkV3ov__matchBio">{user.bio}</div> : null}
        </div>
      </div>
    </button>
  );
}

function BoardCard({ board, lane, onOpenOwner }) {
  if (!board) return null;
  const reason =
    board?.reason ||
    (lane === "lately"
      ? "Aligned with your current pulse."
      : "Aligned with your core taste.");
  return (
    <button
      type="button"
      className="atrkV3ov__boardCard"
      onClick={() => onOpenOwner?.(board)}
      disabled={!board?.subAccId}
      title={board?.subAccId ? "Open creator profile" : "Board"}
    >
      <div className="atrkV3ov__boardThumb">
        {board?.displayImageUrl ? (
          <img src={board.displayImageUrl} alt="" />
        ) : (
          <span>{(board?.name || "Board").slice(0, 1)}</span>
        )}
      </div>
      <div className="atrkV3ov__boardInfo">
        <div className="atrkV3ov__boardTop">
          <strong>{board?.name || "Board"}</strong>
          {board?.score != null ? <span>{pct(board.score)}</span> : null}
        </div>
        <div className="atrkV3ov__boardMeta">
          {board?.ownerUsername ? `@${board.ownerUsername}` : "Community board"}
        </div>
        <div className="atrkV3ov__boardReason">{reason}</div>
      </div>
    </button>
  );
}

function PostCard({ post, lane, onOpenPost }) {
  if (!post) return null;
  const reason =
    post?.reason ||
    (lane === "lately"
      ? "Matches your lately signal."
      : "Matches your core identity.");
  return (
    <button type="button" className="atrkV3ov__postCard" onClick={() => onOpenPost?.(post)}>
      <div className="atrkV3ov__postThumb">
        {post?.image ? <img src={post.image} alt="" /> : <span>Post</span>}
      </div>
      <div className="atrkV3ov__postInfo">
        <div className="atrkV3ov__postTop">
          <strong>{post?.topAestheticLabel || post?.topAestheticId || "Recommended"}</strong>
          {post?.score != null ? <span>{pct(post.score)}</span> : null}
        </div>
        <div className="atrkV3ov__postCaption">{post?.caption || "Untitled post"}</div>
        <div className="atrkV3ov__postReason">{reason}</div>
        <div className="atrkV3ov__postMeta">
          <span>{post?.userHandle ? `@${post.userHandle}` : "creator"}</span>
          <span>
            {post?.source === "fallback_self_pool"
              ? "fallback pool"
              : post?.source === "community_plus_self_pool"
              ? "mixed pool"
              : "community pool"}
          </span>
        </div>
      </div>
    </button>
  );
}

function RecommendationMediaRail({
  items = [],
  groups = [],
  kind = "post",
  lane = "core",
  onOpenPost,
  onOpenOwner,
  emptyTitle = "Nothing here yet",
  emptyText = "This rail fills as the recommendation pool updates.",
}) {
  const safe = Array.isArray(items) ? items : [];
  const grouped = kind === "board" && Array.isArray(groups)
    ? groups.filter((g) => Array.isArray(g?.boards) && g.boards.length)
    : [];

  const renderItem = (item, idx, groupKey = "") => {
    const key = `${groupKey}${kind}:${item?.id || item?.subAccId || idx}`;
    const image = item?.displayImageUrl || item?.image || null;
    const scoreText = item?.score != null ? pct(item.score) : null;
    const title =
      kind === "board"
        ? item?.name || "Board"
        : item?.topAestheticLabel || item?.topAestheticId || "Recommended";
    const reason =
      item?.reason ||
      (kind === "board"
        ? lane === "lately"
          ? "Fresh board activity near your current pulse."
          : "Strong long-term fit from nearby creators."
        : lane === "lately"
        ? "Aligned with your current pulse."
        : "Aligned with your core mix.");
    const metaLeft =
      kind === "board"
        ? (item?.ownerUsername ? `@${item.ownerUsername}` : "Community board")
        : (item?.userHandle ? `@${item.userHandle}` : "creator");
    const metaRight =
      kind === "board"
        ? (item?.updatedAt ? formatDay(item.updatedAt) : "public")
        : `❤ ${compactCount(item?.likeCount || 0)} · 💬 ${compactCount(item?.commentCount || 0)}`;

    const handleClick = () => {
      if (kind === "board") {
        if (item?.subAccId) onOpenOwner?.(item);
        return;
      }
      onOpenPost?.(item);
    };

    return (
      <button
        key={key}
        type="button"
        className={`atrkV3ov__mediaCard atrkV3ov__mediaCard--${kind}`}
        onClick={handleClick}
        disabled={kind === "board" && !item?.subAccId}
        title={kind === "board" ? "Open board creator profile" : "Open post"}
      >
        {image ? <img src={image} alt="" loading="lazy" /> : <div className="atrkV3ov__mediaFallback">{title.slice(0, 1)}</div>}
        <div className="atrkV3ov__mediaOverlay">
          <div className="atrkV3ov__mediaTop">
            <strong>{title}</strong>
            {scoreText ? <span>{scoreText}</span> : null}
          </div>
          <div className="atrkV3ov__mediaReason">{reason}</div>
          <div className="atrkV3ov__mediaMeta">
            <span>{metaLeft}</span>
            <span>{metaRight}</span>
          </div>
        </div>
      </button>
    );
  };

  if (!safe.length) {
    return <EmptySurface title={emptyTitle} text={emptyText} />;
  }

  if (grouped.length) {
    return (
      <div className="atrkV3ov__mediaRail atrkV3ov__mediaRail--grouped">
        {grouped.map((group, groupIdx) => (
          <div key={`group-${group?.id || groupIdx}`} className="atrkV3ov__mediaGroup">
            <div className="atrkV3ov__mediaGroupTitle">{group?.label || "Mixed"}</div>
            <div className="atrkV3ov__mediaTrack">
              {group.boards.map((item, idx) => renderItem(item, idx, `${group?.id || groupIdx}:`))}
            </div>
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className="atrkV3ov__mediaRail">
      <div className="atrkV3ov__mediaTrack">
        {safe.map((item, idx) => renderItem(item, idx))}
      </div>
    </div>
  );
}

function EmptySurface({ title, text }) {
  return (
    <div className="atrkV3ov__emptySurface">
      <div className="atrkV3ov__emptyArt" aria-hidden>
        <span className="atrkV3ov__emptyOrb" />
        <span className="atrkV3ov__emptyOrb is-two" />
        <span className="atrkV3ov__emptyOrb is-three" />
      </div>
      <strong>{title}</strong>
      <span>{text}</span>
    </div>
  );
}

function TrackerOverlaySkeleton() {
  return (
    <div className="atrkOverlay__body atrkV3ov__body">
      <span className="atrk-srOnly" role="status" aria-live="polite">
        Loading your aesthetic tracker.
      </span>
      <div className="atrkV3ov__panelStage">
        <section className="atrkV3ov__sectionGrid atrkV3ov__sectionGrid--skeleton" aria-hidden>
          <div className="atrkV3ov__skCard is-hero">
            <span className="atrkV3ov__skLine w28" />
            <span className="atrkV3ov__skLine w62" />
            <span className="atrkV3ov__skLine w44" />
            <div className="atrkV3ov__skChipRow">
              <span className="atrkV3ov__skChip" />
              <span className="atrkV3ov__skChip" />
              <span className="atrkV3ov__skChip" />
            </div>
            <div className="atrkV3ov__skMediaRow">
              <span className="atrkV3ov__skMedia" />
              <span className="atrkV3ov__skMedia" />
              <span className="atrkV3ov__skMedia" />
            </div>
          </div>
          <div className="atrkV3ov__skCard">
            <span className="atrkV3ov__skLine w32" />
            <span className="atrkV3ov__skLine w74" />
            <span className="atrkV3ov__skLine w58" />
            <span className="atrkV3ov__skLine w66" />
          </div>
          <div className="atrkV3ov__skCard">
            <span className="atrkV3ov__skLine w36" />
            <span className="atrkV3ov__skLine w78" />
            <span className="atrkV3ov__skLine w54" />
            <span className="atrkV3ov__skLine w70" />
          </div>
        </section>
      </div>
    </div>
  );
}

function TrackerOverlayState({ kind, busy = false, onRetry }) {
  const copy = {
    error: {
      title: "Your tracker could not load",
      detail: "Your saved taste history has not been changed. Try loading it again.",
    },
    empty: {
      title: "Your tracker is ready to learn",
      detail: "Interact with posts and boards, then check again to start seeing your aesthetic signal.",
    },
  }[kind];

  if (!copy) return null;

  return (
    <div
      className={`atrkOverlay__requestState is-${kind}`}
      role={kind === "error" ? "alert" : "status"}
      aria-live={kind === "error" ? "assertive" : "polite"}
      aria-busy={busy ? "true" : undefined}
    >
      <div className="atrkV3ov__emptyArt" aria-hidden="true">
        <span className="atrkV3ov__emptyOrb" />
        <span className="atrkV3ov__emptyOrb is-two" />
        <span className="atrkV3ov__emptyOrb is-three" />
      </div>
      <strong>{copy.title}</strong>
      <span>{copy.detail}</span>
      <button type="button" onClick={onRetry} disabled={busy}>
        {busy ? "Retrying…" : "Retry"}
      </button>
    </div>
  );
}

export default function AestheticTrackerOverlay({ verseType = "aesthetics" }) {
  const { emitIntent, userSubAccount, isAestheticTablet, verseId } = useVerse();
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [tracker, setTracker] = useState(() => {
    const cachedSnapshot = readCachedTracker(userSubAccount);
    return cachedSnapshot ? { snapshot: cachedSnapshot, details: null } : null;
  });
  const [stale, setStale] = useState(false);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [overlaySwitching, setOverlaySwitching] = useState(false);
  const [activeSection, setActiveSection] = useState("aesthetic");
  const [coreExpanded, setCoreExpanded] = useState(false);
  const [selectedCorePoint, setSelectedCorePoint] = useState(null);
  const [selectedLatelyPoint, setSelectedLatelyPoint] = useState(null);
  const [coreInsightIndex, setCoreInsightIndex] = useState(0);
  const [repLoaded, setRepLoaded] = useState({});
  const [repRevealCount, setRepRevealCount] = useState(0);
  const switchTimersRef = useRef([]);
  const requestSequenceRef = useRef(0);
  const overlayRootRef = useRef(null);
  const tabRefs = useRef(new Map());
  const reducedMotion = usePrefersReducedMotion();

  const fetchTracker = useCallback(async ({ force = false } = {}) => {
    const requestSequence = requestSequenceRef.current + 1;
    requestSequenceRef.current = requestSequence;
    setError("");
    if (force) setRefreshing(true);
    else setLoading(true);

    try {
      const res = await axios.get("/verses/aesthetic/tracker", {
        params: {
          verseType,
          verseId,
          detail: 1,
          forceRefresh: force ? 1 : 0,
          timezone: getLocalTimeZone(),
        },
      });
      if (requestSequence !== requestSequenceRef.current) return;
      setTracker(res.data?.tracker || null);
      setStale(Boolean(res.data?.stale));
    } catch {
      if (requestSequence !== requestSequenceRef.current) return;
      setError(force
        ? "The latest tracker signals could not be refreshed."
        : "Could not load tracker details right now.");
    } finally {
      if (requestSequence === requestSequenceRef.current) {
        setLoading(false);
        setRefreshing(false);
        setHasLoaded(true);
      }
    }
  }, [verseType, verseId]);

  useEffect(() => {
    fetchTracker({ force: false });
    return () => {
      requestSequenceRef.current += 1;
    };
  }, [fetchTracker]);

  useEffect(
    () => () => {
      switchTimersRef.current.forEach((id) => clearTimeout(id));
      switchTimersRef.current = [];
    },
    []
  );

  useEffect(() => {
    const dialog = overlayRootRef.current?.closest?.('[role="dialog"]');
    if (!dialog || dialog.hasAttribute("aria-label") || dialog.hasAttribute("aria-labelledby")) {
      return undefined;
    }
    dialog.setAttribute("aria-labelledby", TRACKER_HEADING_ID);
    return () => {
      if (dialog.getAttribute("aria-labelledby") === TRACKER_HEADING_ID) {
        dialog.removeAttribute("aria-labelledby");
      }
    };
  }, []);

  const snapshot = tracker?.snapshot || null;
  const details = tracker?.details || null;
  const sections = details?.sections || {};
  const coreLayer = snapshot?.layers?.core || null;
  const latelyLayer = snapshot?.layers?.lately || null;
  const relationship = snapshot?.layers?.relationship || null;

  const avail = details?.sectionAvailability || EMPTY_TRACKER_AVAILABILITY;

  const coreBlock = sections?.yourAesthetic?.core || null;
  const latelyBlock = sections?.yourAesthetic?.lately || null;
  const evolution = sections?.evolution || null;
  const people = sections?.people || null;
  const recs = sections?.recommendations || null;

  const latelyTimeline = useMemo(() => {
    const raw = evolution?.latelyTimeline || snapshot?.timelines?.lately || [];
    return filterTimelineByCadence(raw, 24);
  }, [evolution, snapshot]);
  const coreTimeline = useMemo(
    () => {
      const raw = evolution?.coreTimeline || snapshot?.timelines?.core || [];
      return enforceCoreTimelineRelativeDensity(
        filterTimelineByCadence(raw, 48),
        latelyTimeline
      );
    },
    [evolution, snapshot, latelyTimeline]
  );
  const coreInsights = (coreBlock?.insightCards || []).slice(0, 6);
  const coreInsightToken = coreInsights.join("|");
  const coreStatus = coreLayer?.status || snapshot?.status || "forming";
  const coreStabilityStatus = coreBlock?.stabilityStatus || coreLayer?.signals?.evolutionStatus || "forming";
  const coreInteractionCount = Number(
    snapshot?.layers?.core?.stats?.interactionCount ??
      snapshot?.stats?.interactionCount ??
      0
  );
  const coreRawConfidence = clamp01(coreBlock?.confidence || coreLayer?.identity?.confidence || 0);
  const coreDisplayConfidence = coreConfidenceForDisplay({
    status: coreStatus,
    rawConfidence: coreRawConfidence,
    interactionCount: coreInteractionCount,
    stabilityStatus: coreStabilityStatus,
  });
  const coreUniqueness = clamp01(coreBlock?.distinctiveness);
  const coreStabilityLabel = statusDisplayLabel(coreStabilityStatus || "forming");
  const corePrimaryLabel = "Core trust";
  const coreIdentity = coreLayer?.identity || snapshot?.identity || null;
  const latelyIdentity = latelyLayer?.identity || null;
  const coreDisplayTheme = aestheticDisplayTheme(coreIdentity, "core");
  const latelyDisplayTheme = aestheticDisplayTheme(latelyIdentity, "lately");
  const latelyIdentityDisplayLabel = useMemo(() => {
    const base = identityLabel(latelyIdentity);
    if (!base || /^forming$/i.test(String(base).trim())) return base;
    return /\baesthetic\b/i.test(String(base)) ? base : `${base} Aesthetic`;
  }, [latelyIdentity]);

  const latelyStatus = latelyLayer?.status || "forming";
  const latelyRawConfidence = clamp01(latelyBlock?.confidence || latelyLayer?.identity?.confidence || 0);
  const latelyInteractionCount = Number(
    snapshot?.layers?.lately?.stats?.interactionCount ??
      snapshot?.stats?.latelyInteractionCount ??
      0
  );
  const latelyEvolutionStatus = latelyBlock?.evolutionStatus || latelyLayer?.signals?.evolutionStatus || "forming";
  // Backend-authored when present. The overlay and the compact card previously
  // computed this independently, so the same snapshot could read differently in
  // the two places a user is most likely to compare.
  const overlayProjected = projectTrackerSnapshot(snapshot);
  const latelyDisplayTrust = overlayProjected.metrics?.lately?.displayed != null
    ? overlayProjected.metrics.lately.displayed / 100
    : latelyTrustForDisplay({
        status: latelyStatus,
        rawConfidence: latelyRawConfidence,
        interactionCount: latelyInteractionCount,
        evolutionStatus: latelyEvolutionStatus,
        alignment: relationship?.alignment || 0,
      });

  const targetMatchKeys = useMemo(() => {
    const keys = new Set();
    const raw = [
      coreIdentity?.primaryAestheticId,
      coreIdentity?.label,
      latelyIdentity?.primaryAestheticId,
      latelyIdentity?.label,
    ];
    raw.forEach((x) => {
      const key = normalizeAestheticKey(x);
      if (!key) return;
      keys.add(key);
      keys.add(key.replace(/\s+/g, ""));
    });
    return Array.from(keys).filter(Boolean);
  }, [coreIdentity, latelyIdentity]);

  const latelyPostStrip = useMemo(
    () =>
      buildLatelyPostStrip({
        latelyRecentPosts: latelyBlock?.recentPosts || [],
        latelyRecommendations: recs?.lately?.posts || [],
        coreRecommendations: recs?.core?.posts || [],
        minCount: MIN_LATE_POSTS,
        maxCount: MAX_LATE_POSTS,
        targetKeys: targetMatchKeys,
      }),
    [latelyBlock?.recentPosts, recs?.lately?.posts, recs?.core?.posts, targetMatchKeys]
  );

  const representativeImages = useMemo(
    () =>
      buildRepresentativeImages({
        base: coreBlock?.representativeImages || [],
        corePosts: recs?.core?.posts || [],
        latelyPosts: latelyPostStrip,
        targetKeys: targetMatchKeys,
        limit: MAX_REP_IMAGES,
      }),
    [coreBlock?.representativeImages, recs?.core?.posts, latelyPostStrip, targetMatchKeys]
  );
  const selectedCoreTimelinePoint = useMemo(
    () => coreTimeline.find((pt, idx) => timelinePointKey(pt, idx) === selectedCorePoint) || coreTimeline[coreTimeline.length - 1] || null,
    [coreTimeline, selectedCorePoint]
  );
  const selectedLatelyTimelinePoint = useMemo(
    () => latelyTimeline.find((pt, idx) => timelinePointKey(pt, idx) === selectedLatelyPoint) || latelyTimeline[latelyTimeline.length - 1] || null,
    [latelyTimeline, selectedLatelyPoint]
  );
  const coreTimelinePrediction = useMemo(
    () =>
      buildCorePrediction({
        selectedPoint: selectedCoreTimelinePoint,
        coreIdentity,
        latelyIdentity,
        relationship,
      }),
    [selectedCoreTimelinePoint, coreIdentity, latelyIdentity, relationship]
  );
  const latelyTimelinePrediction = useMemo(
    () =>
      buildLatelyPrediction({
        selectedPoint: selectedLatelyTimelinePoint,
        relationship,
        coreIdentity,
      }),
    [selectedLatelyTimelinePoint, relationship, coreIdentity]
  );
  const repImageToken = representativeImages.join("|");

  useEffect(() => {
    if (!Array.isArray(coreTimeline) || !coreTimeline.length) {
      setSelectedCorePoint(null);
      return;
    }
    setSelectedCorePoint((cur) => {
      if (cur && coreTimeline.some((pt, idx) => timelinePointKey(pt, idx) === cur)) return cur;
      return timelinePointKey(coreTimeline[coreTimeline.length - 1], coreTimeline.length - 1);
    });
  }, [coreTimeline]);

  useEffect(() => {
    if (!Array.isArray(latelyTimeline) || !latelyTimeline.length) {
      setSelectedLatelyPoint(null);
      return;
    }
    setSelectedLatelyPoint((cur) => {
      if (cur && latelyTimeline.some((pt, idx) => timelinePointKey(pt, idx) === cur)) return cur;
      return timelinePointKey(latelyTimeline[latelyTimeline.length - 1], latelyTimeline.length - 1);
    });
  }, [latelyTimeline]);

  useEffect(() => {
    setRepLoaded({});
  }, [repImageToken]);

  useEffect(() => {
    if (reducedMotion) {
      setRepRevealCount(representativeImages.length);
      return undefined;
    }
    setRepRevealCount(0);
    if (activeSection !== "aesthetic" || !coreExpanded || !representativeImages.length) return undefined;
    let index = 0;
    const timer = setInterval(() => {
      index += 1;
      setRepRevealCount(index);
      if (index >= representativeImages.length) {
        clearInterval(timer);
      }
    }, 160);
    return () => clearInterval(timer);
  }, [activeSection, coreExpanded, representativeImages.length, repImageToken, reducedMotion]);

  useEffect(() => {
    setCoreInsightIndex(0);
  }, [coreInsightToken]);

  const theme = snapshot?.theme || {
    bg: "#12151a",
    border: "#3d4757",
    accent: "#9cb5d8",
  };

  const viewerDisplayName =
    userSubAccount?.profiledata?.name ||
    userSubAccount?.profiledata?.username ||
    "Your";
  const trackerHeading = `${viewerDisplayName}'s aesthetic tracker`;
  // Owner-only share entry. The overlay always renders the viewer's own
  // tracker, so the SHARE_TRACKER intent (external link + internal send) is
  // always safe here — matching the phone tracker's share affordance.
  const trackerShareSubAccId = userSubAccount?.id || null;
  const trackerDataAvailable = hasTrackerData(tracker);
  const initialLoading = (loading || refreshing) && !trackerDataAvailable;
  const initialError = Boolean(error) && !trackerDataAvailable;
  const empty = hasLoaded && !loading && !refreshing && !error && !trackerDataAvailable;
  const refreshError = Boolean(error) && trackerDataAvailable;
  const requestBusy = loading || refreshing;
  const activeRefresh = requestBusy && trackerDataAvailable;

  const enabledTabs = useMemo(
    () => TRACKER_TABS.filter((tab) => {
      const availability = avail[tab.availKey];
      if (availability?.available === false) return false;
      if (!details && tab.id !== "aesthetic") return false;
      return true;
    }),
    [avail, details]
  );
  const enabledTabIds = useMemo(
    () => new Set(enabledTabs.map((tab) => tab.id)),
    [enabledTabs]
  );
  const isSectionLocked = (availKey) => {
    const tab = TRACKER_TABS.find((item) => item.availKey === availKey);
    return tab ? !enabledTabIds.has(tab.id) : false;
  };

  useEffect(() => {
    if (enabledTabIds.has(activeSection)) return;
    const fallback = enabledTabs[0]?.id || "aesthetic";
    setActiveSection(fallback);
  }, [activeSection, enabledTabIds, enabledTabs]);

  const selectTab = (tab) => {
    if (!tab || !enabledTabIds.has(tab.id)) return;
    setActiveSection(tab.id);
  };

  const onTabKeyDown = (event, tab) => {
    if (!enabledTabIds.has(tab.id)) return;
    const currentIndex = enabledTabs.findIndex((item) => item.id === tab.id);
    if (currentIndex < 0) return;

    let nextIndex = null;
    if (event.key === "ArrowRight" || event.key === "ArrowDown") {
      nextIndex = (currentIndex + 1) % enabledTabs.length;
    } else if (event.key === "ArrowLeft" || event.key === "ArrowUp") {
      nextIndex = (currentIndex - 1 + enabledTabs.length) % enabledTabs.length;
    } else if (event.key === "Home") {
      nextIndex = 0;
    } else if (event.key === "End") {
      nextIndex = enabledTabs.length - 1;
    }

    if (nextIndex == null) return;
    event.preventDefault();
    const nextTab = enabledTabs[nextIndex];
    selectTab(nextTab);
    tabRefs.current.get(nextTab.id)?.focus({ preventScroll: true });
  };

  const insightSlides = coreInsights.length
    ? coreInsights
    : ["Your core identity insight will appear here as signal deepens."];

  const stepInsight = (dir) => {
    const total = insightSlides.length;
    if (total <= 1) return;
    setCoreInsightIndex((cur) => {
      const next = cur + dir;
      if (next < 0) return total - 1;
      if (next >= total) return 0;
      return next;
    });
  };

  const queueSwitchTimer = (id) => {
    if (id == null) return;
    switchTimersRef.current.push(id);
  };

  const switchToProfileExpanded = ({ subAccId, tab = "posts", focus = null, boards = [] }) => {
    if (!subAccId || overlaySwitching) return;
    const openProfileIntent = {
      type: "OPEN_PROFILE_EXPANDED",
      from: "AestheticTrackerOverlay",
      payload: {
        subAccId,
        tab,
        focus,
        boards: Array.isArray(boards) ? boards : [],
      },
    };

    if (reducedMotion) {
      emitIntent(openProfileIntent);
      return;
    }

    setOverlaySwitching(true);
    queueSwitchTimer(
      setTimeout(() => {
        emitIntent({ type: "CLOSE_OVERLAY", from: "AestheticTrackerOverlay" });
      }, 120)
    );
    queueSwitchTimer(
      setTimeout(() => {
        emitIntent(openProfileIntent);
      }, 230)
    );
    queueSwitchTimer(
      setTimeout(() => setOverlaySwitching(false), 700)
    );
  };

  const openUserProfile = (userOrSubAccId) => {
    const subAccId =
      typeof userOrSubAccId === "object"
        ? userOrSubAccId?.subAccId
        : userOrSubAccId;
    switchToProfileExpanded({
      subAccId,
      tab: "posts",
    });
  };

  const openBoardProfile = (boardOrSubAccId) => {
    const board = typeof boardOrSubAccId === "object" ? boardOrSubAccId : null;
    const subAccId = board?.subAccId || (typeof boardOrSubAccId === "object" ? null : boardOrSubAccId);
    if (!subAccId) return;
    switchToProfileExpanded({
      subAccId,
      tab: "boards",
      focus: board?.id ? { kind: "board", id: board.id } : null,
      boards: board ? [board] : [],
    });
  };

  const openPost = (post) => {
    const postId = post?.id || null;
    if (!postId) return;
    emitIntent({
      type: "OPEN_POST",
      from: "AestheticTrackerOverlay",
      payload: { postId, verseType },
    });
  };

  return (
    <div
      ref={overlayRootRef}
      className={`atrkOverlay atrkOverlay--v3 ${overlaySwitching ? "is-switching" : ""} ${reducedMotion ? "is-reduced-motion" : ""} ${isAestheticTablet ? "is-aesthetic-tablet-modal" : ""} is-section-${activeSection}`}
      style={{
        "--atrk-bg": theme.bg,
        "--atrk-border": theme.border,
        "--atrk-accent": theme.accent,
      }}
      aria-busy={requestBusy ? "true" : "false"}
    >
      <div className="atrkOverlay__top atrkV3ov__top">
        <div className="atrkV3ov__heroAura" aria-hidden />
        <div>
          <div id={TRACKER_HEADING_ID} className="atrkOverlay__title atrkV3ov__headline">{trackerHeading}</div>
          <div className="atrkV3ov__subtitle">
            Your live taste mirror across the verse, showing your long-term core identity and short-term vibe in one place.
          </div>
          {activeRefresh ? <div className="atrkOverlay__stale" role="status">Refreshing tracker signals…</div> : null}
          {!activeRefresh && stale ? <div className="atrkOverlay__stale">Showing the latest saved signals.</div> : null}
        </div>
        <div className="atrkOverlay__topActions">
          {trackerShareSubAccId ? (
            <button
              type="button"
              className="atrkOverlay__share"
              onClick={() =>
                emitIntent({
                  type: "SHARE_TRACKER",
                  from: "AestheticTrackerOverlay",
                  payload: { subAccId: String(trackerShareSubAccId), verseType },
                })
              }
            >
              <Share2 size={15} className="atrkOverlay__shareIcon" aria-hidden />
              <span>Share</span>
            </button>
          ) : null}
          <button
            type="button"
            className="atrkOverlay__refresh"
            onClick={() => fetchTracker({ force: true })}
            disabled={requestBusy}
          >
            {activeRefresh ? (
              <span className="atrkV3ov__refreshBusy">
                <span className="atrkV3ov__btnSpinner" aria-hidden />
                Refreshing
              </span>
            ) : "Refresh"}
          </button>
          <button
            type="button"
            className="atrkOverlay__close"
            onClick={() => emitIntent({ type: "CLOSE_OVERLAY", from: "AestheticTrackerOverlay" })}
            aria-label="Close aesthetic tracker"
          >
            <span className="atrkV3ov__closeGlyph" aria-hidden>
              <XI size={16} />
            </span>
            <span className="atrkV3ov__closeFallback" aria-hidden>×</span>
          </button>
        </div>
      </div>

      {trackerDataAvailable ? (
      <div className="atrkOverlay__tabs atrkV3ov__tabs" role="tablist" aria-label="Aesthetic tracker sections">
        {TRACKER_TABS.map((tab) => {
          const locked = isSectionLocked(tab.availKey);
          const tabId = `aesthetic-tracker-tab-${tab.id}`;
          const panelId = `aesthetic-tracker-panel-${tab.id}`;
          const lockedReason = replaceReadyWord(
            avail[tab.availKey]?.lockedReason ||
            (details
              ? "This section unlocks as your core signal forms."
              : "Section availability is still loading.")
          );
          return (
            <button
              key={tab.id}
              ref={(node) => {
                if (node) tabRefs.current.set(tab.id, node);
                else tabRefs.current.delete(tab.id);
              }}
              type="button"
              role="tab"
              id={tabId}
              aria-controls={panelId}
              aria-selected={activeSection === tab.id}
              aria-disabled={locked}
              aria-label={locked ? `${tab.label}, locked. ${lockedReason}` : tab.label}
              title={locked ? lockedReason : undefined}
              tabIndex={!locked && activeSection === tab.id ? 0 : -1}
              disabled={locked}
              className={`atrkOverlay__tab ${activeSection === tab.id ? "is-active" : ""} ${locked ? "is-locked" : ""}`}
              onClick={() => selectTab(tab)}
              onKeyDown={(event) => onTabKeyDown(event, tab)}
            >
              {tab.label}
              {locked ? <LockMiniIcon className="atrkV3ov__lockIcon" /> : null}
            </button>
          );
        })}
      </div>
      ) : null}

      {initialLoading ? <TrackerOverlaySkeleton /> : null}
      {initialError ? (
        <TrackerOverlayState
          kind="error"
          busy={activeRefresh}
          onRetry={() => fetchTracker({ force: true })}
        />
      ) : null}
      {empty ? (
        <TrackerOverlayState
          kind="empty"
          busy={activeRefresh}
          onRetry={() => fetchTracker({ force: true })}
        />
      ) : null}
      {refreshError ? (
        <div className="atrkOverlay__refreshNotice" role="status" aria-live="polite">
          <span>{error} Your last saved tracker remains on screen.</span>
          <button
            type="button"
            onClick={() => fetchTracker({ force: true })}
            disabled={activeRefresh}
          >
            {activeRefresh ? "Retrying…" : "Retry"}
          </button>
        </div>
      ) : null}

      {trackerDataAvailable ? (
        <div
          className="atrkOverlay__body atrkV3ov__body"
          role="tabpanel"
          id={`aesthetic-tracker-panel-${activeSection}`}
          aria-labelledby={`aesthetic-tracker-tab-${activeSection}`}
          tabIndex={0}
        >
          <div className="atrkV3ov__panelStage" key={activeSection}>
          {activeSection === "aesthetic" ? (
            <section className="atrkV3ov__sectionGrid">
              <div className="atrkV3ov__heroCard">
                <div className="atrkV3ov__heroHead">
                  <div className="atrkV3ov__sectionTitle">Core Aesthetic</div>
                  <button
                    type="button"
                    className="atrkV3ov__inlineBtn"
                    onClick={() => setCoreExpanded((v) => !v)}
                    aria-expanded={coreExpanded}
                    aria-controls="aesthetic-tracker-core-details"
                  >
                    {coreExpanded ? "Collapse" : "Expand"}
                  </button>
                </div>
                {(coreLayer?.status || snapshot?.status) === "ready" ? (
                  <div className="atrkV3ov__heroIdentity atrkV3ov__heroIdentity--display">
                    <span className="atrkV3ov__heroIdentityLead">Your core aesthetic is</span>
                    <span
                      className="atrkV3ov__heroIdentityName"
                      style={{
                        fontFamily: coreDisplayTheme.fontFamily,
                        color: coreDisplayTheme.color,
                        textShadow: coreDisplayTheme.glow,
                      }}
                    >
                      {coreDisplayTheme.emoji} {identityLabel(coreIdentity)} {coreDisplayTheme.emoji}
                    </span>
                  </div>
                ) : (
                  <div className="atrkV3ov__heroIdentity">Your core aesthetic is still forming</div>
                )}
                <div className="atrkV3ov__heroSignalsWrap">
                  <div className="atrkV3ov__heroSignals">
                    <div className="atrkV3ov__heroSignal is-confidence">
                      <span className="atrkV3ov__heroSignalLabel">Trust</span>
                      <strong className="atrkV3ov__heroSignalValue">{pct(coreDisplayConfidence)}</strong>
                      <span className="atrkV3ov__heroSignalSub">trust calibrated</span>
                    </div>
                    <div className="atrkV3ov__heroSignal is-distinctive">
                      <span className="atrkV3ov__heroSignalLabel">Uniqueness</span>
                      <strong className="atrkV3ov__heroSignalValue">{pct(coreUniqueness)}</strong>
                      <span className="atrkV3ov__heroSignalSub">{uniquenessCopy(coreUniqueness)}</span>
                    </div>
                    <div className="atrkV3ov__heroSignal is-stability">
                      <span className="atrkV3ov__heroSignalLabel">Stability</span>
                      <strong className="atrkV3ov__heroSignalValue">{coreStabilityLabel}</strong>
                      <span className="atrkV3ov__heroSignalSub">{Math.max(0, coreInteractionCount)} interactions</span>
                    </div>
                  </div>
                </div>
                <BlendBar primaryLabel={corePrimaryLabel} primaryShare={coreDisplayConfidence} />

                {coreExpanded ? (
                  <div id="aesthetic-tracker-core-details" className="atrkV3ov__coreDetails">
                    <div className="atrkV3ov__repGrid">
                      {representativeImages.map((img, idx) => {
                        const key = `${idx}:${img}`;
                        const loaded = !!repLoaded[key];
                        const revealed = idx < repRevealCount;
                        return (
                          <div
                            key={`rep-${idx}`}
                            className={`atrkV3ov__repItem ${loaded ? "is-loaded" : ""} ${revealed ? "is-revealed" : ""}`}
                            style={{ "--atrk-reveal-delay": `${idx * 130}ms` }}
                          >
                            {!loaded ? <div className="atrkV3ov__repSkeleton" aria-hidden /> : null}
                            <img
                              src={img}
                              alt=""
                              loading="lazy"
                              onLoad={() => setRepLoaded((prev) => ({ ...prev, [key]: true }))}
                              onError={() => setRepLoaded((prev) => ({ ...prev, [key]: true }))}
                            />
                          </div>
                        );
                      })}
                      {!representativeImages.length ? (
                        <div className="atrkV3ov__repFallback">
                          <div className="atrkV3ov__repGhostGrid" aria-hidden>
                            <span />
                            <span />
                            <span />
                          </div>
                          <div>Representative visuals appear as your profile stabilizes.</div>
                        </div>
                      ) : null}
                    </div>
                    <div
                      className="atrkV3ov__insightCarousel"
                      role="group"
                      aria-roledescription="carousel"
                      aria-label="Core aesthetic insights"
                    >
                      <div className="atrkV3ov__insightViewport" aria-live="polite">
                        <div
                          className="atrkV3ov__insightRail"
                          style={{ transform: `translateX(-${coreInsightIndex * 100}%)` }}
                        >
                          {insightSlides.map((text, idx) => (
                            <div
                              key={`insight-${idx}`}
                              className="atrkV3ov__insightSlide"
                              role="group"
                              aria-label={`Insight ${idx + 1} of ${insightSlides.length}`}
                              aria-hidden={idx !== coreInsightIndex}
                            >
                              <div className="atrkV3ov__insight atrkV3ov__insight--active">{text}</div>
                            </div>
                          ))}
                        </div>
                      </div>
                      {insightSlides.length > 1 ? (
                        <>
                          <button
                            type="button"
                            className="atrkV3ov__insightNav atrkV3ov__insightNav--left"
                            aria-label="Previous insight"
                            onClick={() => stepInsight(-1)}
                          >
                            <LeftI size={16} aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            className="atrkV3ov__insightNav atrkV3ov__insightNav--right"
                            aria-label="Next insight"
                            onClick={() => stepInsight(1)}
                          >
                            <RightI size={16} aria-hidden="true" />
                          </button>
                          <div className="atrkV3ov__insightDots" role="group" aria-label="Choose a core insight">
                            {insightSlides.map((_, idx) => (
                              <button
                                key={`insdot-${idx}`}
                                type="button"
                                className={`atrkV3ov__insightDot ${idx === coreInsightIndex ? "is-active" : ""}`}
                                aria-label={`Show insight ${idx + 1}`}
                                aria-current={idx === coreInsightIndex ? "true" : undefined}
                                onClick={() => setCoreInsightIndex(idx)}
                              />
                            ))}
                          </div>
                        </>
                      ) : null}
                    </div>
                  </div>
                ) : null}
              </div>

              <div className="atrkV3ov__relationshipStrip">
                <div className="atrkV3ov__relationshipStripTop">
                  <span className="atrkV3ov__sectionTitle">Core x Lately Relationship</span>
                  <span className="atrkV3ov__relationshipStripState">{relationship?.state || "forming"}</span>
                  <span className="atrkV3ov__relationshipStripAlign">Alignment: {pct(relationship?.alignment || 0)}</span>
                </div>
                <div
                  className="atrkV3ov__relationshipStripMeter"
                  role="meter"
                  aria-label="Core and lately alignment"
                  aria-valuemin="0"
                  aria-valuemax="100"
                  aria-valuenow={Math.round(clamp01(relationship?.alignment || 0) * 100)}
                  aria-valuetext={pct(relationship?.alignment || 0)}
                >
                  <span style={{ width: pct(relationship?.alignment || 0) }} aria-hidden="true" />
                </div>
                <div className="atrkV3ov__relationshipStripBody">
                  {relationshipSummaryText(relationship, evolution)}
                </div>
              </div>

              <div className="atrkV3ov__latelyCard">
                <div className="atrkV3ov__sectionTitle">What You&apos;ve Been Into Lately</div>
                {(latelyLayer?.status || "forming") === "ready" ? (
                  <div className="atrkV3ov__latelyIdentity atrkV3ov__latelyIdentity--display">
                    <span className="atrkV3ov__latelyIdentityLead">Lately pulse</span>
                    <span
                      className="atrkV3ov__latelyIdentityName"
                      style={{
                        fontFamily: latelyDisplayTheme.fontFamily,
                        color: latelyDisplayTheme.color,
                        textShadow: latelyDisplayTheme.glow,
                      }}
                    >
                      {latelyDisplayTheme.emoji} {latelyIdentityDisplayLabel} {latelyDisplayTheme.emoji}
                    </span>
                  </div>
                ) : (
                  <div className="atrkV3ov__latelyIdentity">Lately signal still forming</div>
                )}
                <div className="atrkV3ov__latelyInsight">
                  {latelyBlock?.insight || "Interact with a few more posts to sharpen your current pulse."}
                </div>
                <BlendBar primaryLabel="Lately trust" primaryShare={latelyDisplayTrust} />
                <div className="atrkV3ov__postRail">
                  {latelyPostStrip.map((p, idx) => (
                    <PostCard key={`lately-recent-${p?.id || p?.image || idx}`} post={p} lane="lately" onOpenPost={openPost} />
                  ))}
                  {!latelyPostStrip.length ? (
                    <EmptySurface
                      title="Lately pulse is warming up"
                      text="Once your recent interactions are denser, this section will show live examples."
                    />
                  ) : null}
                </div>
              </div>
            </section>
          ) : null}

          {activeSection === "timeline" ? (
            <section className="atrkV3ov__sectionGrid atrkV3ov__sectionGrid--timeline">
              <TimelineLane
                title="Core Timeline"
                points={coreTimeline}
                selectedKey={selectedCorePoint}
                onSelect={setSelectedCorePoint}
                emptyHint="Core checkpoints appear as your long-term identity settles."
                lane="core"
                cadenceHours={48}
                predictionText={coreTimelinePrediction}
              />
              <TimelineLane
                title="Lately Timeline"
                points={latelyTimeline}
                selectedKey={selectedLatelyPoint}
                onSelect={setSelectedLatelyPoint}
                emptyHint="Recent pulse points appear from day-to-day interactions."
                lane="lately"
                cadenceHours={24}
                predictionText={latelyTimelinePrediction}
              />
            </section>
          ) : null}

          {activeSection === "people" ? (
            <section className="atrkV3ov__sectionGrid atrkV3ov__sectionGrid--people">
                <div className="atrkV3ov__peopleCard">
                  <div className="atrkV3ov__sectionTitle">Core Matches</div>
                  <div className="atrkV3ov__matchGrid">
                    {(people?.core?.matches || []).map((u) => (
                      <PeopleProfileWidget key={`core-user-${u.subAccId}`} user={u} lane="core" onOpen={openUserProfile} />
                    ))}
                    {!people?.core?.matches?.length ? (
                      <EmptySurface
                        title="No core matches yet"
                        text={people?.core?.emptyMessage || "Core matches appear once your long-term profile settles."}
                      />
                    ) : null}
                  </div>
                </div>

                <div className="atrkV3ov__peopleCard">
                  <div className="atrkV3ov__sectionTitle">Lately Matches</div>
                  <div className="atrkV3ov__matchGrid">
                    {(people?.lately?.matches || []).map((u) => (
                      <PeopleProfileWidget key={`lately-user-${u.subAccId}`} user={u} lane="lately" onOpen={openUserProfile} />
                    ))}
                    {!people?.lately?.matches?.length ? (
                      <EmptySurface
                        title="No lately matches yet"
                        text={people?.lately?.emptyMessage || "Lately matches appear once recent signal deepens."}
                      />
                    ) : null}
                  </div>
                </div>
            </section>
          ) : null}

          {activeSection === "recs" ? (
            <section className="atrkV3ov__sectionGrid atrkV3ov__sectionGrid--recs">
                <div className="atrkV3ov__recCard">
                  <div className="atrkV3ov__sectionTitle">Core Recommendations</div>
                  <div className="atrkV3ov__recCategory atrkV3ov__recCategory--boards">
                    <div className="atrkV3ov__subTitle">Boards</div>
                    <RecommendationMediaRail
                      items={recs?.core?.boards || []}
                      groups={recs?.core?.boardGroups || []}
                      kind="board"
                      lane="core"
                      onOpenOwner={openBoardProfile}
                      emptyTitle="Core boards are calibrating"
                      emptyText="As more public boards connect to your core cluster, they will appear here."
                    />
                  </div>
                  <div className="atrkV3ov__recCategory atrkV3ov__recCategory--content">
                    <div className="atrkV3ov__subTitle">Content</div>
                    <RecommendationMediaRail
                      items={recs?.core?.posts || []}
                      kind="post"
                      lane="core"
                      onOpenPost={openPost}
                      emptyTitle="Core content is warming up"
                      emptyText="Core-aligned posts from the wider verse will appear here."
                    />
                  </div>
                  <div className="atrkV3ov__recCategory atrkV3ov__recCategory--creators">
                    <div className="atrkV3ov__subTitle">Creators</div>
                    <div className="atrkV3ov__peopleList">
                      {(recs?.core?.creators || []).map((u) => (
                        <UserCard key={`core-creator-${u.subAccId}`} user={u} lane="core" onOpen={openUserProfile} />
                      ))}
                      {!recs?.core?.creators?.length ? (
                        <EmptySurface
                          title="No core creators yet"
                          text="Creators with matching core identity will be listed here."
                        />
                      ) : null}
                    </div>
                  </div>
                </div>

                <div className="atrkV3ov__recCard atrkV3ov__recCard--lately">
                  <div className="atrkV3ov__sectionTitle">Lately Recommendations</div>
                  <div className="atrkV3ov__recCategory atrkV3ov__recCategory--boards">
                    <div className="atrkV3ov__subTitle">Boards</div>
                    <RecommendationMediaRail
                      items={recs?.lately?.boards || []}
                      groups={recs?.lately?.boardGroups || []}
                      kind="board"
                      lane="lately"
                      onOpenOwner={openBoardProfile}
                      emptyTitle="Lately boards are calibrating"
                      emptyText="Fresh public boards around your current pulse will appear here."
                    />
                  </div>
                  <div className="atrkV3ov__recCategory atrkV3ov__recCategory--content">
                    <div className="atrkV3ov__subTitle">Content</div>
                    <RecommendationMediaRail
                      items={recs?.lately?.posts || []}
                      kind="post"
                      lane="lately"
                      onOpenPost={openPost}
                      emptyTitle="Lately content is warming up"
                      emptyText="Recent-vibe content from the broader verse will appear here."
                    />
                  </div>
                  <div className="atrkV3ov__recCategory atrkV3ov__recCategory--creators">
                    <div className="atrkV3ov__subTitle">Creators</div>
                    <div className="atrkV3ov__peopleList">
                      {(recs?.lately?.creators || []).map((u) => (
                        <UserCard key={`lately-creator-${u.subAccId}`} user={u} lane="lately" onOpen={openUserProfile} />
                      ))}
                      {!recs?.lately?.creators?.length ? (
                        <EmptySurface
                          title="No lately creators yet"
                          text="Creators aligned with your current pulse will show here."
                        />
                      ) : null}
                    </div>
                  </div>
                </div>
            </section>
          ) : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}

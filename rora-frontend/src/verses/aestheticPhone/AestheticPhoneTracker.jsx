import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { projectTrackerSnapshot } from "../trackerStore.js";
import toast from "react-hot-toast";
import {
  ArrowLeft,
  Clock,
  Compass,
  Lock,
  RefreshCw,
  Share2,
  Sparkles,
  Users,
} from "lucide-react";
import axios from "../../axios.jsx";
import { normalizeVerseAvailabilityKey } from "../../main/utils/verseAvailability.js";
import { useVerse, useVerseRuntime } from "../../verseContext.js";
import { clampPercent, prettyLabel, safeUrl } from "./aestheticPhoneUtils.js";

function timezone() {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  } catch {
    return "UTC";
  }
}

function clamp01(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return 0;
  if (n < 0) return 0;
  if (n > 1) return 1;
  return n;
}

function pct(value) {
  return `${Math.round(clamp01(value) * 100)}%`;
}

function percentOrForming(value) {
  const percent = clampPercent(value);
  return percent == null ? "forming" : `${percent}%`;
}

function statusDisplayLabel(status) {
  const raw = String(status || "forming").trim().toLowerCase();
  if (!raw) return "forming";
  if (raw === "ready") return "formed";
  return raw;
}

function identityLabel(identity) {
  if (!identity) return "Forming";
  if (Array.isArray(identity.blend) && identity.blend.length > 1) {
    return identity.blend.slice(0, 2).map((x) => x.label || x.id).join(" + ");
  }
  return prettyLabel(
    identity.label || identity.primaryAestheticLabel || identity.primaryAestheticId || identity.id || "",
    "forming"
  );
}

// Status-aware eyebrow for the hero, mirroring the backend's core evolution.
function heroEyebrow(status) {
  const raw = String(status || "").trim().toLowerCase();
  if (raw === "ready" || raw === "formed" || raw === "stable") return "your core aesthetic";
  if (raw === "evolving" || raw === "changing" || raw === "changed") return "your aesthetic is evolving";
  return "core aesthetic is still forming";
}

function isFormedLabel(label) {
  const raw = String(label || "").trim().toLowerCase();
  return raw.length > 0 && raw !== "forming";
}

function uniquenessCopy(score) {
  const value = clamp01(score);
  if (value >= 0.82) return "Rare signature versus the broader verse.";
  if (value >= 0.62) return "Distinct profile versus most users here.";
  if (value >= 0.42) return "Balanced uniqueness with personal flavor.";
  if (value >= 0.24) return "Familiar style shared by many here.";
  return "Highly mainstream relative to the verse.";
}

// Display-trust formulas ported from the desktop overlay so the meters read
// identically across desktop / tablet / phone.
function coreConfidenceForDisplay({ status = "forming", rawConfidence = 0, interactionCount = 0, stabilityStatus = "forming" }) {
  const raw = clamp01(rawConfidence);
  const support = clamp01(Math.log1p(Math.max(0, Number(interactionCount || 0))) / Math.log1p(40));
  const stability =
    stabilityStatus === "stable" ? 1
      : stabilityStatus === "evolving" ? 0.72
      : stabilityStatus === "changed" || stabilityStatus === "changing" ? 0.52
      : 0.45;
  let display = clamp01((raw * 0.2) + (support * 0.45) + (stability * 0.35));
  if (String(status) === "ready" && support >= 0.75 && stability >= 0.8) display = Math.max(display, 0.9);
  return display;
}

// Backend-authored when available. This local implementation is the
// bridge for snapshots written before the presentation contract, and
// for per-point historical series, which the backend does not author.
// It is a COPY of the backend formula, not a second opinion: when
// `metrics` is present the authored value wins, so surfaces cannot
// drift apart again.
function latelyTrustForDisplay({ status = "forming", rawConfidence = 0, interactionCount = 0, evolutionStatus = "forming", alignment = 0 }) {
  const raw = clamp01(rawConfidence);
  const support = clamp01(Math.log1p(Math.max(0, Number(interactionCount || 0))) / Math.log1p(18));
  const align = clamp01(alignment);
  const evo =
    evolutionStatus === "stable" ? 1
      : evolutionStatus === "evolving" ? 0.72
      : evolutionStatus === "changing" || evolutionStatus === "changed" ? 0.58
      : 0.45;
  let display = clamp01((raw * 0.34) + (support * 0.42) + (align * 0.12) + (evo * 0.12));
  if (String(status).toLowerCase() === "ready") display = Math.max(display, support >= 0.45 ? 0.62 : 0.52);
  else display = Math.max(display, 0.34);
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

const TABS = [
  { id: "aesthetic", label: "Aesthetic", availKey: "yourAesthetic", Icon: Sparkles },
  { id: "timeline", label: "Timeline", availKey: "evolution", Icon: Clock },
  { id: "people", label: "People", availKey: "people", Icon: Users },
  { id: "recs", label: "For You", availKey: "recommendations", Icon: Compass },
];

export default function AestheticPhoneTracker({ onClose }) {
  const runtime = useVerseRuntime();
  const { emitIntent, userSubAccount } = useVerse();
  const verseType = normalizeVerseAvailabilityKey(runtime.verseType) || "aesthetics";
  const verseId = runtime.verseId ?? null;
  const trackerSubAccId = runtime.subaccountId || userSubAccount?.id || null;
  const [tracker, setTracker] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [activeTab, setActiveTab] = useState("aesthetic");
  const [selectedCore, setSelectedCore] = useState(null);
  const [selectedLately, setSelectedLately] = useState(null);
  const trackerRef = useRef(tracker);
  const requestRef = useRef(0);

  useEffect(() => {
    trackerRef.current = tracker;
  }, [tracker]);

  const load = useCallback(async ({ force = false } = {}) => {
    const requestId = requestRef.current + 1;
    requestRef.current = requestId;
    setError("");
    if (force || trackerRef.current) setRefreshing(true);
    else setLoading(true);
    try {
      const response = await axios.get("/verses/aesthetic/tracker", {
        params: { verseType, verseId, detail: 1, forceRefresh: force ? 1 : 0, timezone: timezone() },
      });
      if (requestId !== requestRef.current) return;
      const nextTracker = response.data?.tracker || null;
      setTracker(nextTracker);
      if (!nextTracker) setError("Your tracker snapshot is not available yet.");
    } catch (loadError) {
      if (requestId !== requestRef.current) return;
      setError(loadError?.response?.data?.error || "Could not load tracker.");
    } finally {
      if (requestId === requestRef.current) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, [verseType, verseId]);

  useEffect(() => {
    void load();
    return () => { requestRef.current += 1; };
  }, [load]);

  const refresh = useCallback(async () => {
    const requestId = requestRef.current + 1;
    requestRef.current = requestId;
    setRefreshing(true);
    setError("");
    try {
      const response = await axios.post("/verses/aesthetic/tracker/refresh", {
        verseType,
        verseId,
        timezone: timezone(),
      });
      if (requestId !== requestRef.current) return;
      const nextTracker = response.data?.tracker || null;
      setTracker(nextTracker);
      if (!nextTracker) setError("Your tracker snapshot is not available yet.");
      toast.success("Tracker refreshed.");
    } catch (refreshError) {
      if (requestId !== requestRef.current) return;
      setError(refreshError?.response?.data?.error || "Could not refresh tracker.");
      toast.error("Tracker could not refresh. Your last snapshot is still here.");
    } finally {
      if (requestId === requestRef.current) {
        setRefreshing(false);
        setLoading(false);
      }
    }
  }, [verseType, verseId]);

  // Owner-only entry point — this screen always renders the viewer's own
  // tracker, so the share sheet's external link + internal send are both safe.
  const share = useCallback(() => {
    if (!trackerSubAccId) return;
    emitIntent({
      type: "SHARE_TRACKER",
      from: "AestheticPhoneTracker",
      payload: { subAccId: String(trackerSubAccId), verseType },
    });
  }, [emitIntent, trackerSubAccId, verseType]);

  const openPost = useCallback((post) => {
    const postId = post?.id || post?.postId || null;
    if (!postId) return;
    emitIntent({ type: "OPEN_POST", from: "AestheticPhoneTracker", payload: { postId, verseType } });
  }, [emitIntent, verseType]);

  const openProfile = useCallback((subAccId, extra = {}) => {
    if (!subAccId) return;
    emitIntent({
      type: "OPEN_PROFILE_EXPANDED",
      from: "AestheticPhoneTracker",
      payload: { subAccId, tab: "posts", ...extra },
    });
  }, [emitIntent]);

  const openBoardOwner = useCallback((board) => {
    if (!board?.subAccId) return;
    openProfile(board.subAccId, {
      tab: "boards",
      focus: board?.id ? { kind: "board", id: board.id } : null,
      boards: [board],
    });
  }, [openProfile]);

  const model = useMemo(() => {
    const snapshot = tracker?.snapshot || null;
    const summary = tracker?.summary || {};
    const details = tracker?.details || {};
    const sections = details?.sections || {};
    const avail = details?.sectionAvailability || {};

    const core = snapshot?.layers?.core || null;
    const lately = snapshot?.layers?.lately || null;
    const relationship = snapshot?.layers?.relationship || null;
    const coreIdentity = core?.identity || snapshot?.identity || summary?.identity || null;
    const latelyIdentity = lately?.identity || null;

    const coreBlock = sections?.yourAesthetic?.core || {};
    const latelyBlock = sections?.yourAesthetic?.lately || {};
    const evolution = sections?.evolution || {};
    const people = sections?.people || {};
    const recs = sections?.recommendations || {};

    const coreStatus = core?.status || snapshot?.status || "forming";
    const coreStability = coreBlock?.stabilityStatus || core?.signals?.evolutionStatus || "forming";
    const coreInteractions = Number(core?.stats?.interactionCount ?? snapshot?.stats?.interactionCount ?? 0);
    const coreRawConfidence = clamp01(coreBlock?.confidence ?? coreIdentity?.confidence ?? 0);
    const coreTrust = coreConfidenceForDisplay({
      status: coreStatus,
      rawConfidence: coreRawConfidence,
      interactionCount: coreInteractions,
      stabilityStatus: coreStability,
    });
    const uniqueness = clamp01(coreBlock?.distinctiveness ?? core?.signals?.distinctiveness ?? summary?.quickSignal?.distinctiveness ?? 0);

    const latelyStatus = lately?.status || "forming";
    const latelyInteractions = Number(lately?.stats?.interactionCount ?? snapshot?.stats?.latelyInteractionCount ?? 0);
    // Backend-authored when present, so the phone cannot disagree with the
    // desktop overlay about the same snapshot.
    const phoneProjected = projectTrackerSnapshot(snapshot);
    const latelyTrust = phoneProjected.metrics?.lately?.displayed != null
      ? phoneProjected.metrics.lately.displayed / 100
      : latelyTrustForDisplay({
          status: latelyStatus,
          rawConfidence: clamp01(latelyBlock?.confidence ?? latelyIdentity?.confidence ?? 0),
          interactionCount: latelyInteractions,
          evolutionStatus: latelyBlock?.evolutionStatus || lately?.signals?.evolutionStatus || "forming",
          alignment: relationship?.alignment || 0,
        });

    const chips = [
      coreIdentity?.primaryAestheticId,
      coreIdentity?.label,
      latelyIdentity?.primaryAestheticId,
      latelyIdentity?.label,
      ...(Array.isArray(coreIdentity?.topAesthetics) ? coreIdentity.topAesthetics : []),
    ].map((entry) => (
      typeof entry === "string"
        ? prettyLabel(entry, "")
        : prettyLabel(entry?.label || entry?.id || entry?.aestheticId || "", "")
    )).filter(Boolean);

    const latelyPosts = (Array.isArray(latelyBlock?.recentPosts) && latelyBlock.recentPosts.length
      ? latelyBlock.recentPosts
      : (recs?.lately?.posts || [])).slice(0, 6);

    return {
      status: tracker?.status || summary?.status || coreStatus,
      coreStatus,
      latelyStatus,
      coreLabel: identityLabel(coreIdentity),
      latelyLabel: identityLabel(latelyIdentity),
      coreTrust,
      latelyTrust,
      uniqueness,
      coreStabilityLabel: statusDisplayLabel(coreStability),
      coreInteractions,
      relationship,
      latelyInsight: latelyBlock?.insight || "Interact with a few more posts to sharpen your current pulse.",
      coreInsight: (Array.isArray(coreBlock?.insightCards) ? coreBlock.insightCards : [])[0] || null,
      representativeImages: (Array.isArray(coreBlock?.representativeImages) ? coreBlock.representativeImages : []).slice(0, 3),
      chips: Array.from(new Set(chips)).slice(0, 10),
      latelyPosts,
      coreTimeline: (evolution?.coreTimeline || snapshot?.timelines?.core || []).slice(-10),
      latelyTimeline: (evolution?.latelyTimeline || snapshot?.timelines?.lately || []).slice(-10),
      people: {
        core: people?.core?.matches || [],
        lately: people?.lately?.matches || [],
        coreEmpty: people?.core?.emptyMessage || "Core matches appear once your long-term profile settles.",
        latelyEmpty: people?.lately?.emptyMessage || "Lately matches appear once recent signal deepens.",
      },
      recs: {
        coreBoards: recs?.core?.boards || [],
        coreContent: recs?.core?.posts || [],
        coreCreators: recs?.core?.creators || [],
        latelyBoards: recs?.lately?.boards || [],
        latelyContent: recs?.lately?.posts || [],
        latelyCreators: recs?.lately?.creators || [],
      },
      avail,
      hasDetails: Boolean(details?.sections),
    };
  }, [tracker]);

  const isLocked = useCallback((key) => {
    const a = model.avail?.[key];
    return a && a.available === false;
  }, [model.avail]);

  useEffect(() => {
    const current = TABS.find((tab) => tab.id === activeTab);
    if (!current || !isLocked(current.availKey)) return;
    const firstAvailable = TABS.find((tab) => !isLocked(tab.availKey));
    if (firstAvailable) setActiveTab(firstAvailable.id);
  }, [activeTab, isLocked]);

  const moveTrackerTab = useCallback((direction) => {
    const available = TABS.filter((tab) => !isLocked(tab.availKey));
    if (!available.length) return;
    const currentIndex = Math.max(0, available.findIndex((tab) => tab.id === activeTab));
    const next = available[(currentIndex + direction + available.length) % available.length];
    setActiveTab(next.id);
    window.requestAnimationFrame(() => {
      document.querySelector(`[data-tracker-tab="${next.id}"]`)?.focus();
    });
  }, [activeTab, isLocked]);

  const selectedCorePoint = useMemo(() => {
    const list = model.coreTimeline;
    if (!list.length) return null;
    return list[selectedCore ?? list.length - 1] || list[list.length - 1];
  }, [model.coreTimeline, selectedCore]);

  const selectedLatelyPoint = useMemo(() => {
    const list = model.latelyTimeline;
    if (!list.length) return null;
    return list[selectedLately ?? list.length - 1] || list[list.length - 1];
  }, [model.latelyTimeline, selectedLately]);

  return (
    <section className="av-phone-fullroute av-phone-tracker" data-role="phone-tracker">
      <header className="av-phone-fullroute__bar">
        <button type="button" className="av-phone-fullroute__icon" onClick={onClose} aria-label="Back to profile">
          <ArrowLeft size={20} />
        </button>
        <span>Tracker</span>
        <div className="av-phone-fullroute__actions">
          <button type="button" className="av-phone-fullroute__icon" onClick={share} disabled={!trackerSubAccId} aria-label="Share tracker">
            <Share2 size={19} />
          </button>
          <button type="button" className="av-phone-fullroute__icon av-phone-fullroute__icon--gold" onClick={refresh} disabled={refreshing} aria-label="Refresh tracker">
            <RefreshCw size={19} className={refreshing ? "is-spinning" : ""} />
          </button>
        </div>
      </header>

      {loading && !tracker ? (
        <div className="av-phone-tracker__skeleton">
          {Array.from({ length: 6 }).map((_, index) => <span key={index} />)}
        </div>
      ) : null}

      {!loading && error && !tracker ? (
        <div className="av-phone-state" data-state="error">
          <h3>Tracker could not load.</h3>
          <p>{error}</p>
          <button type="button" onClick={() => load()}>Retry</button>
        </div>
      ) : null}

      {tracker ? (
        <div className="av-phone-tracker__body">
          {refreshing ? <div className="av-phone-tracker__refreshing" role="status">Refreshing your tracker…</div> : null}
          {error ? (
            <div className="av-phone-state is-inline" data-state="error" role="alert">
              <h3>Tracker couldn’t refresh.</h3>
              <p>{error}</p>
              <button type="button" onClick={() => load({ force: true })}>Try again</button>
            </div>
          ) : null}
          <section className="av-phone-tracker__hero" data-role="tracker-status-hero">
            <Sparkles size={22} />
            <p>{heroEyebrow(model.coreStatus)}</p>
            <h2>{isFormedLabel(model.coreLabel) ? model.coreLabel : prettyLabel(model.status, "Forming")}</h2>
          </section>

          <nav
            className="av-phone-tracker__tabs"
            role="tablist"
            aria-label="Tracker sections"
            onKeyDown={(event) => {
              if (event.key === "ArrowRight") {
                event.preventDefault();
                moveTrackerTab(1);
              } else if (event.key === "ArrowLeft") {
                event.preventDefault();
                moveTrackerTab(-1);
              }
            }}
          >
            {TABS.map((tab) => {
              const locked = isLocked(tab.availKey);
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={activeTab === tab.id}
                  aria-controls="av-phone-tracker-panel"
                  aria-disabled={locked ? "true" : undefined}
                  disabled={locked}
                  tabIndex={activeTab === tab.id ? 0 : -1}
                  data-tracker-tab={tab.id}
                  data-active={activeTab === tab.id ? "true" : "false"}
                  className="av-phone-tracker__tab"
                  onClick={() => setActiveTab(tab.id)}
                >
                  <tab.Icon size={15} />
                  <span>{tab.label}</span>
                  {locked ? <Lock size={11} className="av-phone-tracker__tabLock" /> : null}
                </button>
              );
            })}
          </nav>

          <div id="av-phone-tracker-panel" role="tabpanel" tabIndex={0} aria-label={`${TABS.find((tab) => tab.id === activeTab)?.label || "Tracker"} section`}>
            {activeTab === "aesthetic" ? (
              <AestheticTab model={model} onOpenPost={openPost} />
            ) : null}

            {activeTab === "timeline" ? (
            isLocked("evolution") ? (
              <LockedPanel label="Timeline" />
            ) : (
              <div className="av-phone-tracker__sections">
                <TimelineLane
                  title="Core timeline"
                  lane="core"
                  points={model.coreTimeline}
                  selected={selectedCorePoint}
                  onSelect={(idx) => setSelectedCore(idx)}
                  emptyHint="Core checkpoints appear as your long-term identity settles."
                />
                <TimelineLane
                  title="Lately timeline"
                  lane="lately"
                  points={model.latelyTimeline}
                  selected={selectedLatelyPoint}
                  onSelect={(idx) => setSelectedLately(idx)}
                  emptyHint="Recent pulse points appear from day-to-day activity."
                />
              </div>
            )
            ) : null}

            {activeTab === "people" ? (
            isLocked("people") ? (
              <LockedPanel label="People discovery" />
            ) : (
              <div className="av-phone-tracker__sections">
                <PeopleGroup title="Core matches" lane="core" people={model.people.core} emptyText={model.people.coreEmpty} onOpen={openProfile} />
                <PeopleGroup title="Lately matches" lane="lately" people={model.people.lately} emptyText={model.people.latelyEmpty} onOpen={openProfile} />
              </div>
            )
            ) : null}

            {activeTab === "recs" ? (
            isLocked("recommendations") ? (
              <LockedPanel label="Recommendations" />
            ) : (
              <div className="av-phone-tracker__sections">
                <RecLane
                  title="Core recommendations"
                  lane="core"
                  boards={model.recs.coreBoards}
                  posts={model.recs.coreContent}
                  creators={model.recs.coreCreators}
                  onOpenPost={openPost}
                  onOpenBoard={openBoardOwner}
                  onOpenCreator={openProfile}
                />
                <RecLane
                  title="Lately recommendations"
                  lane="lately"
                  boards={model.recs.latelyBoards}
                  posts={model.recs.latelyContent}
                  creators={model.recs.latelyCreators}
                  onOpenPost={openPost}
                  onOpenBoard={openBoardOwner}
                  onOpenCreator={openProfile}
                />
              </div>
            )
            ) : null}
          </div>
        </div>
      ) : null}
    </section>
  );
}

function AestheticTab({ model, onOpenPost }) {
  const relationship = model.relationship || {};
  const alignment = clamp01(relationship?.alignment ?? 0);
  return (
    <div className="av-phone-tracker__sections">
      <section className="av-phone-tracker-card" data-role="tracker-signals">
        <h3>Core signals</h3>
        <div className="av-phone-tracker-signals">
          <div className="av-phone-tracker-signal">
            <span>Trust</span>
            <b>{pct(model.coreTrust)}</b>
            <em>trust calibrated</em>
          </div>
          <div className="av-phone-tracker-signal">
            <span>Uniqueness</span>
            <b>{pct(model.uniqueness)}</b>
            <em>{uniquenessCopy(model.uniqueness)}</em>
          </div>
          <div className="av-phone-tracker-signal">
            <span>Stability</span>
            <b>{model.coreStabilityLabel}</b>
            <em>{Math.max(0, model.coreInteractions)} interactions</em>
          </div>
        </div>
        {model.representativeImages.length ? (
          <div className="av-phone-tracker-rep">
            {model.representativeImages.map((img, idx) => (
              <div key={`rep-${idx}`} className="av-phone-tracker-rep__item">
                <img src={img} alt={`Representative aesthetic ${idx + 1}`} loading="lazy" />
              </div>
            ))}
          </div>
        ) : null}
        {model.coreInsight ? <p className="av-phone-tracker-card__insight">{model.coreInsight}</p> : null}
      </section>

      <section className="av-phone-tracker-relationship" data-role="tracker-relationship">
        <div className="av-phone-tracker-relationship__top">
          <span>Core × Lately</span>
          <b>{prettyLabel(relationship?.state || "forming")}</b>
        </div>
        <div className="av-phone-tracker-relationship__meter" aria-hidden>
          <i style={{ inlineSize: pct(alignment) }} />
        </div>
        <small>Alignment {pct(alignment)}{relationship?.driftTargetLabel ? ` · leaning toward ${prettyLabel(relationship.driftTargetLabel)}` : ""}</small>
      </section>

      <section className="av-phone-tracker-card" data-role="tracker-lately">
        <h3>What you&apos;ve been into lately</h3>
        <div className="av-phone-tracker-lately__identity">
          <b>{model.latelyStatus === "ready" ? model.latelyLabel : "Forming"}</b>
          <span>{percentOrForming(model.latelyTrust)} pulse</span>
        </div>
        <p className="av-phone-tracker-card__insight">{model.latelyInsight}</p>
        {model.latelyPosts.length ? (
          <div className="av-phone-tracker-strip">
            {model.latelyPosts.map((post, idx) => (
              <PostThumb key={`lp-${post?.id || idx}`} post={post} onOpen={onOpenPost} />
            ))}
          </div>
        ) : null}
      </section>

      <section className="av-phone-tracker__chips" data-role="tracker-taste-chips">
        <h3>reading your taste as</h3>
        <div>
          {model.chips.length ? model.chips.map((chip) => <span key={chip}>{chip}</span>) : <span>forming</span>}
        </div>
      </section>
    </div>
  );
}

function PostThumb({ post, onOpen }) {
  const image = post?.image || post?.mediaUrl || null;
  const title = post?.topAestheticLabel || post?.topAestheticId || post?.caption || "Recommended";
  return (
    <button type="button" className="av-phone-tracker-thumb" onClick={() => onOpen?.(post)} disabled={!post?.id && !post?.postId}>
      {image ? <img src={image} alt={title} loading="lazy" /> : <span className="av-phone-tracker-thumb__fallback">{String(title).charAt(0)}</span>}
      <div className="av-phone-tracker-thumb__overlay">
        <strong>{title}</strong>
        {post?.score != null ? <em>{pct(post.score)}</em> : null}
      </div>
    </button>
  );
}

function TimelineLane({ title, lane, points, selected, onSelect, emptyHint }) {
  const safe = Array.isArray(points) ? points : [];
  return (
    <section className="av-phone-tracker-card" data-role={`tracker-timeline-${lane}`}>
      <div className="av-phone-tracker-card__head">
        <h3>{title}</h3>
        <span>{safe.length ? `${safe.length} checkpoints` : "No checkpoints yet"}</span>
      </div>
      {safe.length ? (
        <>
          <div className="av-phone-tracker-timeline">
            {safe.map((pt, idx) => {
              const ready = ["ready", "formed", "stable"].includes(String(pt?.status || "").toLowerCase());
              const active = pt === selected;
              return (
                <button
                  key={`tl-${lane}-${idx}`}
                  type="button"
                  className="av-phone-tracker-node"
                  data-active={active ? "true" : "false"}
                  data-ready={ready ? "true" : "false"}
                  onClick={() => onSelect?.(idx)}
                >
                  <i />
                  <span>{formatDay(pt?.at || pt?.dayKey)}</span>
                  <strong>{prettyLabel(pt?.label || "Forming")}</strong>
                  <em>{pct(timelineTrustForPoint(pt, lane))}</em>
                </button>
              );
            })}
          </div>
          {selected ? (
            <div className="av-phone-tracker-node__detail">
              <div>
                <span>Status</span>
                <b>{statusDisplayLabel(selected?.status || "forming")}</b>
              </div>
              <div>
                <span>Trust</span>
                <b>{pct(timelineTrustForPoint(selected, lane))}</b>
              </div>
            </div>
          ) : null}
        </>
      ) : (
        <p className="av-phone-tracker-card__empty">{emptyHint}</p>
      )}
    </section>
  );
}

function PeopleGroup({ title, lane, people, emptyText, onOpen }) {
  const safe = Array.isArray(people) ? people : [];
  return (
    <section className="av-phone-tracker-card" data-role={`tracker-people-${lane}`}>
      <h3>{title}</h3>
      {safe.length ? (
        <div className="av-phone-tracker-people">
          {safe.map((user) => {
            const pfp = safeUrl(user?.pfp || user?.profiledata?.pfp || "");
            return (
              <button
                key={`person-${lane}-${user?.subAccId}`}
                type="button"
                className="av-phone-tracker-person"
                onClick={() => onOpen?.(user?.subAccId)}
                disabled={!user?.subAccId}
              >
                <span className="av-phone-tracker-person__avatar">
                  {pfp ? <img src={pfp} alt="" loading="lazy" /> : <span>{String(user?.displayName || "U").charAt(0)}</span>}
                </span>
                <span className="av-phone-tracker-person__body">
                  <strong>{user?.displayName || "User"}</strong>
                  <small>@{user?.username || "user"}</small>
                  <em>{describeUserReason(user, lane)}</em>
                </span>
                {user?.similarity != null ? <span className="av-phone-tracker-person__score">{pct(user.similarity)}</span> : null}
              </button>
            );
          })}
        </div>
      ) : (
        <p className="av-phone-tracker-card__empty">{emptyText}</p>
      )}
    </section>
  );
}

function RecLane({ title, lane, boards, posts, creators, onOpenPost, onOpenBoard, onOpenCreator }) {
  const safeBoards = Array.isArray(boards) ? boards : [];
  const safePosts = Array.isArray(posts) ? posts : [];
  const safeCreators = Array.isArray(creators) ? creators : [];
  const empty = !safeBoards.length && !safePosts.length && !safeCreators.length;
  return (
    <section className="av-phone-tracker-card" data-role={`tracker-recs-${lane}`}>
      <h3>{title}</h3>
      {empty ? (
        <p className="av-phone-tracker-card__empty">This rail fills as the recommendation pool updates.</p>
      ) : (
        <>
          {safeBoards.length ? (
            <div className="av-phone-tracker-rec">
              <span className="av-phone-tracker-rec__label">Boards</span>
              <div className="av-phone-tracker-strip">
                {safeBoards.map((board, idx) => (
                  <button
                    key={`board-${board?.id || idx}`}
                    type="button"
                    className="av-phone-tracker-thumb"
                    onClick={() => onOpenBoard?.(board)}
                    disabled={!board?.subAccId}
                  >
                    {board?.displayImageUrl ? <img src={board.displayImageUrl} alt={`${board?.name || "Recommended board"} cover`} loading="lazy" /> : <span className="av-phone-tracker-thumb__fallback">{String(board?.name || "B").charAt(0)}</span>}
                    <div className="av-phone-tracker-thumb__overlay">
                      <strong>{board?.name || "Board"}</strong>
                      {board?.score != null ? <em>{pct(board.score)}</em> : null}
                    </div>
                  </button>
                ))}
              </div>
            </div>
          ) : null}

          {safePosts.length ? (
            <div className="av-phone-tracker-rec">
              <span className="av-phone-tracker-rec__label">Content</span>
              <div className="av-phone-tracker-strip">
                {safePosts.map((post, idx) => (
                  <PostThumb key={`rec-post-${post?.id || idx}`} post={post} onOpen={onOpenPost} />
                ))}
              </div>
            </div>
          ) : null}

          {safeCreators.length ? (
            <div className="av-phone-tracker-rec">
              <span className="av-phone-tracker-rec__label">Creators</span>
              <div className="av-phone-tracker-people">
                {safeCreators.map((user) => {
                  const pfp = safeUrl(user?.pfp || user?.profiledata?.pfp || "");
                  return (
                    <button
                      key={`creator-${lane}-${user?.subAccId}`}
                      type="button"
                      className="av-phone-tracker-person"
                      onClick={() => onOpenCreator?.(user?.subAccId)}
                      disabled={!user?.subAccId}
                    >
                      <span className="av-phone-tracker-person__avatar">
                        {pfp ? <img src={pfp} alt="" loading="lazy" /> : <span>{String(user?.displayName || "U").charAt(0)}</span>}
                      </span>
                      <span className="av-phone-tracker-person__body">
                        <strong>{user?.displayName || "User"}</strong>
                        <small>@{user?.username || "user"}</small>
                        <em>{describeUserReason(user, lane)}</em>
                      </span>
                      {user?.similarity != null ? <span className="av-phone-tracker-person__score">{pct(user.similarity)}</span> : null}
                    </button>
                  );
                })}
              </div>
            </div>
          ) : null}
        </>
      )}
    </section>
  );
}

function LockedPanel({ label }) {
  return (
    <div className="av-phone-tracker__locked" data-role="tracker-locked">
      <span className="av-phone-tracker__lockGlyph"><Lock size={20} /></span>
      <h3>{label} unlocking</h3>
      <p>Keep interacting with your feed to build your core aesthetic. This surface opens once your core identity is formed.</p>
    </div>
  );
}

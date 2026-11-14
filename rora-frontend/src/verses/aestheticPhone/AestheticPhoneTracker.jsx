import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { projectTrackerSnapshot } from "../trackerStore.js";
import { useAestheticTracker } from "../useAestheticTracker.js";
import { buildTrackerDisplay, trackerSectionState } from "../aestheticTrackerDisplay.js";
import {
  ArrowLeft,
  Clock,
  Compass,
  Lock,
  Send,
  Sparkles,
  Users,
} from "lucide-react";
import { normalizeVerseAvailabilityKey } from "../../main/utils/verseAvailability.js";
import useProfilePullRefresh from "../../main/mobile/useProfilePullRefresh.js";
import { prefersReducedMotion } from "../../platform/motionPreference.js";
import { useVerse, useVerseRuntime } from "../../verseContext.js";
import { clampPercent, prettyLabel, safeUrl } from "./aestheticPhoneUtils.js";
import TrackerCoreCard from "./TrackerCoreCard.jsx";
import { useTrackerSectionSwipe } from "./useTrackerSectionSwipe.js";
import { tasteChipKey } from "../aestheticTrackerDisplay.js";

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

function uniquenessCopy(score) {
  const value = clamp01(score);
  if (value >= 0.82) return "Rare signature versus the broader verse.";
  if (value >= 0.62) return "Distinct profile versus most users here.";
  if (value >= 0.42) return "Balanced uniqueness with personal flavor.";
  if (value >= 0.24) return "Familiar style shared by many here.";
  return "Highly mainstream relative to the verse.";
}

// Display-trust formulas ported from the desktop overlay so the meters read
// identically across desktop / tablet / phone. The backend-authored
// `metrics.core.displayed` wins when the snapshot carries it.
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

// Numbers glide to their new value instead of jumping (2.2.17 item 12). With
// reduced motion they are simply shown.
function useCountUp(target, duration = 720) {
  const goal = Number.isFinite(Number(target)) ? Number(target) : 0;
  const [value, setValue] = useState(() => (prefersReducedMotion() ? goal : 0));
  const current = useRef(value);
  useEffect(() => {
    const from = current.current;
    if (prefersReducedMotion() || from === goal || typeof window === "undefined" || !window.requestAnimationFrame) {
      current.current = goal;
      setValue(goal);
      return undefined;
    }
    let frame = 0;
    const start = window.performance?.now?.() ?? Date.now();
    const step = (now) => {
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - (1 - t) ** 3;
      const next = from + (goal - from) * eased;
      current.current = next;
      setValue(next);
      if (t < 1) frame = window.requestAnimationFrame(step);
    };
    frame = window.requestAnimationFrame(step);
    return () => window.cancelAnimationFrame(frame);
  }, [duration, goal]);
  return value;
}

function CountUp({ value, suffix = "%" }) {
  const shown = useCountUp(value);
  return <>{Math.round(shown)}{suffix}</>;
}

// A bar that fills by transform (no layout work), from empty on first show.
function Fill({ fraction, className = "" }) {
  return (
    <span className={`av-phone-tracker-fill ${className}`.trim()} aria-hidden="true">
      <i style={{ "--fill": clamp01(fraction) }} />
    </span>
  );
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
  const { tracker, loading, refreshing, error, load } = useAestheticTracker({ verseType, verseId, seed: true });
  // Release 2.2.19 (owner item 2): pull down to refresh, as on the Aesthetic profile, instead of a refresh button.
  // The spinner says it; a refresh that fails keeps the saved tracker and says so in place.
  const bodyRef = useRef(null);
  // 2.2.19a: the pull is the forced read ("Try again" makes the same one): it recomputes the tracker and returns this
  // surface's details in one answer. The refresh POST answers without details, so People and For You emptied after a
  // pull until the tracker was reopened. A recompute that fails still says so in place (readTrackerResponse).
  const refresh = useCallback(() => load({ force: true }), [load]);
  const pullState = useProfilePullRefresh(bodyRef, {
    enabled: Boolean(tracker), refresh, scope: `${verseType}:${verseId ?? ""}`,
    canStart: !loading && !refreshing,
  });
  const pullSpinning = pullState === "refreshing";
  const [activeTab, setActiveTab] = useState("aesthetic");
  const [tabEnter, setTabEnter] = useState(null);
  const [selectedCore, setSelectedCore] = useState(null);
  const [selectedLately, setSelectedLately] = useState(null);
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

    // One reading of the snapshot for the hero, the tabs and the profile tag.
    const display = buildTrackerDisplay(snapshot);

    const coreStatus = core?.status || snapshot?.status || "forming";
    const coreStability = coreBlock?.stabilityStatus || core?.signals?.evolutionStatus || "forming";
    const coreInteractions = Number(core?.stats?.interactionCount ?? snapshot?.stats?.interactionCount ?? 0);
    const coreRawConfidence = clamp01(coreBlock?.confidence ?? coreIdentity?.confidence ?? 0);
    const coreTrust = display.coreDisplayed != null
      ? clamp01(display.coreDisplayed / 100)
      : coreConfidenceForDisplay({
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

    // 2.2.19: one chip per aesthetic. An id and its label ("softgirl", "Soft Girl") are the same aesthetic, so they
    // collapse to one chip that reads as the label (they showed as two on the A16).
    const chipByKey = new Map();
    [
      coreIdentity?.label,
      coreIdentity?.primaryAestheticId,
      latelyIdentity?.label,
      latelyIdentity?.primaryAestheticId,
      ...(Array.isArray(coreIdentity?.topAesthetics) ? coreIdentity.topAesthetics : []),
    ].forEach((entry) => {
      const raw = typeof entry === "string" ? entry : (entry?.label || entry?.id || entry?.aestheticId || "");
      const chip = tasteChipKey(raw);
      if (chip && !chipByKey.has(chip.key)) chipByKey.set(chip.key, chip.label);
    });
    const chips = [...chipByKey.values()];

    // 2.2.19 (owner item 4): "Lately: Scene Queen" over posts of other aesthetics read as a misreading. Posts of the
    // lately aesthetic come first, and when there are enough of them only they show (the server now chooses them
    // this way too); otherwise the nearest posts fill in after them.
    const latelyKey = tasteChipKey(latelyIdentity?.primaryAestheticId || latelyIdentity?.label || "")?.key || "";
    const latelyPool = [
      ...(Array.isArray(latelyBlock?.recentPosts) ? latelyBlock.recentPosts : []),
      ...(Array.isArray(recs?.lately?.posts) ? recs.lately.posts : []),
    ].filter((post, index, all) => {
      const id = post?.id ?? post?.postId;
      return id == null || all.findIndex((other) => (other?.id ?? other?.postId) === id) === index;
    });
    const matchesLately = (post) => Boolean(latelyKey)
      && tasteChipKey(post?.topAestheticId || post?.topAestheticLabel || "")?.key === latelyKey;
    const latelyMatching = latelyPool.filter(matchesLately);
    const latelyPosts = (latelyMatching.length >= 3
      ? latelyMatching
      : [...latelyMatching, ...latelyPool.filter((post) => !matchesLately(post))]).slice(0, 6);

    return {
      display,
      details: tracker?.details || null,
      status: tracker?.status || summary?.status || coreStatus,
      coreStatus,
      latelyStatus,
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
      chips: chips.slice(0, 10),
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
      hasDetails: Boolean(details?.sections),
    };
  }, [tracker]);

  // Locked sections stay reachable: tapping one says what opens it and how
  // close the member is, instead of a disabled tab that explains nothing.
  const sectionState = useCallback(
    (key) => trackerSectionState(key, { details: model.details, readiness: model.display.readiness }),
    [model.details, model.display.readiness]
  );

  // Release 2.2.18 (owner item 2): the tab row scrolls sideways when it doesn't fit, so a chosen tab is brought into
  // view inside the island.
  const selectTrackerTab = useCallback((id, { focus = false, enter = null } = {}) => {
    setActiveTab((current) => {
      if (current !== id) {
        // The new section slides in from the side it was asked from (2.2.19 item 6); a tap picks by position.
        const from = TABS.findIndex((tab) => tab.id === current), to = TABS.findIndex((tab) => tab.id === id);
        setTabEnter(enter || (to > from ? "next" : "previous"));
      }
      return id;
    });
    window.requestAnimationFrame(() => {
      const button = document.querySelector(`[data-tracker-tab="${id}"]`);
      button?.scrollIntoView?.({ inline: "nearest", block: "nearest", behavior: prefersReducedMotion() ? "auto" : "smooth" });
      if (focus) button?.focus({ preventScroll: true });
    });
  }, []);

  const moveTrackerTab = useCallback((direction, { wrap = true, focus = true } = {}) => {
    const currentIndex = Math.max(0, TABS.findIndex((tab) => tab.id === activeTab));
    const target = currentIndex + direction;
    if (!wrap && (target < 0 || target >= TABS.length)) return false;
    const next = TABS[(target + TABS.length) % TABS.length];
    selectTrackerTab(next.id, { focus, enter: direction > 0 ? "next" : "previous" });
    return true;
  }, [activeTab, selectTrackerTab]);

  // Release 2.2.19 (owner item 6): a sideways swipe anywhere on the page moves to the next or previous section. The
  // first and last sections don't wrap; rows that scroll sideways and the back-swipe edge keep their own gesture.
  useTrackerSectionSwipe(bodyRef, {
    enabled: Boolean(tracker),
    onSwipe: (direction) => moveTrackerTab(direction, { wrap: false, focus: false }),
  });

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

  const activeSection = TABS.find((tab) => tab.id === activeTab) || TABS[0];
  const activeState = sectionState(activeSection.availKey);

  return (
    <section
      className="av-phone-fullroute av-phone-tracker"
      data-role="phone-tracker"
      data-tracker-state={model.display.state}
      style={{ "--trk-accent": model.display.accent }}
    >
      {/* Release 2.2.19 (owner item 2): Back and Share at opposite ends, both round; the page refreshes by pulling
          down, so the refresh button is gone. Share is the paper airplane (sending your aesthetic to someone). */}
      <header className="av-phone-fullroute__bar av-phone-tracker__bar">
        <button type="button" className="av-phone-fullroute__icon av-phone-tracker__barBtn" onClick={onClose} aria-label="Back to profile">
          <ArrowLeft size={20} />
        </button>
        <span>Aesthetic Tracker</span>
        <button
          type="button"
          className="av-phone-fullroute__icon av-phone-tracker__barBtn av-phone-tracker__barBtn--send"
          onClick={share}
          disabled={!trackerSubAccId}
          aria-label="Share your aesthetic"
        >
          <Send size={19} />
        </button>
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
        <div ref={bodyRef} className="av-phone-tracker__body" aria-busy={refreshing ? "true" : "false"}>
          {/* Rora Main's pull spinner, as on the Aesthetic profile (verse-aesthetic-phone.css .av-phone-pull-indicator). */}
          <div
            className={`av-phone-pull-indicator${pullSpinning ? " is-refreshing" : ""}`}
            role="status"
            aria-label={pullSpinning ? "Refreshing your tracker" : undefined}
            data-role="tracker-pull-indicator"
          >
            <span />
          </div>
          {refreshing && !pullSpinning ? (
            <div className="av-phone-tracker__refreshing" role="status">
              <span className="av-phone-tracker__refreshLine" aria-hidden="true"><i /></span>
              <span className="av-phone-tracker__srOnly">Refreshing your tracker</span>
            </div>
          ) : null}
          {error ? (
            <div className="av-phone-state is-inline" data-state="error" role="alert">
              <h3>Tracker couldn’t refresh.</h3>
              <p>{error}</p>
              <button type="button" onClick={() => load({ force: true })}>Try again</button>
            </div>
          ) : null}

          <TrackerCoreCard display={model.display} />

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
              const locked = !sectionState(tab.availKey).available;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={activeTab === tab.id}
                  aria-controls="av-phone-tracker-panel"
                  aria-label={locked ? `${tab.label}, locked` : undefined}
                  tabIndex={activeTab === tab.id ? 0 : -1}
                  data-tracker-tab={tab.id}
                  data-active={activeTab === tab.id ? "true" : "false"}
                  data-locked={locked ? "true" : "false"}
                  className="av-phone-tracker__tab"
                  onClick={() => selectTrackerTab(tab.id)}
                >
                  <tab.Icon size={15} />
                  <span>{tab.label}</span>
                  {locked ? <Lock size={11} className="av-phone-tracker__tabLock" aria-hidden="true" /> : null}
                </button>
              );
            })}
          </nav>

          <div
            id="av-phone-tracker-panel"
            key={activeTab}
            className="av-phone-tracker__panel"
            data-enter={tabEnter || undefined}
            role="tabpanel"
            tabIndex={0}
            aria-label={`${activeSection.label} section`}
          >
            {activeTab === "aesthetic" ? (
              <AestheticTab model={model} onOpenPost={openPost} />
            ) : null}

            {activeTab !== "aesthetic" && !activeState.available ? (
              <LockedPanel label={activeSection.label} state={activeState} />
            ) : null}

            {activeTab === "timeline" && activeState.available ? (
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
            ) : null}

            {activeTab === "people" && activeState.available ? (
              <div className="av-phone-tracker__sections">
                <PeopleGroup title="Core matches" lane="core" people={model.people.core} emptyText={model.people.coreEmpty} onOpen={openProfile} />
                <PeopleGroup title="Lately matches" lane="lately" people={model.people.lately} emptyText={model.people.latelyEmpty} onOpen={openProfile} />
              </div>
            ) : null}

            {activeTab === "recs" && activeState.available ? (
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
            <b><CountUp value={model.coreTrust * 100} /></b>
            <Fill fraction={model.coreTrust} />
            <em>trust calibrated</em>
          </div>
          <div className="av-phone-tracker-signal">
            <span>Uniqueness</span>
            <b><CountUp value={model.uniqueness * 100} /></b>
            <Fill fraction={model.uniqueness} />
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
        <Fill fraction={alignment} className="av-phone-tracker-relationship__fill" />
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
        <h3>{model.display.state === "formed" ? "reading your taste as" : "your taste so far"}</h3>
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

// Release 2.2.19 (owner item 5): a person or creator is one unit, their picture with their @username under it, and
// how close they are sits above it. The units run in a row that scrolls sideways (the page swipe leaves it alone).
function PersonFace({ user, lane, onOpen }) {
  const pfp = safeUrl(user?.pfp || user?.profiledata?.pfp || "");
  const username = String(user?.username || "").trim();
  const name = String(user?.displayName || username || "User");
  const score = user?.similarity != null ? pct(user.similarity) : null;
  return (
    <button
      type="button"
      className="av-phone-tracker-face"
      onClick={() => onOpen?.(user?.subAccId)}
      disabled={!user?.subAccId}
      aria-label={`${name}${username ? `, @${username}` : ""}${score ? `, ${score} match` : ""}. ${describeUserReason(user, lane)}`}
    >
      <span className="av-phone-tracker-face__score" aria-hidden="true">{score || " "}</span>
      <span className="av-phone-tracker-face__unit" aria-hidden="true">
        <span className="av-phone-tracker-face__avatar">
          {pfp ? <img src={pfp} alt="" loading="lazy" draggable={false} /> : <span>{name.charAt(0)}</span>}
        </span>
        <span className="av-phone-tracker-face__name">{username ? `@${username}` : name}</span>
      </span>
    </button>
  );
}

function FaceRow({ users, lane, onOpen }) {
  return (
    <div className="av-phone-tracker-faces" data-hscroll="true">
      {users.map((user, index) => (
        <PersonFace key={`face-${lane}-${user?.subAccId ?? index}`} user={user} lane={lane} onOpen={onOpen} />
      ))}
    </div>
  );
}

function PeopleGroup({ title, lane, people, emptyText, onOpen }) {
  const safe = Array.isArray(people) ? people : [];
  return (
    <section className="av-phone-tracker-card" data-role={`tracker-people-${lane}`}>
      <h3>{title}</h3>
      {safe.length ? (
        <FaceRow users={safe} lane={lane} onOpen={onOpen} />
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
              <FaceRow users={safeCreators} lane={lane} onOpen={onOpenCreator} />
            </div>
          ) : null}
        </>
      )}
    </section>
  );
}

function LockedPanel({ label, state }) {
  return (
    <div className="av-phone-tracker__locked" data-role="tracker-locked">
      <span className="av-phone-tracker__lockGlyph"><Lock size={20} /></span>
      <h3>{label} opens with your core</h3>
      <p>{state.reason}</p>
      {state.progressLabel ? (
        <div className="av-phone-tracker__lockProgress">
          <Fill fraction={state.fraction} />
          <small>{state.progressLabel}</small>
        </div>
      ) : null}
      {state.hint ? <p className="av-phone-tracker__lockHint">{state.hint}</p> : null}
    </div>
  );
}

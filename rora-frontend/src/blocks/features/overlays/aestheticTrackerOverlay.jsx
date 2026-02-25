import { useEffect, useMemo, useState } from "react";
import axios from "../../../axios.jsx";
import { useVerse } from "../../../verseContext.js";
import { XI } from "../../../assets/svg.jsx";
import "../../../verse.css";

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

function coreUnlockProgress(snapshot) {
  const coreStatus = snapshot?.layers?.core?.status || snapshot?.status || "forming";
  if (coreStatus === "ready") return 100;

  const confidence = clamp01(snapshot?.layers?.core?.identity?.confidence ?? snapshot?.identity?.confidence ?? 0);
  const interactions = Number(
    snapshot?.layers?.core?.stats?.interactionCount ??
      snapshot?.stats?.interactionCount ??
      0
  );
  const interactionSignal = clamp01(interactions / 28);
  const score = Math.max(confidence, interactionSignal * 0.9);
  return Math.round(Math.min(95, Math.max(6, score * 100)));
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

function BlendBar({ blend = [] }) {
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
          <div className="atrkV3ov__blendTrack">
            <div className="atrkV3ov__blendFill" style={{ width: pct(b.share) }} />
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
}) {
  const safe = Array.isArray(points) ? points : [];
  const selected =
    safe.find((pt, idx) => timelinePointKey(pt, idx) === selectedKey) ||
    safe[safe.length - 1] ||
    null;

  return (
    <div className="atrkV3ov__laneCard">
      <div className="atrkV3ov__laneHead">
        <div className="atrkV3ov__sectionTitle">{title}</div>
        <div className="atrkV3ov__tiny">{safe.length ? `${safe.length} checkpoints` : "No checkpoints yet"}</div>
      </div>

      {safe.length ? (
        <div className="atrkV3ov__laneWrap">
          <div className="atrkV3ov__laneLine" aria-hidden />
          <div className="atrkV3ov__laneScroller">
            {safe.map((pt, idx) => {
              const key = timelinePointKey(pt, idx);
              const isActive = key === selectedKey;
              const ready = String(pt?.status || "forming") === "ready";
              return (
                <button
                  type="button"
                  key={key}
                  className={`atrkV3ov__node ${isActive ? "is-active" : ""} ${ready ? "is-ready" : "is-forming"} ${lane === "lately" ? "is-lately" : ""}`}
                  onClick={() => onSelect?.(key)}
                >
                  <span className="atrkV3ov__nodeDot" />
                  <span className="atrkV3ov__nodeDay">{formatDay(pt?.at || pt?.dayKey)}</span>
                  <span className="atrkV3ov__nodeLabel">{pt?.label || "Forming"}</span>
                  <span className="atrkV3ov__nodeSub">
                    {lane === "lately" ? pct(pt?.confidence || 0) : String(pt?.status || "forming")}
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
          <div className="atrkV3ov__laneDetailBody">
            <span>Status: {selected?.status || "forming"}</span>
            <span>Confidence: {pct(selected?.confidence || 0)}</span>
            {selected?.driftTargetLabel ? <span>Drift target: {selected.driftTargetLabel}</span> : null}
            {selected?.note ? <span>{selected.note}</span> : null}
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
      onClick={() => onOpenOwner?.(board?.subAccId)}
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
          <span>{post?.source === "fallback_self_pool" ? "fallback pool" : "community pool"}</span>
        </div>
      </div>
    </button>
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

function LockedSection({ section, snapshot, label = "Section" }) {
  const progress = coreUnlockProgress(snapshot);
  return (
    <div className="atrkV3ov__lockedSection">
      <div className="atrkV3ov__lockedVisual" aria-hidden>
        <div className="atrkV3ov__lockOrbit" />
        <div className="atrkV3ov__lockRing" style={{ "--atrk-unlock-deg": `${progress * 3.6}deg` }}>
          <div className="atrkV3ov__lockCore">
            <LockMiniIcon className="atrkV3ov__lockGlyph" />
            <span>{progress}%</span>
          </div>
        </div>
      </div>
      <div className="atrkV3ov__lockedTitle">{label} Unlocking</div>
      <div className="atrkV3ov__lockedProgressText">
        Build your core identity to unlock this surface.
      </div>
      <div className="atrkV3ov__lockedProgressTrack" aria-hidden>
        <span style={{ width: `${progress}%` }} />
      </div>
      <div className="atrkV3ov__lockedReason">{section?.lockedReason || "This section unlocks once your core aesthetic is ready."}</div>
      <div className="atrkV3ov__lockedHint">{section?.lockedHint || "Keep interacting with the feed."}</div>
    </div>
  );
}

function TrackerOverlaySkeleton() {
  return (
    <div className="atrkOverlay__body atrkV3ov__body">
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

export default function AestheticTrackerOverlay({ verseType = "aesthetics" }) {
  const { emitIntent } = useVerse();
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [tracker, setTracker] = useState(null);
  const [stale, setStale] = useState(false);
  const [activeSection, setActiveSection] = useState("aesthetic");
  const [coreExpanded, setCoreExpanded] = useState(true);
  const [selectedCorePoint, setSelectedCorePoint] = useState(null);
  const [selectedLatelyPoint, setSelectedLatelyPoint] = useState(null);
  const [repLoaded, setRepLoaded] = useState({});
  const [contentEpoch, setContentEpoch] = useState(0);

  const fetchTracker = async ({ force = false } = {}) => {
    setError("");
    if (force) setRefreshing(true);
    else setLoading(true);

    try {
      const res = await axios.get("/verses/aesthetic/tracker", {
        params: {
          verseType,
          detail: 1,
          forceRefresh: force ? 1 : 0,
          timezone: getLocalTimeZone(),
        },
      });
      setTracker(res.data?.tracker || null);
      setStale(Boolean(res.data?.stale));
      setContentEpoch((cur) => cur + 1);
    } catch (_) {
      setError("Could not load tracker details right now.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    fetchTracker({ force: false });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const snapshot = tracker?.snapshot || null;
  const details = tracker?.details || null;
  const sections = details?.sections || {};
  const coreLayer = snapshot?.layers?.core || null;
  const latelyLayer = snapshot?.layers?.lately || null;
  const relationship = snapshot?.layers?.relationship || null;

  const avail = details?.sectionAvailability || {};

  const coreBlock = sections?.yourAesthetic?.core || null;
  const latelyBlock = sections?.yourAesthetic?.lately || null;
  const evolution = sections?.evolution || null;
  const people = sections?.people || null;
  const recs = sections?.recommendations || null;

  const coreTimeline = evolution?.coreTimeline || snapshot?.timelines?.core || [];
  const latelyTimeline = evolution?.latelyTimeline || snapshot?.timelines?.lately || [];
  const representativeImages = (coreBlock?.representativeImages || []).slice(0, 3);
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

  const theme = snapshot?.theme || {
    bg: "#12151a",
    border: "#3d4757",
    accent: "#9cb5d8",
  };

  const title = useMemo(() => {
    const core = identityLabel(coreLayer?.identity || snapshot?.identity || null);
    const lately = identityLabel(latelyLayer?.identity || null);
    if ((latelyLayer?.status || "forming") === "ready") return `${core} · Lately ${lately}`;
    return core;
  }, [coreLayer, latelyLayer, snapshot]);

  const tabs = [
    { id: "aesthetic", label: "Your Aesthetic", availKey: "yourAesthetic" },
    { id: "timeline", label: "Evolution / Timeline", availKey: "evolution" },
    { id: "people", label: "Meet Like-Minded People", availKey: "people" },
    { id: "recs", label: "Stuff You Might Be Into", availKey: "recommendations" },
  ];

  const isSectionLocked = (availKey) => {
    const a = avail[availKey];
    return a && a.available === false;
  };

  const openUserProfile = (userOrSubAccId) => {
    const subAccId =
      typeof userOrSubAccId === "object"
        ? userOrSubAccId?.subAccId
        : userOrSubAccId;
    if (!subAccId) return;
    emitIntent({
      type: "OPEN_PROFILE",
      from: "AestheticTrackerOverlay",
      payload: { userId: subAccId },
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
      className="atrkOverlay atrkOverlay--v3"
      style={{
        "--atrk-bg": theme.bg,
        "--atrk-border": theme.border,
        "--atrk-accent": theme.accent,
      }}
    >
      <div className="atrkOverlay__top atrkV3ov__top">
        <div className="atrkV3ov__heroAura" aria-hidden />
        <div>
          <div className="atrkOverlay__kicker">Aesthetic Tracker V2</div>
          <div className="atrkOverlay__title">{title}</div>
          <div className="atrkV3ov__subtitle">
            {snapshot?.widget?.subline || "Your taste mirror updates as you move through the verse."}
          </div>
          <div className="atrkV3ov__topChips">
            <span>{snapshot?.widget?.eventType?.replace(/_/g, " ") || "tracker update"}</span>
            <span>{relationship?.state || "forming"}</span>
            <span>{stale ? "updating" : "fresh snapshot"}</span>
          </div>
        </div>
        <div className="atrkOverlay__topActions">
          <button
            type="button"
            className="atrkOverlay__refresh"
            onClick={() => fetchTracker({ force: true })}
            disabled={refreshing}
          >
            {refreshing ? (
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
            aria-label="Close"
          >
            <XI size={18} />
          </button>
        </div>
      </div>

      <div className="atrkOverlay__tabs atrkV3ov__tabs" role="tablist">
        {tabs.map((tab) => {
          const locked = isSectionLocked(tab.availKey);
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={activeSection === tab.id}
              aria-disabled={locked}
              className={`atrkOverlay__tab ${activeSection === tab.id ? "is-active" : ""} ${locked ? "is-locked" : ""}`}
              onClick={locked ? undefined : () => setActiveSection(tab.id)}
            >
              {tab.label}
              {locked ? <LockMiniIcon className="atrkV3ov__lockIcon" /> : null}
            </button>
          );
        })}
      </div>

      {loading ? <TrackerOverlaySkeleton /> : null}
      {!loading && error ? <div className="atrkOverlay__error">{error}</div> : null}

      {!loading && !error ? (
        <div className="atrkOverlay__body atrkV3ov__body">
          <div className="atrkV3ov__panelStage" key={`${activeSection}:${contentEpoch}`}>
          {activeSection === "aesthetic" ? (
            <section className="atrkV3ov__sectionGrid">
              <div className="atrkV3ov__heroCard">
                <div className="atrkV3ov__heroHead">
                  <div className="atrkV3ov__sectionTitle">Core Aesthetic</div>
                  <button type="button" className="atrkV3ov__inlineBtn" onClick={() => setCoreExpanded((v) => !v)}>
                    {coreExpanded ? "Collapse" : "Expand"}
                  </button>
                </div>
                <div className="atrkV3ov__heroIdentity">
                  {(coreLayer?.status || snapshot?.status) === "ready"
                    ? `Your core aesthetic is ${identityLabel(coreLayer?.identity || snapshot?.identity)}`
                    : "Your core aesthetic is still forming"}
                </div>
                <div className="atrkV3ov__heroStats">
                  <span>Confidence {pct(coreBlock?.confidence || coreLayer?.identity?.confidence)}</span>
                  <span>Distinctive {pct(coreBlock?.distinctiveness)}</span>
                  <span>{coreBlock?.stabilityStatus || coreLayer?.signals?.evolutionStatus || "forming"}</span>
                </div>
                <BlendBar blend={coreLayer?.identity?.blend || coreBlock?.identity?.blend || []} />

                {coreExpanded ? (
                  <>
                    <div className="atrkV3ov__repGrid">
                      {representativeImages.map((img, idx) => {
                        const key = `${idx}:${img}`;
                        const loaded = !!repLoaded[key];
                        return (
                        <div key={`rep-${idx}`} className={`atrkV3ov__repItem ${loaded ? "is-loaded" : ""}`}>
                          {!loaded ? <div className="atrkV3ov__repSkeleton" aria-hidden /> : null}
                          <img
                            src={img}
                            alt=""
                            loading="lazy"
                            onLoad={() => setRepLoaded((prev) => ({ ...prev, [key]: true }))}
                            onError={() => setRepLoaded((prev) => ({ ...prev, [key]: true }))}
                          />
                        </div>
                      )})}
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
                    <div className="atrkV3ov__insightGrid">
                      {(coreBlock?.insightCards || []).slice(0, 6).map((text, idx) => (
                        <div key={`ins-${idx}`} className="atrkV3ov__insight">{text}</div>
                      ))}
                    </div>
                  </>
                ) : null}
              </div>

              <div className="atrkV3ov__latelyCard">
                <div className="atrkV3ov__sectionTitle">What You&apos;ve Been Into Lately</div>
                <div className="atrkV3ov__latelyIdentity">
                  {(latelyLayer?.status || "forming") === "ready"
                    ? identityLabel(latelyLayer?.identity)
                    : "Lately signal still forming"}
                </div>
                <div className="atrkV3ov__latelyInsight">
                  {latelyBlock?.insight || "Interact with a few more posts to sharpen your current pulse."}
                </div>
                <BlendBar blend={latelyLayer?.identity?.blend || latelyBlock?.identity?.blend || []} />
                <div className="atrkV3ov__postRail">
                  {(latelyBlock?.recentPosts || []).slice(0, 4).map((p) => (
                    <PostCard key={`lately-recent-${p.id}`} post={p} lane="lately" onOpenPost={openPost} />
                  ))}
                  {!latelyBlock?.recentPosts?.length ? (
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
            isSectionLocked("evolution") ? (
              <LockedSection section={avail.evolution} snapshot={snapshot} label="Timeline" />
            ) : (
              <section className="atrkV3ov__sectionGrid">
                <TimelineLane
                  title="Core Timeline"
                  points={coreTimeline}
                  selectedKey={selectedCorePoint}
                  onSelect={setSelectedCorePoint}
                  emptyHint="Core checkpoints appear as your long-term identity settles."
                  lane="core"
                />
                <TimelineLane
                  title="Lately Timeline"
                  points={latelyTimeline}
                  selectedKey={selectedLatelyPoint}
                  onSelect={setSelectedLatelyPoint}
                  emptyHint="Recent pulse points appear from day-to-day interactions."
                  lane="lately"
                />
                <div className="atrkV3ov__relationshipCard">
                  <div className="atrkV3ov__sectionTitle">Relationship Signal</div>
                  <div className="atrkV3ov__relationshipTop">
                    <strong>{relationship?.state || "forming"}</strong>
                    <span>Alignment {pct(relationship?.alignment || 0)}</span>
                  </div>
                  <div className="atrkV3ov__relationshipBody">
                    {relationship?.driftTargetLabel
                      ? `Recent behavior is leaning toward ${relationship.driftTargetLabel}.`
                      : evolution?.coreDriftNote || "No strong drift signal right now."}
                  </div>
                </div>
              </section>
            )
          ) : null}

          {activeSection === "people" ? (
            isSectionLocked("people") ? (
              <LockedSection section={avail.people} snapshot={snapshot} label="People Discovery" />
            ) : (
              <section className="atrkV3ov__sectionGrid">
                <div className="atrkV3ov__peopleCard">
                  <div className="atrkV3ov__sectionTitle">Core Matches</div>
                  <div className="atrkV3ov__peopleList">
                    {(people?.core?.matches || []).map((u) => (
                      <UserCard key={`core-user-${u.subAccId}`} user={u} lane="core" onOpen={openUserProfile} />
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
                  <div className="atrkV3ov__peopleList">
                    {(people?.lately?.matches || []).map((u) => (
                      <UserCard key={`lately-user-${u.subAccId}`} user={u} lane="lately" onOpen={openUserProfile} />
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
            )
          ) : null}

          {activeSection === "recs" ? (
            isSectionLocked("recommendations") ? (
              <LockedSection section={avail.recommendations} snapshot={snapshot} label="Recommendations" />
            ) : (
              <section className="atrkV3ov__sectionGrid">
                <div className="atrkV3ov__recCard">
                  <div className="atrkV3ov__sectionTitle">Core Recommendations</div>
                  <div className="atrkV3ov__sourceNote">
                    Source: {recs?.meta?.postPoolSource?.core || "community pool"}
                  </div>
                  <div className="atrkV3ov__subTitle">Boards</div>
                  <div className="atrkV3ov__boardList">
                    {(recs?.core?.boards || []).map((b) => (
                      <BoardCard key={`core-board-${b.id}`} board={b} lane="core" onOpenOwner={openUserProfile} />
                    ))}
                  </div>
                  <div className="atrkV3ov__subTitle">Content</div>
                  <div className="atrkV3ov__postRail">
                    {(recs?.core?.posts || []).map((p) => (
                      <PostCard key={`core-post-${p.id}`} post={p} lane="core" onOpenPost={openPost} />
                    ))}
                  </div>
                  <div className="atrkV3ov__subTitle">Creators</div>
                  <div className="atrkV3ov__peopleList">
                    {(recs?.core?.creators || []).map((u) => (
                      <UserCard key={`core-creator-${u.subAccId}`} user={u} lane="core" onOpen={openUserProfile} />
                    ))}
                  </div>
                </div>

                <div className="atrkV3ov__recCard">
                  <div className="atrkV3ov__sectionTitle">Lately Recommendations</div>
                  <div className="atrkV3ov__sourceNote">
                    Source: {recs?.meta?.postPoolSource?.lately || "community pool"}
                  </div>
                  <div className="atrkV3ov__subTitle">Boards</div>
                  <div className="atrkV3ov__boardList">
                    {(recs?.lately?.boards || []).map((b) => (
                      <BoardCard key={`lately-board-${b.id}`} board={b} lane="lately" onOpenOwner={openUserProfile} />
                    ))}
                  </div>
                  <div className="atrkV3ov__subTitle">Content</div>
                  <div className="atrkV3ov__postRail">
                    {(recs?.lately?.posts || []).map((p) => (
                      <PostCard key={`lately-post-${p.id}`} post={p} lane="lately" onOpenPost={openPost} />
                    ))}
                  </div>
                  <div className="atrkV3ov__subTitle">Creators</div>
                  <div className="atrkV3ov__peopleList">
                    {(recs?.lately?.creators || []).map((u) => (
                      <UserCard key={`lately-creator-${u.subAccId}`} user={u} lane="lately" onOpen={openUserProfile} />
                    ))}
                  </div>
                </div>
              </section>
            )
          ) : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}

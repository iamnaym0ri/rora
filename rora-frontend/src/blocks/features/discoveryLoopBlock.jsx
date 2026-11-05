import { postMediaView } from '../../main/contracts/postAdmission.js';
import VersePostNotice from '../../verses/VersePostNotice.jsx';
import useAuthoredPosts from '../../verses/useAuthoredPosts.js';
// DISCOVERY LOOP — media_social.discovery_loop recipe surface ("The Signal
// Room"). PHASE 3 Frontend Product Surface.
//
// A dark, screen-lit, media-first discovery surface. The loop is tune → surface
// → open → signal → revisit. This is a full-bleed, self-contained recipe surface
// (Verse.jsx renders it chrome-less via SELF_VERSE_BLEED_BLOCKS). It owns its own
// top CONSOLE (identity + broadcast TUNER of transparent lanes), a left CHANNEL
// rail (identity, quick stats, owner compose, setup), a media MOSAIC of signal
// tiles, a right SIGNAL rail ("How this loop ranks" + tag cloud + prompt
// summary), a MEDIA DETAIL view, a media COMPOSER, and mobile chrome. It is NOT
// a generic feed with teal paint, NOT Reader, NOT Showcase, NOT the Atlas map,
// NOT a TikTok/Pinterest clone.
//
// Data contract it consumes (Phase 1 + Phase 2):
//   - feed posts with a top-level `discoveryLoop` projection + visibility +
//     metadata (GET /verses/feed → projectDiscoveryLoopMetadata), adapted via
//     discoveryLoopPost.js
//   - verse.library resources (Resource Core gated) for the reference shelf
//   - ui.* / data.* / behavior.* from the compiled discoveryLoop block payload
//   - currentUserRole, recipeState.setup_tasks, manifest.recipe.firstRunTasks,
//     focusPostId (share landing → Media Detail)
//
// TRANSPARENCY: every lane orders on VISIBLE facts only (owner featured/pinned,
// freshness, prompt/drop presence, visible community counters, selected tag). It
// NEVER personalizes, NEVER calls a signal/vector/adaptive endpoint, and NEVER
// says "For You"/"personalized". Resource access is always re-fetched fresh
// through Resource Core at open time — never a signed URL from metadata.

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import axios from "../../axios.jsx";
import { useVerse, useVerseManifest, useVerseRuntime } from "../../verseContext.js";
import { createVerseResourcesClient } from "../../api/verseResourcesCore.js";
import {
  storedPostText,
} from "../../main/contracts/editOutcome.js";
import {
  normalizeSignals, normalizeSignal, laneSignalsFor, readoutFor, DL_LANES,
  collectLoopTags, collectPrompts, activePrompt, relatedSignals, relativeAge,
} from "./discovery-loop/discoveryLoopPost.js";
import { Ico, MediaBadge, Signals, resolveMediaUrl } from "./discovery-loop/discoveryLoopKit.jsx";
import {
  createSignalEmitter, fetchViewerSuppressions, suppressionKey,
} from "./discovery-loop/discoveryLoopSignals.js";
import DiscoveryLoopDetail from "./discovery-loop/DiscoveryLoopDetail.jsx";
import DiscoveryLoopComposer from "./discovery-loop/DiscoveryLoopComposer.jsx";
import "../../verse.css";
import "../../verse-discovery-loop.css";
import { acknowledgeRuntimeAction } from "../../commands/runtimeEventBridge.js";

const UPDATE_ENDPOINT = "/verses/aesthetic/posts/update";
const MANAGER_ROLES = new Set(["owner", "admin", "cohost", "co_host", "co-host", "host", "steward", "mod", "moderator", "curator"]);
const isManagerRole = (role) => MANAGER_ROLES.has(String(role || "").trim().toLowerCase());
const resType = (r) => String(r?.resource_type || r?.resourceType || "file").toLowerCase();

// Resend the post's existing media on a metadata-only update so a feature/pin
// toggle never blanks a cover (the update endpoint rebuilds media from mediaMeta).
function preserveMediaMeta(signal) {
  const raw = signal?.rawPost?.media;
  if (Array.isArray(raw) && raw.some((m) => m && m.url)) return raw.filter((m) => m && m.url);
  const urls = Array.isArray(signal?.mediaUrls) ? signal.mediaUrls : [];
  return urls.filter(Boolean).map((url, i) => ({ url, kind: "image", isCover: i === 0 }));
}

// Viewport → design-spec breakpoint (tablet ≤980px, phone ≤599.98px).
function useLoopBreakpoint() {
  const read = () => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return "desktop";
    if (window.matchMedia("(max-width: 599.98px)").matches) return "phone";
    if (window.matchMedia("(max-width: 980px)").matches) return "tablet";
    return "desktop";
  };
  const [bp, setBp] = useState(read);
  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return undefined;
    const phone = window.matchMedia("(max-width: 599.98px)");
    const tablet = window.matchMedia("(max-width: 980px)");
    const onChange = () => setBp(read());
    phone.addEventListener("change", onChange);
    tablet.addEventListener("change", onChange);
    return () => { phone.removeEventListener("change", onChange); tablet.removeEventListener("change", onChange); };
  }, []);
  return bp;
}

const LANE_BLURB = {
  discover: "Owner picks first, then the strongest visible signals, then fresh.",
  featured: "Only posts the owner featured or pinned.",
  fresh: "Newest posts first.",
  prompt: "Posts tagged to a prompt or drop.",
  signals: "Ordered by visible likes, comments, saves, shares and views.",
  tags: "Filtered by the tag you pick — recency within the tag.",
};

// ── SIGNAL TILE ─────────────────────────────────────────────────────────────
function SignalTile({ signal: s, laneKey, tag, owner, onOpen, onShare, onTogglePin, onToggleFeature }) {
  const [imgFailed, setImgFailed] = useState(false);
  const cover = s.coverUrl ? resolveMediaUrl(s.coverUrl) : "";
  const isVideo = s.mediaType === "video";
  const showImg = s.hasMedia && cover && !imgFailed;
  const readout = readoutFor(s, laneKey, tag);
  const interest = (s.interestTags.length ? s.interestTags : s.tags).slice(0, 3);
  return (
    <button type="button" className={`dl-tile ${s.featured ? "feat" : ""} ${showImg ? "" : "textfirst"}`} onClick={() => onOpen(s)}>
      <span className="well">
        {showImg ? (
          <>
            <img src={cover} alt="" loading="lazy" onError={() => setImgFailed(true)} />
            {isVideo ? <span className="dl-play"><Ico name="play" size={20} /></span> : null}
          </>
        ) : (
          <span className="q"><span className="qi">“</span>{s.caption || s.title || "Untitled signal"}</span>
        )}
        <span className="badges">
          <MediaBadge type={s.mediaType} />
          <span className="sp" />
          {s.pinned ? <span className="dl-featmark pin"><Ico name="pin" size={11} />Pin</span>
            : s.featured ? <span className="dl-featmark"><Ico name="star" size={11} />Feat</span> : null}
        </span>
      </span>

      <span className="dl-tbody">
        {s.title ? <span className="tt">{s.title}</span> : null}
        {s.caption && (s.title || s.hasMedia) ? <span className="cap">{s.caption}</span> : null}
        {(s.promptLabel || s.dropLabel) ? (
          <span className="dl-tprompt"><Ico name="radar" size={10} /><span className="lbl">{s.promptLabel || s.dropLabel}</span></span>
        ) : null}
        {interest.length ? (
          <span className="dl-tags">
            {interest.map((t) => <span key={t} className="dl-tag">#{t}</span>)}
          </span>
        ) : null}
        <span className="dl-readout"><span className="rd" />{readout}</span>
      </span>

      <span className="dl-sigbar" onClick={(e) => e.stopPropagation()}>
        <Signals counts={s.counts} />
        <span className="spacer" />
        {owner ? (
          <span className="dl-owncta">
            <span
              role="button"
              tabIndex={0}
              aria-label={s.featured ? "Unfeature this post" : "Feature this post"}
              title={s.featured ? "Unfeature" : "Feature"}
              className={`dl-ochip ${s.featured ? "on" : ""}`}
              onClick={(e) => { e.stopPropagation(); onToggleFeature && onToggleFeature(s); }}
              onKeyDown={(e) => { if (e.key === "Enter") { e.stopPropagation(); onToggleFeature && onToggleFeature(s); } }}
            ><Ico name="star" size={12} /></span>
            <span
              role="button"
              tabIndex={0}
              aria-label={s.pinned ? "Unpin this post" : "Pin this post"}
              title={s.pinned ? "Unpin" : "Pin"}
              className={`dl-ochip pin ${s.pinned ? "on" : ""}`}
              onClick={(e) => { e.stopPropagation(); onTogglePin && onTogglePin(s); }}
              onKeyDown={(e) => { if (e.key === "Enter") { e.stopPropagation(); onTogglePin && onTogglePin(s); } }}
            ><Ico name="pin" size={12} /></span>
          </span>
        ) : (
          <span role="button" tabIndex={0} aria-label="Share this post" title="Share" className="dl-mini" onClick={(e) => { e.stopPropagation(); onShare && onShare(s); }} onKeyDown={(e) => { if (e.key === "Enter") { e.stopPropagation(); onShare && onShare(s); } }}>
            <Ico name="share" size={13} />
          </span>
        )}
      </span>
    </button>
  );
}

// ── "HOW THIS LOOP RANKS" (transparent factors) ─────────────────────────────
const RANK_FACTORS = [
  { icon: "star", n: "Owner featured & pinned", d: "Posts the owner marks lead the loop." },
  { icon: "clock", n: "Freshness", d: "Newer posts surface sooner." },
  { icon: "radar", n: "Prompt & drop matches", d: "Posts tied to an active prompt group together." },
  { icon: "waves", n: "Visible community signals", d: "Likes, comments, saves, shares and views you can see." },
  { icon: "hash", n: "Tags you pick", d: "Choosing a tag filters the loop to it." },
];

function HowItRanks() {
  return (
    <div className="dl-ranks">
      <div className="rh"><span className="fi" style={{ width: 26, height: 26 }}><Ico name="signal" size={14} /></span><span className="t">How this loop ranks</span></div>
      <div className="factors">
        {RANK_FACTORS.map((f) => (
          <div className="fac" key={f.n}>
            <span className="fi"><Ico name={f.icon} size={13} /></span>
            <span><span className="fn">{f.n}</span><span className="fd" style={{ display: "block" }}>{f.d}</span></span>
          </div>
        ))}
      </div>
      <p className="dl-honest">
        This loop is ordered by <b>visible loop signals and tags</b>. It doesn’t secretly personalize your feed or learn a private profile of your taste.
      </p>
    </div>
  );
}

function TagCloud({ tags, activeTag, onPick }) {
  if (!tags.length) return null;
  return (
    <div className="dl-tagcloud">
      <div className="th">Tags in this loop</div>
      <div className="cloud">
        {tags.slice(0, 22).map((t) => (
          <button type="button" key={t.tag} className={`dl-ctag ${activeTag === t.tag.toLowerCase() ? "on" : ""}`} onClick={() => onPick(t.tag)}>
            #{t.tag}<span className="n">{t.count}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

function PromptSummary({ prompts, onPick }) {
  if (!prompts.length) return null;
  return (
    <div className="dl-railprompt">
      <div className="th">Prompts & drops</div>
      {prompts.slice(0, 6).map((p) => (
        <button type="button" key={p.key} className="dl-rpitem" onClick={() => onPick(p)}>
          <span className="rpk" />
          <span className="rpl">{p.label}</span>
          <span className="rpn">{p.count}</span>
        </button>
      ))}
    </div>
  );
}

// ── loading / empty / error ─────────────────────────────────────────────────
function LoadingMosaic() {
  return (
    <div className="dl-skel" aria-hidden="true">
      <div className="sk a" /><div className="sk c" /><div className="sk b" />
      <div className="sk d" /><div className="sk a" /><div className="sk c" />
    </div>
  );
}
function LoopError({ message, onRetry }) {
  return (
    <div className="dl-error">
      <div className="ei"><Ico name="waves" size={30} /></div>
      <p>{message || "This loop couldn’t be tuned in."}</p>
      <button type="button" className="dl-btn" onClick={onRetry}><Ico name="radar" size={14} /> Try again</button>
    </div>
  );
}
function EmptyLoop({ owner, onCompose }) {
  return (
    <div className="dl-empty">
      <div className="ei"><Ico name="radio" size={28} /></div>
      <h3>{owner ? "Your loop is quiet" : "Nothing on the loop yet"}</h3>
      <p>{owner
        ? "Post the first piece of media to open the signal. Everything you add tunes into the Discover lane."
        : "This loop hasn’t broadcast anything yet. Check back soon."}</p>
      {owner ? (
        <div className="acts">
          <button type="button" className="dl-btn primary" onClick={onCompose}><Ico name="plus" size={15} /> Add media</button>
        </div>
      ) : null}
    </div>
  );
}

export default function DiscoveryLoopBlock({ verseId: verseIdProp, ui = {}, data = {}, behavior = {} }) {
  const verse = useVerse();
  const { emitIntent, currentUserRole, recipeState } = verse;
  const manifest = useVerseManifest();
  const runtime = useVerseRuntime();

  const verseId = verse.verseId ?? runtime.verseId ?? verseIdProp ?? null;
  const verseType = runtime.verseType || manifest?.verseType || data.verseType || behavior.verseType || "";
  const bp = useLoopBreakpoint();

  const managerByRole = isManagerRole(currentUserRole);

  // ── View state ────────────────────────────────────────────────────────────
  const [view, setView] = useState("loop");     // loop | detail | compose | setup
  const [lane, setLane] = useState("discover");
  const [tag, setTag] = useState(null);          // lowercased selected tag
  const [activeSignal, setActiveSignal] = useState(null);
  const [composeSeed, setComposeSeed] = useState(null);
  const [setupDismissed, setSetupDismissed] = useState(false);
  const [toast, setToast] = useState("");
  const [textNote, setTextNote] = useState(null);

  // ── Data ──────────────────────────────────────────────────────────────────
  const [serverSignals, setSignals] = useState([]);
  const authoredSignals = useAuthoredPosts({ account: runtime.userId, verseId,
    persona: runtime.subaccountId || verse.userSubAccount?.id }, serverSignals.map(item => item.rawPost));
  const projectedSignals = useMemo(() => normalizeSignals(authoredSignals).map(item =>
    item.rawPost?.composerOperationId ? item : serverSignals.find(server => server.id === item.id) || item), [authoredSignals, serverSignals]);
  const signals = useMemo(() => projectedSignals.filter(item => !postMediaView(item.rawPost).removed), [projectedSignals]);
  const removedSignals = projectedSignals.filter(item => postMediaView(item.rawPost).removed);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [resources, setResources] = useState([]);
  const [viewerCanManage, setViewerCanManage] = useState(false);
  const [pendingTasks, setPendingTasks] = useState({});

  const resourceClient = useMemo(() => createVerseResourcesClient(axios), []);
  const canManage = managerByRole || viewerCanManage;

  // Phase 4A — self-verse signal emitter (instrumentation only). Fire-and-
  // forget + client-throttled; nothing in this surface ever reads a score or
  // profile back, so the loop stays transparent. No-op without a verseId.
  const signalEmitter = useMemo(
    () => createSignalEmitter({ axios, verseId, verseType }),
    [verseId, verseType]
  );
  // Viewer-scoped durable suppression ("Hide" / "Not interested"): the keys
  // THIS viewer chose to hide — never anyone else's, never applied to others.
  const [suppressedKeys, setSuppressedKeys] = useState(() => new Set());
  const [undoTargetId, setUndoTargetId] = useState(null);

  // Capture ?focusPostId ONCE at mount, before any parent route-normalization
  // effect can strip the query string.
  const initialFocusRef = useRef(null);
  if (initialFocusRef.current === null) {
    initialFocusRef.current = typeof window !== "undefined"
      ? String(new URLSearchParams(window.location.search).get("focusPostId") || "").trim()
      : "";
  }
  const focusHandledRef = useRef("");
  const persistedSetupRef = useRef(null);
  // Kept current every render so the stable command-bridge listener can read the
  // live feed + open post without re-subscribing on every data change.
  const signalsRef = useRef([]);
  const activeSignalRef = useRef(null);

  const fetchSignals = useCallback(async () => {
    if (!verseId) return;
    setLoading(true);
    setError("");
    try {
      const res = await axios.get(behavior?.endpoint || "/verses/feed", {
        params: {
          verseId, verseType, limit: 48,
          contentFamily: behavior?.contentFamily || "image_dominant",
          layoutFamily: behavior?.layoutFamily || "masonry",
          focusMode: behavior?.focusMode || "gallery",
          sort: behavior?.sort || "latest",
        },
      });
      const items = Array.isArray(res.data?.items) ? res.data.items : [];
      setSignals(normalizeSignals(items));
    } catch (err) {
      setError(err?.response?.data?.error || "Could not load this loop.");
    } finally {
      setLoading(false);
    }
  }, [verseId, verseType, behavior?.endpoint, behavior?.contentFamily, behavior?.layoutFamily, behavior?.focusMode, behavior?.sort]);

  // verse.library — scope_type=verse with a NULL scope_id. Pass ONLY
  // { scope_type: "verse" } so the helper never serializes null as "null".
  const fetchResources = useCallback(async () => {
    if (!verseId) return;
    try {
      const out = await resourceClient.listResources(verseId, { scope_type: "verse" });
      setResources(Array.isArray(out?.resources) ? out.resources : []);
      setViewerCanManage(Boolean(out?.viewer?.viewerCanManage));
    } catch {
      // A resource-library failure is non-fatal: attachments/compose picker just
      // stay empty; the loop mosaic and detail remain fully usable.
      setResources([]);
    }
  }, [verseId, resourceClient]);

  useEffect(() => { void fetchSignals(); }, [fetchSignals]);
  useEffect(() => { void fetchResources(); }, [fetchResources]);

  useEffect(() => {
    const onResChange = () => { void fetchResources(); };
    window.addEventListener("rora:resource-changed", onResChange);
    return () => window.removeEventListener("rora:resource-changed", onResChange);
  }, [fetchResources]);

  // Load the viewer's own durable suppressions once (visitors / unapplied
  // signal tables resolve to an empty set — the loop just shows everything).
  useEffect(() => {
    if (!verseId) return undefined;
    let alive = true;
    fetchViewerSuppressions(axios, verseId).then((keys) => {
      if (alive && keys.size) setSuppressedKeys(keys);
    });
    return () => { alive = false; };
  }, [verseId]);

  // ── Derived ───────────────────────────────────────────────────────────────
  // Everything the viewer SEES derives from visibleSignals (their own hides
  // removed). Setup derivation + the command-bridge safety check keep the
  // unfiltered list — an owner's own hides must not un-complete setup tasks.
  const visibleSignals = useMemo(
    () => (suppressedKeys.size ? signals.filter((s) => !suppressedKeys.has(suppressionKey("post", s.id))) : signals),
    [signals, suppressedKeys]
  );
  const loopTags = useMemo(() => collectLoopTags(visibleSignals), [visibleSignals]);
  const prompts = useMemo(() => collectPrompts(visibleSignals), [visibleSignals]);
  const banner = useMemo(() => activePrompt(visibleSignals), [visibleSignals]);
  const laneList = useMemo(() => laneSignalsFor(visibleSignals, lane, tag), [visibleSignals, lane, tag]);

  const loopTitle = ui.title || manifest?.identity?.name || verse.verseName || "Discovery Loop";
  const recipeLabel = ui.recipeLabel || "Discovery Loop";
  const variantLabel = ui.variantLabel || data.variant?.label || "";
  const loopBlurb = ui.subtitle || ui.description || "";
  const newest = useMemo(() => {
    let t = 0;
    for (const s of visibleSignals) {
      const v = s.capturedAt ? new Date(s.capturedAt).getTime() : NaN;
      if (Number.isFinite(v) && v > t) t = v;
    }
    return t;
  }, [visibleSignals]);
  const liveAge = newest ? relativeAge(newest) : "";

  const laneCounts = useMemo(() => ({
    discover: visibleSignals.length,
    featured: visibleSignals.filter((s) => s.featured || s.pinned).length,
    fresh: visibleSignals.length,
    prompt: visibleSignals.filter((s) => s.promptKey || s.promptLabel || s.dropKey || s.dropLabel).length,
    signals: visibleSignals.filter((s) => s.signalScore > 0).length,
    tags: loopTags.length,
  }), [visibleSignals, loopTags]);

  // attached resources for the active signal (only what Resource Core released
  // for this viewer — private/unavailable ids simply aren't here).
  const attachedResources = useMemo(() => {
    if (!activeSignal) return [];
    const ids = new Set((activeSignal.resourceIds || []).map(String));
    return resources.filter((r) => ids.has(String(r.id)));
  }, [activeSignal, resources]);
  const related = useMemo(() => relatedSignals(visibleSignals, activeSignal), [visibleSignals, activeSignal]);

  // Keep the command-bridge refs current (read inside the stable window listener).
  signalsRef.current = signals;
  activeSignalRef.current = activeSignal;

  // ── Setup tasks ─────────────────────────────────────────────────────────
  const setupTasks = useMemo(() => {
    const tasks = manifest?.recipe?.firstRunTasks;
    if (Array.isArray(tasks) && tasks.length) return tasks;
    return Array.isArray(data.setupTasks) ? data.setupTasks : [];
  }, [manifest?.recipe?.firstRunTasks, data.setupTasks]);

  // Data-backed completion: TRUE only when the loop's real data satisfies it.
  const derivedSetup = useMemo(() => {
    const d = {};
    if (loopBlurb && loopBlurb.trim()) d["add-loop-description"] = true;
    if (signals.length >= 1) d["add-first-media-post"] = true;
    if (signals.some((s) => s.interestTags.length || s.tags.length)) d["choose-interest-tags"] = true;
    if (signals.some((s) => s.promptKey || s.promptLabel || s.dropKey || s.dropLabel)) d["create-first-prompt-label"] = true;
    if (signals.some((s) => s.featured || s.pinned)) d["feature-first-post"] = true;
    if (resources.length >= 1 || signals.some((s) => (s.resourceIds || []).length > 0)) d["add-first-resource"] = true;
    return d;
  }, [loopBlurb, signals, resources]);

  const setupDone = useMemo(() => {
    const map = {};
    const rows = Array.isArray(recipeState?.setup_tasks) ? recipeState.setup_tasks : [];
    for (const row of rows) {
      const key = row && (row.task_key || row.taskKey || row.key);
      if (key && (row.completed_at != null || row.completedAt != null || row.done === true)) map[key] = true;
    }
    return { ...map, ...derivedSetup, ...pendingTasks };
  }, [recipeState?.setup_tasks, derivedSetup, pendingTasks]);

  const setupTotal = setupTasks.length || 0;
  const setupComplete = setupTasks.filter((t) => setupDone[t.key || t.task_key || t.taskKey]).length;

  // ── Actions ───────────────────────────────────────────────────────────────
  const showToast = useCallback((msg) => {
    setUndoTargetId(null);
    setToast(msg);
    window.clearTimeout(showToast._t);
    showToast._t = window.setTimeout(() => { setToast(""); setUndoTargetId(null); }, 2600);
  }, []);

  // Dwell tracking for the media detail (Phase 4A). One open detail at a time;
  // the dwell flushes on back/lane-switch/next-open/unmount, clamped and
  // dropped when too short by the emitter.
  const dwellRef = useRef(null); // { postId, startedAt } while detail is open
  const endDwell = useCallback(() => {
    const d = dwellRef.current;
    dwellRef.current = null;
    if (d && d.postId) signalEmitter.dwell(d.postId, Date.now() - d.startedAt);
  }, [signalEmitter]);
  useEffect(() => endDwell, [endDwell]); // unmount cleanup — flush an open dwell

  const openSignal = useCallback((s) => {
    if (!s) return;
    endDwell();
    signalEmitter.openDetail(s.id);
    dwellRef.current = { postId: s.id, startedAt: Date.now() };
    setActiveSignal(s);
    setView("detail");
    if (typeof window !== "undefined") {
      const stage = document.querySelector(".dl-stage");
      if (stage) stage.scrollTo({ top: 0, behavior: "auto" });
    }
  }, [endDwell, signalEmitter]);

  const backToLoop = useCallback(() => {
    setView("loop");
    setActiveSignal(null);
    setComposeSeed(null);
  }, []);

  // Any exit from the detail view (back button, lane switch, phone tab, …)
  // flushes the open dwell exactly once.
  useEffect(() => {
    if (view !== "detail") endDwell();
  }, [view, endDwell]);

  const openCompose = useCallback((seed = null) => {
    if (!canManage) return;
    setComposeSeed(seed);
    setView("compose");
  }, [canManage]);

  const pickTag = useCallback((rawTag) => {
    const t = String(rawTag || "").toLowerCase();
    const selecting = tag !== t;
    if (selecting && t) signalEmitter.tagFilter(t);
    setTag(selecting ? t : null);
    setLane("tags");
    setView("loop");
  }, [tag, signalEmitter]);

  const pickPrompt = useCallback((p) => {
    if (p?.key) signalEmitter.promptOpen(p.key);
    setLane("prompt");
    setView("loop");
    showToast(`Prompt · ${p.label}`);
  }, [showToast, signalEmitter]);

  // Switch the loop to a transparent lane (used by the command bridge). Clears an
  // active tag filter for every lane except Tags and returns to the loop home.
  const goToLane = useCallback((laneKey) => {
    setLane(laneKey);
    if (laneKey !== "tags") setTag(null);
    setView("loop");
  }, []);

  const shareSignal = useCallback((s) => {
    if (!s) return;
    if (String(s.rawPost?.visibility || s.visibility || "public").toLowerCase() !== "public") {
      showToast("Only public posts can be shared.");
      return;
    }
    signalEmitter.sharePost(s.id);
    emitIntent({
      type: "SHARE_POST",
      from: "DiscoveryLoopBlock",
      payload: { postId: s.id, post: s.rawPost, verseType, title: s.title || s.caption, text: s.caption || s.promptLabel || "" },
    });
  }, [emitIntent, verseType, showToast, signalEmitter]);

  const reportSignal = useCallback((s) => {
    if (!s) return;
    emitIntent({
      type: "OPEN_REPORT_TARGET_SHEET",
      from: "DiscoveryLoopBlock",
      payload: { target_type: "post", message_id: String(s.id), contextLabel: s.title || s.caption || "Media post" },
    });
  }, [emitIntent]);

  const shareLoop = useCallback(() => {
    if (typeof window === "undefined") return;
    const url = `${window.location.origin}${window.location.pathname}`;
    if (navigator?.clipboard?.writeText) {
      navigator.clipboard.writeText(url).then(() => showToast("Loop link copied")).catch(() => showToast(url));
    } else showToast(url);
    signalEmitter.shareLoop();
    markAck("share-loop");
  }, [showToast, signalEmitter]); // eslint-disable-line react-hooks/exhaustive-deps

  const openAddResource = useCallback(() => {
    emitIntent({
      type: "OPEN_COMMAND_PANEL",
      from: "DiscoveryLoopBlock",
      payload: { initialSection: "resources", resourceAction: "create" },
    });
  }, [emitIntent]);

  // The loop's media references live in the Verse Library — browsing/CRUD stays in
  // the global Resource Core (Command Panel Resources section), not duplicated here.
  const openMediaLibrary = useCallback(() => {
    emitIntent({
      type: "OPEN_COMMAND_PANEL",
      from: "DiscoveryLoopBlock",
      payload: { initialSection: "resources" },
    });
  }, [emitIntent]);

  // Import the discovery-loop-starter-kit through the existing Cross-Verse Resource
  // Pack import UI (no bespoke import path — reuses Resource Core's importPack flow).
  const importStarterKit = useCallback(() => {
    emitIntent({
      type: "OPEN_COMMAND_PANEL",
      from: "DiscoveryLoopBlock",
      payload: { initialSection: "resources", resourceAction: "importPack" },
    });
  }, [emitIntent]);

  const markAck = useCallback((key) => {
    setPendingTasks((p) => ({ ...p, [key]: true }));
    emitIntent({ type: "COMPLETE_SETUP_TASK", from: "DiscoveryLoopBlock", payload: { taskKey: key } });
  }, [emitIntent]);

  // Resource-safe open: link → open url · text → in-app note modal ·
  // file/image/pdf → re-fetch a fresh gated access link every time.
  const openResource = useCallback(async (resource) => {
    if (!resource) return;
    const type = resType(resource);
    // resource_open is emitted only AFTER a successful open — a denied access
    // never becomes a taste signal.
    const emitOpened = () => signalEmitter.resourceOpen(resource.id, activeSignalRef.current?.id);
    if (type === "link") {
      const url = resource.url || resource.link || "";
      if (url) { window.open(url, "_blank", "noopener,noreferrer"); emitOpened(); }
      else showToast("This link has no URL.");
      return;
    }
    if (type === "text") {
      const body = resource?.metadata?.body || resource?.description || "(empty note)";
      setTextNote({ title: resource.title || "Note", body });
      emitOpened();
      return;
    }
    try {
      const out = await resourceClient.getResourceAccess(verseId, resource.id);
      const url = out?.access?.url;
      if (url) { window.open(url, "_blank", "noopener,noreferrer"); emitOpened(); }
      else showToast("This reference has no accessible file.");
    } catch {
      showToast("You don’t have access to this reference.");
    }
  }, [resourceClient, verseId, showToast, signalEmitter]);

  // metadata-only merge update (pin / feature). Resends media + visibility so the
  // cover/visibility are never dropped; backend merges discoveryLoop onto the
  // existing metadata behind the manifest guard and re-validates manager role.
  const patchSignalMeta = useCallback(async (signal, patch, okMsg, failMsg) => {
    if (!signal || !canManage) return;
    const applyLocal = (fn) => {
      setSignals((prev) => prev.map((s) => (s.id === signal.id ? fn(s) : s)));
      setActiveSignal((prev) => (prev && prev.id === signal.id ? fn(prev) : prev));
    };
    applyLocal((s) => ({ ...s, ...patch }));
    try {
      const fd = new FormData();
      fd.append("meta", JSON.stringify({
        verseId, verseType, postId: String(signal.id),
        // The stored caption, unchanged: without it the update stores an empty
        // one, which the edit gate screens as a changed post (and holds a
        // picture post for a re-scan) instead of a pin.
        caption: storedPostText(signal.rawPost),
        visibility: signal.rawPost?.visibility || signal.visibility || "public",
        discoveryLoop: patch,
        mediaMeta: preserveMediaMeta(signal),
      }));
      await axios.post(UPDATE_ENDPOINT, fd, { headers: { "Content-Type": "multipart/form-data" } });
      if (okMsg) showToast(okMsg);
    } catch {
      // Unchanged content is never screened, so a pin is never refused by the
      // rules: an ordinary failure, said in the loop's one line.
      applyLocal((s) => ({ ...s, ...Object.fromEntries(Object.keys(patch).map((k) => [k, signal[k]])) }));
      showToast(failMsg || "Could not update this post.");
    }
  }, [canManage, verseId, verseType, showToast]);

  // Viewer-scoped suppression (Phase 4A). Durable through the self-verse
  // signal endpoint, applied locally right away, and ONLY for this viewer —
  // the post stays fully visible to everyone else. Copy is deliberately plain
  // ("Hidden for you") — no learning/personalization claim.
  const suppressSignal = useCallback((s, kind) => {
    if (!s || !signalEmitter.enabled) return;
    if (kind === "not_interested") signalEmitter.notInterested(s.id);
    else signalEmitter.hide(s.id);
    setSuppressedKeys((prev) => {
      const next = new Set(prev);
      next.add(suppressionKey("post", s.id));
      return next;
    });
    backToLoop();
    showToast(kind === "not_interested" ? "Not interested — hidden for you" : "Hidden for you");
    setUndoTargetId(String(s.id));
  }, [signalEmitter, backToLoop, showToast]);
  const hideSignal = useCallback((s) => suppressSignal(s, "hide"), [suppressSignal]);
  const notInterestedSignal = useCallback((s) => suppressSignal(s, "not_interested"), [suppressSignal]);

  const undoSuppression = useCallback(() => {
    const id = undoTargetId;
    if (!id) return;
    signalEmitter.unhide(id);
    setSuppressedKeys((prev) => {
      const next = new Set(prev);
      next.delete(suppressionKey("post", id));
      return next;
    });
    setUndoTargetId(null);
    setToast("");
  }, [undoTargetId, signalEmitter]);

  const togglePin = useCallback((s) => {
    patchSignalMeta(s, { pinned: !s.pinned }, !s.pinned ? "Pinned to top" : "Unpinned", "Could not update pin.");
  }, [patchSignalMeta]);
  const toggleFeature = useCallback((s) => {
    patchSignalMeta(s, { featured: !s.featured }, !s.featured ? "Featured" : "Unfeatured", "Could not update feature.");
  }, [patchSignalMeta]);

  // feature-media command safety: only feature a post that is CURRENTLY OPEN in the
  // (gated) loop detail AND still present in the loaded, viewable feed — never a
  // removed / quarantined / inaccessible post. The backend independently re-gates
  // manager role + the manifest guard on the update. With no active post, this
  // opens the Featured lane + owner guidance rather than mutating anything.
  const featureActiveMedia = useCallback(() => {
    if (!canManage) return;
    const s = activeSignalRef.current;
    if (s && s.id && signalsRef.current.some((x) => x.id === s.id)) {
      if (s.featured || s.pinned) { showToast("This post is already featured."); return; }
      toggleFeature(s);
      return;
    }
    goToLane("featured");
    showToast("Open a post, then Feature or Pin it from the detail view.");
  }, [canManage, toggleFeature, goToLane, showToast]);

  const onComposerSaved = useCallback(async ({ postId, mode, optimistic } = {}) => {
    if (optimistic) { setComposeSeed(null); setLane("fresh"); setTag(null); setView("loop"); return; }
    // A post or edit held for review is saved but hidden from everyone else
    // (the loop's notice is one line, so the short forms).
    const savedMsg = mode === "edit" ? "Post updated" : "Posted to the loop";
    await fetchSignals();
    setComposeSeed(null);
    if (postId) {
      try {
        const res = await axios.get("/verses/feed/item", { params: { postId, verseType, verseId } });
        const s = normalizeSignal(res.data?.post);
        if (s && s.id) { openSignal(s); showToast(savedMsg); return; }
      } catch { /* fall through */ }
    }
    setView("loop");
    showToast(savedMsg);
  }, [fetchSignals, verseType, verseId, openSignal, showToast]);

  // Persist data-backed setup completion once per task (seed from persisted rows).
  useEffect(() => {
    if (!canManage) return;
    if (persistedSetupRef.current === null) {
      const seen = new Set();
      const rows = Array.isArray(recipeState?.setup_tasks) ? recipeState.setup_tasks : [];
      for (const row of rows) {
        const key = row && (row.task_key || row.taskKey || row.key);
        if (key && (row.completed_at != null || row.completedAt != null || row.done === true)) seen.add(key);
      }
      persistedSetupRef.current = seen;
    }
    for (const key of Object.keys(derivedSetup)) {
      if (derivedSetup[key] && !persistedSetupRef.current.has(key)) {
        persistedSetupRef.current.add(key);
        emitIntent({ type: "COMPLETE_SETUP_TASK", from: "DiscoveryLoopBlock", payload: { taskKey: key } });
      }
    }
  }, [canManage, derivedSetup, recipeState?.setup_tasks, emitIntent]);

  // ── focusPostId share landing → open Media Detail ───────────────────────────
  useEffect(() => {
    if (typeof window === "undefined" || loading) return;
    const fp = initialFocusRef.current;
    if (!fp || focusHandledRef.current === fp) return;
    focusHandledRef.current = fp;
    const clearParam = () => {
      try {
        const u = new URL(window.location.href);
        u.searchParams.delete("focusPostId");
        window.history.replaceState(window.history.state, "", u.toString());
      } catch { /* noop */ }
    };
    const existing = signals.find((s) => s.id === fp);
    if (existing) { openSignal(existing); clearParam(); return; }
    (async () => {
      try {
        const res = await axios.get("/verses/feed/item", { params: { postId: fp, verseType, verseId } });
        const s = normalizeSignal(res.data?.post);
        if (s && s.id) openSignal(s);
        else showToast("That post isn’t available.");
      } catch { /* silently fall back to loop home */ }
      clearParam();
    })();
  }, [loading, signals, verseType, verseId, openSignal, showToast]);

  // ── setup task click ────────────────────────────────────────────────────
  const onTaskClick = useCallback((task) => {
    const key = task && (task.key || task.task_key || task.taskKey);
    if (!key || setupDone[key]) return;
    switch (key) {
      case "add-first-media-post": openCompose(null); break;
      case "choose-interest-tags": openCompose(null); showToast("Add interest tags when you post so the loop can group them."); break;
      case "create-first-prompt-label": openCompose(null); showToast("Give a post a Prompt label to open a prompt lane."); break;
      case "feature-first-post": setView("loop"); showToast("Open a post, then Feature or Pin it from the detail view."); break;
      case "add-first-resource": openAddResource(); break;
      case "add-loop-description": setView("setup"); showToast("The loop description is edited from the Verse command panel."); markAck("add-loop-description"); break;
      case "share-loop": shareLoop(); break;
      default: break;
    }
  }, [setupDone, openCompose, openAddResource, showToast, shareLoop, markAck]);

  // ── Command-provider bridge (window event, for the Phase 4 provider) ────────
  // verseNav forwards DISCOVERY_LOOP_RUNTIME_ACTION here as a
  // `rora:discovery-loop-action` event. Each case maps to an existing safe path;
  // unknown actions no-op; the listener is cleaned up on unmount (no leak, no
  // duplicate after remount). No adaptive/personalization action is handled.
  // Command Panel V2 — Phase 0. Acknowledge a command this runtime takes, so an
  // unmounted runtime is reported as `unavailable` instead of swallowing the
  // command. `claim()` sits inside each recognised case on purpose: an action
  // this runtime does not implement must not be claimed.
  useEffect(() => {
    const handler = (e) => {
      const action = e?.detail?.action;
      const claim = () => acknowledgeRuntimeAction(e, "DiscoveryLoopBlock");
      switch (action) {
        case "new-media-post": openCompose(null); claim(); break;
        case "open-discover": goToLane("discover"); claim(); break;
        case "open-featured": goToLane("featured"); claim(); break;
        case "open-fresh": goToLane("fresh"); claim(); break;
        case "open-prompts": goToLane("prompt"); claim(); break;
        case "open-signals": goToLane("signals"); claim(); break;
        case "feature-media": featureActiveMedia(); claim(); break;
        case "open-media-library": openMediaLibrary(); claim(); break;
        case "view-setup": setView("setup"); setSetupDismissed(false); claim(); break;
        case "share-loop": shareLoop(); claim(); break;
        case "import-starter-kit": importStarterKit(); claim(); break;
        default: break;
      }
    };
    window.addEventListener("rora:discovery-loop-action", handler);
    return () => window.removeEventListener("rora:discovery-loop-action", handler);
  }, [openCompose, goToLane, featureActiveMedia, openMediaLibrary, shareLoop, importStarterKit]);

  // ── ESC closes the note modal, then the detail / setup view ────────────────
  // (the composer is intentionally excluded so ESC can never discard typed work).
  useEffect(() => {
    const onKey = (e) => {
      if (e.key !== "Escape" && e.key !== "Esc") return;
      if (textNote) { setTextNote(null); return; }
      if (view === "detail" || view === "setup") backToLoop();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [textNote, view, backToLoop]);

  // ── render pieces ──────────────────────────────────────────────────────────
  const isEmpty = !loading && visibleSignals.length === 0 && !error;
  const showRightRail = bp === "desktop" && (view === "loop");

  const renderMosaic = () => {
    if (error && !visibleSignals.length) return <LoopError message={error} onRetry={fetchSignals} />;
    if (loading && !visibleSignals.length) return <LoadingMosaic />;
    if (isEmpty) return <EmptyLoop owner={canManage} onCompose={() => openCompose(null)} />;
    if (!laneList.length) {
      return (
        <div className="dl-empty">
          <div className="ei"><Ico name={lane === "tags" ? "hash" : "radar"} size={26} /></div>
          <h3>Nothing in this lane</h3>
          <p>{lane === "tags" && tag ? `No posts tagged #${tag} yet.` : "No posts match this lane yet — try Discover."}</p>
          <div className="acts"><button type="button" className="dl-btn" onClick={() => { setLane("discover"); setTag(null); }}><Ico name="compass" size={14} /> Back to Discover</button></div>
        </div>
      );
    }
    return (
      <>
        <div className="dl-secbar">
          <span className="h">{(DL_LANES.find((l) => l.key === lane) || {}).label}{lane === "tags" && tag ? ` · #${tag}` : ""}</span>
          <span className="c">{laneList.length} {laneList.length === 1 ? "signal" : "signals"}</span>
        </div>
        <div className="dl-mosaic">
          {laneList.map((s) => (
            <SignalTile
              key={s.id}
              signal={s}
              laneKey={lane}
              tag={tag}
              owner={canManage}
              onOpen={openSignal}
              onShare={shareSignal}
              onTogglePin={togglePin}
              onToggleFeature={toggleFeature}
            />
          ))}
        </div>
        {/* tablet/phone: rank card + tags + prompts fold in below the mosaic */}
        <div className="dl-inlinerail">
          <HowItRanks />
          <TagCloud tags={loopTags} activeTag={tag} onPick={pickTag} />
          <PromptSummary prompts={prompts} onPick={pickPrompt} />
        </div>
      </>
    );
  };

  const renderStage = () => {
    if (view === "compose") {
      return (
        <DiscoveryLoopComposer
          verseId={verseId}
          verseType={verseType}
          persona={runtime.subaccountId || verse.userSubAccount?.id}
          author={verse.userSubAccount?.profiledata || verse.userSubAccount}
          mode={composeSeed ? "edit" : "create"}
          seedSignal={composeSeed}
          resources={resources}
          canFeature={canManage}
          onCancel={backToLoop}
          onSaved={onComposerSaved}
        />
      );
    }
    if (view === "detail") {
      return (
        <DiscoveryLoopDetail
          signal={activeSignal}
          owner={canManage}
          attachedResources={attachedResources}
          resourceIdsCount={(activeSignal?.resourceIds || []).length}
          related={related}
          onBack={backToLoop}
          onOpen={openSignal}
          onEdit={canManage ? openCompose : undefined}
          onTogglePin={canManage ? togglePin : undefined}
          onToggleFeature={canManage ? toggleFeature : undefined}
          onShare={shareSignal}
          onReport={reportSignal}
          onOpenResource={openResource}
          onHide={signalEmitter.enabled ? hideSignal : undefined}
          onNotInterested={signalEmitter.enabled ? notInterestedSignal : undefined}
        />
      );
    }
    if (view === "setup" && canManage) {
      return (
        <div className="dl-setup panel">
          <div className="sh"><span className="t">Set up your loop</span><span className="prog">{setupComplete}/{setupTotal}</span></div>
          <div className="sub">Each step opens as your loop fills with real posts, tags and references.</div>
          {setupTotal ? <div className="bar"><i style={{ width: `${setupTotal ? (setupComplete / setupTotal) * 100 : 0}%` }} /></div> : null}
          <div className="dl-tasks">
            {setupTasks.map((t) => {
              const key = t.key || t.task_key || t.taskKey;
              const done = !!setupDone[key];
              return (
                <button type="button" key={key} className={`dl-task ${done ? "done" : ""}`} onClick={() => onTaskClick(t)}>
                  <span className="ck"><Ico name="check" size={11} /></span>
                  <span className="lb">{t.label || t.title || key}</span>
                  {!done ? <Ico name="chevR" size={13} /> : null}
                </button>
              );
            })}
          </div>
        </div>
      );
    }
    // loop home
    return (
      <>
        {view === "loop" && banner ? (
          <div className="dl-prompt">
            <span className="pi"><Ico name="radar" size={19} /></span>
            <span className="pm">
              <span className="k">{banner.kind === "drop" ? "Active drop" : "Active prompt"}</span>
              <span className="l">{banner.label}</span>
              <span className="c">{banner.count} {banner.count === 1 ? "post" : "posts"} tuned in</span>
            </span>
            <button type="button" className="dl-btn live sm pgo" onClick={() => { if (banner?.key) signalEmitter.promptOpen(banner.key); setLane("prompt"); setTag(null); }}><Ico name="radio" size={13} /> Tune in</button>
          </div>
        ) : null}
        {renderMosaic()}
      </>
    );
  };

  // ── phone tab bar ─────────────────────────────────────────────────────────
  const phoneTabs = [
    { k: "discover", ico: "compass", label: "Discover" },
    { k: "featured", ico: "star", label: "Featured" },
    { k: "__fab" },
    { k: "prompt", ico: "radar", label: "Prompt" },
    canManage ? { k: "setup", ico: "signal", label: "Setup" } : { k: "share", ico: "share", label: "Share" },
  ];
  const onPhoneTab = (k) => {
    if (k === "share") { shareLoop(); return; }
    if (k === "setup") { setView("setup"); return; }
    setTag(null);
    setLane(k);
    setView("loop");
  };

  // ── Top-level render ────────────────────────────────────────────────────
  return (
    <section className="dl" data-bp={bp} data-recipe="discovery_loop" data-loop-surface="true">
      <div className="dl-scene" aria-hidden="true" />

      {/* TOP CONSOLE */}
      <div className="dl-top">
        <div className="dl-toprow">
          <div className="dl-brand">
            <div className="dl-dial"><i /></div>
            <div className="dl-idw">
              <span className="nm">{loopTitle}</span>
              <span className="rl">
                <span>{recipeLabel}</span>
                {variantLabel ? <span>· {variantLabel}</span> : null}
                {liveAge ? <span className="live">live · {liveAge}</span> : null}
              </span>
            </div>
          </div>
          <div className="dl-topacts">
            {canManage ? (
              <button type="button" className="dl-btn primary sm" onClick={() => openCompose(null)}>
                <Ico name="plus" size={14} /><span className="lab">Add media</span>
              </button>
            ) : null}
            <button type="button" className="dl-btn sm ghost" onClick={shareLoop}>
              <Ico name="share" size={14} /><span className="lab">Share</span>
            </button>
          </div>
        </div>

        {/* TUNER */}
        <div className="dl-tuner" role="tablist" aria-label="Loop lanes">
          {DL_LANES.map((l) => (
            <button
              key={l.key}
              type="button"
              role="tab"
              aria-selected={lane === l.key && view === "loop"}
              className={`dl-lane ${lane === l.key && (view === "loop") ? "on" : ""}`}
              onClick={() => { setLane(l.key); if (l.key !== "tags") setTag(null); setView("loop"); }}
            >
              {l.label}<span className="ct">{laneCounts[l.key] ?? 0}</span>
            </button>
          ))}
        </div>
        {view === "loop" ? (
          <div className="dl-laneblurb"><Ico name="signal" size={12} /><span><b>{(DL_LANES.find((l) => l.key === lane) || {}).label}</b> — {LANE_BLURB[lane]}</span></div>
        ) : null}
      </div>

      {/* BODY */}
      <div className="dl-body">
        {bp === "desktop" && view !== "compose" ? (
          <aside className="dl-rail">
            {canManage && !setupDismissed && setupTotal && setupComplete < setupTotal ? (
              <div className="dl-setup">
                <div className="sh"><span className="t">Set up your loop</span><span className="prog">{setupComplete}/{setupTotal}</span><button type="button" className="sx" onClick={() => setSetupDismissed(true)} aria-label="Dismiss"><Ico name="x" size={13} /></button></div>
                <div className="bar"><i style={{ width: `${(setupComplete / setupTotal) * 100}%` }} /></div>
                <div className="dl-tasks">
                  {setupTasks.slice(0, 5).map((t) => {
                    const key = t.key || t.task_key || t.taskKey;
                    const done = !!setupDone[key];
                    return (
                      <button type="button" key={key} className={`dl-task ${done ? "done" : ""}`} onClick={() => onTaskClick(t)}>
                        <span className="ck"><Ico name="check" size={11} /></span>
                        <span className="lb">{t.label || t.title || key}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : null}

            <div className="dl-chan">
              <div className="ci"><Ico name="radio" size={20} /></div>
              <div className="cn">{loopTitle}</div>
              {loopBlurb ? <div className="cd">{loopBlurb}</div> : <div className="cd script">On the loop.</div>}
              <div className="dl-stats">
                <div className="st"><div className="v">{visibleSignals.length}</div><div className="k">Signals</div></div>
                <div className="st"><div className="v">{laneCounts.prompt}</div><div className="k">Prompts</div></div>
                <div className="st"><div className="v">{loopTags.length}</div><div className="k">Tags</div></div>
              </div>
              <div className="dl-railact">
                {canManage ? <button type="button" className="dl-btn primary wide sm" onClick={() => openCompose(null)}><Ico name="plus" size={14} /> Add media</button> : null}
                <button type="button" className="dl-btn ghost wide sm" onClick={shareLoop}><Ico name="share" size={14} /> Share loop</button>
              </div>
            </div>
          </aside>
        ) : null}

        <div className="dl-stage">
          <div className="dl-pad">{removedSignals.map(item => <VersePostNotice key={item.id} post={item.rawPost} />)}
            {renderStage()}</div>
        </div>

        {showRightRail ? (
          <aside className="dl-signalrail">
            <HowItRanks />
            <TagCloud tags={loopTags} activeTag={tag} onPick={pickTag} />
            <PromptSummary prompts={prompts} onPick={pickPrompt} />
          </aside>
        ) : null}
      </div>

      {/* mobile tab bar — its raised center button is the compose FAB, so no
          separate floating FAB is rendered on phone (it would double the CTA
          and overlap tile badges). */}
      {bp === "phone" ? (
        <nav className="dl-tabbar" aria-label="Loop lanes">
          {phoneTabs.map((t) => t.k === "__fab" ? (
            canManage ? (
              <button key="__fab" type="button" onClick={() => openCompose(null)} aria-label="Add media"><span className="fabwrap"><Ico name="plus" size={18} /></span></button>
            ) : <button key="__fab" type="button" style={{ visibility: "hidden" }} aria-hidden="true" />
          ) : (
            <button key={t.k} type="button" className={(view === "loop" && lane === t.k) || (t.k === "setup" && view === "setup") ? "on" : ""} onClick={() => onPhoneTab(t.k)}>
              <Ico name={t.ico} size={19} />{t.label}
            </button>
          ))}
        </nav>
      ) : null}

      {toast ? (
        <div className="dl-toast" role="status">
          {toast}
          {undoTargetId ? (
            <button type="button" className="undo" onClick={undoSuppression}>Undo</button>
          ) : null}
        </div>
      ) : null}

      {textNote ? (
        <div className="dl-note-scrim" onMouseDown={() => setTextNote(null)}>
          <div className="dl-note" onMouseDown={(e) => e.stopPropagation()}>
            <div className="nh">
              {textNote.title}
              <button type="button" className="x" onClick={() => setTextNote(null)} aria-label="Close note"><Ico name="x" size={16} /></button>
            </div>
            <div className="nb">{textNote.body}</div>
          </div>
        </div>
      ) : null}
    </section>
  );
}

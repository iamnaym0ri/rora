// SHOWCASE WALL — gallery_showcase.showcase_wall recipe surface ("The Atrium").
//
// PHASE 3 Frontend Product Surface. The real Showcase experience: a calm,
// full-bleed gallery wall (NOT an image feed). This block is a full-bleed,
// self-contained recipe surface (Verse.jsx renders it chrome-less via
// SELF_VERSE_BLEED_BLOCKS) that owns its own left gallery SPINE, masthead,
// owner setup strip, featured wall hero, sets/series strip, hung wall grid,
// materials/press-kit shelf, artist panel, a focused Showcase Work View, a work
// composer, and a bottom wall-text caption bar.
//
// Data contract it consumes (Phase 1 + Phase 2):
//   - manifest.recipe.firstRunTasks / suggestedObjects
//   - feed works with top-level `showcase` projection + visibility + metadata
//     (GET /verses/feed → projectShowcaseMetadata), adapted via showcaseWork.js
//   - verse.library resources (Resource Core gated) for the materials shelf
//   - ui.title / subtitle / recipeLabel / surfaceLabel / materialsLabel
//   - data.topicPresets / materialsLabel, behavior.* runtime flags
//   - currentUserRole, recipeState.setup_tasks, focusPostId (share landing)
//
// It NEVER leads with social chrome (likes/comments/reposts/trending) and never
// renders a private signed URL — resource access is always re-fetched fresh
// through Resource Core at open time.

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Frame, GalleryVerticalEnd, LayoutGrid, Layers, FolderOpen, User,
  Plus, Share2, Star, PencilLine, X, Lock, Users, Image as ImageIcon,
} from "lucide-react";
import axios from "../../axios.jsx";
import { useVerse, useVerseManifest, useVerseRuntime } from "../../verseContext.js";
import { createVerseResourcesClient } from "../../api/verseResourcesCore.js";
import {
  normalizeWorks, normalizeWork, sortWorks, featuredWork as pickFeatured,
  buildSeriesFacets, worksForSeries, mediumYearLine,
} from "./showcase/showcaseWork.js";
import { resolveMediaUrl } from "./showcase/showcaseMedia.js";
import ShowcaseWorkView from "./showcase/ShowcaseWorkView.jsx";
import ShowcaseComposer from "./showcase/ShowcaseComposer.jsx";
import ShowcaseMaterialsShelf, { MaterialsRailPreview } from "./showcase/ShowcaseMaterialsShelf.jsx";
import "../../verse.css";
import "../../verse-showcase.css";

const UPDATE_ENDPOINT = "/verses/aesthetic/posts/update";
const MANAGER_ROLES = new Set(["owner", "admin", "cohost", "co_host", "co-host", "host", "steward", "mod", "moderator"]);

function isManagerRole(role) {
  return MANAGER_ROLES.has(String(role || "").trim().toLowerCase());
}

function asTextList(value) {
  return Array.isArray(value) ? value.map((v) => String(v || "").trim()).filter(Boolean) : [];
}

// A work counts as "has details" (the add-work-details setup task) when it has a
// title AND at least one curatorial field beyond the bare image — medium, year,
// credits, a statement, or any of the advanced plaque fields. Used to derive
// data-backed setup completion (never faked from a click).
const WORK_DETAIL_KEYS = ["statement", "medium", "year", "credits", "processNote", "client", "location", "dimensions"];
function workHasDetails(work) {
  if (!work || !String(work.title || "").trim()) return false;
  return WORK_DETAIL_KEYS.some((k) => {
    const v = work[k];
    return v != null && String(v).trim() !== "";
  });
}

function resourceType(resource) {
  return String(resource?.resource_type || resource?.resourceType || "file").toLowerCase();
}

// Rebuild the mediaMeta that preserves a work's image on a metadata-only update
// (e.g. feature/unfeature) — the update endpoint rebuilds media from
// mediaMeta + files, so an empty media would otherwise blank the work.
function preserveMediaMeta(work) {
  const rawMedia = work?.rawPost?.media;
  if (Array.isArray(rawMedia) && rawMedia.some((m) => m && m.url)) {
    return rawMedia.filter((m) => m && m.url);
  }
  const urls = Array.isArray(work?.mediaUrls) ? work.mediaUrls : [];
  return urls.filter(Boolean).map((url, i) => ({ url, kind: "image", isCover: i === 0 }));
}

// ── small presentational pieces ────────────────────────────────────────────

function WorkArt({ work }) {
  const src = work.coverUrl ? resolveMediaUrl(work.coverUrl) : "";
  return (
    <div className="sw-art">
      {src ? <img src={src} alt={work.title} loading="lazy" />
        : <div className="ph"><ImageIcon size={26} strokeWidth={1.4} /></div>}
    </div>
  );
}

function CornerTag({ visibility }) {
  const v = String(visibility || "public").toLowerCase();
  if (v === "private") return <span className="sw-corner private"><Lock size={11} strokeWidth={1.8} /> Private</span>;
  if (v === "members" || v === "followers") return <span className="sw-corner members"><Users size={11} strokeWidth={1.8} /> Members</span>;
  return null;
}

function WorkCard({ work, canManage, onOpen }) {
  return (
    <button type="button" className="sw-frame hung" onClick={() => onOpen(work)}>
      <div className="matte">
        <WorkArt work={work} />
        {(canManage && work.visibility !== "public") ? (
          <div className="cornerwrap"><CornerTag visibility={work.visibility} /></div>
        ) : null}
      </div>
      <div className="sw-plaque">
        <div className="t">{work.title}</div>
        <div className="my">
          {work.featured ? <span className="sw-seldot"><span className="d" />Featured</span> : null}
          {mediumYearLine(work) ? <span>{mediumYearLine(work)}</span> : null}
          {work.series ? <><span className="sep" /><span className="series">{work.series}</span></> : null}
          {work.resourceIds.length ? <><span className="sep" /><span>{work.resourceIds.length} material{work.resourceIds.length === 1 ? "" : "s"}</span></> : null}
        </div>
      </div>
    </button>
  );
}

function FeaturedHero({ work, canManage, onOpen, onEdit, onShare }) {
  const src = work.coverUrl ? resolveMediaUrl(work.coverUrl) : "";
  const isPublic = String(work.visibility || "public") === "public";
  return (
    <div className="sw-feat" role="button" tabIndex={0}
      onClick={() => onOpen(work)}
      onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onOpen(work); } }}>
      <div className="pic">
        <div className="sw-art">{src ? <img src={src} alt={work.title} /> : <div className="ph"><ImageIcon size={34} strokeWidth={1.3} /></div>}</div>
      </div>
      <div className="scrim" />
      <div className="ctx">
        <div className="top"><span className="sw-seldot"><span className="d" />Featured work</span></div>
        <h3>{work.title}</h3>
        {work.statement ? <p className="stmt">{work.statement}</p> : null}
        <div className="meta">
          {mediumYearLine(work) ? <span>{mediumYearLine(work)}</span> : null}
          {work.series ? <><span className="sep" /><span>{work.series}</span></> : null}
        </div>
        <div className="acts" onClick={(e) => e.stopPropagation()}>
          <button type="button" className="sw-ghostbtn light" onClick={() => onOpen(work)}>Open work</button>
          {isPublic && onShare ? <button type="button" className="sw-ghostbtn light" onClick={() => onShare(work)}><Share2 size={13} strokeWidth={1.8} /> Share</button> : null}
          {canManage && onEdit ? <button type="button" className="sw-ghostbtn light" onClick={() => onEdit(work)}><PencilLine size={13} strokeWidth={1.8} /> Edit</button> : null}
        </div>
      </div>
    </div>
  );
}

function ArtistStrip({ artist, statement, onShare }) {
  const initial = (artist?.name || "A").trim().charAt(0).toUpperCase();
  return (
    <div className="sw-artist" data-role="artist-strip">
      <span className="av">{artist?.avatar ? <img src={artist.avatar} alt="" /> : initial}</span>
      <div className="who">
        <div className="role">Artist</div>
        <div className="nm">{artist?.name || "Artist"}</div>
        {statement ? <p className="bio">{statement}</p> : null}
        <div className="links">
          <button type="button" className="sw-alink" onClick={onShare}><Share2 size={12} strokeWidth={1.8} /> Share wall</button>
        </div>
      </div>
    </div>
  );
}

export default function ShowcaseWallBlock({ verseId: verseIdProp, ui = {}, data = {}, behavior = {} }) {
  const verse = useVerse();
  const { emitIntent, currentUserRole, recipeState } = verse;
  const manifest = useVerseManifest();
  const runtime = useVerseRuntime();

  // Prefer the resolved NUMERIC verse_id (the block prop falls back to the slug
  // on preview routes, which breaks the numeric-only resource route + feed
  // subaccount lookup). Same resolution every resource caller uses.
  const verseId = verse.verseId ?? runtime.verseId ?? verseIdProp ?? null;
  const verseType = data.verseType || behavior.verseType || runtime.verseType || manifest?.verseType || "";

  const managerByRole = isManagerRole(currentUserRole);
  const materialsLabel = ui.materialsLabel || data.materialsLabel || "Materials";

  // ── View state ───────────────────────────────────────────────────────────
  const [view, setView] = useState("wall");       // wall | work | compose
  const [section, setSection] = useState("wall");  // wall | works | sets | materials | about
  const [activeWork, setActiveWork] = useState(null);
  const [composeSeed, setComposeSeed] = useState(null);
  const [activeSeries, setActiveSeries] = useState("all");
  const [setupDismissed, setSetupDismissed] = useState(false);
  const [toast, setToast] = useState("");
  const [textNote, setTextNote] = useState(null);

  // ── Data ───────────────────────────────────────────────────────────────
  const [works, setWorks] = useState([]);
  const [worksLoading, setWorksLoading] = useState(true);
  const [worksError, setWorksError] = useState("");
  const [resources, setResources] = useState([]);
  const [resourcesLoading, setResourcesLoading] = useState(true);
  const [viewerCanManage, setViewerCanManage] = useState(false);
  const [pendingTasks, setPendingTasks] = useState({});

  const resourceClient = useMemo(() => createVerseResourcesClient(axios), []);
  const canManage = managerByRole || viewerCanManage;
  const focusHandledRef = useRef("");
  // Capture ?focusPostId ONCE at mount (during the first render, before any
  // parent route-normalization effect can rewrite the URL). The verse runtime
  // fires `navigate(".", { replace:true })` on entry, which drops the query
  // string; reading window.location.search lazily inside the effect below would
  // then see an empty search and never open the shared work. Capturing it here
  // makes a shared Showcase work URL (?focusPostId=…) reliably open the Work
  // View regardless of that URL cleanup.
  const initialFocusRef = useRef(null);
  if (initialFocusRef.current === null) {
    initialFocusRef.current =
      typeof window !== "undefined"
        ? String(new URLSearchParams(window.location.search).get("focusPostId") || "").trim()
        : "";
  }
  // Tracks which data-backed setup tasks we've already persisted, so the
  // sync effect emits COMPLETE_SETUP_TASK at most once per task per mount.
  const persistedSetupRef = useRef(null);

  const fetchWorks = useCallback(async () => {
    if (!verseId) return;
    setWorksLoading(true);
    setWorksError("");
    try {
      const res = await axios.get(behavior?.endpoint || "/verses/feed", {
        params: {
          verseId, verseType, limit: 48,
          contentFamily: behavior?.contentFamily || "image_dominant",
          sort: behavior?.sort || "latest",
        },
      });
      const items = Array.isArray(res.data?.items) ? res.data.items : [];
      setWorks(normalizeWorks(items));
    } catch (err) {
      setWorksError(err?.response?.data?.error || "Could not load this wall.");
    } finally {
      setWorksLoading(false);
    }
  }, [verseId, verseType, behavior?.endpoint, behavior?.contentFamily, behavior?.sort]);

  // verse.library — scope_type=verse with a NULL scope_id. Pass ONLY
  // { scope_type: "verse" } (no scope_id key) so the shared helper never
  // serializes null as the string "null" (Phase 0 watch item).
  const fetchResources = useCallback(async () => {
    if (!verseId) return;
    setResourcesLoading(true);
    try {
      const out = await resourceClient.listResources(verseId, { scope_type: "verse" });
      setResources(Array.isArray(out?.resources) ? out.resources : []);
      setViewerCanManage(Boolean(out?.viewer?.viewerCanManage));
    } catch {
      setResources([]);
    } finally {
      setResourcesLoading(false);
    }
  }, [verseId, resourceClient]);

  useEffect(() => { void fetchWorks(); }, [fetchWorks]);
  useEffect(() => { void fetchResources(); }, [fetchResources]);

  // Materials can be mutated from the Command Panel (outside this block); listen
  // for the panel's resource-changed signal and re-fetch.
  useEffect(() => {
    const onResChange = () => { void fetchResources(); };
    window.addEventListener("rora:resource-changed", onResChange);
    return () => window.removeEventListener("rora:resource-changed", onResChange);
  }, [fetchResources]);

  // ── Derived ────────────────────────────────────────────────────────────
  const sortedWorks = useMemo(() => sortWorks(works), [works]);
  const featured = useMemo(() => pickFeatured(works), [works]);
  const seriesFacets = useMemo(() => buildSeriesFacets(works), [works]);
  const filteredWorks = useMemo(() => worksForSeries(works, activeSeries), [works, activeSeries]);

  const wallTitle = ui.title || manifest?.identity?.name || "Showcase Wall";
  const wallStatement = ui.subtitle || ui.description || "A gallery wall for visual work.";
  const recipeLabel = ui.recipeLabel || "Showcase Wall";
  const surfaceLabel = ui.surfaceLabel || "The Wall";

  const artist = useMemo(() => {
    const a = featured?.author;
    if (a && a.name && a.name !== "Artist") return a;
    const any = works.find((w) => w.author?.name && w.author.name !== "Artist");
    return any?.author || { name: wallTitle, avatar: null };
  }, [featured, works, wallTitle]);

  const stats = useMemo(() => ({
    works: works.length,
    series: seriesFacets.length,
    materials: resources.length,
    featured: works.filter((w) => w.featured).length,
  }), [works.length, seriesFacets.length, resources.length, works]);

  // ── Setup tasks ─────────────────────────────────────────────────────────
  const setupTasks = useMemo(() => {
    const tasks = manifest?.recipe?.firstRunTasks;
    return Array.isArray(tasks) ? tasks : [];
  }, [manifest?.recipe?.firstRunTasks]);

  // Data-backed setup completion: these five tasks are TRUE only when the wall's
  // real data satisfies them (a published work, a work with details, a featured
  // work, a material, a series). Nothing here is faked from a click — the
  // checkmark reflects what's actually on the wall.
  const derivedSetup = useMemo(() => {
    const d = {};
    if (works.length >= 1) d["publish-first-work"] = true;
    if (works.some(workHasDetails)) d["add-work-details"] = true;
    if (works.some((w) => w.featured)) d["feature-first-work"] = true;
    if (resources.length >= 1) d["add-first-material"] = true;
    if (seriesFacets.length >= 1) d["create-first-series"] = true;
    return d;
  }, [works, resources.length, seriesFacets.length]);

  // Server-persisted completion (covers the two acknowledgement tasks —
  // add-wall-statement / share-showcase — plus any previously persisted row),
  // overlaid with live data-backed completion and the optimistic pending set.
  const setupDone = useMemo(() => {
    const map = {};
    const rows = Array.isArray(recipeState?.setup_tasks) ? recipeState.setup_tasks : [];
    for (const row of rows) {
      const key = row && (row.task_key || row.taskKey || row.key);
      if (key && (row.completed_at != null || row.completedAt != null || row.done === true)) map[key] = true;
    }
    return { ...map, ...derivedSetup, ...pendingTasks };
  }, [recipeState?.setup_tasks, derivedSetup, pendingTasks]);

  // ── Actions ─────────────────────────────────────────────────────────────
  const showToast = useCallback((msg) => {
    setToast(msg);
    window.clearTimeout(showToast._t);
    showToast._t = window.setTimeout(() => setToast(""), 2600);
  }, []);

  const openWork = useCallback((work) => {
    if (!work) return;
    setActiveWork(work);
    setView("work");
    if (typeof window !== "undefined") window.scrollTo({ top: 0, behavior: "auto" });
  }, []);

  const backToWall = useCallback(() => {
    setView("wall");
    setActiveWork(null);
    setComposeSeed(null);
  }, []);

  const openCompose = useCallback((seed = null) => {
    setComposeSeed(seed);
    setView("compose");
  }, []);

  const shareWork = useCallback((work) => {
    if (!work) return;
    // The verse-post share system only mints a public link for a public post;
    // gate here with an honest toast rather than opening a dead-end sheet.
    if (String(work.visibility || "public") !== "public") {
      showToast("Only public works can be shared.");
      return;
    }
    emitIntent({
      type: "SHARE_POST",
      from: "ShowcaseWallBlock",
      payload: { postId: work.id, post: work.rawPost, verseType, title: work.title, text: work.statement },
    });
  }, [emitIntent, verseType, showToast]);

  const shareWall = useCallback(() => {
    if (typeof window === "undefined") return;
    const url = `${window.location.origin}${window.location.pathname}`;
    if (navigator?.clipboard?.writeText) {
      navigator.clipboard.writeText(url).then(() => showToast("Wall link copied")).catch(() => showToast(url));
    } else {
      showToast(url);
    }
  }, [showToast]);

  const openAddMaterial = useCallback(() => {
    setSection("materials");
    setView("wall");
    emitIntent({
      type: "OPEN_COMMAND_PANEL",
      from: "ShowcaseWallBlock",
      payload: { initialSection: "resources", resourceAction: "create" },
    });
  }, [emitIntent]);

  const openResource = useCallback(async (resource) => {
    if (!resource) return;
    const type = resourceType(resource);
    if (type === "link") {
      const url = resource.url || resource.link || "";
      if (url) window.open(url, "_blank", "noopener,noreferrer");
      else showToast("This link has no URL.");
      return;
    }
    if (type === "text") {
      const body = resource?.metadata?.body || resource?.description || "(empty note)";
      setTextNote({ title: resource.title || "Note", body });
      return;
    }
    // file / pdf / image — re-fetch a fresh signed/public access link every time.
    try {
      const out = await resourceClient.getResourceAccess(verseId, resource.id);
      const url = out?.access?.url;
      if (url) window.open(url, "_blank", "noopener,noreferrer");
      else showToast("This material has no accessible file.");
    } catch {
      showToast("You don’t have access to this material.");
    }
  }, [resourceClient, verseId, showToast]);

  const toggleFeature = useCallback(async (work) => {
    if (!work || !canManage) return;
    const next = !work.featured;
    setWorks((prev) => prev.map((w) => (w.id === work.id ? { ...w, featured: next } : w)));
    setActiveWork((prev) => (prev && prev.id === work.id ? { ...prev, featured: next } : prev));
    try {
      const fd = new FormData();
      fd.append("meta", JSON.stringify({
        verseId, verseType, postId: String(work.id),
        showcase: { featured: next },
        // resend existing media so this metadata-only edit never blanks the work
        mediaMeta: preserveMediaMeta(work),
      }));
      await axios.post(UPDATE_ENDPOINT, fd, { headers: { "Content-Type": "multipart/form-data" } });
      showToast(next ? "Work featured" : "Work unfeatured");
    } catch {
      setWorks((prev) => prev.map((w) => (w.id === work.id ? { ...w, featured: !next } : w)));
      setActiveWork((prev) => (prev && prev.id === work.id ? { ...prev, featured: !next } : prev));
      showToast("Could not update featured state.");
    }
  }, [canManage, verseId, verseType, showToast]);

  const onComposerSaved = useCallback(async ({ postId } = {}) => {
    await fetchWorks();
    setComposeSeed(null);
    if (postId) {
      try {
        const res = await axios.get("/verses/feed/item", { params: { postId, verseType, verseId } });
        const work = normalizeWork(res.data?.post);
        if (work && work.id) { openWork(work); return; }
      } catch { /* fall through to wall */ }
    }
    setView("wall");
    showToast("Work saved");
  }, [fetchWorks, verseType, verseId, openWork, showToast]);

  // Acknowledgement-only tasks (no durable data signal in this surface):
  // add-wall-statement (the statement is the Verse subtitle, edited in
  // design/settings) and share-showcase (the share itself is the action).
  // Completing these emits the persisted COMPLETE_SETUP_TASK + an optimistic
  // pending flag so the checkmark flips immediately.
  const markAck = useCallback((key) => {
    setPendingTasks((p) => ({ ...p, [key]: true }));
    emitIntent({ type: "COMPLETE_SETUP_TASK", from: "ShowcaseWallBlock", payload: { taskKey: key } });
  }, [emitIntent]);

  // ── Setup task click ──────────────────────────────────────────────────
  // Data-backed tasks only OPEN their workflow — completion flips when the real
  // data condition is met (derivedSetup) and is persisted by the sync effect
  // below. They are never marked done from the click itself (no faked progress).
  const onTaskClick = useCallback((task) => {
    if (!task || !task.key || setupDone[task.key]) return;
    switch (task.key) {
      case "publish-first-work": openCompose(null); break;
      case "add-work-details": setView("wall"); setSection("works"); showToast("Open a work and tap Edit to add medium, year, or credits."); break;
      case "feature-first-work": setView("wall"); setSection("works"); showToast("Open a work and tap Feature to spotlight it."); break;
      case "add-first-material": openAddMaterial(); break;
      case "create-first-series": openCompose(null); showToast("Add a Series name when composing a work to group pieces."); break;
      case "add-wall-statement": setView("wall"); setSection("about"); markAck("add-wall-statement"); break;
      case "share-showcase": shareWall(); markAck("share-showcase"); break;
      default: break;
    }
  }, [setupDone, openCompose, openAddMaterial, showToast, shareWall, markAck]);

  // Persist data-backed completion once per task: when the wall's real data
  // first satisfies a task (and it isn't already persisted server-side), emit
  // COMPLETE_SETUP_TASK so the backend setup_tasks row stays in sync with what
  // the owner actually built. Honest by construction — only fires for a
  // condition that is genuinely true.
  useEffect(() => {
    if (!canManage) return;
    if (persistedSetupRef.current === null) {
      // Seed from already-persisted rows so we never re-emit on first paint.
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
        emitIntent({ type: "COMPLETE_SETUP_TASK", from: "ShowcaseWallBlock", payload: { taskKey: key } });
      }
    }
  }, [canManage, derivedSetup, recipeState?.setup_tasks, emitIntent]);

  // ── Command-provider bridge (window event, for a future provider) ───────
  useEffect(() => {
    const handler = (e) => {
      const action = e?.detail?.action;
      switch (action) {
        case "new-work": openCompose(null); break;
        case "open-works": setView("wall"); setSection("works"); break;
        case "open-sets": setView("wall"); setSection("sets"); break;
        case "open-materials": setView("wall"); setSection("materials"); break;
        case "add-material": openAddMaterial(); break;
        case "share-wall": shareWall(); break;
        case "view-setup": setView("wall"); setSection("wall"); setSetupDismissed(false); break;
        default: break;
      }
    };
    window.addEventListener("rora:showcase-action", handler);
    return () => window.removeEventListener("rora:showcase-action", handler);
  }, [openCompose, openAddMaterial, shareWall]);

  // ── focusPostId share landing → open Showcase Work View ─────────────────
  useEffect(() => {
    if (typeof window === "undefined" || worksLoading) return;
    const fp = initialFocusRef.current;
    if (!fp || focusHandledRef.current === fp) return;
    focusHandledRef.current = fp;
    const existing = works.find((w) => w.id === fp);
    const clearParam = () => {
      try {
        const u = new URL(window.location.href);
        u.searchParams.delete("focusPostId");
        window.history.replaceState(window.history.state, "", u.toString());
      } catch { /* noop */ }
    };
    if (existing) { openWork(existing); clearParam(); return; }
    (async () => {
      try {
        const res = await axios.get("/verses/feed/item", { params: { postId: fp, verseType, verseId } });
        const work = normalizeWork(res.data?.post);
        if (work && work.id) openWork(work);
      } catch { /* silently fall back to wall */ }
      clearParam();
    })();
  }, [worksLoading, works, verseType, verseId, openWork]);

  // ── Attached materials for the active work ──────────────────────────────
  const attachedResources = useMemo(() => {
    if (!activeWork) return [];
    const ids = new Set((activeWork.resourceIds || []).map(String));
    return resources.filter((r) => ids.has(String(r.id)));
  }, [activeWork, resources]);

  // caption bar reflects the focused work, else the featured work
  const captionWork = activeWork || featured;

  // ── spine nav ────────────────────────────────────────────────────────────
  const NAV = [
    { key: "wall", label: "Wall", Icon: GalleryVerticalEnd },
    { key: "works", label: "Works", Icon: LayoutGrid, count: stats.works },
    { key: "sets", label: "Sets", Icon: Layers, count: stats.series },
    { key: "materials", label: materialsLabel, Icon: FolderOpen, count: stats.materials },
    { key: "about", label: "About", Icon: User },
  ];
  const goSection = (key) => { setView("wall"); setSection(key); };

  const renderSpine = () => (
    <aside className="sw-spine" aria-label="Gallery rooms">
      <div className="brand">
        <span className="mk"><Frame size={16} strokeWidth={1.8} /></span>
        <span className="who">
          <span className="nm">{wallTitle}</span>
          <span className="rl">{recipeLabel}</span>
        </span>
      </div>
      <nav className="sw-snav">
        {NAV.map(({ key, label, Icon, count }) => (
          <button key={key} type="button" data-nav-key={key} className={section === key && view === "wall" ? "on" : ""} onClick={() => goSection(key)}>
            <Icon size={16} strokeWidth={1.8} />
            <span className="lab">{label}</span>
            {count ? <span className="ct">{count}</span> : null}
          </button>
        ))}
      </nav>
      <div className="spacer" />
      <div className="foot">
        {canManage ? (
          <button type="button" className="sw-btn primary sm" onClick={() => openCompose(null)} style={{ width: "100%", justifyContent: "center" }}>
            <Plus size={14} strokeWidth={2} /> New work
          </button>
        ) : null}
        <div className="who">
          <span className="av">{artist?.avatar ? <img src={artist.avatar} alt="" /> : (artist?.name || "A").trim().charAt(0).toUpperCase()}</span>
          <span>
            <span className="nm">{artist?.name || "Artist"}</span>
            <span className="rl">Artist</span>
          </span>
        </div>
        <div className="ministats">
          <div className="s"><div className="v">{stats.works}</div><div className="k">Works</div></div>
          <div className="s"><div className="v">{stats.series}</div><div className="k">Sets</div></div>
          <div className="s"><div className="v">{stats.materials}</div><div className="k">Kit</div></div>
        </div>
      </div>
    </aside>
  );

  const renderTabbar = () => (
    <nav className="sw-tabbar" aria-label="Sections">
      {[
        { key: "wall", label: "Wall", Icon: GalleryVerticalEnd },
        { key: "works", label: "Works", Icon: LayoutGrid },
        { key: "sets", label: "Sets", Icon: Layers },
        { key: "materials", label: materialsLabel, Icon: FolderOpen },
      ].map(({ key, label, Icon }) => (
        <button key={key} type="button" data-nav-key={key} className={section === key && view === "wall" ? "on" : ""} onClick={() => goSection(key)}>
          <Icon size={18} strokeWidth={1.8} />
          {label}
        </button>
      ))}
    </nav>
  );

  // ── setup strip ──────────────────────────────────────────────────────────
  const renderSetup = () => {
    if (!canManage || setupDismissed || !setupTasks.length) return null;
    const completed = setupTasks.filter((t) => setupDone[t.key]).length;
    if (completed >= setupTasks.length) return null;
    return (
      <div className="sw-setup" data-role="showcase-setup">
        <div className="sh">
          <span className="t">Hang this wall</span>
          <span className="pg">{completed} / {setupTasks.length}</span>
          <button type="button" className="x" onClick={() => setSetupDismissed(true)} aria-label="Dismiss setup"><X size={13} strokeWidth={2} /></button>
        </div>
        <div className="sw-tasks">
          {setupTasks.map((task) => {
            const done = !!setupDone[task.key];
            return (
              <button key={task.key} type="button" className={`sw-task${done ? " done" : ""}`} data-task-key={task.key}
                onClick={() => onTaskClick(task)} disabled={done} title={task.hint || ""}>
                <span className="cb"><Check12 /></span>
                <span className="lab">{task.label}</span>
              </button>
            );
          })}
        </div>
      </div>
    );
  };

  const renderSeriesStrip = () => {
    if (!seriesFacets.length) return null;
    return (
      <div className="sw-block" data-role="series-strip">
        <div className="sw-sec"><h2>Sets &amp; Series</h2></div>
        <div className="sw-sets">
          <button type="button" className={`sw-set${activeSeries === "all" ? " on" : ""}`} onClick={() => setActiveSeries("all")}>
            All <span className="ct">{works.length}</span>
          </button>
          {seriesFacets.map((s) => (
            <button key={s.seriesKey} type="button" className={`sw-set${activeSeries === s.seriesKey ? " on" : ""}`} onClick={() => setActiveSeries(s.seriesKey)}>
              {s.series} <span className="ct">{s.count}</span>
            </button>
          ))}
        </div>
      </div>
    );
  };

  // ── wall home ──────────────────────────────────────────────────────────
  const renderWallHome = () => {
    const isEmpty = !worksLoading && works.length === 0;
    return (
      <>
        <header className="sw-mast" data-role="masthead">
          <div className="lbl">{recipeLabel} · {surfaceLabel}</div>
          <h1>{wallTitle}</h1>
          <p className="stmt">{wallStatement}</p>
          <div className="acts">
            {canManage ? <button type="button" className="sw-btn primary sm" onClick={() => openCompose(null)}><Plus size={14} strokeWidth={2} /> New work</button> : null}
            <button type="button" className="sw-btn sm" onClick={shareWall}><Share2 size={14} strokeWidth={1.8} /> Share wall</button>
          </div>
        </header>

        <div className="sw-picrail"><span className="tick" style={{ left: "16%" }} /><span className="tick" style={{ left: "50%" }} /><span className="tick" style={{ left: "84%" }} /><span className="meta">{stats.works} works</span></div>

        <div style={{ height: 30 }} />
        {renderSetup()}

        {isEmpty ? (
          <div className="sw-empty" data-role="empty-wall">
            <div className="ei"><Frame size={22} strokeWidth={1.6} /></div>
            <h3>{canManage ? "Your wall is ready for its first work" : "This wall has not published its first work yet"}</h3>
            <p>{canManage
              ? "Add an image, title, and statement to begin shaping the showcase."
              : "Check back soon — the artist is still hanging the first pieces."}</p>
            {canManage ? (
              <div className="acts">
                <button type="button" className="sw-btn primary" onClick={() => openCompose(null)}><Plus size={15} strokeWidth={2} /> Publish first work</button>
                <button type="button" className="sw-btn" onClick={openAddMaterial}><FolderOpen size={15} strokeWidth={1.8} /> Add material</button>
              </div>
            ) : null}
          </div>
        ) : worksLoading ? (
          <div className="sw-state">Hanging the wall…</div>
        ) : (
          <>
            {featured ? (
              <div className="sw-block" data-role="featured">
                <div className="sw-sec"><h2>Featured</h2></div>
                <FeaturedHero work={featured} canManage={canManage} onOpen={openWork} onEdit={openCompose} onShare={shareWork} />
              </div>
            ) : null}

            {renderSeriesStrip()}

            <div className="sw-block" data-role="wall-grid">
              <div className="sw-sec">
                <h2>{activeSeries === "all" ? "The wall" : (seriesFacets.find((s) => s.seriesKey === activeSeries)?.series || "Set")}</h2>
                {activeSeries !== "all" ? <button type="button" className="more" onClick={() => setActiveSeries("all")}>Show all</button> : null}
              </div>
              <div className="sw-grid masonry">
                {filteredWorks.map((w) => <WorkCard key={w.id} work={w} canManage={canManage} onOpen={openWork} />)}
              </div>
            </div>

            <div className="sw-block">
              <div className="sw-sec"><h2>{materialsLabel} &amp; Artist</h2></div>
              <div className="sw-matcols">
                <MaterialsRailPreview resources={resources} label={materialsLabel} onOpen={openResource} onViewAll={() => goSection("materials")} />
                <ArtistStrip artist={artist} statement={wallStatement} onShare={shareWall} />
              </div>
            </div>
          </>
        )}
      </>
    );
  };

  const renderWorks = () => (
    <>
      <header className="sw-mast"><div className="lbl"><LayoutGrid size={11} strokeWidth={1.9} /> Works</div><h1>Works</h1><p className="stmt">Every framed work on this wall.</p></header>
      {renderSeriesStrip()}
      <div className="sw-block">
        {worksLoading ? <div className="sw-state">Loading works…</div>
          : filteredWorks.length === 0 ? (
            <div className="sw-empty"><div className="ei"><LayoutGrid size={22} strokeWidth={1.6} /></div>
              <h3>No works {activeSeries !== "all" ? "in this set" : "yet"}</h3>
              <p>{canManage ? "Publish a work to fill the wall." : "Nothing has been hung here yet."}</p>
              {canManage ? <div className="acts"><button type="button" className="sw-btn" onClick={() => openCompose(null)}><Plus size={14} strokeWidth={2} /> New work</button></div> : null}
            </div>
          ) : (
            <div className="sw-grid masonry">{filteredWorks.map((w) => <WorkCard key={w.id} work={w} canManage={canManage} onOpen={openWork} />)}</div>
          )}
      </div>
    </>
  );

  const renderSets = () => (
    <>
      <header className="sw-mast"><div className="lbl"><Layers size={11} strokeWidth={1.9} /> Sets</div><h1>Sets &amp; Series</h1><p className="stmt">Works grouped into series — the rooms of this showing.</p></header>
      {seriesFacets.length === 0 ? (
        <div className="sw-empty"><div className="ei"><Layers size={22} strokeWidth={1.6} /></div>
          <h3>No series yet</h3>
          <p>{canManage ? "Add a Series name when composing a work to group related pieces." : "The artist has not grouped works into series yet."}</p>
          {canManage ? <div className="acts"><button type="button" className="sw-btn" onClick={() => openCompose(null)}><Plus size={14} strokeWidth={2} /> New work</button></div> : null}
        </div>
      ) : (
        seriesFacets.map((s) => (
          <div key={s.seriesKey} className="sw-lane">
            <div className="lh"><span className="nm">{s.series}</span><span className="ct">{s.count} work{s.count === 1 ? "" : "s"}</span></div>
            <div className="sw-grid masonry">{worksForSeries(works, s.seriesKey).map((w) => <WorkCard key={w.id} work={w} canManage={canManage} onOpen={openWork} />)}</div>
          </div>
        ))
      )}
    </>
  );

  const renderMaterials = () => (
    <>
      <header className="sw-mast"><div className="lbl"><FolderOpen size={11} strokeWidth={1.9} /> {materialsLabel}</div><h1>{materialsLabel}</h1><p className="stmt">Press notes, files, links, and credits that support this wall. Private materials stay limited to people with access.</p></header>
      <ShowcaseMaterialsShelf resources={resources} loading={resourcesLoading} canManage={canManage} label={materialsLabel} onOpenResource={openResource} onAddMaterial={openAddMaterial} />
    </>
  );

  const renderAbout = () => (
    <>
      <header className="sw-mast"><div className="lbl"><User size={11} strokeWidth={1.9} /> About</div><h1>{wallTitle}</h1><p className="stmt">{wallStatement}</p></header>
      {renderSetup()}
      <div className="sw-block"><ArtistStrip artist={artist} statement={wallStatement} onShare={shareWall} /></div>
      <div className="sw-block">
        <div className="sw-sec"><h2>At a glance</h2></div>
        <div className="sw-matcols">
          <div><div className="sw-railmat"><span className="info"><span className="t">{stats.works} works</span><span className="ty">on the wall</span></span></div>
            <div className="sw-railmat"><span className="info"><span className="t">{stats.series} series</span><span className="ty">sets</span></span></div>
            <div className="sw-railmat"><span className="info"><span className="t">{stats.materials} materials</span><span className="ty">{materialsLabel.toLowerCase()}</span></span></div></div>
        </div>
      </div>
      {canManage ? (
        <div className="sw-warn"><span className="wi"><Star size={14} strokeWidth={1.8} /></span>
          <span>The wall name, statement, and palette are edited from the Verse command panel (design &amp; settings). The artist details reflect your profile.</span></div>
      ) : null}
    </>
  );

  const renderStage = () => {
    if (view === "compose") {
      return (
        <ShowcaseComposer
          verseId={verseId}
          verseType={verseType}
          mode={composeSeed ? "edit" : "create"}
          seedWork={composeSeed}
          resources={resources}
          canFeature={canManage}
          onCancel={backToWall}
          onSaved={onComposerSaved}
        />
      );
    }
    if (view === "work") {
      return (
        <ShowcaseWorkView
          work={activeWork}
          resources={attachedResources}
          resourcesLoading={resourcesLoading}
          canManage={canManage}
          materialsLabel={materialsLabel}
          onBack={backToWall}
          onShare={shareWork}
          onEdit={openCompose}
          onToggleFeature={toggleFeature}
          onOpenResource={openResource}
        />
      );
    }
    if (worksError) {
      return (
        <div className="sw-empty"><div className="ei"><Frame size={22} strokeWidth={1.6} /></div>
          <h3>Could not load this wall</h3><p>{worksError}</p>
          <div className="acts"><button type="button" className="sw-btn" onClick={fetchWorks}>Try again</button></div></div>
      );
    }
    if (section === "works") return renderWorks();
    if (section === "sets") return renderSets();
    if (section === "materials") return renderMaterials();
    if (section === "about") return renderAbout();
    return renderWallHome();
  };

  // ── Top-level render ───────────────────────────────────────────────────
  return (
    <section className="sw" data-recipe="showcase_wall" data-showcase-surface="true">
      <div className="sw-body">
        {renderSpine()}
        <div className="sw-stagecol">
          <div className="sw-scroll">
            <div className="sw-page">
              <div className="sw-wallplane">
                <div className="sw-pad">{renderStage()}</div>
              </div>
            </div>
          </div>
          {/* bottom wall-text caption bar (hidden on phone via CSS) */}
          <div className="sw-caption" data-role="caption-bar">
            <span className="now">Now showing</span>
            {captionWork ? (
              <>
                <span className="ttl">{captionWork.title}</span>
                {mediumYearLine(captionWork) ? <><span className="sep" /><span className="mt">{mediumYearLine(captionWork)}</span></> : null}
                {captionWork.series ? <><span className="sep" /><span className="mt">{captionWork.series}</span></> : null}
              </>
            ) : <span className="mt">A gallery wall awaiting its first work.</span>}
            <span className="sp" />
            <span className="mt">{stats.works} works · {stats.materials} {materialsLabel.toLowerCase()}</span>
          </div>
        </div>
      </div>

      {renderTabbar()}

      {toast ? <div className="sw-toast" role="status">{toast}</div> : null}

      {textNote ? (
        <div className="sw-note-scrim" onMouseDown={() => setTextNote(null)}>
          <div className="sw-note" onMouseDown={(e) => e.stopPropagation()}>
            <div className="sw-note-head">
              <span>{textNote.title}</span>
              <button type="button" className="sw-iconbtn" onClick={() => setTextNote(null)} aria-label="Close note"><X size={15} strokeWidth={1.9} /></button>
            </div>
            <div className="sw-note-body">{textNote.body}</div>
          </div>
        </div>
      ) : null}
    </section>
  );
}

// Tiny check glyph for the setup checkbox.
function Check12() {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <polyline points="20 6 9 17 4 12" />
    </svg>
  );
}

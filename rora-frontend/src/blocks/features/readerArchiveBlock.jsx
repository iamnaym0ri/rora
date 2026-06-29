// READER — Archive surface (editorial_journal.reader, Phase 3).
//
// The real Reader experience: a quiet publishing archive ("Ink Archive"). This
// block is a full-bleed, self-contained recipe surface (Verse.jsx renders it
// chrome-less via SELF_VERSE_BLEED_BLOCKS) that owns its own top chrome,
// masthead, owner setup strip, topic facets, latest/featured/works index,
// reference shelf, author/about, a focused Reader View, and a work composer.
//
// Data contract it consumes (all already produced by Phase 1 + Phase 2):
//   - manifest.recipe.firstRunTasks / suggestedObjects / starterStructure
//   - feed works with metadata.reader (GET /verses/feed → sanitized reader proj)
//   - verse.library resources (GET /verses/:id/resources, Resource Core gated)
//   - ui.title / subtitle / recipeLabel / surfaceLabel + data.topicPresets
//   - currentUserRole, recipeState.setup_tasks, focusPostId (share landing)
//
// It NEVER renders social-feed chrome (likes/comments/reposts/trending) and
// never exposes a private signed URL — resource access is always re-fetched
// fresh through Resource Core at open time.

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  BookOpen, Library, Plus, Share2, Star, FileText, Layers, Quote,
  PenLine, ListFilter, X, User, Lock, Users, Link2,
} from "lucide-react";
import axios from "../../axios.jsx";
import { useVerse, useVerseManifest, useVerseRuntime } from "../../verseContext.js";
import { createVerseResourcesClient } from "../../api/verseResourcesCore.js";
import {
  normalizeWorks, normalizeWork, latestWork as pickLatest, featuredWorks as pickFeatured,
  buildTopicFacets, worksForTopic, sortByPublished, formatWorkDate, readingMinutes,
} from "./reader/readerWork.js";
import ReaderView from "./reader/ReaderView.jsx";
import ReaderComposer from "./reader/ReaderComposer.jsx";
import ReaderReferenceShelf, { ReferenceRailPreview } from "./reader/ReaderReferenceShelf.jsx";
import "../../verse.css";
import "../../verse-reader.css";

const UPDATE_ENDPOINT = "/verses/aesthetic/posts/update";
const MANAGER_ROLES = new Set(["owner", "admin", "cohost", "co_host", "co-host", "host", "steward", "mod", "moderator"]);

function isManagerRole(role) {
  return MANAGER_ROLES.has(String(role || "").trim().toLowerCase());
}

function asTextList(value) {
  return Array.isArray(value)
    ? value.map((v) => String(v || "").trim()).filter(Boolean)
    : [];
}

function resourceType(resource) {
  return String(resource?.resource_type || resource?.resourceType || "file").toLowerCase();
}

export default function ReaderArchiveBlock({ verseId: verseIdProp, ui = {}, data = {}, behavior = {} }) {
  const verse = useVerse();
  const { emitIntent, currentUserRole, recipeState } = verse;
  const manifest = useVerseManifest();
  const runtime = useVerseRuntime();

  // Prefer the verse context's resolved NUMERIC verse_id. The block prop
  // (payload.id) falls back to the verse SLUG for unpublished/preview routes
  // (see Verse.jsx + verseNav withVerseId), and the slug breaks both the
  // numeric-only /verses/:id/resources route (400 BAD_VERSE_ID) and the feed
  // subaccount lookup (404 "No subaccount found for verseType"). Resolve it the
  // same way every other resource caller does (commandPanelResourcesSection,
  // channelResourceShelf): useVerse().verseId first.
  const verseId = verse.verseId ?? runtime.verseId ?? verseIdProp ?? null;
  const verseType =
    data.verseType || behavior.verseType || runtime.verseType || manifest?.verseType || "";

  const managerByRole = isManagerRole(currentUserRole);

  // ── View state ─────────────────────────────────────────────────────────
  const [view, setView] = useState("archive"); // archive | reader | compose
  const [archiveSection, setArchiveSection] = useState("home"); // home | references | about
  const [activeWork, setActiveWork] = useState(null);
  const [composeSeed, setComposeSeed] = useState(null);
  const [activeTopic, setActiveTopic] = useState("all");
  const [paperMode, setPaperMode] = useState(false);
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

  const fetchWorks = useCallback(async () => {
    if (!verseId) return;
    setWorksLoading(true);
    setWorksError("");
    try {
      const res = await axios.get(behavior?.endpoint || "/verses/feed", {
        params: { verseId, verseType, limit: 48, contentFamily: "text_only", sort: "latest" },
      });
      const items = Array.isArray(res.data?.items) ? res.data.items : [];
      setWorks(normalizeWorks(items));
    } catch (err) {
      setWorksError(err?.response?.data?.error || "Could not load this archive.");
    } finally {
      setWorksLoading(false);
    }
  }, [verseId, verseType, behavior?.endpoint]);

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

  // The Reference Shelf is mutated from the Command Panel, which lives OUTSIDE
  // this block, so a newly added reference would otherwise not appear until a
  // full reload. Listen for the panel's resource-changed signal and re-fetch.
  useEffect(() => {
    const onResChange = () => { void fetchResources(); };
    window.addEventListener("rora:resource-changed", onResChange);
    return () => window.removeEventListener("rora:resource-changed", onResChange);
  }, [fetchResources]);

  // ── Derived ────────────────────────────────────────────────────────────
  const topicPresets = useMemo(() => {
    const fromData = asTextList(data.topicPresets);
    if (fromData.length) return fromData;
    return asTextList(manifest?.recipe?.starterStructure?.readerTopics)
      .concat(asTextList(manifest?.recipe?.variant?.readerTopics));
  }, [data.topicPresets, manifest?.recipe?.starterStructure?.readerTopics, manifest?.recipe?.variant?.readerTopics]);

  const sortedWorks = useMemo(() => sortByPublished(works), [works]);
  const latest = useMemo(() => pickLatest(works), [works]);
  const featured = useMemo(() => pickFeatured(works), [works]);
  const topicFacets = useMemo(() => buildTopicFacets(works, topicPresets), [works, topicPresets]);
  const filteredWorks = useMemo(() => worksForTopic(sortedWorks, activeTopic), [sortedWorks, activeTopic]);

  const archiveTitle = ui.title || manifest?.identity?.name || "Reader Archive";
  const archiveDesc = ui.subtitle || ui.description || "A quiet publishing archive for written work and references.";
  const recipeLabel = ui.recipeLabel || "Reader";

  const curator = useMemo(() => {
    const a = latest?.author;
    if (a && a.name && a.name !== "Curator") return a;
    const any = works.find((w) => w.author?.name && w.author.name !== "Curator");
    return any?.author || { name: archiveTitle, avatar: null };
  }, [latest, works, archiveTitle]);

  // ── Setup tasks ───────────────────────────────────────────────────────
  const setupTasks = useMemo(() => {
    const tasks = manifest?.recipe?.firstRunTasks;
    return Array.isArray(tasks) ? tasks : [];
  }, [manifest?.recipe?.firstRunTasks]);

  const setupDone = useMemo(() => {
    const map = {};
    const rows = Array.isArray(recipeState?.setup_tasks) ? recipeState.setup_tasks : [];
    for (const row of rows) {
      const key = row && (row.task_key || row.taskKey || row.key);
      if (key && (row.completed_at != null || row.completedAt != null || row.done === true)) map[key] = true;
    }
    return { ...map, ...pendingTasks };
  }, [recipeState?.setup_tasks, pendingTasks]);

  // ── Actions ───────────────────────────────────────────────────────────
  const showToast = useCallback((msg) => {
    setToast(msg);
    window.clearTimeout(showToast._t);
    showToast._t = window.setTimeout(() => setToast(""), 2600);
  }, []);

  const openWork = useCallback((work) => {
    if (!work) return;
    setActiveWork(work);
    setView("reader");
    if (typeof window !== "undefined") window.scrollTo({ top: 0, behavior: "auto" });
  }, []);

  const backToArchive = useCallback(() => {
    setView("archive");
    setActiveWork(null);
    setComposeSeed(null);
  }, []);

  const openCompose = useCallback((seed = null) => {
    setComposeSeed(seed);
    setView("compose");
    if (typeof window !== "undefined") window.scrollTo({ top: 0, behavior: "auto" });
  }, []);

  const shareWork = useCallback((work) => {
    if (!work) return;
    // The verse-post share system only generates a public share link for a
    // post whose visibility is "public" (shareModel gates on it). Sharing a
    // private/members work would dead-end at link creation, so gate it here
    // with an honest toast rather than opening a sheet that can't share.
    if (String(work.visibility || "public") !== "public") {
      showToast("Only public works can be shared.");
      return;
    }
    emitIntent({
      type: "SHARE_POST",
      from: "ReaderArchiveBlock",
      payload: { postId: work.id, post: work.rawPost, verseType, title: work.title, text: work.excerpt },
    });
  }, [emitIntent, verseType, showToast]);

  const shareArchive = useCallback(() => {
    if (typeof window === "undefined") return;
    const url = `${window.location.origin}${window.location.pathname}`;
    if (navigator?.clipboard?.writeText) {
      navigator.clipboard.writeText(url).then(() => showToast("Archive link copied")).catch(() => showToast(url));
    } else {
      showToast(url);
    }
  }, [showToast]);

  const openAddReference = useCallback(() => {
    setArchiveSection("references");
    setView("archive");
    emitIntent({
      type: "OPEN_COMMAND_PANEL",
      from: "ReaderArchiveBlock",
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
      else showToast("This reference has no accessible file.");
    } catch {
      showToast("You don’t have access to this reference.");
    }
  }, [resourceClient, verseId, showToast]);

  const toggleFeature = useCallback(async (work) => {
    if (!work || !canManage) return;
    const next = !work.featured;
    // optimistic
    setWorks((prev) => prev.map((w) => (w.id === work.id ? { ...w, featured: next } : w)));
    try {
      const fd = new FormData();
      fd.append("meta", JSON.stringify({
        verseId, verseType, postId: String(work.id), reader: { featured: next },
      }));
      await axios.post(UPDATE_ENDPOINT, fd, { headers: { "Content-Type": "multipart/form-data" } });
      showToast(next ? "Work featured" : "Work unfeatured");
    } catch {
      // rollback
      setWorks((prev) => prev.map((w) => (w.id === work.id ? { ...w, featured: !next } : w)));
      showToast("Could not update featured state.");
    }
  }, [canManage, verseId, verseType, showToast]);

  const onComposerSaved = useCallback(async ({ postId } = {}) => {
    await fetchWorks();
    setView("archive");
    setComposeSeed(null);
    if (postId) {
      // best-effort: open the freshly saved work
      try {
        const res = await axios.get("/verses/feed/item", { params: { postId, verseType, verseId } });
        const work = normalizeWork(res.data?.post);
        if (work && work.id) { openWork(work); return; }
      } catch { /* fall through to archive */ }
    }
    showToast("Work saved");
  }, [fetchWorks, verseType, verseId, openWork, showToast]);

  // ── Setup task click ──────────────────────────────────────────────────
  const onTaskClick = useCallback((task) => {
    if (!task || !task.key || setupDone[task.key]) return;
    setPendingTasks((p) => ({ ...p, [task.key]: true }));
    emitIntent({ type: "COMPLETE_SETUP_TASK", from: "ReaderArchiveBlock", payload: { taskKey: task.key } });
    switch (task.key) {
      case "publish-first-work": openCompose(null); break;
      case "add-first-reference": openAddReference(); break;
      case "choose-topics": setView("archive"); setArchiveSection("home"); break;
      case "feature-work": setView("archive"); setArchiveSection("home"); showToast("Tap ☆ on a work to feature it"); break;
      case "add-archive-description": setView("archive"); setArchiveSection("about"); break;
      case "complete-author-bio": setView("archive"); setArchiveSection("about"); break;
      case "share-reader": shareArchive(); break;
      default: break;
    }
  }, [setupDone, emitIntent, openCompose, openAddReference, showToast, shareArchive]);

  // ── Command-provider bridge (window event from verseNav) ───────────────
  useEffect(() => {
    const handler = (e) => {
      const action = e?.detail?.action;
      switch (action) {
        case "new-work": openCompose(null); break;
        case "open-references": setView("archive"); setArchiveSection("references"); break;
        case "add-reference": openAddReference(); break;
        case "manage-topics": setView("archive"); setArchiveSection("home"); break;
        case "feature-work": setView("archive"); setArchiveSection("home"); showToast("Tap ☆ on a work to feature it"); break;
        case "edit-profile": setView("archive"); setArchiveSection("about"); break;
        case "share-archive": shareArchive(); break;
        case "view-setup": setView("archive"); setArchiveSection("home"); setSetupDismissed(false); break;
        default: break;
      }
    };
    window.addEventListener("rora:reader-action", handler);
    return () => window.removeEventListener("rora:reader-action", handler);
  }, [openCompose, openAddReference, shareArchive, showToast]);

  // ── focusPostId share landing → open Reader View ───────────────────────
  useEffect(() => {
    if (typeof window === "undefined" || worksLoading) return;
    const fp = String(new URLSearchParams(window.location.search).get("focusPostId") || "").trim();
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
      } catch { /* silently fall back to archive */ }
      clearParam();
    })();
  }, [worksLoading, works, verseType, verseId, openWork]);

  // ── Attached resources for the active reader work ──────────────────────
  const attachedResources = useMemo(() => {
    if (!activeWork) return [];
    const ids = new Set((activeWork.resourceIds || []).map(String));
    return resources.filter((r) => ids.has(String(r.id)));
  }, [activeWork, resources]);

  const stats = useMemo(() => ({
    works: works.length,
    topics: topicFacets.filter((t) => t.count > 0).length,
    references: resources.length,
    featured: featured.length,
  }), [works.length, topicFacets, resources.length, featured.length]);

  // ── Render helpers ─────────────────────────────────────────────────────
  const NavButton = ({ section, label }) => (
    <button
      type="button"
      className={view === "archive" && archiveSection === section ? "on" : ""}
      onClick={() => { setView("archive"); setArchiveSection(section); }}
    >
      {label}
    </button>
  );

  const renderChrome = () => (
    <div className="rd-chrome">
      <span className="mk"><BookOpen size={15} strokeWidth={1.8} /></span>
      <span className="nm">{archiveTitle}</span>
      <nav className="rd-nav" aria-label="Reader sections">
        <NavButton section="home" label="Archive" />
        <NavButton section="references" label="References" />
        <NavButton section="about" label="About" />
      </nav>
      <span className="sp" />
      {canManage ? (
        <button type="button" className="rd-btn primary sm" onClick={() => openCompose(null)}>
          <PenLine size={14} strokeWidth={1.9} /> New work
        </button>
      ) : null}
      <button type="button" className="rd-iconbtn" title="Share archive" aria-label="Share archive" onClick={shareArchive}>
        <Share2 size={15} strokeWidth={1.8} />
      </button>
    </div>
  );

  const renderSetupStrip = () => {
    if (!canManage || setupDismissed || !setupTasks.length) return null;
    const completed = setupTasks.filter((t) => setupDone[t.key]).length;
    if (completed >= setupTasks.length) return null;
    return (
      <div className="rd-setup" data-role="reader-setup">
        <div className="sh">
          <span className="t">Start this Reader</span>
          <span className="pg">{completed} / {setupTasks.length}</span>
          <button type="button" className="x" onClick={() => setSetupDismissed(true)} aria-label="Dismiss setup">
            <X size={13} strokeWidth={2} />
          </button>
        </div>
        <div className="rd-tasks">
          {setupTasks.map((task) => {
            const done = !!setupDone[task.key];
            return (
              <button
                key={task.key}
                type="button"
                className={`rd-task${done ? " done" : ""}`}
                data-task-key={task.key}
                onClick={() => onTaskClick(task)}
                disabled={done}
                title={task.hint || ""}
              >
                <span className="cb"><Check12 /></span>
                <span className="lab">{task.label}</span>
              </button>
            );
          })}
        </div>
      </div>
    );
  };

  const renderAuthorStrip = () => (
    <div className="rd-author" data-role="author-strip">
      <span className="av">
        {curator.avatar ? <img src={curator.avatar} alt="" /> : (curator.name || "C").trim().charAt(0).toUpperCase()}
      </span>
      <div className="who">
        <div className="role">Curator</div>
        <div className="nm">{curator.name}</div>
        <p className="bio">{archiveDesc}</p>
        <div className="links">
          <button type="button" className="rd-alink" onClick={shareArchive}>
            <Share2 size={12} strokeWidth={1.8} /> Share archive
          </button>
        </div>
      </div>
    </div>
  );

  const renderStats = () => (
    <div className="rd-stats" data-role="archive-stats">
      <div className="rd-stat"><div className="v">{stats.works}</div><div className="k">Works</div></div>
      <div className="rd-stat"><div className="v">{stats.topics}</div><div className="k">Topics</div></div>
      <div className="rd-stat"><div className="v">{stats.references}</div><div className="k">References</div></div>
      <div className="rd-stat"><div className="v">{stats.featured}</div><div className="k">Featured</div></div>
    </div>
  );

  const renderWorkRow = (work) => (
    <div
      key={work.id}
      className="rd-work"
      role="button"
      tabIndex={0}
      onClick={() => openWork(work)}
      onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); openWork(work); } }}
    >
      <div className="topline">
        <span className="topic">{work.topic}</span>
        <span>·</span>
        <span>{formatWorkDate(work.publishedAt)}</span>
        {work.resourceIds.length ? (
          <>
            <span>·</span>
            <span className="rd-resind"><FileText size={11} strokeWidth={1.8} /> {work.resourceIds.length} ref</span>
          </>
        ) : null}
        {canManage && work.visibility !== "public" ? (
          <>
            <span>·</span>
            <span className={`rd-vis ${work.visibility === "private" ? "private" : "members"}`}>
              {work.visibility === "private" ? <Lock size={11} strokeWidth={1.8} /> : <Users size={11} strokeWidth={1.8} />}
              {work.visibility === "private" ? "Private" : "Members"}
            </span>
          </>
        ) : null}
      </div>
      <h3>{work.title}</h3>
      {work.excerpt ? <p className="excerpt">{work.excerpt}</p> : null}
      <div className="foot">
        <span>{work.author?.name || "Curator"}</span>
        <span>·</span>
        <span>{readingMinutes(work)} min</span>
        {canManage ? (
          <button
            type="button"
            className="rd-alink"
            style={work.featured ? { color: "var(--rd-brass)", borderColor: "var(--rd-brass)" } : undefined}
            onClick={(e) => { e.stopPropagation(); toggleFeature(work); }}
            title={work.featured ? "Unfeature" : "Feature"}
          >
            <Star size={12} strokeWidth={1.8} fill={work.featured ? "currentColor" : "none"} />
            {work.featured ? "Featured" : "Feature"}
          </button>
        ) : null}
        <button type="button" className="rd-alink" onClick={(e) => { e.stopPropagation(); shareWork(work); }}>
          <Share2 size={12} strokeWidth={1.8} /> Share
        </button>
      </div>
    </div>
  );

  // ── Archive sections ────────────────────────────────────────────────────
  const renderHome = () => {
    const isEmptyArchive = !worksLoading && works.length === 0;
    return (
      <>
        <header className="rd-mast" data-role="masthead">
          <div className="lbl"><Library size={12} strokeWidth={1.9} /> {recipeLabel} · {ui.surfaceLabel || "Archive"}</div>
          <h1>{archiveTitle}</h1>
          <p className="desc">{archiveDesc}</p>
          <div className="line">
            <b>{curator.name}</b>
            <span className="sep" />
            <span>{stats.works} works</span>
            <span className="sep" />
            <span>{stats.topics} topics</span>
            <span className="sep" />
            <span>{stats.references} references</span>
          </div>
        </header>

        {renderSetupStrip()}

        {isEmptyArchive ? (
          // Furnished empty state: a new archive still fills the page and reads
          // as intentional — hero + a calm "what a Reader holds" guide in the
          // main column, curator + reference shelf preview in the rail.
          <div className="rd-grid" data-role="empty-archive">
            <div className="rd-main">
              <div className="rd-empty rd-empty-hero">
                <div className="ei"><BookOpen size={22} strokeWidth={1.6} /></div>
                <h3>{canManage ? "This Reader is ready for its first work" : "Nothing published yet"}</h3>
                <p>
                  {canManage
                    ? "Add an essay, paper, PDF, or reference to begin building the archive."
                    : "This archive has not published its first work yet."}
                </p>
                {canManage ? (
                  <div className="acts">
                    <button type="button" className="rd-btn primary" onClick={() => openCompose(null)}>
                      <PenLine size={15} strokeWidth={1.9} /> Publish first work
                    </button>
                    <button type="button" className="rd-btn" onClick={openAddReference}>
                      <Plus size={15} strokeWidth={1.9} /> Add reference
                    </button>
                  </div>
                ) : null}
              </div>

              <div className="rd-guide" data-role="reader-guide">
                <div className="rd-sec"><h2>What lives in a Reader</h2></div>
                <div className="rd-guide-grid">
                  <div className="rd-guide-card">
                    <span className="gi"><BookOpen size={15} strokeWidth={1.8} /></span>
                    <b>Essays &amp; papers</b>
                    <span>Written works, filed by topic and read like a page.</span>
                  </div>
                  <div className="rd-guide-card">
                    <span className="gi"><FileText size={15} strokeWidth={1.8} /></span>
                    <b>PDFs &amp; files</b>
                    <span>Attach the full paper or document to a work.</span>
                  </div>
                  <div className="rd-guide-card">
                    <span className="gi"><Link2 size={15} strokeWidth={1.8} /></span>
                    <b>Source links</b>
                    <span>Keep external sources on the reference shelf.</span>
                  </div>
                  <div className="rd-guide-card">
                    <span className="gi"><Quote size={15} strokeWidth={1.8} /></span>
                    <b>Notes</b>
                    <span>Short text notes that support the archive.</span>
                  </div>
                </div>
              </div>
            </div>

            <aside className="rd-rail">
              {renderAuthorStrip()}
              <ReferenceRailPreview
                resources={resources}
                onOpen={openResource}
                onViewAll={() => { setView("archive"); setArchiveSection("references"); }}
              />
            </aside>
          </div>
        ) : (
          <div className="rd-grid">
            <div className="rd-main">
              {/* topic chips */}
              {topicFacets.length ? (
                <div className="rd-block">
                  <div className="rd-topics" role="tablist" aria-label="Topics">
                    <button
                      type="button"
                      className={`rd-chip${activeTopic === "all" ? " on" : ""}`}
                      onClick={() => setActiveTopic("all")}
                    >
                      All <span className="ct">{works.length}</span>
                    </button>
                    {topicFacets.map((t) => (
                      <button
                        key={t.topicKey}
                        type="button"
                        className={`rd-chip${activeTopic === t.topicKey ? " on" : ""}`}
                        onClick={() => setActiveTopic(t.topicKey)}
                      >
                        {t.topic} <span className="ct">{t.count}</span>
                      </button>
                    ))}
                  </div>
                </div>
              ) : null}

              {/* latest */}
              {activeTopic === "all" && latest ? (
                <div className="rd-block">
                  <div className="rd-sec"><h2>Latest</h2></div>
                  <button
                    type="button"
                    className="rd-latest"
                    onClick={() => openWork(latest)}
                  >
                    <div className="topline"><Quote size={12} strokeWidth={1.9} /> {latest.topic} · {formatWorkDate(latest.publishedAt)}</div>
                    <h3>{latest.title}</h3>
                    {latest.excerpt ? <p className="excerpt">{latest.excerpt}</p> : null}
                    <div className="foot">
                      <span>{latest.author?.name || "Curator"}</span>
                      <span>·</span>
                      <span>{readingMinutes(latest)} min read</span>
                      {latest.resourceIds.length ? <span className="rd-resind"><FileText size={11} strokeWidth={1.8} /> {latest.resourceIds.length} attached</span> : null}
                    </div>
                  </button>
                </div>
              ) : null}

              {/* featured */}
              {activeTopic === "all" && featured.length ? (
                <div className="rd-block">
                  <div className="rd-sec"><h2>Featured</h2></div>
                  <div className="rd-feat">
                    {featured.slice(0, 6).map((w) => (
                      <button key={w.id} type="button" className="rd-featc" onClick={() => openWork(w)}>
                        <div className="star"><Star size={11} strokeWidth={1.9} fill="currentColor" /> Featured</div>
                        <h4>{w.title}</h4>
                        {w.excerpt ? <p className="ex">{w.excerpt}</p> : null}
                        <div className="foot"><span>{w.topic}</span><span>·</span><span>{readingMinutes(w)} min</span></div>
                      </button>
                    ))}
                  </div>
                </div>
              ) : null}

              {/* works index */}
              <div className="rd-block" data-role="works-index">
                <div className="rd-sec">
                  <h2>{activeTopic === "all" ? "All works" : (topicFacets.find((t) => t.topicKey === activeTopic)?.topic || "Works")}</h2>
                  {activeTopic !== "all" ? (
                    <button type="button" className="more" onClick={() => setActiveTopic("all")}>
                      <ListFilter size={13} strokeWidth={1.9} /> Clear filter
                    </button>
                  ) : null}
                </div>
                {worksLoading ? (
                  <div className="rd-state">Loading works…</div>
                ) : filteredWorks.length === 0 ? (
                  <div className="rd-empty">
                    <div className="ei"><Layers size={22} strokeWidth={1.6} /></div>
                    <h3>No works in this topic</h3>
                    <p>{canManage ? "Publish a work under this topic to fill it in." : "Nothing has been filed under this topic yet."}</p>
                    {canManage ? (
                      <div className="acts">
                        <button type="button" className="rd-btn" onClick={() => openCompose(null)}>
                          <PenLine size={14} strokeWidth={1.9} /> New work
                        </button>
                      </div>
                    ) : null}
                  </div>
                ) : (
                  filteredWorks.map(renderWorkRow)
                )}
              </div>
            </div>

            {/* rail */}
            <aside className="rd-rail">
              {renderAuthorStrip()}
              <ReferenceRailPreview
                resources={resources}
                onOpen={openResource}
                onViewAll={() => { setView("archive"); setArchiveSection("references"); }}
              />
              {renderStats()}
            </aside>
          </div>
        )}
      </>
    );
  };

  const renderReferences = () => (
    <>
      <header className="rd-mast" data-role="references-head">
        <div className="lbl"><Library size={12} strokeWidth={1.9} /> Reference Shelf</div>
        <h1>References</h1>
        <p className="desc">PDFs, source links, files, and notes that support this archive. Private references stay limited to people with access.</p>
      </header>
      <ReaderReferenceShelf
        resources={resources}
        loading={resourcesLoading}
        canManage={canManage}
        onOpenResource={openResource}
        onAddReference={openAddReference}
      />
    </>
  );

  const renderAbout = () => (
    <>
      <header className="rd-mast" data-role="about-head">
        <div className="lbl"><User size={12} strokeWidth={1.9} /> About</div>
        <h1>{archiveTitle}</h1>
        <p className="desc">{archiveDesc}</p>
      </header>
      {renderSetupStrip()}
      <div className="rd-block">{renderAuthorStrip()}</div>
      <div className="rd-block">{renderStats()}</div>
      {canManage ? (
        <div className="rd-warn">
          <span className="wi"><Quote size={14} strokeWidth={1.8} /></span>
          <span>Archive name, description, and palette are edited from the Verse command panel (design &amp; settings). The author bio reflects the curator profile.</span>
        </div>
      ) : null}
    </>
  );

  // ── Top-level render ────────────────────────────────────────────────────
  return (
    <section className="rd" data-recipe="reader" data-reader-surface="true">
      {renderChrome()}
      <div className="rd-scroll">
        <div className="rd-page">
          {view === "compose" ? (
            <ReaderComposer
              verseId={verseId}
              verseType={verseType}
              mode={composeSeed ? "edit" : "create"}
              seedWork={composeSeed}
              topicPresets={topicPresets}
              resources={resources}
              canFeature={canManage}
              onCancel={backToArchive}
              onSaved={onComposerSaved}
            />
          ) : view === "reader" ? (
            <ReaderView
              work={activeWork}
              resources={attachedResources}
              resourcesLoading={resourcesLoading}
              onBack={backToArchive}
              onShare={shareWork}
              onOpenResource={openResource}
              paperMode={paperMode}
              onTogglePaper={setPaperMode}
            />
          ) : worksError ? (
            <div className="rd-empty">
              <div className="ei"><BookOpen size={22} strokeWidth={1.6} /></div>
              <h3>Could not load this archive</h3>
              <p>{worksError}</p>
              <div className="acts"><button type="button" className="rd-btn" onClick={fetchWorks}>Try again</button></div>
            </div>
          ) : archiveSection === "references" ? (
            renderReferences()
          ) : archiveSection === "about" ? (
            renderAbout()
          ) : (
            renderHome()
          )}
        </div>
      </div>

      {toast ? <div className="rd-toast" role="status">{toast}</div> : null}

      {textNote ? (
        <div className="rd-note-scrim" onMouseDown={() => setTextNote(null)}>
          <div className="rd-note" onMouseDown={(e) => e.stopPropagation()}>
            <div className="rd-note-head">
              <span>{textNote.title}</span>
              <button type="button" className="rd-iconbtn" onClick={() => setTextNote(null)} aria-label="Close note">
                <X size={15} strokeWidth={1.9} />
              </button>
            </div>
            <div className="rd-note-body">{textNote.body}</div>
          </div>
        </div>
      ) : null}
    </section>
  );
}

// Tiny check glyph for the setup checkbox (kept inline to avoid an extra import).
function Check12() {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <polyline points="20 6 9 17 4 12" />
    </svg>
  );
}

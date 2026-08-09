// SHOWCASE WALL — gallery_showcase.showcase_wall recipe surface ("The Atrium").
//
// A calm, full-bleed gallery wall (NOT an image feed). This block is a
// full-bleed, self-contained recipe surface (Verse.jsx renders it chrome-less
// via SELF_VERSE_BLEED_BLOCKS) that owns its left gallery SPINE, masthead, owner
// setup strip, featured wall hero, series strip, hung wall grid, materials shelf,
// artist panel, a focused Work View, a work composer, and a caption bar.
//
// After the logical closure it consumes exactly one server contract — the
// canonical Showcase runtime boundary (`useShowcaseRuntime`) — and derives NO
// authority of its own:
//
//   · management actions come from `runtime.capabilities`, never from a role
//     label, a Resource-manager boolean, or who authored a work;
//   · the lead work comes from `runtime.summary.featuredWorkId`, never from
//     sorting booleans;
//   · counts and series facets come from the whole-Verse summary, never from
//     however many works happen to be loaded;
//   · work images are whatever descriptor the server projected — a protected
//     image renders a tombstone instead of a URL;
//   · section/series/work coordinates live in the URL, so reload, Back and a
//     shared link all resolve the same view.
//
// It never renders social chrome (likes/comments/reposts/trending) and never
// renders a private signed URL — access is always re-resolved server-side.

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Frame, GalleryVerticalEnd, LayoutGrid, Layers, FolderOpen, User,
  Plus, Share2, Star, PencilLine, X, Lock, Users, Image as ImageIcon,
} from "lucide-react";
import axios from "../../axios.jsx";
import { useVerse, useVerseManifest, useVerseRuntime } from "../../verseContext.js";
import { createVerseResourcesClient } from "../../api/verseResourcesCore.js";
import { mediumYearLine, sortWorks } from "./showcase/showcaseWork.js";
import {
  draftForWork, resolveFeaturedWork, summarySeriesFacets,
} from "./showcase/showcaseRuntimeModel.js";
import { workImageSizing, workImageSrc, workImageUnavailableReason } from "./showcase/showcaseImage.js";
import useShowcaseRuntime from "./showcase/useShowcaseRuntime.js";
import ShowcaseWorkView from "./showcase/ShowcaseWorkView.jsx";
import ShowcaseComposer from "./showcase/ShowcaseComposer.jsx";
import ShowcaseMaterialsShelf, { MaterialsRailPreview } from "./showcase/ShowcaseMaterialsShelf.jsx";
import "../../verse.css";
import "../../verse-showcase.css";

function resourceType(resource) {
  return String(resource?.resource_type || resource?.resourceType || "file").toLowerCase();
}

// ── small presentational pieces ────────────────────────────────────────────

function WorkArt({ work, eager = false }) {
  const src = workImageSrc(work.image);
  const unavailable = workImageUnavailableReason(work.image);
  return (
    <div className="sw-art">
      {src ? (
        <img
          src={src}
          alt={work.title}
          loading={eager ? "eager" : "lazy"}
          {...workImageSizing(work.image)}
        />
      ) : (
        <div className="ph" title={unavailable || undefined}>
          <ImageIcon size={26} strokeWidth={1.4} />
        </div>
      )}
    </div>
  );
}

function CornerTag({ visibility }) {
  const v = String(visibility || "public").toLowerCase();
  if (v === "private" || v === "owner_only") return <span className="sw-corner private"><Lock size={11} strokeWidth={1.8} /> Private</span>;
  if (v === "members" || v === "followers") return <span className="sw-corner members"><Users size={11} strokeWidth={1.8} /> Members</span>;
  return null;
}

function WorkCard({ work, showVisibility, onOpen }) {
  return (
    <button type="button" className="sw-frame hung" onClick={() => onOpen(work)}>
      <div className="matte">
        <WorkArt work={work} />
        {(showVisibility && work.visibility !== "public") ? (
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

function FeaturedHero({ work, canEdit, onOpen, onEdit, onShare }) {
  const src = workImageSrc(work.image);
  const isPublic = String(work.visibility || "public") === "public";
  return (
    <div className="sw-feat" role="button" tabIndex={0}
      onClick={() => onOpen(work)}
      onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onOpen(work); } }}>
      <div className="pic">
        <div className="sw-art">
          {src
            ? <img src={src} alt={work.title} {...workImageSizing(work.image)} />
            : <div className="ph"><ImageIcon size={34} strokeWidth={1.3} /></div>}
        </div>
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
          {canEdit && onEdit ? <button type="button" className="sw-ghostbtn light" onClick={() => onEdit(work)}><PencilLine size={13} strokeWidth={1.8} /> Edit</button> : null}
        </div>
      </div>
    </div>
  );
}

function ArtistStrip({ artist, statement, onShare }) {
  const name = artist?.displayName || "Artist";
  const initial = name.trim().charAt(0).toUpperCase();
  const avatarSrc = typeof artist?.avatar?.src === "string" ? artist.avatar.src : "";
  const bio = artist?.bio || statement;
  return (
    <div className="sw-artist" data-role="artist-strip">
      <span className="av">{avatarSrc ? <img src={avatarSrc} alt="" /> : initial}</span>
      <div className="who">
        <div className="role">Artist</div>
        <div className="nm">{name}</div>
        {bio ? <p className="bio">{bio}</p> : null}
        <div className="links">
          {(artist?.links || []).map((link) => (
            <a key={link.url} className="sw-alink" href={link.url} target="_blank" rel="noopener noreferrer">
              {link.label || link.url}
            </a>
          ))}
          <button type="button" className="sw-alink" onClick={onShare}><Share2 size={12} strokeWidth={1.8} /> Share wall</button>
        </div>
      </div>
    </div>
  );
}

// `behavior` is intentionally not read any more: the wall's data source, sort
// and page size are decided by the canonical Showcase runtime, not by compiled
// feed hints, so honouring them here would reintroduce a second read contract.
export default function ShowcaseWallBlock({
  verseId: verseIdProp, ui = {}, data = {}, publicSlug = null,
}) {
  const verse = useVerse();
  const { emitIntent } = verse;
  const manifest = useVerseManifest();
  const runtimeCtx = useVerseRuntime();

  // Prefer the resolved NUMERIC verse_id (the block prop falls back to the slug
  // on preview routes, which breaks the numeric-only resource route).
  const verseId = publicSlug ? null : (verse.verseId ?? runtimeCtx.verseId ?? verseIdProp ?? null);

  const sc = useShowcaseRuntime({ verseId, publicSlug });
  const {
    runtime, works, activeWork, activeWorkError, loading, loadingMore, hasMore,
    error: worksError, section, seriesKey, seriesLabel, workId, composer, setComposer,
    navigate, applySeriesFilter, loadMore, refresh, actions, isPublic,
  } = sc;

  const capabilities = runtime?.capabilities || {};
  const canPublish = capabilities.canPublishWorks === true;
  const canEdit = capabilities.canEditWorks === true;
  const canFeature = capabilities.canFeatureWorks === true;
  const canManageMaterials = capabilities.canManageMaterials === true;
  const isOwnerView = runtime?.viewer?.scope === "owner";

  const identity = runtime?.identity || {};
  // Memoized so the empty fallback is a STABLE object; a fresh literal each
  // render would re-run every derived memo that depends on the summary.
  const summary = useMemo(
    () => runtime?.summary || { workCount: 0, series: [], featuredWorkId: null, featuredOverflow: 0 },
    [runtime?.summary],
  );
  const materialsLabel = identity.materialsLabel || ui.materialsLabel || data.materialsLabel || "Materials";
  const wallTitle = identity.title || ui.title || manifest?.identity?.name || "Showcase Wall";
  const wallStatement = identity.statement || ui.subtitle || ui.description || "";
  const recipeLabel = identity.recipeLabel || ui.recipeLabel || "Showcase Wall";
  const surfaceLabel = identity.surfaceLabel || ui.surfaceLabel || "The Wall";
  const artist = identity.artist || null;

  // ── Local surface state ──────────────────────────────────────────────────
  const [setupDismissed, setSetupDismissed] = useState(false);
  const [toast, setToast] = useState("");
  const [textNote, setTextNote] = useState(null);
  const [resources, setResources] = useState([]);
  const [resourcesLoading, setResourcesLoading] = useState(!publicSlug);
  const [resourcesError, setResourcesError] = useState("");
  const scrollRef = useRef(null);

  const resourceClient = useMemo(() => createVerseResourcesClient(axios), []);

  const showToast = useCallback((msg) => {
    setToast(msg);
    window.clearTimeout(showToast._t);
    showToast._t = window.setTimeout(() => setToast(""), 2600);
  }, []);

  // Materials remain fully Resource Core owned; a public wall has no shelf,
  // because Studio Materials carry member visibility.
  const fetchResources = useCallback(async () => {
    if (!verseId || isPublic) { setResourcesLoading(false); return; }
    setResourcesLoading(true);
    setResourcesError("");
    try {
      const out = await resourceClient.listResources(verseId, { scope_type: "verse" });
      setResources(Array.isArray(out?.resources) ? out.resources : []);
    } catch (err) {
      // A failed list is NOT an empty shelf. Saying so is the difference between
      // "nothing here yet" and "we could not reach your materials".
      setResources([]);
      setResourcesError(err?.response?.data?.error || "Could not load materials.");
    } finally {
      setResourcesLoading(false);
    }
  }, [verseId, isPublic, resourceClient]);

  useEffect(() => { void fetchResources(); }, [fetchResources]);

  useEffect(() => {
    const onResChange = () => { void fetchResources(); };
    window.addEventListener("rora:resource-changed", onResChange);
    return () => window.removeEventListener("rora:resource-changed", onResChange);
  }, [fetchResources]);

  // ── Derived ────────────────────────────────────────────────────────────
  const sortedWorks = useMemo(() => sortWorks(works), [works]);
  const featured = useMemo(() => resolveFeaturedWork(works, summary), [works, summary]);
  const seriesFacets = useMemo(() => summarySeriesFacets(summary), [summary]);

  const stats = useMemo(() => ({
    works: summary.workCount ?? works.length,
    series: seriesFacets.length,
    materials: resources.length,
  }), [summary.workCount, works.length, seriesFacets.length, resources.length]);

  const setupTasks = Array.isArray(runtime?.setup) ? runtime.setup : [];

  // ── Navigation ─────────────────────────────────────────────────────────
  // The route's real vertical scroller is `.sw-scroll`, not the window, so a
  // work opened from a scrolled wall must reset THAT element or it opens
  // mid-view with its own title above the fold.
  const resetScroll = useCallback(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = 0;
    if (typeof window !== "undefined") window.scrollTo({ top: 0, behavior: "auto" });
  }, []);

  const openWork = useCallback((work) => {
    if (!work?.id) return;
    setComposer(null);
    navigate({ workId: String(work.id) });
    resetScroll();
  }, [navigate, setComposer, resetScroll]);

  const backToWall = useCallback(() => {
    setComposer(null);
    navigate({ workId: null });
    resetScroll();
  }, [navigate, setComposer, resetScroll]);

  const goSection = useCallback((key) => {
    setComposer(null);
    navigate({ section: key, workId: null });
    resetScroll();
  }, [navigate, setComposer, resetScroll]);

  const openCompose = useCallback((seed = null) => {
    if (!canPublish && !seed) return;
    if (seed && !canEdit) return;
    setComposer({ mode: seed ? "edit" : "create", seed });
    resetScroll();
  }, [canPublish, canEdit, setComposer, resetScroll]);

  const selectSeries = useCallback((facet) => {
    void applySeriesFilter(facet?.seriesKey || "all", facet?.series || null);
    resetScroll();
  }, [applySeriesFilter, resetScroll]);

  // ── Actions ─────────────────────────────────────────────────────────────
  const shareWall = useCallback(async () => {
    try {
      const result = await actions.share("wall");
      const message = result.publiclyReadable
        ? "Wall link copied — anyone with the link can view it."
        : "Wall link copied — visitors will still need access to this Verse.";
      if (navigator?.clipboard?.writeText) {
        await navigator.clipboard.writeText(result.url);
        showToast(message);
      } else {
        showToast(result.url);
      }
      void refresh();
    } catch (err) {
      showToast(err?.response?.data?.error || "Could not create a wall link.");
    }
  }, [actions, showToast, refresh]);

  const shareWork = useCallback(async (work) => {
    if (!work) return;
    try {
      const result = await actions.share("work", work.id);
      const message = result.publiclyReadable
        ? "Work link copied — anyone with the link can view it."
        : "Work link copied — the recipient will still need access to open it.";
      if (navigator?.clipboard?.writeText) {
        await navigator.clipboard.writeText(result.url);
        showToast(message);
      } else {
        showToast(result.url);
      }
    } catch (err) {
      showToast(err?.response?.data?.error || "Could not create a link for this work.");
    }
  }, [actions, showToast]);

  const toggleFeature = useCallback(async (work) => {
    if (!work || !canFeature) return;
    try {
      const next = !work.featured;
      await actions.featureWork(work, next);
      showToast(next ? "Work featured" : "Work unfeatured");
    } catch (err) {
      const code = err?.response?.data?.code || "";
      if (code === "SHOWCASE_STALE_WRITE") {
        showToast("This work changed elsewhere — refreshing.");
        void refresh();
        return;
      }
      showToast(err?.response?.data?.error || "Could not update the featured work.");
    }
  }, [canFeature, actions, showToast, refresh]);

  const openAddMaterial = useCallback(() => {
    if (!canManageMaterials) return;
    goSection("materials");
    emitIntent({
      type: "OPEN_COMMAND_PANEL",
      from: "ShowcaseWallBlock",
      payload: { initialSection: "resources", resourceAction: "create" },
    });
  }, [canManageMaterials, goSection, emitIntent]);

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
      setTextNote({ title: resource.title || "Note", body: resource?.metadata?.body || resource?.description || "(empty note)" });
      return;
    }
    // file / pdf / image — re-resolve fresh access on every open.
    try {
      const out = await resourceClient.getResourceAccess(verseId, resource.id);
      const url = out?.access?.url;
      if (url) window.open(url, "_blank", "noopener,noreferrer");
      else showToast("This material has no accessible file.");
    } catch {
      showToast("You don’t have access to this material.");
    }
  }, [resourceClient, verseId, showToast]);

  const onComposerSaved = useCallback(async (work) => {
    setComposer(null);
    await refresh();
    if (work?.id) navigate({ workId: String(work.id) });
    resetScroll();
    showToast("Work saved");
  }, [setComposer, refresh, navigate, resetScroll, showToast]);

  const onTaskClick = useCallback((task) => {
    if (!task || !task.key || task.done) return;
    switch (task.key) {
      case "publish-first-work": openCompose(null); break;
      case "add-work-details": goSection("works"); showToast("Open a work and tap Edit to add medium, year, or credits."); break;
      case "feature-first-work": goSection("works"); showToast("Open a work and tap Feature to make it the lead piece."); break;
      case "add-first-material": openAddMaterial(); break;
      case "create-first-series": openCompose(null); showToast("Add a Series name when composing a work to group pieces."); break;
      case "add-wall-statement":
        goSection("about");
        emitIntent({
          type: "OPEN_COMMAND_PANEL",
          from: "ShowcaseWallBlock",
          payload: { initialSection: "verse" },
        });
        break;
      case "share-showcase": void shareWall(); break;
      default: break;
    }
  }, [openCompose, goSection, openAddMaterial, showToast, shareWall, emitIntent]);

  // ── Command-provider bridge ────────────────────────────────────────────
  useEffect(() => {
    const handler = (e) => {
      switch (e?.detail?.action) {
        case "new-work": openCompose(null); break;
        case "open-works": goSection("works"); break;
        case "open-sets": goSection("series"); break;
        case "open-materials": goSection("materials"); break;
        case "add-material": openAddMaterial(); break;
        case "share-wall": void shareWall(); break;
        case "view-setup": goSection("wall"); setSetupDismissed(false); break;
        default: break;
      }
    };
    window.addEventListener("rora:showcase-action", handler);
    return () => window.removeEventListener("rora:showcase-action", handler);
  }, [openCompose, goSection, openAddMaterial, shareWall]);

  const attachedResources = useMemo(() => {
    if (!activeWork) return [];
    const ids = new Set((activeWork.resourceIds || []).map(String));
    return resources.filter((r) => ids.has(String(r.id)));
  }, [activeWork, resources]);

  const captionWork = activeWork || featured;
  const activeSeriesFacet = seriesFacets.find((facet) => facet.seriesKey === seriesKey) || null;

  // ── spine nav ────────────────────────────────────────────────────────────
  const NAV = [
    { key: "wall", label: "Wall", Icon: GalleryVerticalEnd },
    { key: "works", label: "Works", Icon: LayoutGrid, count: stats.works },
    { key: "series", label: "Series", Icon: Layers, count: stats.series },
    ...(isPublic ? [] : [{ key: "materials", label: materialsLabel, Icon: FolderOpen, count: stats.materials }]),
    { key: "about", label: "About", Icon: User },
  ];

  const renderSpine = () => (
    <aside className="sw-spine" aria-label="Gallery sections">
      <div className="brand">
        <span className="mk"><Frame size={16} strokeWidth={1.8} /></span>
        <span className="who">
          <span className="nm">{wallTitle}</span>
          <span className="rl">{recipeLabel}</span>
        </span>
      </div>
      <nav className="sw-snav">
        {NAV.map(({ key, label, Icon, count }) => (
          <button key={key} type="button" data-nav-key={key} aria-label={label}
            aria-current={section === key && !workId ? "page" : undefined}
            className={section === key && !workId ? "on" : ""} onClick={() => goSection(key)}>
            <Icon size={16} strokeWidth={1.8} aria-hidden="true" />
            <span className="lab">{label}</span>
            {count ? <span className="ct">{count}</span> : null}
          </button>
        ))}
      </nav>
      <div className="spacer" />
      <div className="foot">
        {canPublish ? (
          <button type="button" className="sw-btn primary sm" aria-label="New work"
            onClick={() => openCompose(null)} style={{ width: "100%", justifyContent: "center" }}>
            <Plus size={14} strokeWidth={2} aria-hidden="true" /> <span className="lab">New work</span>
          </button>
        ) : null}
        <div className="who">
          <span className="av">
            {artist?.avatar?.src
              ? <img src={artist.avatar.src} alt="" />
              : String(artist?.displayName || "A").trim().charAt(0).toUpperCase()}
          </span>
          <span>
            <span className="nm">{artist?.displayName || "Artist"}</span>
            <span className="rl">Artist</span>
          </span>
        </div>
        <div className="ministats">
          <div className="s"><div className="v">{stats.works}</div><div className="k">Works</div></div>
          <div className="s"><div className="v">{stats.series}</div><div className="k">Series</div></div>
          {isPublic ? null : <div className="s"><div className="v">{stats.materials}</div><div className="k">Kit</div></div>}
        </div>
      </div>
    </aside>
  );

  const renderTabbar = () => (
    <nav className="sw-tabbar" aria-label="Sections">
      {NAV.map(({ key, label, Icon }) => (
        <button key={key} type="button" data-nav-key={key} aria-label={label}
          aria-current={section === key && !workId ? "page" : undefined}
          className={section === key && !workId ? "on" : ""} onClick={() => goSection(key)}>
          <Icon size={18} strokeWidth={1.8} aria-hidden="true" />
          {label}
        </button>
      ))}
    </nav>
  );

  // ── setup strip ──────────────────────────────────────────────────────────
  const renderSetup = () => {
    if (!isOwnerView || setupDismissed || !setupTasks.length) return null;
    const completed = setupTasks.filter((t) => t.done).length;
    if (completed >= setupTasks.length) return null;
    return (
      <div className="sw-setup" data-role="showcase-setup">
        <div className="sh">
          <span className="t">Hang this wall</span>
          <span className="pg">{completed} / {setupTasks.length}</span>
          <button type="button" className="x" onClick={() => setSetupDismissed(true)} aria-label="Dismiss setup"><X size={13} strokeWidth={2} /></button>
        </div>
        <div className="sw-tasks">
          {setupTasks.map((task) => (
            <button key={task.key} type="button" className={`sw-task${task.done ? " done" : ""}`} data-task-key={task.key}
              onClick={() => onTaskClick(task)} disabled={task.done} title={task.hint || ""}>
              <span className="cb"><Check12 /></span>
              <span className="lab">{task.label}</span>
            </button>
          ))}
        </div>
      </div>
    );
  };

  const renderSeriesStrip = () => {
    if (!seriesFacets.length) return null;
    return (
      <div className="sw-block" data-role="series-strip">
        <div className="sw-sec"><h2>Series</h2></div>
        <div className="sw-sets">
          <button type="button" className={`sw-set${seriesKey === "all" ? " on" : ""}`} onClick={() => selectSeries(null)}>
            All <span className="ct">{stats.works}</span>
          </button>
          {seriesFacets.map((facet) => (
            <button key={facet.seriesKey} type="button" className={`sw-set${seriesKey === facet.seriesKey ? " on" : ""}`}
              onClick={() => selectSeries(facet)}>
              {facet.series} <span className="ct">{facet.count}</span>
            </button>
          ))}
        </div>
      </div>
    );
  };

  const renderLoadMore = () => {
    if (!hasMore) return null;
    return (
      <div className="sw-block" style={{ textAlign: "center" }}>
        <button type="button" className="sw-btn" onClick={() => void loadMore()} disabled={loadingMore}>
          {loadingMore ? "Loading…" : "Load more works"}
        </button>
      </div>
    );
  };

  const renderGrid = (list) => (
    <div className="sw-grid masonry">
      {list.map((w) => <WorkCard key={w.id} work={w} showVisibility={isOwnerView} onOpen={openWork} />)}
    </div>
  );

  // ── wall home ──────────────────────────────────────────────────────────
  const renderWallHome = () => {
    const isEmpty = !loading && works.length === 0;
    return (
      <>
        <header className="sw-mast" data-role="masthead">
          <div className="lbl">{recipeLabel} · {surfaceLabel}</div>
          <h1>{wallTitle}</h1>
          {wallStatement ? <p className="stmt">{wallStatement}</p> : null}
          <div className="acts">
            {canPublish ? <button type="button" className="sw-btn primary sm" onClick={() => openCompose(null)}><Plus size={14} strokeWidth={2} /> New work</button> : null}
            <button type="button" className="sw-btn sm" onClick={() => void shareWall()}><Share2 size={14} strokeWidth={1.8} /> Share wall</button>
          </div>
        </header>

        <div className="sw-picrail"><span className="tick" style={{ left: "16%" }} /><span className="tick" style={{ left: "50%" }} /><span className="tick" style={{ left: "84%" }} /><span className="meta">{stats.works} works</span></div>

        <div style={{ height: 30 }} />
        {renderSetup()}

        {isEmpty ? (
          <div className="sw-empty" data-role="empty-wall">
            <div className="ei"><Frame size={22} strokeWidth={1.6} /></div>
            <h3>{canPublish ? "Your wall is ready for its first work" : "This wall has not published its first work yet"}</h3>
            <p>{canPublish
              ? "Add an image, title, and statement to begin shaping the showcase."
              : "Check back soon — the artist is still hanging the first pieces."}</p>
            {canPublish ? (
              <div className="acts">
                <button type="button" className="sw-btn primary" onClick={() => openCompose(null)}><Plus size={15} strokeWidth={2} /> Publish first work</button>
                {canManageMaterials ? <button type="button" className="sw-btn" onClick={openAddMaterial}><FolderOpen size={15} strokeWidth={1.8} /> Add material</button> : null}
              </div>
            ) : null}
          </div>
        ) : loading ? (
          <div className="sw-state">Hanging the wall…</div>
        ) : (
          <>
            {featured ? (
              <div className="sw-block" data-role="featured">
                <div className="sw-sec"><h2>Featured</h2></div>
                <FeaturedHero work={featured} canEdit={canEdit} onOpen={openWork}
                  onEdit={openCompose} onShare={shareWork} />
              </div>
            ) : null}

            {renderSeriesStrip()}

            <div className="sw-block" data-role="wall-grid">
              <div className="sw-sec">
                <h2>{seriesKey === "all" ? "The wall" : (activeSeriesFacet?.series || seriesLabel || "Series")}</h2>
                {seriesKey !== "all" ? <button type="button" className="more" onClick={() => selectSeries(null)}>Show all</button> : null}
              </div>
              {renderGrid(sortedWorks)}
            </div>
            {renderLoadMore()}

            {isPublic ? null : (
              <div className="sw-block">
                <div className="sw-sec"><h2>{materialsLabel} &amp; Artist</h2></div>
                <div className="sw-matcols">
                  <MaterialsRailPreview resources={resources} label={materialsLabel} onOpen={openResource} onViewAll={() => goSection("materials")} />
                  <ArtistStrip artist={artist} statement={wallStatement} onShare={() => void shareWall()} />
                </div>
              </div>
            )}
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
        {loading ? <div className="sw-state">Loading works…</div>
          : sortedWorks.length === 0 ? (
            <div className="sw-empty"><div className="ei"><LayoutGrid size={22} strokeWidth={1.6} /></div>
              <h3>No works {seriesKey !== "all" ? "in this series" : "yet"}</h3>
              <p>{canPublish ? "Publish a work to fill the wall." : "Nothing has been hung here yet."}</p>
              {canPublish ? <div className="acts"><button type="button" className="sw-btn" onClick={() => openCompose(null)}><Plus size={14} strokeWidth={2} /> New work</button></div> : null}
            </div>
          ) : renderGrid(sortedWorks)}
      </div>
      {renderLoadMore()}
    </>
  );

  const renderSeries = () => (
    <>
      <header className="sw-mast"><div className="lbl"><Layers size={11} strokeWidth={1.9} /> Series</div><h1>Series</h1>
        <p className="stmt">Works that share a series name are grouped here. A series is a label on each work, not a separate collection.</p></header>
      {seriesFacets.length === 0 ? (
        <div className="sw-empty"><div className="ei"><Layers size={22} strokeWidth={1.6} /></div>
          <h3>No series yet</h3>
          <p>{canPublish ? "Add a Series name when composing a work to group related pieces." : "The artist has not grouped works into series yet."}</p>
          {canPublish ? <div className="acts"><button type="button" className="sw-btn" onClick={() => openCompose(null)}><Plus size={14} strokeWidth={2} /> New work</button></div> : null}
        </div>
      ) : (
        <>
          {renderSeriesStrip()}
          <div className="sw-block">
            <div className="sw-sec">
              <h2>{seriesKey === "all" ? "All works" : (activeSeriesFacet?.series || seriesLabel || "Series")}</h2>
            </div>
            {loading ? <div className="sw-state">Loading works…</div> : renderGrid(sortedWorks)}
          </div>
          {renderLoadMore()}
        </>
      )}
    </>
  );

  const renderMaterials = () => (
    <>
      <header className="sw-mast"><div className="lbl"><FolderOpen size={11} strokeWidth={1.9} /> {materialsLabel}</div><h1>{materialsLabel}</h1><p className="stmt">Press notes, files, links, and credits that support this wall. Private materials stay limited to people with access.</p></header>
      {resourcesError ? (
        <div className="sw-empty" data-role="materials-error">
          <div className="ei"><FolderOpen size={22} strokeWidth={1.6} /></div>
          <h3>Could not load {materialsLabel.toLowerCase()}</h3>
          <p>{resourcesError}</p>
          <div className="acts"><button type="button" className="sw-btn" onClick={() => void fetchResources()}>Try again</button></div>
        </div>
      ) : (
        <ShowcaseMaterialsShelf resources={resources} loading={resourcesLoading} canManage={canManageMaterials}
          label={materialsLabel} onOpenResource={openResource} onAddMaterial={openAddMaterial} />
      )}
    </>
  );

  const renderAbout = () => (
    <>
      <header className="sw-mast"><div className="lbl"><User size={11} strokeWidth={1.9} /> About</div><h1>{wallTitle}</h1>
        {wallStatement ? <p className="stmt">{wallStatement}</p> : null}</header>
      {renderSetup()}
      <div className="sw-block"><ArtistStrip artist={artist} statement={wallStatement} onShare={() => void shareWall()} /></div>
      <div className="sw-block">
        <div className="sw-sec"><h2>At a glance</h2></div>
        <div className="sw-matcols">
          <div>
            <div className="sw-railmat"><span className="info"><span className="t">{stats.works} works</span><span className="ty">on the wall</span></span></div>
            <div className="sw-railmat"><span className="info"><span className="t">{stats.series} series</span><span className="ty">groupings</span></span></div>
            {isPublic ? null : <div className="sw-railmat"><span className="info"><span className="t">{stats.materials} materials</span><span className="ty">{materialsLabel.toLowerCase()}</span></span></div>}
          </div>
        </div>
      </div>
      {capabilities.canEditWallIdentity ? (
        <div className="sw-warn"><span className="wi"><Star size={14} strokeWidth={1.8} /></span>
          <span>The wall name and statement are edited from the Verse command panel. The artist card shows your own Verse profile — the wall’s owner, not whoever published a particular work.</span></div>
      ) : null}
    </>
  );

  const renderStage = () => {
    if (composer) {
      return (
        <ShowcaseComposer
          mode={composer.mode}
          seedWork={composer.seed}
          draft={draftForWork(composer.seed)}
          resources={resources}
          actions={actions}
          newIdempotencyKey={sc.newIdempotencyKey}
          onCancel={() => setComposer(null)}
          onSaved={onComposerSaved}
        />
      );
    }
    if (workId) {
      if (activeWorkError) {
        return (
          <div className="sw-empty"><div className="ei"><Frame size={22} strokeWidth={1.6} /></div>
            <h3>Work not available</h3><p>{activeWorkError}</p>
            <div className="acts"><button type="button" className="sw-btn" onClick={backToWall}>Back to the wall</button></div></div>
        );
      }
      if (!activeWork) return <div className="sw-state">Opening work…</div>;
      return (
        <ShowcaseWorkView
          work={activeWork}
          resources={attachedResources}
          resourcesLoading={resourcesLoading}
          canEdit={canEdit}
          canFeature={canFeature}
          showVisibility={isOwnerView}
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
          <div className="acts"><button type="button" className="sw-btn" onClick={() => void refresh()}>Try again</button></div></div>
      );
    }
    if (section === "works") return renderWorks();
    if (section === "series") return renderSeries();
    if (section === "materials") return renderMaterials();
    if (section === "about") return renderAbout();
    return renderWallHome();
  };

  // ── Top-level render ───────────────────────────────────────────────────
  return (
    <section className="sw" data-recipe="showcase_wall" data-showcase-surface="true"
      data-showcase-mode={isPublic ? "public" : "member"}>
      <div className="sw-body">
        {renderSpine()}
        <div className="sw-stagecol">
          <div className="sw-scroll" ref={scrollRef}>
            <div className="sw-page">
              <div className="sw-wallplane">
                <div className="sw-pad">{renderStage()}</div>
              </div>
            </div>
          </div>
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
            <span className="mt">{stats.works} works{isPublic ? "" : ` · ${stats.materials} ${materialsLabel.toLowerCase()}`}</span>
          </div>
        </div>
      </div>

      {renderTabbar()}

      {toast ? <div className="sw-toast" role="status">{toast}</div> : null}

      {textNote ? (
        <div className="sw-note-scrim" onMouseDown={() => setTextNote(null)}>
          <div className="sw-note" role="dialog" aria-modal="true" aria-label={textNote.title}
            onMouseDown={(e) => e.stopPropagation()}>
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

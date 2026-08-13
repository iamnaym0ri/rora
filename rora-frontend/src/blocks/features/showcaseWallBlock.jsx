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
import {
  workImageOrientation, workImageSizing, workImageSrc, workImageUnavailableReason,
} from "./showcase/showcaseImage.js";
import useShowcaseRuntime from "./showcase/useShowcaseRuntime.js";
import ShowcaseWorkView from "./showcase/ShowcaseWorkView.jsx";
import ShowcaseComposer from "./showcase/ShowcaseComposer.jsx";
import ShowcaseMaterialsShelf from "./showcase/ShowcaseMaterialsShelf.jsx";
import ShowcaseWorkPlate from "./showcase/ShowcaseWorkPlate.jsx";
import ShowcaseAbout from "./showcase/ShowcaseAbout.jsx";
import { showcasePresentationStyle } from "./showcase/showcasePresentationTokens.js";
import { createVerseTaskWatcher } from "../../utils/verseTaskCelebration.js";
import "../../verse.css";
import "../../verse-showcase.css";

function resourceType(resource) {
  return String(resource?.resource_type || resource?.resourceType || "file").toLowerCase();
}

// ── small presentational pieces ────────────────────────────────────────────

// Round 2: every Work collection renders through the ONE shared plate
// (`ShowcaseWorkPlate`), so the Wall, the Works destination and a selected
// Series cannot drift apart. The old local record card is gone.

// The Featured plate has exactly ONE open behaviour: a real <button> laid over
// the picture. It is a SIBLING of the Share/Edit controls rather than their
// parent, so the hero contains no nested interactive element and the plate is
// still fully clickable and keyboard-reachable.
function FeaturedHero({ work, canEdit, onOpen, onEdit, onShare }) {
  const src = workImageSrc(work.image);
  const isPublic = String(work.visibility || "public") === "public";
  const unavailable = workImageUnavailableReason(work.image);
  return (
    <div className="sw-feat" data-orient={workImageOrientation(work.image) || undefined}>
      <div className="pic">
        <div className="sw-art">
          {src
            ? <img src={src} alt={work.title} {...workImageSizing(work.image)} />
            : (
              <div className="ph">
                <ImageIcon size={34} strokeWidth={1.3} />
                {unavailable ? <span className="sw-art-note">{unavailable}</span> : null}
              </div>
            )}
        </div>
      </div>
      <div className="scrim" />
      <button type="button" className="sw-featopen" data-role="featured-open"
        aria-label={`Open ${work.title}`} onClick={() => onOpen(work)} />
      <div className="ctx">
        <div className="top"><span className="sw-seldot"><span className="d" />Featured work</span></div>
        <h3>{work.title}</h3>
        {work.statement ? <p className="stmt">{work.statement}</p> : null}
        <div className="meta">
          {mediumYearLine(work) ? <span>{mediumYearLine(work)}</span> : null}
          {work.series ? <><span className="sep" /><span>{work.series}</span></> : null}
          {unavailable ? <><span className="sep" /><span>Image unavailable</span></> : null}
        </div>
        {(isPublic && onShare) || (canEdit && onEdit) ? (
          <div className="acts">
            {isPublic && onShare ? <button type="button" className="sw-ghostbtn light" onClick={() => onShare(work)}><Share2 size={13} strokeWidth={1.8} /> Share</button> : null}
            {canEdit && onEdit ? <button type="button" className="sw-ghostbtn light" data-focus-key="featured-edit" onClick={() => onEdit(work)}><PencilLine size={13} strokeWidth={1.8} /> Edit</button> : null}
          </div>
        ) : null}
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
    discussion, discussionActions,
  } = sc;
  const designPresentation = verse?.recipeState?.presentation?.surfaces
    || runtime?.presentation?.surfaces
    || null;
  const designStyle = useMemo(
    () => showcasePresentationStyle(designPresentation),
    [designPresentation],
  );

  const capabilities = runtime?.capabilities || {};
  const canPublish = capabilities.canPublishWorks === true;
  const canEdit = capabilities.canEditWorks === true;
  const canFeature = capabilities.canFeatureWorks === true;
  const canManageMaterials = capabilities.canManageMaterials === true;
  // Share visibility follows the server-issued capability, never a role label.
  // Before the runtime resolves there is no capability yet, so the wall does not
  // pretend to offer one.
  const canShare = capabilities.canShare === true;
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
  // `identity.recipeLabel` / `identity.surfaceLabel` are still projected by the
  // canonical runtime; the wall simply no longer renders them as an eyebrow above
  // its own title. They are read again the moment a surface needs them.
  const artist = identity.artist || null;

  // ── Local surface state ──────────────────────────────────────────────────
  const [setupDismissed, setSetupDismissed] = useState(false);
  const [setupOpen, setSetupOpen] = useState(false);
  const setupBubbleRef = useRef(null);
  const [toast, setToast] = useState("");
  const [textNote, setTextNote] = useState(null);
  const [resources, setResources] = useState([]);
  const [resourcesLoading, setResourcesLoading] = useState(!publicSlug);
  const [resourcesError, setResourcesError] = useState("");
  const scrollRef = useRef(null);
  const rootRef = useRef(null);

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

  // Memoized so the empty fallback is a STABLE array; a fresh literal each render
  // would re-sort on every pass.
  const setupTasks = useMemo(
    () => (Array.isArray(runtime?.setup) ? runtime.setup : []),
    [runtime?.setup],
  );
  // Completed steps lead the rail, so the wall shows what has been achieved
  // before what is still owed. The server's own order is preserved WITHIN each
  // group — this is a display sort, not a reinterpretation of setup truth.
  const orderedSetupTasks = useMemo(
    () => [...setupTasks].sort((a, b) => Number(b?.done === true) - Number(a?.done === true)),
    [setupTasks],
  );
  // The SHARED celebration every Verse checklist uses. It watches the canonical
  // server-derived list, so a step is celebrated when the server agrees it is
  // done — never when the button was merely clicked.
  const celebrateRef = useRef(null);
  if (celebrateRef.current === null) celebrateRef.current = createVerseTaskWatcher();
  useEffect(() => { celebrateRef.current(setupTasks); }, [setupTasks]);

  // "Mara Vale's Works" — the possessive comes from the canonical owner
  // subaccount the runtime already projected. A wall whose artist identity has
  // not resolved yet simply reads "Works" rather than "undefined's Works".
  const worksOwnerLabel = useMemo(() => {
    const name = String(artist?.displayName || "").trim();
    if (!name) return "";
    return `${name}${/s$/i.test(name) ? "’" : "’s"} `;
  }, [artist?.displayName]);

  // ── Navigation ─────────────────────────────────────────────────────────
  // The route's real vertical scroller is `.sw-scroll`, not the window, so a
  // work opened from a scrolled wall must reset THAT element or it opens
  // mid-view with its own title above the fold.
  const resetScroll = useCallback(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = 0;
    if (typeof window !== "undefined") window.scrollTo({ top: 0, behavior: "auto" });
  }, []);

  // ── Focus return ────────────────────────────────────────────────────────
  //
  // Opening a Work or the composer REPLACES the wall, so the control that was
  // clicked is unmounted and the browser drops focus to <body>. Each opener
  // records how to find itself again; closing arms that selector, and the effect
  // below restores focus once the wall has re-rendered. Selectors (not nodes) are
  // used precisely because the original element no longer exists.
  const invokerRef = useRef(null);
  const pendingFocusRef = useRef(null);

  const armReturnFocus = useCallback(() => {
    pendingFocusRef.current = invokerRef.current;
    invokerRef.current = null;
  }, []);

  const openWork = useCallback((work, invoker = null) => {
    if (!work?.id) return;
    invokerRef.current = invoker || `[data-work-id="${String(work.id)}"]`;
    setComposer(null);
    navigate({ workId: String(work.id) });
    resetScroll();
  }, [navigate, setComposer, resetScroll]);

  const backToWall = useCallback(() => {
    armReturnFocus();
    setComposer(null);
    navigate({ workId: null });
    resetScroll();
  }, [armReturnFocus, navigate, setComposer, resetScroll]);

  const goSection = useCallback((key) => {
    invokerRef.current = null;
    pendingFocusRef.current = null;
    setComposer(null);
    navigate({ section: key, workId: null });
    resetScroll();
  }, [navigate, setComposer, resetScroll]);

  const openCompose = useCallback((seed = null, invoker = null) => {
    if (!canPublish && !seed) return;
    if (seed && !canEdit) return;
    invokerRef.current = invoker;
    setComposer({ mode: seed ? "edit" : "create", seed });
    resetScroll();
  }, [canPublish, canEdit, setComposer, resetScroll]);

  const closeCompose = useCallback(() => {
    armReturnFocus();
    setComposer(null);
  }, [armReturnFocus, setComposer]);

  useEffect(() => {
    if (!setupOpen) return undefined;
    const onKey = (event) => {
      if (event.key !== "Escape") return;
      setSetupOpen(false);
      // Closing must hand focus back to the control that opened it.
      if (setupBubbleRef.current) setupBubbleRef.current.focus();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [setupOpen]);

  useEffect(() => {
    const selector = pendingFocusRef.current;
    if (!selector) return;
    // One attempt, then forget: a target that no longer exists (its Work was
    // deleted, its section changed) must never steal focus later.
    pendingFocusRef.current = null;
    // A selector can match a control that exists in both the rail and the compact
    // action row; only one of the two is ever rendered, so focus the one that
    // actually has a box.
    const matches = rootRef.current ? [...rootRef.current.querySelectorAll(selector)] : [];
    const target = matches.find((el) => el.getClientRects().length > 0);
    if (target && typeof target.focus === "function") target.focus();
  }, [workId, composer, section]);

  // A Series behaves like a playlist: opening one leaves the Wall and lands on
  // the Series destination showing only that Series' works. The coordinate is
  // the SAME `?sw=series&series=<key>` URL state the recipe already owned, so a
  // deep link and browser Back both resolve it.
  const openSeries = useCallback((facet) => {
    if (!facet?.seriesKey) return;
    navigate({ section: "series", workId: null });
    void applySeriesFilter(facet.seriesKey, facet.series);
    resetScroll();
  }, [navigate, applySeriesFilter, resetScroll]);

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
  //
  // Each destination carries at most ONE preview datum, and every datum is read
  // from the bounded model this surface has already loaded — the whole-Verse
  // summary, the resolved Featured Work, the Resource list and the canonical
  // artist identity. Nothing here fetches, polls or invents a number, and a
  // destination whose datum does not exist yet simply shows none rather than a
  // decorative zero.
  const materialsPreview = (() => {
    if (resourcesError || resourcesLoading) return "";
    return stats.materials ? `${stats.materials} item${stats.materials === 1 ? "" : "s"}` : "";
  })();
  const NAV = [
    {
      key: "wall",
      label: "Wall",
      Icon: GalleryVerticalEnd,
      preview: featured ? `Featured · ${featured.title}` : (stats.works ? `${stats.works} hung` : ""),
    },
    {
      key: "works",
      label: "Works",
      Icon: LayoutGrid,
      preview: stats.works ? `${stats.works} work${stats.works === 1 ? "" : "s"}` : "",
    },
    {
      key: "series",
      label: "Series",
      Icon: Layers,
      preview: activeSeriesFacet
        ? activeSeriesFacet.series
        : (stats.series ? `${stats.series} group${stats.series === 1 ? "" : "s"}` : ""),
    },
    ...(isPublic ? [] : [{ key: "materials", label: materialsLabel, Icon: FolderOpen, preview: materialsPreview }]),
    {
      key: "about",
      // The destination is the artist, so it says so.
      label: "Artist",
      Icon: User,
      // The identity card: the artist's own name is the destination's preview,
      // with the wall's bounded aggregate as the second cue when it exists.
      preview: artist?.displayName
        ? (stats.works ? `${artist.displayName} · ${stats.works} work${stats.works === 1 ? "" : "s"}` : artist.displayName)
        : "The artist behind this wall",
      identity: true,
    },
  ];

  const renderSpine = () => (
    <aside className="sw-spine">
      {/* A STATIC navigational heading, not a second copy of the Verse identity:
          the canonical Wall name is the page h1 in the canvas. */}
      <div className="brand">
        <span className="rail-h">Home Rail</span>
      </div>
      <nav className="sw-snav" aria-label="Gallery sections">
        {NAV.map(({ key, label, Icon, preview, identity }) => (
          <button key={key} type="button" data-nav-key={key} aria-label={label}
            aria-current={section === key && !workId ? "page" : undefined}
            className={`sw-navcard${identity ? " idn" : ""}${section === key && !workId ? " on" : ""}`}
            onClick={() => goSection(key)}>
            {identity ? (
              // The About destination absorbed the old standalone artist strip:
              // ONE navigation target that also previews who the artist is. It
              // renders the identity the runtime already projected — there is no
              // per-render profile fetch behind this.
              <span className="av" aria-hidden="true">
                {artist?.avatar?.src
                  ? <img src={artist.avatar.src} alt="" />
                  : String(artist?.displayName || "A").trim().charAt(0).toUpperCase()}
              </span>
            ) : (
              <Icon size={24} strokeWidth={1.5} aria-hidden="true" className="ic" />
            )}
            <span className="tx">
              <span className="lab">{label}</span>
              {preview ? <span className="pv">{preview}</span> : null}
            </span>
          </button>
        ))}
      </nav>
      <div className="spacer" />
      <div className="foot">
        {/* Each island button carries an aria-label as well as its visible span:
            at tablet the rail is icon-only and `.lab` is display:none, which
            would otherwise leave the button with no accessible name at all. */}
        {(canPublish || canShare) ? (
          <div className="sw-island" data-role="rail-island">
            <div className="ih">Wall tools</div>
            {canPublish ? (
              <button type="button" className="sw-btn primary sm isl" data-focus-key="new-work"
                aria-label="New work"
                onClick={() => openCompose(null, '[data-focus-key="new-work"]')}>
                <Plus size={14} strokeWidth={2} aria-hidden="true" /> <span className="lab">New work</span>
              </button>
            ) : null}
            {canShare ? (
              <button type="button" className="sw-btn sm isl" aria-label="Share wall" onClick={() => void shareWall()}>
                <Share2 size={14} strokeWidth={1.8} aria-hidden="true" /> <span className="lab">Share wall</span>
              </button>
            ) : null}
          </div>
        ) : null}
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

  // ── setup: a floating bubble that opens into a task rail ─────────────────
  //
  // The checklist no longer occupies the top of the wall. It rides as a small
  // floating marker that expands into a horizontal rail of every task —
  // completed and remaining alike — and each task still runs the SAME deep-link
  // handler it always did (`onTaskClick`), so "Add a material" opens the
  // Resource composer and "Feature one work" lands on the Works destination.
  const renderSetup = () => {
    if (!isOwnerView || setupDismissed || !setupTasks.length) return null;
    const completed = setupTasks.filter((t) => t.done).length;
    if (completed >= setupTasks.length) return null;
    return (
      <div className={`sw-hang${setupOpen ? " open" : ""}`} data-role="showcase-setup">
        {setupOpen ? (
          <div className="sw-hang-rail" id="sw-hang-rail" role="group" aria-label="Hang this wall">
            <div className="hd">
              <span className="t">Onboarding task list</span>
              <span className="pg">{completed} / {setupTasks.length}</span>
              <button type="button" className="x" onClick={() => { setSetupDismissed(true); setSetupOpen(false); }}
                aria-label="Dismiss onboarding task list">
                <X size={14} strokeWidth={2} aria-hidden="true" />
              </button>
            </div>
            <div className="sw-tasks">
              {orderedSetupTasks.map((task) => (
                <button key={task.key} type="button" className={`sw-task${task.done ? " done" : ""}`}
                  data-task-key={task.key} onClick={() => { onTaskClick(task); setSetupOpen(false); }}
                  disabled={task.done} title={task.hint || ""}>
                  <span className="cb"><Check12 /></span>
                  <span className="lab">{task.label}</span>
                </button>
              ))}
            </div>
          </div>
        ) : null}
        <button type="button" className="sw-hang-bubble" ref={setupBubbleRef}
          aria-expanded={setupOpen} aria-controls="sw-hang-rail"
          onClick={() => setSetupOpen((open) => !open)}
          title={`Hang this wall — ${completed} of ${setupTasks.length} done`}>
          <span className="pg">{completed}<span className="of">/{setupTasks.length}</span></span>
          <span className="sw-sr">Hang this wall — {completed} of {setupTasks.length} steps done</span>
        </button>
      </div>
    );
  };

  // The 2×2 REEL order.
  //
  // Two rows, two columns visible. The first four works read across: 1 and 2 on
  // the top row, 3 and 4 beneath them. Every work after that alternates — 5 top,
  // 6 bottom, 7 top, 8 bottom — so the reel always advances by one full column
  // (two works) per scroll.
  //
  // The grid fills COLUMN-major, so the array is reordered to match: the first
  // two columns interleave (1,3,2,4) and everything after is already in the
  // right order.
  const reelOrder = useCallback((list) => {
    const rows = Array.isArray(list) ? list : [];
    if (rows.length <= 2) return rows;
    const head = [rows[0], rows[2], rows[1], rows[3]].filter(Boolean);
    return [...head, ...rows.slice(4)];
  }, []);

  // The Series shelf reads like a playlist rack: a stacked cover built from the
  // works ALREADY loaded for this page (no extra request, and no cover at all
  // when nothing matching is loaded), the Series name, and its honest count from
  // the whole-Verse summary.
  const seriesCovers = useMemo(() => {
    const byKey = new Map();
    for (const work of works) {
      if (!work.seriesKey) continue;
      if (!byKey.has(work.seriesKey)) byKey.set(work.seriesKey, []);
      const bucket = byKey.get(work.seriesKey);
      if (bucket.length < 3) bucket.push(work);
    }
    return byKey;
  }, [works]);

  const renderSeriesShelf = () => {
    if (!seriesFacets.length) {
      return (
        <div className="sw-block" data-role="series-shelf">
          <div className="sw-sec collection tight"><h2 className="sw-collh">Series</h2></div>
          {renderCollectionEmpty({
            icon: Layers,
            title: "No series yet",
            body: canPublish
              ? "Give two works the same Series name and they will collect here."
              : "The artist has not grouped works into series yet.",
            action: "New work",
          })}
        </div>
      );
    }
    return (
      <div className="sw-block" data-role="series-shelf">
        <div className="sw-sec collection tight">
          <h2 className="sw-collh">Series</h2>
        </div>
        <div className="sw-reel series" data-role="series-reel" tabIndex={0} role="group"
          data-rows={seriesFacets.length <= 2 ? "1" : "2"}
          aria-label="Series, scroll sideways for more">
        <div className="track">
          {reelOrder(seriesFacets).map((facet) => {
            const covers = seriesCovers.get(facet.seriesKey) || [];
            const lead = covers[0];
            const leadSrc = lead ? workImageSrc(lead.image) : "";
            return (
              <button key={facet.seriesKey} type="button" className="sw-playlist"
                data-series-key={facet.seriesKey} onClick={() => openSeries(facet)}>
                <span className="stack">
                  <span className="sheet s2" aria-hidden="true" />
                  <span className="sheet s1" aria-hidden="true" />
                  <span className="sheet lead">
                    {leadSrc
                      ? <img src={leadSrc} alt="" loading="lazy" />
                      : <span className="ph" aria-hidden="true"><Layers size={22} strokeWidth={1.4} /></span>}
                    <span className="count">
                      <Layers size={13} strokeWidth={1.8} aria-hidden="true" />
                      {facet.count}
                    </span>
                  </span>
                </span>
                <span className="tx">
                  <span className="nm">{facet.series}</span>
                  <span className="ct">{facet.count} work{facet.count === 1 ? "" : "s"}</span>
                </span>
              </button>
            );
          })}
        </div>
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

  // The record grid is measured against the CANVAS, not the viewport: the wrapper
  // is the query container, so two-up appears exactly when two records still fit
  // with their artwork, title, metadata, Story and focus ring intact — whatever
  // combination of rail width, gutters and device produced that canvas.
  // Round 4: EVERY Work collection — the wall, the Works destination and an
  // opened Series — renders through the one 2×2 reel, so they cannot drift.
  // A 2×2 reel that slides one column at a time. The scroller carries the
  // snap points, so "scroll" always lands on the next pair rather than halfway
  // between two.
  const renderWorksReel = (list) => (
    <div className="sw-reel" data-role="works-reel" tabIndex={0} role="group"
      data-rows={list.length <= 2 ? "1" : "2"}
      aria-label="Works, scroll sideways for more">
      <div className="track">
        {reelOrder(list).map((w, index) => (
          <ShowcaseWorkPlate key={w.id} work={w} showVisibility={isOwnerView}
            onOpen={openWork} eager={index < 4} />
        ))}
      </div>
    </div>
  );

  // The shared empty state for a collection that has nothing in it yet. The
  // create control appears ONLY when the server says this viewer may publish.
  const renderCollectionEmpty = ({ icon: Icon, title, body, action }) => (
    <div className="sw-empty" data-role="collection-empty">
      <div className="ei"><Icon size={22} strokeWidth={1.6} aria-hidden="true" /></div>
      <h3>{title}</h3>
      <p>{body}</p>
      {canPublish && action ? (
        <div className="acts">
          <button type="button" className="sw-btn primary" data-focus-key="empty-create"
            onClick={() => openCompose(null, '[data-focus-key="empty-create"]')}>
            <Plus size={15} strokeWidth={2} aria-hidden="true" /> {action}
          </button>
        </div>
      ) : null}
    </div>
  );

  // ── wall home ──────────────────────────────────────────────────────────
  const renderWallHome = () => {
    const isEmpty = !loading && works.length === 0;
    return (
      <>
        {/* The Wall identity is the centred page name. Its eyebrow and its pair
            of action buttons moved to the rail's action island — but the rail is
            not rendered at compact widths, so the same actions stay on the page
            there. `.sw-compact-acts` is display:none wherever the rail exists,
            which keeps ONE set of controls reachable and never two. */}
        <header className="sw-mast wall" data-role="masthead">
          <h1 className="sw-verse-title">{wallTitle}</h1>
          {wallStatement ? <p className="stmt">{wallStatement}</p> : null}
          <div className="acts sw-compact-acts" data-role="compact-actions">
            {canPublish ? <button type="button" className="sw-btn primary sm" data-focus-key="new-work" onClick={() => openCompose(null, '[data-focus-key="new-work"]')}><Plus size={14} strokeWidth={2} /> New work</button> : null}
            {canShare ? <button type="button" className="sw-btn sm" onClick={() => void shareWall()}><Share2 size={14} strokeWidth={1.8} /> Share wall</button> : null}
          </div>
        </header>

        <div style={{ height: 8 }} />

        {isEmpty ? (
          <div className="sw-empty" data-role="empty-wall">
            <div className="ei"><Frame size={22} strokeWidth={1.6} /></div>
            <h3>{canPublish ? "Your wall is ready for its first work" : "This wall has not published its first work yet"}</h3>
            <p>{canPublish
              ? "Add an image, title, and statement to begin shaping the showcase."
              : "Check back soon — the artist is still hanging the first pieces."}</p>
            {canPublish ? (
              <div className="acts">
                <button type="button" className="sw-btn primary" data-focus-key="publish-first" onClick={() => openCompose(null, '[data-focus-key="publish-first"]')}><Plus size={15} strokeWidth={2} /> Publish first work</button>
                {canManageMaterials ? <button type="button" className="sw-btn" onClick={openAddMaterial}><FolderOpen size={15} strokeWidth={1.8} /> Add material</button> : null}
              </div>
            ) : null}
          </div>
        ) : loading ? (
          <div className="sw-state">Hanging the wall…</div>
        ) : (
          <>
            <div className="sw-block" data-role="featured">
              <div className="sw-sec collection tight">
                <h2 className="sw-collh sw-featuring-title">Featuring</h2>
              </div>
              {featured ? (
                <FeaturedHero work={featured} canEdit={canEdit}
                  onOpen={(work) => openWork(work, '[data-role="featured-open"]')}
                  onEdit={(work) => openCompose(work, '[data-focus-key="featured-edit"]')}
                  onShare={shareWork} />
              ) : (
                /* No lead piece yet. Featuring is a server-owned zero-or-one
                   choice, so this states the absence rather than promoting an
                   arbitrary substitute. */
                <div className="sw-empty" data-role="featured-empty">
                  <div className="ei"><Star size={22} strokeWidth={1.6} aria-hidden="true" /></div>
                  <h3>{canFeature ? "Nothing is featured yet" : "No featured work"}</h3>
                  <p>{canFeature
                    ? "Open a work and choose Feature to make it the lead piece on this wall."
                    : "The artist has not chosen a lead piece for this wall yet."}</p>
                  {canFeature && stats.works ? (
                    <div className="acts">
                      <button type="button" className="sw-btn" onClick={() => goSection("works")}>
                        <LayoutGrid size={15} strokeWidth={1.8} aria-hidden="true" /> Choose a work
                      </button>
                    </div>
                  ) : null}
                </div>
              )}
            </div>

            {/* The collection: two rows, two columns, sliding one column at a
                time. */}
            <div className="sw-block" data-role="wall-grid">
              <div className="sw-sec collection">
                <h2 className="sw-collh sw-works-title">
                  {seriesKey === "all"
                    ? `${worksOwnerLabel}Works`
                    : (activeSeriesFacet?.series || seriesLabel || "Series")}
                </h2>
                {seriesKey !== "all" ? <button type="button" className="more" onClick={() => selectSeries(null)}>Show all</button> : null}
              </div>
              {sortedWorks.length === 0
                ? renderCollectionEmpty({
                    icon: LayoutGrid,
                    title: "No works yet",
                    body: canPublish
                      ? "Hang your first piece and it will lead this wall."
                      : "The artist has not hung anything here yet.",
                    action: "New work",
                  })
                : renderWorksReel(sortedWorks)}
            </div>
            {renderLoadMore()}

            {renderSeriesShelf()}

            {/* The Wall ends with the collection. Studio Materials and About own
                their own rail destinations, so the duplicate summary that used to
                sit here is gone — the data, routes and permissions behind it are
                untouched. */}
          </>
        )}
      </>
    );
  };

  const renderWorks = () => (
    <>
      <header className="sw-mast"><div className="lbl"><LayoutGrid size={11} strokeWidth={1.9} /> Works</div>
        <h1 className="sw-works-title sw-works-destination-title">{worksOwnerLabel}Works</h1>
        <p className="stmt">Every framed work on this wall.</p></header>
      {renderSeriesStrip()}
      <div className="sw-block">
        {loading ? <div className="sw-state">Loading works…</div>
          : sortedWorks.length === 0 ? renderCollectionEmpty({
            icon: LayoutGrid,
            title: seriesKey !== "all" ? "No works in this series" : "No works yet",
            body: canPublish ? "Publish a work to fill the wall." : "Nothing has been hung here yet.",
            action: "New work",
          }) : renderWorksReel(sortedWorks)}
      </div>
      {renderLoadMore()}
    </>
  );

  // The Series destination is two pages behind one coordinate: the RACK when no
  // Series is selected, and the opened Series when one is. Both are the same
  // `?sw=series&series=` URL state, so Back moves between them naturally.
  const renderSeries = () => {
    const openedSeries = seriesKey !== "all";
    if (seriesFacets.length === 0) {
      return (
        <>
          <header className="sw-mast"><div className="lbl"><Layers size={11} strokeWidth={1.9} /> Series</div>
            <h1>Series</h1>
            <p className="stmt">A series groups works that belong together — a body of work, a show, a year.</p></header>
          <div className="sw-empty"><div className="ei"><Layers size={22} strokeWidth={1.6} /></div>
            <h3>No series yet</h3>
            <p>{canPublish ? "Add a Series name when composing a work to group related pieces." : "The artist has not grouped works into series yet."}</p>
            {canPublish ? <div className="acts"><button type="button" className="sw-btn" onClick={() => openCompose(null)}><Plus size={14} strokeWidth={2} /> New work</button></div> : null}
          </div>
        </>
      );
    }
    if (!openedSeries) {
      return (
        <>
          <header className="sw-mast"><div className="lbl"><Layers size={11} strokeWidth={1.9} /> Series</div>
            <h1>{worksOwnerLabel}Series</h1>
            <p className="stmt">A series groups works that belong together. Open one to see everything in it.</p></header>
          {renderSeriesShelf()}
        </>
      );
    }
    const openName = activeSeriesFacet?.series || seriesLabel || "Series";
    return (
      <>
        <header className="sw-mast" data-role="series-page">
          <button type="button" className="sw-wv-back" onClick={() => selectSeries(null)}>
            <Layers size={14} strokeWidth={1.9} aria-hidden="true" /> All series
          </button>
          <h1>{openName}</h1>
          <p className="stmt">
            {activeSeriesFacet?.count
              ? `${activeSeriesFacet.count} work${activeSeriesFacet.count === 1 ? "" : "s"} in this series.`
              : "Every work in this series."}
          </p>
        </header>
        <div className="sw-block" data-role="series-works">
          {loading ? <div className="sw-state">Loading works…</div> : renderWorksReel(sortedWorks)}
        </div>
        {renderLoadMore()}
      </>
    );
  };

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
      <ShowcaseAbout
        artist={artist}
        wallTitle={wallTitle}
        wallStatement={wallStatement}
        stats={stats}
        materialsLabel={materialsLabel}
        showMaterials={!isPublic}
        canShare={canShare}
        onShare={() => void shareWall()}
      />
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
          onCancel={closeCompose}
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
          onEdit={(work) => openCompose(work, '[data-focus-key="edit-work"]')}
          onToggleFeature={toggleFeature}
          onOpenResource={openResource}
          discussion={discussion}
          discussionActions={discussionActions}
          // Writing is gated by the server: an authenticated seat in this Verse
          // that may read the Work. The public wall never reaches this branch.
          canDiscuss={!isPublic && Boolean(runtime?.viewer?.subaccountId)}
          discussionNotice={isPublic ? "Sign in to this Verse to join the discussion." : ""}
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
    <section className="sw" ref={rootRef} data-recipe="showcase_wall" data-showcase-surface="true"
      data-showcase-mode={isPublic ? "public" : "member"}
      data-design-bound={designStyle ? "true" : undefined}
      style={designStyle || undefined}
      // The floating bubble sits over the stage, so the canvas reserves a band
      // for it while it exists. Without this it lands on top of "Back to wall".
      data-hang={isOwnerView && !setupDismissed && setupTasks.some((task) => !task.done) ? "true" : undefined}>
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
          {renderSetup()}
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

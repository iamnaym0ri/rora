import { recipeWorkShareTarget } from "../recipeShare.js";
import useRecipeShareGuard from "../useRecipeShareGuard.js";
import ResourceImageViewer from "../../../components/media/ResourceImageViewer.jsx";
import useResourceImageViewer from "../../../components/media/useResourceImageViewer.js";
import useRecipePanelReturn from '../../../commands/useRecipePanelReturn.js';
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import useVerseFieldReveal from '../../../platform/useVerseFieldReveal.js';
import useVerseSystemBars from '../../../platform/useVerseSystemBars.js';
import useMobileViewport from "../../../main/mobile/useMobileViewport.js";
import ShowcasePhoneFrame from "./presentation/ShowcasePhoneFrame.jsx";
import useShowcasePosition from "./useShowcasePosition.js";
import { X, RotateCcw } from "lucide-react";
import axios from "../../../axios.jsx";
import { useVerse, useVerseManifest, useVerseRuntime } from "../../../verseContext.js";
import { createVerseResourcesClient } from "../../../api/verseResourcesCore.js";
import { confirmRora, failRora } from "../../../platform/confirmRora.js";
import { sortWorks } from "./showcaseWork.js";
import { draftForWork, resolveFeaturedWork, summarySeriesFacets } from "./showcaseRuntimeModel.js";
import useShowcaseRuntime from "./useShowcaseRuntime.js";
import { showcasePresentationStyle } from "./showcasePresentationTokens.js";
import { createVerseTaskWatcher } from "../../../utils/verseTaskCelebration.js";
import ShowcaseDialog from "./presentation/ShowcaseDialog.jsx";
import { showcaseLayoutIdFromProjection } from "./presentation/showcaseLayoutCatalog.js";
import { resolveShowcaseLayoutRoot, showcaseLayoutOwnsSetup } from "./presentation/showcaseLayoutRegistry.js";
import "../../../verse.css";
import ErrorToast from "../../../platform/ErrorToast.jsx";
import "../../../verse-showcase.css";
import "../../../verse-showcase-promenade.css";
import "../../../verse-showcase-cabinet.css";
import "../../../verse-showcase-phone.css";
import { acknowledgeRuntimeAction } from "../../../commands/runtimeEventBridge.js";
import useProfilePullRefresh from "../../../main/mobile/useProfilePullRefresh.js";
import VersePullIndicator from "../../../platform/VersePullIndicator.jsx";
import useVerseWorkWatch from "../../../platform/useVerseWorkWatch.js";
import useVerseLiveStats from "../../../verses/useVerseLiveStats.js";

function resourceType(resource) {
  return String(resource?.resource_type || resource?.resourceType || "file").toLowerCase();
}

function visibleMatch(root, selector) {
  if (!root || !selector) return null;
  try {
    return [...root.querySelectorAll(selector)].find((node) => node.getClientRects().length > 0) || null;
  } catch {
    return null;
  }
}

export default function ShowcaseHost({ verseId: verseIdProp, ui = {}, data = {}, publicSlug = null }) {
  const verse = useVerse();
  const { isPhone: phone } = useMobileViewport();
  const { emitIntent } = verse;
  const manifest = useVerseManifest();
  const runtimeCtx = useVerseRuntime();
  const verseId = publicSlug ? null : (verse.verseId ?? runtimeCtx.verseId ?? verseIdProp ?? null);

  // The only Showcase runtime mount. Every registered root consumes the model
  // assembled below and owns no request, listener, permission, or URL state.
  const sc = useShowcaseRuntime({ verseId, publicSlug });
  const {
    runtime, works, activeWork, activeWorkError, loading, loadingMore, hasMore,
    error: worksError, accessDenied, section, seriesKey, seriesLabel, workId, composer, setComposer,
    navigate, applySeriesFilter, loadMore, refresh, actions, isPublic,
    discussion,
  } = sc;
  const resourceImage = useResourceImageViewer(verseId, `${publicSlug}:${section}:${workId}`);

  const { panelOrigin, rememberPanel, returnToPanel } = useRecipePanelReturn({ verseId, emitIntent,
    refreshRecipeState: verse.refreshRecipeState, editorOpen: Boolean(composer) });

  const designPresentation = verse?.recipeState?.presentation?.surfaces || runtime?.presentation?.surfaces || null;
  const designStyle = useMemo(() => showcasePresentationStyle(designPresentation), [designPresentation]);
  const layoutId = showcaseLayoutIdFromProjection(verse?.recipeState?.layoutKey ?? runtime?.layoutKey);
  const LayoutRoot = resolveShowcaseLayoutRoot(layoutId);

  const captureShare = useRecipeShareGuard(`showcase:${verseId}:${publicSlug}`);
  const capabilities = runtime?.capabilities || {};
  const canPublish = capabilities.canPublishWorks === true;
  const canEdit = capabilities.canEditWorks === true;
  const canFeature = capabilities.canFeatureWorks === true;
  const canManageMaterials = capabilities.canManageMaterials === true;
  const canShare = capabilities.canShare === true;
  // Server-issued, and the only authority behind an empty state's "write a wall
  // statement" path. Surfaced so a layout never has to approximate it from
  // `viewer.scope`.
  const canEditWallIdentity = capabilities.canEditWallIdentity === true;
  const isOwnerView = runtime?.viewer?.scope === "owner";
  const identity = runtime?.identity || {};
  const summary = useMemo(
    () => runtime?.summary || { workCount: 0, series: [], featuredWorkId: null, featuredOverflow: 0 },
    [runtime?.summary],
  );
  const materialsLabel = identity.materialsLabel || ui.materialsLabel || data.materialsLabel || "Materials";
  const wallTitle = identity.title || ui.title || manifest?.identity?.name || "Showcase Wall";
  // The Verse's own durable name, which the server projects separately from the
  // wall display name (the same split Reader uses for its archive). Layouts that
  // show an official-title kicker above the wall name read this; when an owner
  // has not renamed the wall the two are simply equal.
  const verseName = identity.verseTitle || wallTitle;
  const wallStatement = identity.statement || ui.subtitle || ui.description || "";
  const artist = identity.artist || null;

  const [setupDismissed, setSetupDismissed] = useState(false);
  const [setupOpen, setSetupOpen] = useState(false);
  const setupBubbleRef = useRef(null);
  const [toast, setToast] = useState("");
  const toastTimerRef = useRef(null);
  const [textNote, setTextNote] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteError, setDeleteError] = useState("");
  const deleteReturnFocusRef = useRef(null);
  const deleteRestoreFocusRef = useRef(true);
  const noteReturnFocusRef = useRef(null);
  const [resources, setResources] = useState([]);
  const [resourcesLoading, setResourcesLoading] = useState(!publicSlug);
  const [resourcesError, setResourcesError] = useState("");
  const resourceGenerationRef = useRef(0);
  const rootRef = useRef(null);
  const resourceClient = useMemo(() => createVerseResourcesClient(axios), []);

  const showToast = useCallback((message) => {
    setToast(message);
    window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(""), 2600);
  }, []);
  useEffect(() => () => window.clearTimeout(toastTimerRef.current), []);

  const fetchResources = useCallback(async () => {
    const generation = resourceGenerationRef.current + 1;
    resourceGenerationRef.current = generation;
    if (!verseId || isPublic) {
      setResources([]);
      setResourcesLoading(false);
      return;
    }
    setResourcesLoading(true);
    setResourcesError("");
    try {
      const out = await resourceClient.listResources(verseId, { scope_type: "verse" });
      if (generation !== resourceGenerationRef.current) return;
      setResources(Array.isArray(out?.resources) ? out.resources : []);
    } catch (err) {
      if (generation !== resourceGenerationRef.current) return;
      setResources([]);
      setResourcesError(err?.response?.data?.error || "Could not load materials.");
    } finally {
      if (generation === resourceGenerationRef.current) setResourcesLoading(false);
    }
  }, [verseId, isPublic, resourceClient]);

  useEffect(() => {
    void fetchResources();
    return () => { resourceGenerationRef.current += 1; };
  }, [fetchResources]);

  useEffect(() => {
    const onResourceChange = () => { void fetchResources(); };
    window.addEventListener("rora:resource-changed", onResourceChange);
    return () => window.removeEventListener("rora:resource-changed", onResourceChange);
  }, [fetchResources]);

  const sortedWorks = useMemo(() => sortWorks(works), [works]);
  const featured = useMemo(() => resolveFeaturedWork(works, summary), [works, summary]);
  const seriesFacets = useMemo(() => summarySeriesFacets(summary), [summary]);
  const stats = useMemo(() => ({
    works: summary.workCount ?? works.length,
    series: seriesFacets.length,
    materials: resources.length,
  }), [summary.workCount, works.length, seriesFacets.length, resources.length]);
  const setupTasks = useMemo(() => (Array.isArray(runtime?.setup) ? runtime.setup : []), [runtime?.setup]);
  const orderedSetupTasks = useMemo(
    () => [...setupTasks].sort((a, b) => Number(b?.done === true) - Number(a?.done === true)),
    [setupTasks],
  );
  const celebrateRef = useRef(null);
  if (celebrateRef.current === null) celebrateRef.current = createVerseTaskWatcher();
  useEffect(() => { celebrateRef.current(setupTasks); }, [setupTasks]);
  const worksOwnerLabel = useMemo(() => {
    const name = String(artist?.displayName || "").trim();
    return name ? `${name}${/s$/i.test(name) ? "’" : "’s"} ` : "";
  }, [artist?.displayName]);

  const resetScroll = useCallback(() => {
    if (phone) return;
    rootRef.current?.querySelectorAll("[data-showcase-scroll-owner]").forEach((node) => { node.scrollTop = 0; });
    if (typeof window !== "undefined") window.scrollTo({ top: 0, behavior: "auto" });
  }, [phone]);

  const invokerRef = useRef(null);
  const pendingFocusRef = useRef(null);
  const previousViewRef = useRef({ section, workId, composer: Boolean(composer) });
  const workHeadingFocusedRef = useRef(null);

  const armReturnFocus = useCallback(() => {
    pendingFocusRef.current = invokerRef.current || "[data-showcase-destination-heading]";
    invokerRef.current = null;
  }, []);

  const openWork = useCallback((work, invoker = null) => {
    if (!work?.id) return;
    invokerRef.current = typeof invoker === "string" ? invoker : `[data-work-id="${String(work.id)}"]`;
    workHeadingFocusedRef.current = null;
    setComposer(null);
    navigate({ workId: String(work.id) });
    resetScroll();
  }, [navigate, resetScroll, setComposer]);

  const backToWall = useCallback(() => {
    armReturnFocus();
    setComposer(null);
    navigate({ workId: null });
    resetScroll();
  }, [armReturnFocus, navigate, resetScroll, setComposer]);

  const goSection = useCallback((key) => {
    invokerRef.current = null;
    pendingFocusRef.current = "[data-showcase-destination-heading]";
    setComposer(null);
    navigate({ section: key, workId: null });
    // A phone's sections never carry a series filter: Works is every work,
    // Series opens on its index, and only the wall shows both (owner, 25 Oct).
    if (phone && seriesKey !== "all") void applySeriesFilter("all", null, { replace: true });
    resetScroll();
  }, [navigate, resetScroll, setComposer, phone, seriesKey, applySeriesFilter]);

  const openCompose = useCallback((seed = null, invoker = null) => {
    if ((!seed && !canPublish) || (seed && !canEdit)) return;
    invokerRef.current = typeof invoker === "string" ? invoker : "[data-showcase-destination-heading]";
    setComposer({ mode: seed ? "edit" : "create", seed });
    resetScroll();
  }, [canPublish, canEdit, resetScroll, setComposer]);

  const closeCompose = useCallback(() => {
    armReturnFocus();
    setComposer(null);
  }, [armReturnFocus, setComposer]);

  useEffect(() => {
    const previous = previousViewRef.current;
    const frames = [];
    const focusVisible = (selector) => {
      const target = visibleMatch(rootRef.current, selector);
      const active = document.activeElement;
      if (target?.focus) frames.push(window.requestAnimationFrame(() => {
        if (phone && document.activeElement !== active && document.activeElement !== document.body) return;
        if (target.isConnected) target.focus({ preventScroll: phone });
      }));
    };

    if (workId && activeWork && workHeadingFocusedRef.current !== String(workId)) {
      workHeadingFocusedRef.current = String(workId);
      focusVisible("[data-showcase-work-heading]");
    } else if ((!workId && previous.workId) || (!composer && previous.composer)) {
      const selector = pendingFocusRef.current || invokerRef.current || "[data-showcase-destination-heading]";
      pendingFocusRef.current = null;
      invokerRef.current = null;
      focusVisible(selector);
    } else if (!workId && !composer && previous.section !== section) {
      pendingFocusRef.current = null;
      focusVisible("[data-showcase-destination-heading]");
    }
    previousViewRef.current = { section, workId, composer: Boolean(composer) };
    return () => frames.forEach(frame => window.cancelAnimationFrame(frame));
  }, [activeWork, composer, section, workId, phone]);

  useEffect(() => {
    if (!setupOpen) return undefined;
    const onKey = (event) => {
      if (event.key !== "Escape") return;
      setSetupOpen(false);
      setupBubbleRef.current?.focus();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [setupOpen]);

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

  const shareWall = useCallback(async () => {
    const live = captureShare();
    if (!live() || !canShare) return;
    try {
      const result = await actions.share("wall");
      if (!live()) return;
      const message = "Wall link copied — anyone with the link can view it.";
      if (navigator?.clipboard?.writeText) {
        await navigator.clipboard.writeText(result.url);
        if (!live()) return;
        confirmRora(message);
      } else failRora("Copy is unavailable on this device.");
      void refresh();
    } catch (err) {
      if (live()) failRora(err?.message === "The gallery link is unavailable." ? err.message : "Could not create a wall link.");
    }
  }, [actions, canShare, captureShare, refresh]);

  const shareWork = useCallback(async (work) => {
    const live = captureShare();
    if (!live() || !recipeWorkShareTarget(work)) return;
    try {
      const result = await actions.share("work", work.id);
      if (!live()) return;
      if (isPublic) {
        if (navigator.share) await navigator.share({ title: work.title, url: result.url });
        else { await navigator.clipboard.writeText(result.url); if (live()) confirmRora("Link copied"); }
        return;
      }
      emitIntent?.({
        type: "SHARE_POST",
        from: "ShowcaseWallBlock",
        payload: {
          postId: result.share.id,
          post: work.rawPost || work,
          verseType: verse?.verseType || verse?.verseName,
          recipeKey: "showcase_wall",
          title: work.title,
          text: work.statement,
          thumbnailUrl: work.image?.url || work.coverUrl || "",
          canonicalUrl: result.url,
        },
      });
    } catch (err) {
      if (live() && err?.name !== "AbortError") failRora(err?.message === "The gallery link is unavailable." ? err.message : "Could not create a link for this work.");
    }
  }, [actions, captureShare, emitIntent, isPublic, verse?.verseName, verse?.verseType]);

  const toggleFeature = useCallback(async (work) => {
    if (!work || !canFeature) return;
    try {
      const next = !work.featured;
      const result = await actions.featureWork(work, next);
      confirmRora(result.recovered ? "Featured state confirmed" : next ? "Work featured" : "Work unfeatured");
    } catch (err) {
      if (err?.response?.data?.code === "SHOWCASE_STALE_WRITE") {
        showToast("This work changed elsewhere — refreshing.");
        void refresh();
      } else failRora(err?.response?.data?.error || err?.message || "Could not update the featured work.");
    }
  }, [actions, canFeature, refresh, showToast]);

  const requestDeleteWork = useCallback((work) => {
    if (!work || !canEdit) return;
    deleteReturnFocusRef.current = document.activeElement;
    deleteRestoreFocusRef.current = true;
    setDeleteError("");
    setDeleteTarget(work);
  }, [canEdit]);

  const cancelDeleteWork = useCallback(() => {
    if (deleteBusy) return;
    setDeleteError("");
    setDeleteTarget(null);
  }, [deleteBusy]);

  const confirmDeleteWork = useCallback(async () => {
    if (!deleteTarget || deleteBusy) return;
    setDeleteBusy(true);
    setDeleteError("");
    try {
      await actions.deleteWork(deleteTarget);
      deleteRestoreFocusRef.current = false;
      setDeleteTarget(null);
      backToWall();
      confirmRora("Work permanently deleted");
      void refresh();
    } catch (err) {
      if (err?.response?.data?.code === "SHOWCASE_STALE_WRITE") {
        setDeleteError("This work changed elsewhere. Refresh it before deleting.");
        void refresh();
      } else {
        setDeleteError(err?.response?.data?.error || err?.message || "This work could not be deleted.");
      }
    } finally {
      setDeleteBusy(false);
    }
  }, [actions, backToWall, deleteBusy, deleteTarget, refresh]);

  const openAddMaterial = useCallback(() => {
    if (!canManageMaterials) return;
    goSection("materials");
    emitIntent({
      type: "OPEN_COMMAND_PANEL",
      from: "ShowcaseWallBlock",
      payload: { initialSection: "resources", resourceAction: "create" },
    });
  }, [canManageMaterials, emitIntent, goSection]);

  const openResourceImage = resourceImage.open;
  const openResource = useCallback(async (resource) => {
    if (!resource) return;
    const type = resourceType(resource);
    if (type === "image") { openResourceImage(resource); return; }
    if (type === "link") {
      const url = resource.url || resource.link || "";
      if (url) window.open(url, "_blank", "noopener,noreferrer");
      else showToast("This link has no URL.");
      return;
    }
    if (type === "text") {
      noteReturnFocusRef.current = document.activeElement;
      setTextNote({ title: resource.title || "Note", body: resource?.metadata?.body || resource?.description || "(empty note)" });
      return;
    }
    try {
      const out = await resourceClient.getResourceAccess(verseId, resource.id);
      const url = out?.access?.url;
      if (url) window.open(url, "_blank", "noopener,noreferrer");
      else showToast("This material has no accessible file.");
    } catch {
      showToast("You don’t have access to this material.");
    }
  }, [resourceClient, showToast, verseId, openResourceImage]);

  const onComposerSaved = useCallback((work, accepted = null) => {
    setComposer(null);
    if (work?.id) navigate({ workId: String(work.id) });
    resetScroll();
    void refresh();
    // A work held for review is saved but hidden from everyone else.
    confirmRora(accepted?.notice || "Work saved");
  }, [navigate, refresh, resetScroll, setComposer]);

  const openStatement = useCallback(() => {
    if (!canEditWallIdentity) return;
    setComposer({ mode: 'statement' });
    resetScroll();
  }, [canEditWallIdentity, setComposer, resetScroll]);
  const onStatementSaved = useCallback((updatedVerse) => {
    // The response's compiled projection is authoritative; the raw statement
    // remains distinct from runtime.identity.statement's description fallback.
    verse.applyVerseUpdate?.(updatedVerse);
    setComposer(null);
    void refresh();
    void verse.refreshRecipeState?.({ quiet: true });
  }, [setComposer, refresh, verse]);

  const onTaskClick = useCallback((task) => {
    if (!task?.key || task.done) return;
    switch (task.key) {
      case "publish-first-work": openCompose(null); break;
      case "add-work-details": goSection("works"); showToast("Open a work and tap Edit to add medium, year, or credits."); break;
      case "feature-first-work": goSection("works"); showToast("Open a work and tap Feature to make it the lead piece."); break;
      case "add-first-material": openAddMaterial(); break;
      case "create-first-series": openCompose(null); showToast("Add a Series name when composing a work to group pieces."); break;
      case "add-wall-statement":
        openStatement();
        break;
      case "share-showcase": void shareWall(); break;
      default: break;
    }
  }, [goSection, openAddMaterial, openCompose, openStatement, shareWall, showToast]);

  // Command Panel V2 — Phase 0. The wall now ACKNOWLEDGES a command it takes.
  //
  // A `window` event has no listener count. When this host was not mounted the
  // seven Showcase command rows dispatched into nothing, the panel closed, and
  // the user saw no difference between "done" and "gone". `dispatchEvent` is
  // synchronous, so acknowledging inside the listener is read by the dispatcher
  // the instant dispatch returns — no timer, no race.
  //
  // The acknowledgement is deliberately inside each recognised case rather than
  // at the top: an action name this wall does not implement must NOT be claimed,
  // or "mounted but cannot do this" would silently become "done".
  useEffect(() => {
    const handler = (event) => {
      const claim = () => { rememberPanel(event.detail, event.detail.action); acknowledgeRuntimeAction(event, "ShowcaseHost"); };
      switch (event?.detail?.action) {
        case "edit-statement": openStatement(); claim(); break;
        case "new-work": openCompose(null); claim(); break;
        case "open-works": goSection("works"); claim(); break;
        case "open-sets": goSection("series"); claim(); break;
        case "open-materials": goSection("materials"); claim(); break;
        case "add-material": openAddMaterial(); claim(); break;
        case "share-wall": void shareWall(); claim(); break;
        case "view-setup": goSection("wall"); setSetupDismissed(false); claim(); break;
        default: break;
      }
    };
    window.addEventListener("rora:showcase-action", handler);
    return () => window.removeEventListener("rora:showcase-action", handler);
  }, [rememberPanel, goSection, openAddMaterial, openCompose, openStatement, shareWall, setSetupDismissed]);

  const attachedResources = useMemo(() => {
    if (!activeWork) return [];
    const ids = new Set((activeWork.resourceIds || []).map(String));
    return resources.filter((resource) => ids.has(String(resource.id)));
  }, [activeWork, resources]);
  const activeSeriesFacet = seriesFacets.find((facet) => facet.seriesKey === seriesKey) || null;

  // ── the one onboarding surface ─────────────────────────────────────────────
  // Truth stays here. `setup.visible` is the same predicate `renderSetup()` used
  // to gate the canonical bubble, so a layout-owned slot and the canonical
  // bubble can never both appear and can never disagree about completion.
  const setupCompleted = setupTasks.filter((task) => task.done).length;
  const setupVisible = isOwnerView && !setupDismissed && setupTasks.length > 0
    && setupCompleted < setupTasks.length
    // At true zero the layout-native first-run composition owns the one clear
    // activation. Showing the general task rail beside it would turn a prepared
    // wall back into a checklist and duplicate the publish action.
    && (loading || works.length > 0);
  const dismissSetup = useCallback(() => { setSetupDismissed(true); setSetupOpen(false); }, []);
  const setup = useMemo(() => ({
    visible: setupVisible,
    tasks: orderedSetupTasks,
    total: setupTasks.length,
    completed: setupCompleted,
    open: setupOpen,
    setOpen: setSetupOpen,
    dismiss: dismissSetup,
    onTaskClick,
  }), [setupVisible, orderedSetupTasks, setupTasks.length, setupCompleted, setupOpen, dismissSetup, onTaskClick]);
  const layoutOwnsSetup = showcaseLayoutOwnsSetup(layoutId);

  const model = {
    panelOrigin, returnToPanel, publicShowcaseSlug: isPublic ? publicSlug : null,
    accessDenied, setup: phone ? { ...setup, visible: false } : setup, phone, verseName, verseId,
    activeSeriesFacet, activeWork, activeWorkError, artist, attachedResources,
    canEdit, canEditWallIdentity, canFeature, canManageMaterials, canPublish, canShare,
    closeCompose, composer, discussion, draftForWork, onStatementSaved,
    statementValue: verse.rawPayload?.verse?.manifest?.builderSurface?.tagline ?? '',
    featured, fetchResources, goSection, hasMore, isOwnerView, isPublic,
    loadMore, loading, loadingMore, materialsLabel, navigate, newIdempotencyKey: sc.newIdempotencyKey,
    onComposerSaved, openAddMaterial, openCompose, openResource, openSeries, openWork,
    refresh, resources, resourcesError, resourcesLoading, runtimeActions: actions,
    requestDeleteWork, selectSeries, seriesFacets, seriesKey, seriesLabel, shareWall, shareWork,
    sortedWorks, stats, toggleFeature, wallStatement, wallTitle, workId,
    works, worksError, worksOwnerLabel, section, backToWall,
  };

  useShowcasePosition(rootRef, `${verseId || publicSlug}:${runtime?.viewer?.subaccountId || verse.userId || ''}:${layoutId}`,
    composer ? `compose:${composer.mode}:${composer.seed?.id || 'new'}` : workId ? `work:${workId}` : `collection:${section}:${seriesKey}`, phone);
  // Own the listener where this element's ref is attached. A child's layout
  // effect runs before the parent host ref is attached on the first mount.
  useVerseFieldReveal(rootRef, phone);
  useVerseSystemBars(rootRef, phone, designStyle);
  // Release 2.2.19k (owner, H1): on a phone the wall refreshes when pulled down from its top. The section is the
  // pull's stable root; the layout's own scroll owner says when it is at its top. Only a listing pulls: never a work,
  // the editor or anything open over the wall. A failed refresh keeps the wall and says so (VersePullIndicator).
  const pullState = useProfilePullRefresh(rootRef, {
    enabled: phone, controls: true, refresh: sc.quietRefresh, scope: `${verseId || publicSlug}:${layoutId}:${section}:${seriesKey}:${workId || ""}`,
    scroller: () => rootRef.current?.querySelector("[data-showcase-scroll-owner]") || null,
    canStart: !workId && !composer && !loading && !loadingMore && !deleteTarget && !textNote && !resourceImage.viewerProps,
  });
  // Release 2.2.19k (owner, H2): a work posted here, or one the server says finished screening, refreshes the wall;
  // a work still being checked is re-read until it is ready, so it swaps itself in.
  useVerseWorkWatch({ verseId, works: activeWork ? [...works, activeWork] : works, recheck: sc.recheckWorks,
    refresh: sc.quietRefresh, enabled: !isPublic && Boolean(verseId) });
  // Refinement list 02 (owner, 22 Nov 2026): a work's numbers follow live stats in place (the Verse shell applies
  // them); a reconnect or a return to the front re-reads the wall once, quietly.
  useVerseLiveStats({ verseId, enabled: !isPublic && Boolean(verseId), refreshShown: () => sc.quietRefresh() });

  // The canonical, host-POSITIONED onboarding bubble. Roots that place setup
  // themselves render `ShowcaseSetupRegion` from their own slot instead.
  const renderSetup = () => {
    if (phone || layoutOwnsSetup || !setupVisible) return null;
    const completed = setupCompleted;
    return <div className={`sw-hang${setupOpen ? " open" : ""}`} data-role="showcase-setup">
      {setupOpen ? <div className="sw-hang-rail" id="sw-hang-rail" role="group" aria-label="Hang this wall">
        <div className="hd"><span className="t">Onboarding task list</span><span className="pg">{completed} / {setupTasks.length}</span>
          <button type="button" className="x" onClick={() => { setSetupDismissed(true); setSetupOpen(false); }} aria-label="Dismiss onboarding task list"><X size={14} /></button>
        </div>
        <div className="sw-tasks">{orderedSetupTasks.map((task) => <button key={task.key} type="button"
          className={`sw-task${task.done ? " done" : ""}`} data-task-key={task.key}
          onClick={() => { onTaskClick(task); setSetupOpen(false); }} disabled={task.done} title={task.hint || ""}>
          <span className="cb"><Check12 /></span><span className="lab">{task.label}</span>
        </button>)}</div>
      </div> : null}
      <button type="button" className="sw-hang-bubble" ref={setupBubbleRef} aria-expanded={setupOpen} aria-controls="sw-hang-rail"
        onClick={() => setSetupOpen((open) => !open)} title={`Hang this wall — ${completed} of ${setupTasks.length} done`}>
        <span className="pg">{completed}<span className="of">/{setupTasks.length}</span></span>
        <span className="sw-sr">Hang this wall — {completed} of {setupTasks.length} steps done</span>
      </button>
    </div>;
  };

  return <section className={`sw${phone ? " sw-phone" : ""}`} ref={rootRef} data-recipe="showcase_wall" data-showcase-surface="true"
    data-showcase-mode={isPublic ? "public" : "member"} data-showcase-layout={layoutId}
    data-launcher-reserve={!isPublic ? "true" : undefined}
    data-design-bound={designStyle ? "true" : undefined} style={designStyle || undefined}
    data-field-reveal={phone ? "contained" : undefined}
    data-hang={!phone && setupVisible && !layoutOwnsSetup ? "true" : undefined}>
    {phone && <ShowcasePhoneFrame model={model} emitIntent={emitIntent} layoutId={layoutId} />}
    {phone && <VersePullIndicator state={pullState} label="Refreshing the wall" />}
    {sc.pendingManagement && <div className="sw-management-pending" role="status">
      <span>A work change is awaiting confirmation.</span>
      <button type="button" className="sw-iconbtn" aria-label="Check work change" onClick={async () => {
        try { if (await actions.checkManagement()) confirmRora('Work state confirmed');
          else failRora('The change is still unconfirmed. Nothing was resent.'); }
        catch { failRora('The work could not be checked. Your request is kept.'); }
      }}><RotateCcw size={20} /></button>
    </div>}
    <LayoutRoot model={model} />
    {resourceImage.viewerProps && <ResourceImageViewer {...resourceImage.viewerProps} />}
    {renderSetup()}
    {toast ? <div className="sw-toast" role="status">{toast}</div> : null}
    {textNote ? <ShowcaseDialog title={textNote.title} onClose={() => setTextNote(null)} returnFocus={noteReturnFocusRef.current}>
      <div className="sw-note-body">{textNote.body}</div>
    </ShowcaseDialog> : null}
    {deleteTarget ? <ShowcaseDialog
      title="Remove this work?"
      onClose={cancelDeleteWork}
      returnFocus={deleteReturnFocusRef.current}
      restoreFocusRef={deleteRestoreFocusRef}
      className="sw-delete-dialog"
    >
      <div className="sw-delete-confirm">
        <p>“{deleteTarget.title}” and its discussion will be permanently removed. This cannot be undone.</p>
        <ErrorToast message={deleteError} id="showcase-delete-error" />
        <div className="sw-delete-actions">
          <button type="button" className="sw-btn" onClick={cancelDeleteWork} disabled={deleteBusy}>Keep work</button>
          <button type="button" className="sw-btn danger" data-autofocus onClick={confirmDeleteWork} disabled={deleteBusy}>
            {deleteBusy ? "Deleting…" : "Delete permanently"}
          </button>
        </div>
      </div>
    </ShowcaseDialog> : null}
  </section>;
}

function Check12() {
  return <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <polyline points="20 6 9 17 4 12" />
  </svg>;
}

import { postMediaView } from '../../main/contracts/postAdmission.js';
import VersePostNotice from '../../verses/VersePostNotice.jsx';
import useAuthoredPosts from '../../verses/useAuthoredPosts.js';
// COLLECTION ATLAS — boards_collections.collection_atlas recipe surface
// ("The Field Table"). PHASE 3 Frontend Product Surface.
//
// A curated, sectioned, source-aware ATLAS of collected entries — the loop is
// collect → group → annotate → source → revisit → share meaning. This is a
// full-bleed, self-contained recipe surface (Verse.jsx renders it chrome-less via
// SELF_VERSE_BLEED_BLOCKS). It owns its own top ATLAS BAR + view legend, a SECTION
// MAP of regions (a legend, not filter chips), a featured KEYSTONE, a PINNED lane,
// a WORKTABLE of cream index plates, the ENTRY LEDGER (focused entry), a field-log
// COMPOSER, the card-catalogue SOURCE CABINET over verse.library, an owner setup
// strip, and mobile chrome. It is NOT Showcase Wall, Reader, Pinterest, grungeBoard,
// or a generic feed — strip every image and it still reads as a navigable atlas.
//
// Data contract it consumes (Phase 1 + Phase 2):
//   - feed entries with top-level `collectionAtlas` projection + visibility +
//     metadata (GET /verses/feed → projectCollectionAtlasMetadata), adapted via
//     collectionAtlasEntry.js
//   - verse.library resources (Resource Core gated) for the source cabinet
//   - ui.* / data.* / behavior.* from the compiled collectionAtlas block
//   - currentUserRole, recipeState.setup_tasks, manifest.recipe.firstRunTasks,
//     focusPostId (share landing → Entry Ledger)
//
// It NEVER leads with social chrome and NEVER renders a private signed URL —
// resource access is always re-fetched fresh through Resource Core at open time.

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createVerseTaskWatcher } from "../../utils/verseTaskCelebration.js";
import axios from "../../axios.jsx";
import { useVerse, useVerseManifest, useVerseRuntime } from "../../verseContext.js";
import { createVerseResourcesClient } from "../../api/verseResourcesCore.js";
import {
  storedPostText,
} from "../../main/contracts/editOutcome.js";
import {
  normalizeAtlasEntries, normalizeAtlasEntry, buildRegions, pickKeystone,
  pinnedEntries, filterEntries, collectTags, relatedEntries,
} from "./collection-atlas/collectionAtlasEntry.js";
import AtlasBar from "./collection-atlas/AtlasBar.jsx";
import { SectionMap, SubFilter, MobileSections, Keystone, PinnedLane, Worktable } from "./collection-atlas/AtlasSectionMap.jsx";
import AtlasEntryLedger from "./collection-atlas/AtlasEntryLedger.jsx";
import AtlasComposer from "./collection-atlas/AtlasComposer.jsx";
import AtlasSourceCabinet from "./collection-atlas/AtlasSourceCabinet.jsx";
import { SetupStrip, SetupPanel } from "./collection-atlas/AtlasSetupStrip.jsx";
import { EmptyAtlas, EmptyRegion, LoadingTable, AtlasError } from "./collection-atlas/AtlasEmptyState.jsx";
import { Ico } from "./collection-atlas/atlasKit.jsx";
import "../../verse.css";
import "../../verse-collection-atlas.css";
import { acknowledgeRuntimeAction } from "../../commands/runtimeEventBridge.js";

const UPDATE_ENDPOINT = "/verses/aesthetic/posts/update";
const MANAGER_ROLES = new Set(["owner", "admin", "cohost", "co_host", "co-host", "host", "steward", "mod", "moderator", "curator"]);
const isManagerRole = (role) => MANAGER_ROLES.has(String(role || "").trim().toLowerCase());
const asTextList = (v) => (Array.isArray(v) ? v.map((x) => String(x || "").trim()).filter(Boolean) : []);
const resType = (r) => String(r?.resource_type || r?.resourceType || "file").toLowerCase();

// Resend the entry's existing media on a metadata-only update so a
// feature/pin toggle never blanks a cover (the update endpoint rebuilds media
// from mediaMeta + files).
function preserveMediaMeta(entry) {
  const raw = entry?.rawPost?.media;
  if (Array.isArray(raw) && raw.some((m) => m && m.url)) return raw.filter((m) => m && m.url);
  const urls = Array.isArray(entry?.mediaUrls) ? entry.mediaUrls : [];
  return urls.filter(Boolean).map((url, i) => ({ url, kind: "image", isCover: i === 0 }));
}

function relativeUpdated(entries) {
  let newest = 0;
  for (const e of entries) {
    const t = e.capturedAt ? new Date(e.capturedAt).getTime() : NaN;
    if (Number.isFinite(t) && t > newest) newest = t;
  }
  if (!newest) return "";
  const days = Math.floor((Date.now() - newest) / 86400000);
  if (days <= 0) return "updated today";
  if (days === 1) return "updated 1d ago";
  if (days < 30) return `updated ${days}d ago`;
  return "";
}

// Viewport → design-spec breakpoint. Drives the `.ca[data-bp=…]` layout rules
// verbatim (tablet ≤980px, phone ≤599.98px).
function useAtlasBreakpoint() {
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

export default function CollectionAtlasBlock({ verseId: verseIdProp, ui = {}, data = {}, behavior = {} }) {
  const verse = useVerse();
  const { emitIntent, currentUserRole, recipeState } = verse;
  const manifest = useVerseManifest();
  const runtime = useVerseRuntime();

  // Prefer the resolved NUMERIC verse_id (the block prop falls back to the slug on
  // preview routes, which breaks the numeric-only resource route + feed lookup).
  const verseId = verse.verseId ?? runtime.verseId ?? verseIdProp ?? null;
  const verseType = runtime.verseType || manifest?.verseType || data.verseType || behavior.verseType || "";
  const bp = useAtlasBreakpoint();

  const managerByRole = isManagerRole(currentUserRole);
  const libraryLabel = ui.libraryLabel || data.libraryLabel || "Sources";
  const sectionPresets = useMemo(() => asTextList(data.sectionPresets), [data.sectionPresets]);

  // ── View state ────────────────────────────────────────────────────────────
  const [view, setView] = useState("atlas");         // atlas | sections | sources | setup | entry | compose
  const [region, setRegion] = useState("all");
  const [sub, setSub] = useState("All");
  const [tag, setTag] = useState(null);
  const [activeEntry, setActiveEntry] = useState(null);
  const [composeSeed, setComposeSeed] = useState(null);
  const [setupDismissed, setSetupDismissed] = useState(false);
  const [toast, setToast] = useState("");
  const [textNote, setTextNote] = useState(null);

  // ── Data ──────────────────────────────────────────────────────────────────
  const [serverEntries, setEntries] = useState([]);
  const authoredEntries = useAuthoredPosts({ account: runtime.userId, verseId,
    persona: runtime.subaccountId || verse.userSubAccount?.id }, serverEntries.map(item => item.rawPost));
  const projectedEntries = useMemo(() => normalizeAtlasEntries(authoredEntries).map(item =>
    item.rawPost?.composerOperationId ? item : serverEntries.find(server => server.id === item.id) || item), [authoredEntries, serverEntries]);
  const entries = useMemo(() => projectedEntries.filter(item => !postMediaView(item.rawPost).removed), [projectedEntries]);
  const removedEntries = projectedEntries.filter(item => postMediaView(item.rawPost).removed);
  const [entriesLoading, setEntriesLoading] = useState(true);
  const [entriesError, setEntriesError] = useState("");
  const [resources, setResources] = useState([]);
  const [resourcesLoading, setResourcesLoading] = useState(true);
  const [resourcesError, setResourcesError] = useState("");
  const [viewerCanManage, setViewerCanManage] = useState(false);
  const [pendingTasks, setPendingTasks] = useState({});

  const resourceClient = useMemo(() => createVerseResourcesClient(axios), []);
  const canManage = managerByRole || viewerCanManage;

  // Capture ?focusPostId ONCE at mount, before any parent route-normalization
  // effect can strip the query string (the fix Showcase needed).
  const initialFocusRef = useRef(null);
  if (initialFocusRef.current === null) {
    initialFocusRef.current = typeof window !== "undefined"
      ? String(new URLSearchParams(window.location.search).get("focusPostId") || "").trim()
      : "";
  }
  const focusHandledRef = useRef("");
  const persistedSetupRef = useRef(null);

  const fetchEntries = useCallback(async () => {
    if (!verseId) return;
    setEntriesLoading(true);
    setEntriesError("");
    try {
      const res = await axios.get(behavior?.endpoint || "/verses/feed", {
        params: {
          verseId, verseType, limit: 48,
          contentFamily: behavior?.contentFamily || "text_image",
          sort: behavior?.sort || "latest",
        },
      });
      const items = Array.isArray(res.data?.items) ? res.data.items : [];
      setEntries(normalizeAtlasEntries(items));
    } catch (err) {
      setEntriesError(err?.response?.data?.error || "Could not load this atlas.");
    } finally {
      setEntriesLoading(false);
    }
  }, [verseId, verseType, behavior?.endpoint, behavior?.contentFamily, behavior?.sort]);

  // verse.library — scope_type=verse with a NULL scope_id. Pass ONLY
  // { scope_type: "verse" } (no scope_id key) so the shared helper never
  // serializes null as the string "null".
  const fetchResources = useCallback(async () => {
    if (!verseId) return;
    setResourcesLoading(true);
    setResourcesError("");
    try {
      const out = await resourceClient.listResources(verseId, { scope_type: "verse" });
      setResources(Array.isArray(out?.resources) ? out.resources : []);
      setViewerCanManage(Boolean(out?.viewer?.viewerCanManage));
    } catch {
      setResources([]);
      setResourcesError("The source cabinet could not be opened.");
    } finally {
      setResourcesLoading(false);
    }
  }, [verseId, resourceClient]);

  useEffect(() => { void fetchEntries(); }, [fetchEntries]);
  useEffect(() => { void fetchResources(); }, [fetchResources]);

  // Sources can be mutated from the Command Panel; re-fetch on its signal.
  useEffect(() => {
    const onResChange = () => { void fetchResources(); };
    window.addEventListener("rora:resource-changed", onResChange);
    return () => window.removeEventListener("rora:resource-changed", onResChange);
  }, [fetchResources]);

  // ── Derived ───────────────────────────────────────────────────────────────
  const regions = useMemo(() => buildRegions(entries, sectionPresets), [entries, sectionPresets]);
  const regionByKey = useMemo(() => {
    const m = new Map();
    for (const r of regions) m.set(r.key, r);
    return m;
  }, [regions]);
  const regionFor = useCallback((entry) => regionByKey.get(entry?.sectionKey) || regionByKey.get("all") || {}, [regionByKey]);

  const keystone = useMemo(() => pickKeystone(entries), [entries]);
  const pinned = useMemo(() => pinnedEntries(entries), [entries]);
  const tags = useMemo(() => collectTags(entries), [entries]);
  const visibleList = useMemo(() => filterEntries(entries, { region, sub, tag }), [entries, region, sub, tag]);

  const atlasTitle = ui.title || manifest?.identity?.name || "Collection Atlas";
  const recipeLabel = ui.recipeLabel || "Collection Atlas";
  const variantLabel = ui.variantLabel || data.variant?.label || "";
  const curatorNote = ui.subtitle || ui.description || "";
  const ownerName = useMemo(() => {
    const a = entries.find((e) => e.author?.name && e.author.name !== "Curator");
    return a?.author?.name || manifest?.identity?.ownerName || "";
  }, [entries, manifest?.identity?.ownerName]);
  const updatedLabel = useMemo(() => relativeUpdated(entries), [entries]);
  const sectionCount = Math.max(regions.length - 1, 0);

  // attached resources for the active entry (only what Resource Core returned for
  // this viewer — private/unavailable ids simply aren't here → neutral count).
  const attachedResources = useMemo(() => {
    if (!activeEntry) return [];
    const ids = new Set((activeEntry.resourceIds || []).map(String));
    return resources.filter((r) => ids.has(String(r.id)));
  }, [activeEntry, resources]);

  const related = useMemo(() => relatedEntries(entries, activeEntry), [entries, activeEntry]);

  // ── Setup tasks ─────────────────────────────────────────────────────────
  const setupTasks = useMemo(() => {
    const tasks = manifest?.recipe?.firstRunTasks;
    if (Array.isArray(tasks) && tasks.length) return tasks;
    return Array.isArray(data.setupTasks) ? data.setupTasks : [];
  }, [manifest?.recipe?.firstRunTasks, data.setupTasks]);

  // Data-backed completion: TRUE only when the atlas's real data satisfies the
  // task. Nothing here is faked from a click.
  const derivedSetup = useMemo(() => {
    const d = {};
    if (curatorNote && curatorNote.trim()) d["add-atlas-description"] = true;
    if (entries.length >= 1) d["add-first-entry"] = true;
    if (entries.some((e) => e.sectionKey && e.sectionKey !== "uncategorized")) d["create-first-section"] = true;
    if (resources.length >= 1 || entries.some((e) => (e.resourceIds || []).length > 0)) d["add-first-source"] = true;
    if (entries.some((e) => e.pinned || e.featured)) d["pin-or-feature-entry"] = true;
    // PHASE 4 — import-starter-kit is data-backed by the real Resource Pack
    // import history that reaches the frontend: the pack import stamps
    // metadata.provenance.source_pack_slug on every created resource, so a
    // verse.library row bearing our starter-kit slug proves the import happened.
    // Nothing is faked from a click — the pack import itself runs through the
    // global Resource Core Command Panel flow, not this block.
    if (resources.some((r) => r?.metadata?.provenance?.source_pack_slug === "collection-atlas-starter-kit")) {
      d["import-starter-kit"] = true;
    }
    return d;
  }, [curatorNote, entries, resources]);

  const setupDone = useMemo(() => {
    const map = {};
    const rows = Array.isArray(recipeState?.setup_tasks) ? recipeState.setup_tasks : [];
    for (const row of rows) {
      const key = row && (row.task_key || row.taskKey || row.key);
      if (key && (row.completed_at != null || row.completedAt != null || row.done === true)) map[key] = true;
    }
    return { ...map, ...derivedSetup, ...pendingTasks };
  }, [recipeState?.setup_tasks, derivedSetup, pendingTasks]);

  // The SHARED Verse celebration, identical across every recipe's checklist.
  const celebrateRef = useRef(null);
  if (celebrateRef.current === null) celebrateRef.current = createVerseTaskWatcher();
  useEffect(() => {
    celebrateRef.current((setupTasks || []).map((task) => ({
      key: task.key, label: task.label || task.title, done: setupDone?.[task.key] === true,
    })));
  }, [setupTasks, setupDone]);

  // ── Actions ───────────────────────────────────────────────────────────────
  const showToast = useCallback((msg) => {
    setToast(msg);
    window.clearTimeout(showToast._t);
    showToast._t = window.setTimeout(() => setToast(""), 2800);
  }, []);

  const openEntry = useCallback((entry) => {
    if (!entry) return;
    setActiveEntry(entry);
    setView("entry");
    if (typeof window !== "undefined") window.scrollTo({ top: 0, behavior: "auto" });
  }, []);

  const backToAtlas = useCallback(() => {
    setView("atlas");
    setActiveEntry(null);
    setComposeSeed(null);
  }, []);

  const openCompose = useCallback((seed = null) => {
    if (!canManage) return;
    setComposeSeed(seed);
    setView("compose");
  }, [canManage]);

  const shareEntry = useCallback((entry) => {
    if (!entry) return;
    // The verse-post share system only mints a public link for a public post.
    if (String(entry.rawPost?.visibility || entry.visibility || "public").toLowerCase() !== "public") {
      showToast("Only public entries can be shared.");
      return;
    }
    emitIntent({
      type: "SHARE_POST",
      from: "CollectionAtlasBlock",
      payload: { postId: entry.id, post: entry.rawPost, verseType, title: entry.title, text: entry.note || entry.sourceLabel || "" },
    });
  }, [emitIntent, verseType, showToast]);

  // Acknowledgement-only tasks (no durable data signal): description edited in the
  // Command Panel and the share action itself. Persist + optimistic flag.
  const markAck = useCallback((key) => {
    setPendingTasks((p) => ({ ...p, [key]: true }));
    emitIntent({ type: "COMPLETE_SETUP_TASK", from: "CollectionAtlasBlock", payload: { taskKey: key } });
  }, [emitIntent]);

  const shareAtlas = useCallback(() => {
    if (typeof window === "undefined") return;
    const url = `${window.location.origin}${window.location.pathname}`;
    if (navigator?.clipboard?.writeText) {
      navigator.clipboard.writeText(url).then(() => showToast("Atlas link copied")).catch(() => showToast(url));
    } else {
      showToast(url);
    }
    // acknowledgement-backed setup task
    markAck("share-atlas");
  }, [showToast, markAck]);

  const openAddSource = useCallback(() => {
    setView("sources");
    emitIntent({
      type: "OPEN_COMMAND_PANEL",
      from: "CollectionAtlasBlock",
      payload: { initialSection: "resources", resourceAction: "create" },
    });
  }, [emitIntent]);

  // Resource-safe open: link → open url · text → in-app note modal ·
  // file/image/pdf → re-fetch a fresh gated access link every time.
  const openResource = useCallback(async (resource) => {
    if (!resource) return;
    const type = resType(resource);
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
    try {
      const out = await resourceClient.getResourceAccess(verseId, resource.id);
      const url = out?.access?.url;
      if (url) window.open(url, "_blank", "noopener,noreferrer");
      else showToast("This source has no accessible file.");
    } catch {
      showToast("You don’t have access to this source.");
    }
  }, [resourceClient, verseId, showToast]);

  // metadata-only merge update (pin / feature). Resends media + visibility so the
  // cover/visibility are never dropped; backend merges collectionAtlas onto the
  // existing metadata behind the manifest guard.
  const patchEntryMeta = useCallback(async (entry, patch, okMsg, failMsg) => {
    if (!entry || !canManage) return;
    const applyLocal = (fn) => {
      setEntries((prev) => prev.map((e) => (e.id === entry.id ? fn(e) : e)));
      setActiveEntry((prev) => (prev && prev.id === entry.id ? fn(prev) : prev));
    };
    applyLocal((e) => ({ ...e, ...patch }));
    try {
      const fd = new FormData();
      fd.append("meta", JSON.stringify({
        verseId, verseType, postId: String(entry.id),
        // The stored caption, unchanged: without it the update stores an empty
        // one, which the edit gate screens as a changed post (and holds a
        // picture entry for a re-scan) instead of a pin.
        caption: storedPostText(entry.rawPost),
        visibility: entry.rawPost?.visibility || entry.visibility || "public",
        collectionAtlas: patch,
        mediaMeta: preserveMediaMeta(entry),
      }));
      await axios.post(UPDATE_ENDPOINT, fd, { headers: { "Content-Type": "multipart/form-data" } });
      if (okMsg) showToast(okMsg);
    } catch {
      // Unchanged content is never screened, so a pin is never refused by the
      // rules: an ordinary failure.
      applyLocal((e) => ({ ...e, ...Object.fromEntries(Object.keys(patch).map((k) => [k, entry[k]])) }));
      showToast(failMsg || "Could not update this entry.");
    }
  }, [canManage, verseId, verseType, showToast]);

  const togglePin = useCallback((entry) => {
    patchEntryMeta(entry, { pinned: !entry.pinned }, !entry.pinned ? "Entry pinned" : "Entry unpinned", "Could not update pin.");
  }, [patchEntryMeta]);

  const toggleFeature = useCallback((entry) => {
    patchEntryMeta(entry, { featured: !entry.featured }, !entry.featured ? "Entry featured" : "Entry unfeatured", "Could not update feature.");
  }, [patchEntryMeta]);

  const onComposerSaved = useCallback(async ({ postId, optimistic } = {}) => {
    if (optimistic) { setComposeSeed(null); setRegion("all"); setSub("All"); setTag(null); setView("atlas"); return; }
    // An entry or edit held for review is saved but hidden from everyone else.
    const savedMsg = "Entry saved";
    await fetchEntries();
    setComposeSeed(null);
    if (postId) {
      try {
        const res = await axios.get("/verses/feed/item", { params: { postId, verseType, verseId } });
        const entry = normalizeAtlasEntry(res.data?.post);
        if (entry && entry.id) {
          // give it a grid ref by re-normalizing within the fresh set on next paint
          openEntry(entry);
          showToast(savedMsg);
          return;
        }
      } catch { /* fall through to atlas */ }
    }
    setView("atlas");
    showToast(savedMsg);
  }, [fetchEntries, verseType, verseId, openEntry, showToast]);

  const onTaskClick = useCallback((task) => {
    if (!task || !task.key || setupDone[task.key]) return;
    switch (task.key) {
      case "add-first-entry": openCompose(null); break;
      case "create-first-section": openCompose(null); showToast("Add a Section label when logging an entry to chart a region."); break;
      case "add-first-source": openAddSource(); break;
      case "pin-or-feature-entry": setView("atlas"); showToast("Open an entry, then Pin or Feature it from the ledger."); break;
      case "add-atlas-description": setView("setup"); showToast("The atlas description is edited from the Verse command panel (design & settings)."); markAck("add-atlas-description"); break;
      case "import-starter-kit": openAddSource(); showToast("Import starter materials from the Command Panel resources tab."); break;
      case "share-atlas": shareAtlas(); break;
      default: break;
    }
  }, [setupDone, openCompose, openAddSource, showToast, shareAtlas, markAck]);

  // Persist data-backed completion once per task (seed from already-persisted rows
  // so we never re-emit on first paint). Honest by construction.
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
        emitIntent({ type: "COMPLETE_SETUP_TASK", from: "CollectionAtlasBlock", payload: { taskKey: key } });
      }
    }
  }, [canManage, derivedSetup, recipeState?.setup_tasks, emitIntent]);

  // ── Command-provider bridge (window event, for the Phase 4 provider) ────────
  // Command Panel V2 — Phase 0. Acknowledge a command this runtime takes, so an
  // unmounted runtime is reported as `unavailable` instead of swallowing the
  // command. `claim()` sits inside each recognised case on purpose: an action
  // this runtime does not implement must not be claimed.
  useEffect(() => {
    const handler = (e) => {
      const action = e?.detail?.action;
      const claim = () => acknowledgeRuntimeAction(e, "CollectionAtlasBlock");
      switch (action) {
        case "new-entry": openCompose(null); claim(); break;
        case "open-atlas": backToAtlas(); claim(); break;
        case "open-sections": setView("sections"); claim(); break;
        case "open-sources": setView("sources"); claim(); break;
        case "add-source": openAddSource(); claim(); break;
        case "manage-sections": setView("sections"); showToast("Sections are charted by the Section label on each entry."); claim(); break;
        case "share-atlas": shareAtlas(); claim(); break;
        case "view-setup": setView("setup"); setSetupDismissed(false); claim(); break;
        default: break;
      }
    };
    window.addEventListener("rora:collection-atlas-action", handler);
    return () => window.removeEventListener("rora:collection-atlas-action", handler);
  }, [openCompose, backToAtlas, openAddSource, shareAtlas, showToast]);

  // ── focusPostId share landing → open Entry Ledger ───────────────────────────
  useEffect(() => {
    if (typeof window === "undefined" || entriesLoading) return;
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
    const existing = entries.find((e) => e.id === fp);
    if (existing) { openEntry(existing); clearParam(); return; }
    // Not in the loaded page — resolve the single item, then fall back safely.
    (async () => {
      try {
        const res = await axios.get("/verses/feed/item", { params: { postId: fp, verseType, verseId } });
        const entry = normalizeAtlasEntry(res.data?.post);
        if (entry && entry.id) openEntry(entry);
        else showToast("That entry isn’t available.");
      } catch { /* silently fall back to atlas home */ }
      clearParam();
    })();
  }, [entriesLoading, entries, verseType, verseId, openEntry, showToast]);

  // ── view renderers ──────────────────────────────────────────────────────
  const isEmptyAtlas = !entriesLoading && entries.length === 0 && !entriesError;
  const showDrawerRail = bp !== "phone" && (view === "atlas" || view === "sections");

  const renderHome = () => {
    if (entriesError) return <AtlasError message={entriesError} onRetry={fetchEntries} />;
    if (isEmptyAtlas) {
      // A fresh owner sees the setup checklist ABOVE the empty CTA so the very
      // first load already answers "what do I do next?" (the strip self-hides for
      // members/visitors and once every task is complete).
      return (
        <>
          {canManage && !setupDismissed ? <SetupStrip tasks={setupTasks} done={setupDone} onTaskClick={onTaskClick} onDismiss={() => setSetupDismissed(true)} /> : null}
          <EmptyAtlas owner={canManage} presets={sectionPresets} onCompose={() => openCompose(null)} onImport={canManage ? openAddSource : undefined} />
        </>
      );
    }
    return (
      <>
        {canManage && !setupDismissed ? <SetupStrip tasks={setupTasks} done={setupDone} onTaskClick={onTaskClick} onDismiss={() => setSetupDismissed(true)} /> : null}
        {curatorNote || bp !== "phone" ? (
          <div className="ca-curator">
            {curatorNote ? <p className="note">{curatorNote}</p> : <p className="note" style={{ color: "var(--faint)" }}>A curated map of collected meaning.</p>}
            {bp !== "phone" ? (
              <div className="leg">
                <div className="s"><div className="v">{entries.length}</div><div className="k">Entries</div></div>
                <div className="s"><div className="v">{sectionCount}</div><div className="k">Regions</div></div>
                <div className="s"><div className="v">{resources.length}</div><div className="k">Sources</div></div>
              </div>
            ) : null}
          </div>
        ) : null}

        {bp === "phone"
          ? <MobileSections regions={regions} active={region} onPick={(k) => { setRegion(k); if (k !== "all") setView("sections"); }} />
          : <SectionMap regions={regions} active={region} onPick={(k) => { setRegion(k); if (k !== "all") setView("sections"); }} owner={canManage} onManage={() => { setView("sections"); showToast("Sections are charted by the Section label on each entry."); }} />}

        {entriesLoading && !entries.length ? <LoadingTable /> : (() => {
          // The keystone already headlines the atlas as a large plate; drop it from
          // the worktable below so the featured entry isn't shown twice on first
          // glance. (A single-entry atlas then shows only the keystone.)
          const homeList = region === "all" && keystone
            ? visibleList.filter((e) => e.id !== keystone.id)
            : visibleList;
          return (
            <>
              {region === "all" && keystone ? <Keystone entry={keystone} region={regionFor(keystone)} onOpen={openEntry} onShare={shareEntry} canShare={String(keystone.visibility) === "public"} /> : null}
              {region === "all" && pinned.length ? <PinnedLane entries={pinned} regionFor={regionFor} onOpen={openEntry} /> : null}
              {homeList.length ? (
                <>
                  <div className="ca-secbar"><span className="h">More in the atlas</span><span className="c">{homeList.length} {homeList.length === 1 ? "entry" : "entries"}</span></div>
                  <Worktable entries={homeList} regionFor={regionFor} owner={canManage} onOpen={openEntry} />
                </>
              ) : keystone ? null
                : <EmptyRegion label={(regionByKey.get(region) || {}).label || "this region"} owner={canManage} onCompose={() => openCompose(null)} />}
            </>
          );
        })()}
      </>
    );
  };

  const renderSections = () => {
    const reg = regionByKey.get(region) || {};
    return (
      <>
        <SectionMap regions={regions} active={region} onPick={setRegion} owner={canManage} onManage={() => showToast("Sections are charted by the Section label on each entry.")} />
        <SubFilter sub={sub} onSub={setSub} tag={tag} onTag={setTag} tags={tags} />
        <div className="ca-secbar">
          <span className="h">{region === "all" ? "Whole atlas" : (reg.label || "Region")}</span>
          <span className="c">{visibleList.length} {visibleList.length === 1 ? "entry" : "entries"}{tag ? ` · #${tag}` : ""}</span>
        </div>
        {entriesLoading && !entries.length ? <LoadingTable />
          : visibleList.length ? <Worktable entries={visibleList} regionFor={regionFor} owner={canManage} onOpen={openEntry} />
            : <EmptyRegion label={reg.label || "this region"} owner={canManage} onCompose={() => openCompose(null)} />}
      </>
    );
  };

  const renderSources = () => (
    <div style={{ maxWidth: 760, margin: "0 auto" }}>
      <div className="ca-secbar"><span className="h">{libraryLabel}</span><span className="c">{resources.length} in the library</span></div>
      <AtlasSourceCabinet resources={resources} loading={resourcesLoading} error={resourcesError} owner={canManage} libraryLabel={libraryLabel} expanded onOpen={openResource} onAdd={openAddSource} />
    </div>
  );

  const renderStage = () => {
    if (view === "compose") {
      return (
        <AtlasComposer
          verseId={verseId}
          verseType={verseType}
          persona={runtime.subaccountId || verse.userSubAccount?.id}
          author={verse.userSubAccount?.profiledata || verse.userSubAccount}
          mode={composeSeed ? "edit" : "create"}
          seedEntry={composeSeed}
          resources={resources}
          canFeature={canManage}
          onCancel={backToAtlas}
          onSaved={onComposerSaved}
        />
      );
    }
    if (view === "entry") {
      const reg = regionFor(activeEntry);
      return (
        <AtlasEntryLedger
          entry={activeEntry}
          region={reg}
          owner={canManage}
          canShare={String(activeEntry?.visibility) === "public"}
          attachedResources={attachedResources}
          related={related}
          regionFor={regionFor}
          onBack={backToAtlas}
          onOpen={openEntry}
          onEdit={openCompose}
          onTogglePin={togglePin}
          onToggleFeature={toggleFeature}
          onShare={shareEntry}
          onOpenSource={openResource}
        />
      );
    }
    if (view === "sources") return renderSources();
    if (view === "setup" && canManage) return <SetupPanel tasks={setupTasks} done={setupDone} onTaskClick={onTaskClick} />;
    if (view === "sections") return renderSections();
    return renderHome();
  };

  // ── phone tab bar ─────────────────────────────────────────────────────────
  const mobileTabs = [
    { k: "atlas", ico: "map", label: "Atlas" },
    { k: "sections", ico: "grid", label: "Sections" },
    { k: "__fab" },
    { k: "sources", ico: "drawer", label: "Sources" },
    canManage ? { k: "setup", ico: "compass", label: "Setup" } : { k: "share", ico: "share", label: "Share" },
  ];
  const onMobileTab = (k) => {
    if (k === "share") { shareAtlas(); return; }
    if (k === "setup") { setView("setup"); return; }
    if (k === "atlas") { backToAtlas(); return; }
    setView(k);
  };

  // ── Top-level render ────────────────────────────────────────────────────
  return (
    <section className="ca" data-bp={bp} data-recipe="collection_atlas" data-atlas-surface="true">
      <div className="ca-table" aria-hidden="true" />

      <AtlasBar
        title={atlasTitle}
        recipeLabel={recipeLabel}
        variantLabel={variantLabel}
        ownerName={ownerName}
        view={view}
        setView={(v) => { if (v === "atlas") backToAtlas(); else setView(v); }}
        owner={canManage}
        canManage={canManage}
        canSeeSources
        sectionCount={sectionCount}
        sourceCount={resources.length}
        updatedLabel={updatedLabel}
        onCompose={() => openCompose(null)}
        onShare={shareAtlas}
      />

      <div className="ca-stage">
        <div className="ca-scroll">
          <div className="ca-pad">{removedEntries.map(item => <VersePostNotice key={item.id} post={item.rawPost} />)}
            {renderStage()}</div>
        </div>
        {showDrawerRail ? (
          <AtlasSourceCabinet resources={resources} loading={resourcesLoading} error={resourcesError} owner={canManage} libraryLabel={libraryLabel} onOpen={openResource} onAdd={openAddSource} />
        ) : null}
      </div>

      {/* mobile FAB + tab bar */}
      {bp === "phone" && canManage && view !== "compose" ? (
        <button type="button" className="ca-fab" onClick={() => openCompose(null)} aria-label="Add entry"><Ico name="plus" size={22} /></button>
      ) : null}
      {bp === "phone" ? (
        <nav className="ca-tabbar" aria-label="Atlas sections">
          {mobileTabs.map((t) => t.k === "__fab" ? (
            canManage ? (
              <button key="__fab" type="button" onClick={() => openCompose(null)} aria-label="Add entry"><span className="fabwrap"><Ico name="plus" size={18} /></span></button>
            ) : <button key="__fab" type="button" style={{ visibility: "hidden" }} aria-hidden="true" />
          ) : (
            <button key={t.k} type="button" className={(view === t.k || (t.k === "atlas" && view === "entry")) ? "on" : ""} onClick={() => onMobileTab(t.k)}>
              <Ico name={t.ico} size={19} />{t.label}
            </button>
          ))}
        </nav>
      ) : null}

      {toast ? <div className="ca-toast" role="status">{toast}</div> : null}

      {textNote ? (
        <div className="ca-note-scrim" onMouseDown={() => setTextNote(null)}>
          <div className="ca-note" onMouseDown={(e) => e.stopPropagation()}>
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

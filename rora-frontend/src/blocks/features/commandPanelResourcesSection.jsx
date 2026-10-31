import { commandOutcome } from "../../commands/commandOutcome.js";
import { unusableFileError } from '../../platform/mediaRefusal.js';
import { externalHttp } from '../../platform/urlPolicy.js';
import { openResourceUrl, RESOURCE_URL_ERROR } from '../../api/resourceNavigation.js';
import NativeFileInput from "../../platform/NativeFileInput.jsx";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Archive,
  ChevronRight,
  ExternalLink,
  Funnel,
  FileText,
  Flag,
  FolderOpen,
  Link2,
  Package,
  Paperclip,
  RotateCcw,
  X,
  Info,
  Pencil,
  Plus,
  Save,
  Search,
  Trash2,
  Upload,
} from "lucide-react";
import { useVerse } from "../../verseContext.js";
import { VERSE_CAPABILITY, can, resolveVerseActor } from "../../commands/verseAuthority.js";
import CommandPanelResourcePacksPanel from "./commandPanelResourcePacksPanel.jsx";
import CommandChoice from "../../commands/pages/CommandChoice.jsx";
import verseResourcesClient, {
  PUBLIC_FILE_WARNING,
  PRIVATE_FILE_NOTE,
  LEGACY_PUBLIC_FILE_NOTE,
  RESOURCE_TYPES,
  RESOURCE_VISIBILITIES,
  fileStorageNotice,
  resourceAccessMode,
  resourceErrorInfo,
} from "../../api/verseResources.js";
import { buildResourceReportPayload } from "../../api/channelResourceShelf.js";
import { placementLabel } from "../../api/resourceAdapterShared.js";
import { DESTRUCTIVE_ACTION, confirmDestructive } from "../../commands/commandConfirmation.js";
import { resolveAttachmentScopeTargets } from "../../commands/commandPanelContract.js";

import { CommandTaskPage } from "../../commands/pages/CommandTaskPage.jsx";
import { MobileBottomSheet } from "../../main/mobile/MobileOverlayPrimitives.jsx";
import "../../commands/pages/commandChoice.css";
import CommandLeaveSheet from "../../commands/pages/CommandLeaveSheet.jsx";
import { useCommandPageBack } from "../../commands/pages/commandPageGuard.js";
import useCommandOperation from "../../commands/pages/useCommandOperation.js";
import { useDurableDraft } from "../../platform/useDurableDraft.js";
import { recoverResourceAddition } from "../../commands/resourceRecovery.js";
import { resourceChangeMatches, resourceRemovalMessage, notifyResourceChanged } from "../../commands/resourceLifecycle.js";
import "../../commands/pages/commandResources.css";

const TYPE_LABELS = Object.freeze({
  link: "Link",
  text: "Text note",
  file: "File",
  image: "Image",
  pdf: "PDF",
});

const VISIBILITY_LABELS = Object.freeze({
  owner_only: "Owner only",
  members: "Members",
  public: "Public",
});
// Rora pickers, not the system one (owner rule; iMac, 28 Oct).
const VISIBILITY_OPTIONS = RESOURCE_VISIBILITIES.map((value) => ({ value, label: VISIBILITY_LABELS[value] }));
const UPLOAD_TYPE_OPTIONS = [{ value: "file", label: "File" }, { value: "image", label: "Image" }, { value: "pdf", label: "PDF" }];

// PHASE 1 — the SECOND copy of the over-granting nine-role list lived here and
// is named in no grounding document. It seeded the optimistic pre-fetch state,
// so a `host` saw create affordances before the server's `viewer` block came
// back and refused them. Both copies now ask the shared authority.

function lower(value) {
  return String(value || "").trim().toLowerCase();
}

function isFileBacked(resource) {
  return ["file", "image", "pdf"].includes(resourceType(resource));
}

function resourceId(resource) {
  return resource?.id != null ? String(resource.id) : "";
}

function resourceType(resource) {
  return lower(resource?.resourceType || resource?.resource_type || "file");
}

function moderationStatus(resource) {
  return lower(resource?.moderationStatus || resource?.moderation_status || "clean");
}

function storage(resource) {
  return resource?.storage && typeof resource.storage === "object" ? resource.storage : {};
}

function linkScopeType(link) {
  return lower(link?.scopeType || link?.scope_type);
}

function linkScopeId(link) {
  const value = link?.scopeId ?? link?.scope_id;
  return value == null ? null : String(value);
}

function formatDate(value) {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  try {
    return date.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
  } catch {
    return date.toISOString().slice(0, 10);
  }
}

function formatBytes(value) {
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) return null;
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${Math.round(n / 102.4) / 10} KB`;
  return `${Math.round(n / 1024 / 102.4) / 10} MB`;
}

function urlHost(url) {
  try {
    return new URL(url).host;
  } catch {
    return url || "";
  }
}

function iconForType(type) {
  if (type === "link") return Link2;
  if (type === "text") return FileText;
  if (type === "file" || type === "image" || type === "pdf") return Paperclip;
  return FolderOpen;
}

function initialMode(action) {
  if (action === "createLink" || action === "create") return "link";
  if (action === "createText") return "text";
  if (action === "uploadPublicFile") return "file";
  return null;
}

function newForm(mode) {
  return {
    mode,
    resourceType: mode === "file" ? "file" : mode,
    title: "",
    url: "",
    description: "",
    body: "",
    visibility: "members",
    file: null,
    attachVerse: true,
  };
}

function pendingUploadLabel(item) {
  const state = item?._moderation?.admission?.state || item?.admission?.state;
  return ({ not_queued: "Its check hasn't started", decided: 'Not accepted', refused: 'Not accepted',
    withdrawn: 'Withdrawn', checking: 'Being checked', queued: 'Awaiting review', awaiting_review: 'Awaiting review' })[state]
    || 'Check status unavailable';
}

export default function CommandPanelResourcesSection({
  initialAction = null,
  initialPlacement = null,
  attachmentScopes = [],
  mineOnly = false,
  onExit,
}) {
  const {
    verseId, currentUserRole, routeState, emitIntent,
    verseActor, ownerUserId, userSubAccount, rawPayload, verseRuntime,
  } = useVerse();
  const actor = verseActor || resolveVerseActor({
    viewerUserId: userSubAccount?.user_id ?? userSubAccount?.userId ?? null,
    ownerUserId,
    membership: userSubAccount?.membership ?? null,
    role: currentUserRole ?? null,
    // PHASE 6 — a custom role carrying `verse.resources.manage` must reach this
    // fallback too, or the panel would be narrower here than the server, which
    // is the divergence Phase 1 closed for built-in roles.
    customRoles: rawPayload?.verse?.governance?.roles ?? null,
  });
  const role = actor.role;
  const roleCanManage = can(actor, VERSE_CAPABILITY.RESOURCES_MANAGE);
  const searchRef = useRef(null);

  const [resources, setResources] = useState([]);
  const [pendingMine, setPendingMine] = useState(null);
  const [pendingMineState, setPendingMineState] = useState(null);
  const [nextCursor, setNextCursor] = useState(null);
  const [viewer, setViewer] = useState(null);
  const [status, setStatus] = useState("loading");
  const [notice, setNotice] = useState("");
  const [query, setQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState("");
  const [visibilityFilter, setVisibilityFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("active");
  const filtersActive = (typeFilter ? 1 : 0) + (visibilityFilter ? 1 : 0) + (statusFilter !== "active" ? 1 : 0);
  const [selectedId, setSelectedId] = useState(null);
  const [detail, setDetail] = useState(null);
  const [links, setLinks] = useState([]);
  const [linksStatus, setLinksStatus] = useState("idle");
  const [detailStatus, setDetailStatus] = useState("idle");
  const [mode, setMode] = useState(() => initialMode(initialAction));
  const [form, setForm] = useState(() => newForm(initialMode(initialAction) || "link"));
  const [editOpen, setEditOpen] = useState(false);
  const [editForm, setEditForm] = useState({ title: "", description: "", visibility: "members" });
  const [busy, setBusy] = useState(false);
  const operation = useCommandOperation(`verse:${verseId}:resources`);
  const heldFile = useRef(null);
  const uploadInput = useRef(null);
  const [retryState, setRetryState] = useState(null);
  const [recoveredDraft, setRecoveredDraft, draftRecovery] = useDurableDraft(`verse:${verseId}:resource-recovered`, null);
  const [leave, setLeave] = useState(false);
  const origin = useRef(null);
  const pageRef = useRef(null);
  const listScroll = useRef(0);
  const detailReturn = useRef(null);
  const [formError, setFormError] = useState("");
  const [operationNotice, setOperationNotice] = useState(null);
  const recoveryNotice = useRef(null);
  useEffect(() => {
    if (!formError || busy || !operation.pending) return;
    const frame = requestAnimationFrame(() => recoveryNotice.current?.scrollIntoView({ block: 'nearest' }));
    return () => cancelAnimationFrame(frame);
  }, [formError, busy, operation.pending]);
  const [showStorageNote, setShowStorageNote] = useState(initialAction === "storageNote");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const filterButtonRef = useRef(null);
  const [addOpen, setAddOpen] = useState(false);
  const addButtonRef = useRef(null);
  const infoButtonRef = useRef(null);
  // XR-R1 — official starter pack import surface, opened from the createbar or a
  // command (resourceAction "importPack"). Imported items become normal local
  // resources, so import success just refreshes the library.
  const [showPacks, setShowPacks] = useState(initialAction === "importPack");
  // R6 — opening a file goes through the permission-gated access endpoint.
  const [fileBusy, setFileBusy] = useState(false);
  const [fileNotice, setFileNotice] = useState("");

  const canManage = viewer?.canManage === true || (viewer == null && roleCanManage);
  const canCreate = viewer?.canCreate === true || (viewer == null && roleCanManage);
  const scopesWithFocusedPlacement = useMemo(() => {
    const scopes = Array.isArray(attachmentScopes) ? attachmentScopes.slice() : [];
    const placementType = lower(initialPlacement?.scopeType ?? initialPlacement?.scope_type);
    const placementId = initialPlacement?.scopeId ?? initialPlacement?.scope_id;
    if (placementType && placementId != null && !scopes.some((scope) => lower(scope?.scopeType) === placementType)) {
      const declared = initialPlacement?.attachmentScope;
      scopes.push({
        key: "focused-placement",
        label: typeof declared?.label === "string" && declared.label.trim()
          ? declared.label.trim()
          : `Attach to ${initialPlacement?.label || "focused placement"}`,
        scopeType: placementType,
        target: { kind: "placement" },
        transport: declared?.transport,
        endpoint: declared?.endpoint,
      });
    }
    return scopes;
  }, [attachmentScopes, initialPlacement]);
  const resolvedAttachmentScopes = useMemo(
    () => resolveAttachmentScopeTargets({ scopes: scopesWithFocusedPlacement, routeState, placement: initialPlacement }),
    [scopesWithFocusedPlacement, routeState, initialPlacement],
  );

  const readGeneration = useRef(0);
  const loadedRange = useRef({ key: null, pages: 1 });
  const cancelReads = useCallback(() => { readGeneration.current++; }, []);
  const loadResources = useCallback(async ({ quiet = false, cursor = null } = {}) => {
    const generation = ++readGeneration.current;
    if (verseId == null) {
      setStatus("unavailable");
      setNotice("No Verse is selected for resource management.");
      return;
    }
    if (!quiet) {
      setStatus((prev) => (prev === "ready" ? "refreshing" : "loading"));
      setNotice("");
    }
    try {
      const rangeKey = JSON.stringify([verseId, statusFilter, query.trim(), typeFilter, visibilityFilter]);
      const pagesToRead = !cursor && loadedRange.current.key === rangeKey ? loadedRange.current.pages : 1;
      const data = await verseResourcesClient.listResources(verseId, {
        includeArchived: statusFilter !== "active",
        q: query.trim(), cursor, limit: 50, resource_type: typeFilter || undefined, status: statusFilter, visibility: visibilityFilter || undefined,
      });
      if (generation !== readGeneration.current) return;
      let lastPage = data, pagesRead = 1;
      const incoming = Array.isArray(data.resources) ? data.resources.filter(item => !item.managedBy) : [];
      // Refresh the loaded range atomically, using fresh cursors. Keeping old
      // later-page records would retain stale visibility and deleted items.
      while (pagesRead < pagesToRead && lastPage.nextCursor) {
        lastPage = await verseResourcesClient.listResources(verseId, {
          includeArchived: statusFilter !== 'active', q: query.trim(), cursor: lastPage.nextCursor,
          limit: 50, resource_type: typeFilter || undefined, status: statusFilter, visibility: visibilityFilter || undefined,
        });
        if (generation !== readGeneration.current) return;
        incoming.push(...(Array.isArray(lastPage.resources) ? lastPage.resources.filter(item => !item.managedBy) : []));
        pagesRead++;
      }
      loadedRange.current = { key: rangeKey, pages: cursor && loadedRange.current.key === rangeKey ? loadedRange.current.pages + 1 : pagesRead };
      setResources(previous => cursor ? [...new Map([...previous, ...incoming].map(item => [String(item.id), item])).values()] : incoming);
      if (!cursor) {
        setPendingMine(Array.isArray(data.pendingMine) ? data.pendingMine : null);
        setPendingMineState(data.pendingMineState || null);
      }
      setNextCursor(lastPage.nextCursor || null);
      setViewer(data.viewer || null);
      setStatus("ready");
    } catch (error) {
      if (generation !== readGeneration.current) return;
      const info = resourceErrorInfo(error);
      if (quiet && !info.permission) return;
      if (info.permission) { setPendingMine(null); setPendingMineState(null); setNextCursor(null); setResources([]); setDetail(null); setSelectedId(null); setMode(null); setEditOpen(false); }
      setNotice(info.message);
      setStatus(info.unavailable ? "unavailable" : "error");
      if (info.permission) setViewer({ canManage: false, canCreate: false, role });
    }
  }, [role, statusFilter, verseId, query, typeFilter, visibilityFilter]);

  useEffect(() => {
    void loadResources();
    return cancelReads;
  }, [loadResources, cancelReads]);

  useEffect(() => {
    const refresh = () => {
      if (document.visibilityState === "visible" && !mode && !editOpen && !busy) void loadResources({ quiet: true });
    };
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    const timer = window.setInterval(refresh, 60000);
    return () => { window.clearInterval(timer); window.removeEventListener("focus", refresh); document.removeEventListener("visibilitychange", refresh); };
  }, [loadResources, mode, editOpen, busy]);

  useEffect(() => {
    const nextMode = initialMode(initialAction);
    if (nextMode) {
      setMode(nextMode);
      setForm(newForm(nextMode));
      setFormError("");
    }
    if (initialAction === "storageNote") setShowStorageNote(true);
    if (initialAction === "importPack") setShowPacks(true);
    if (initialAction === "search") {
      setTimeout(() => {
        try { searchRef.current?.focus(); } catch { /* best effort */ }
      }, 0);
    }
  }, [initialAction]);

  const audienceResources = useMemo(() => {
    if (!mineOnly) return resources;
    const viewerUserId = Number(verseRuntime?.userId ?? userSubAccount?.user_id ?? userSubAccount?.userId);
    const viewerSubaccountId = Number(userSubAccount?.id ?? verseRuntime?.subaccountId);
    return resources.filter((resource) => (
      (Number.isFinite(viewerUserId) && Number(resource?.createdByUserId ?? resource?.created_by_user_id) === viewerUserId)
      || (Number.isFinite(viewerSubaccountId) && Number(resource?.createdBySubaccountId ?? resource?.created_by_subaccount_id) === viewerSubaccountId)
    ));
  }, [mineOnly, resources, userSubAccount, verseRuntime]);

  const selected = detailStatus === "ready" ? detail : null;

  useEffect(() => {
    if (!selectedId || verseId == null) {
      setDetail(null);
      setLinks([]);
      setDetailStatus("idle");
      return undefined;
    }
    let cancelled = false;
    setDetailStatus("loading");
    setLinksStatus("loading");
    setDetail(null);
    setLinks([]);
    Promise.allSettled([
      verseResourcesClient.getResource(verseId, selectedId),
      verseResourcesClient.listLinks(verseId, selectedId),
    ]).then(([resourceResult, linksResult]) => {
      if (cancelled) return;
      if (resourceResult.status === "fulfilled" && resourceResult.value?.resource && !resourceResult.value.resource.managedBy) {
        setDetail(resourceResult.value.resource);
        if (Array.isArray(resourceResult.value.links)) setLinks(resourceResult.value.links);
      }
      setLinksStatus(linksResult.status === "fulfilled" ? "ready" : "error");
      if (linksResult.status === "fulfilled" && Array.isArray(linksResult.value?.links)) {
        setLinks(linksResult.value.links);
      }
      if (resourceResult.status === "rejected") {
        const info = resourceErrorInfo(resourceResult.reason);
        setNotice(info.message);
      }
      setDetailStatus(resourceResult.status === "fulfilled" && resourceResult.value?.resource && !resourceResult.value.resource.managedBy ? "ready" : "error");
    });
    return () => { cancelled = true; };
  }, [selectedId, verseId]);

  useEffect(() => {
    if (!selected) return;
    setEditForm({
      title: selected.title || "",
      description: selected.description || "",
      visibility: RESOURCE_VISIBILITIES.includes(selected.visibility) ? selected.visibility : "members",
    });
  }, [selected]);

  // Search, type, visibility and pagination are resolved together by the server.
  const filtered = audienceResources;

  const unattachedScopes = useMemo(
    () => resolvedAttachmentScopes.filter((scope) => !links.some((link) => (
      linkScopeType(link) === scope.scopeType
      && (scope.scopeId == null || String(linkScopeId(link)) === String(scope.scopeId))
    ))),
    [links, resolvedAttachmentScopes],
  );
  const verseLink = useMemo(
    () => links.find((link) => linkScopeType(link) === "verse") || null,
    [links],
  );

  const dirty = mode ? !!(form.title || form.url || form.body || form.description || form.file)
    : editOpen && selected ? editForm.title !== (selected.title || "") || editForm.description !== (selected.description || "") || editForm.visibility !== selected.visibility : false;
  const closePage = () => {
    const returnTarget = editOpen ? detailReturn.current : { element: origin.current, scrollTop: listScroll.current };
    setFormError("");
    setOperationNotice(null);
    if (editOpen) { setEditOpen(false); setEditForm({ title: selected?.title || "", description: selected?.description || "", visibility: selected?.visibility || "members" }); }
    else {
      setMode(null); setForm(newForm("link")); setSelectedId(null); setDetail(null);
      if (onExit) { onExit(); return; }
    }
    requestAnimationFrame(() => {
      returnTarget?.element?.focus?.({ preventScroll: true });
      const scroll = pageRef.current?.closest('.v-command-panel-body');
      if (scroll) scroll.scrollTop = returnTarget?.scrollTop || 0;
    });
  };
  const back = () => { if (!busy) { if (dirty) setLeave(true); else closePage(); } };
  useCommandPageBack(!!(mode || selectedId) && !showPacks, back);
  const rememberOrigin = () => {
    origin.current = document.activeElement;
    listScroll.current = pageRef.current?.closest('.v-command-panel-body')?.scrollTop || 0;
  };
  const openEdit = () => {
    const scroll = pageRef.current?.closest('.v-command-panel-body');
    detailReturn.current = { element: document.activeElement, scrollTop: scroll?.scrollTop || 0 };
    setEditOpen(true);
    requestAnimationFrame(() => { if (scroll) scroll.scrollTop = 0; });
  };
  const write = async (action, body, send) => {
    if (!await operation.begin({ action, resourceId: selectedId, body, ...(action === 'create' ? { keyed: true } : {}) })) throw new Error('A change is already pending. Check its status first.');
    try {
      if (!operation.live()) throw new Error('session changed');
      const result = await send(operation.current());
      if (!operation.live()) throw new Error('session changed');
      if (!(result?.resource || result?.link || result?.ok === true || result?.pending === true)) throw new Error('unconfirmed');
      await operation.settle();
      return result;
    } catch (error) {
      if (!(action === 'create' && error.response?.status >= 500) && commandOutcome({ error }).outcomeState !== 'uncertain') await operation.settle();
      throw error;
    }
  };
  const finishAddition = async (result, message) => {
    const created = result?.resource;
    await loadResources(); notifyResourceChanged(result?.changedScopes || []);
    if (created?.id && !result.pending) setSelectedId(String(created.id));
    setMode(null); setForm(newForm('link')); heldFile.current = null; draftRecovery.discard();
    const outcome = commandOutcome({ response: { status: result?.pending ? 202 : 200, data: result }, message: message || 'Saved in the library.' });
    setOperationNotice({ tone: outcome.outcomeState === 'confirmed' ? 'success' : 'warning', message: outcome.message });
    setFormError(''); setRetryState(null);
  };
  const checkPending = async (retry = false) => {
    const pending = operation.current(); if (!pending || busy) return;
    setBusy(true); setRetryState(null);
    try {
      if (pending.action === 'create') {
        const result = await recoverResourceAddition({ api: verseResourcesClient, verseId, pending, heldFile: heldFile.current, retry: retry === true, live: operation.live });
        if (!operation.live() || result.state === 'stale') return;
        if (result.state === 'settled') { await operation.settle(pending.operationId); await finishAddition(result.result, result.message); }
        else if (result.state === 'refused_permission') {
          if (!await draftRecovery.persist(pending.body)) { setFormError('Your access has changed. Keep this screen open: the text could not be saved as a draft. Nothing was resent.'); return; }
          await operation.settle(pending.operationId);
          setMode(null); heldFile.current = null;
          await loadResources();
          setOperationNotice({ tone: 'warning', outcomeState: 'refused_permission', message: result.message }); setFormError('');
        }
        else if (result.state === 'removed') { await operation.settle(pending.operationId); setMode(null); setForm(newForm('link')); setOperationNotice({ tone: 'warning', message: result.message }); setFormError(''); heldFile.current = null; }
        else {
          if (result.state === 'file_refused') {
            heldFile.current = null;
            if (uploadInput.current) uploadInput.current.value = '';
            setForm(previous => ({ ...previous, file: null }));
            await draftRecovery.persist(pending.body);
          }
          if (result.state === 'inaccessible') await loadResources();
          if (result.state === 'stored_no_file') await operation.checkpoint({ ...pending, resourceId: result.resourceId });
          setRetryState(result.state); setFormError(result.message);
        }
        return;
      }
      if (!pending.resourceId) { setFormError('This older pending addition has no recovery identity. Nothing was resent.'); return; }
      const item = await verseResourcesClient.getResource(verseId, pending.resourceId);
      const placements = ['attach', 'detach'].includes(pending.action) ? await verseResourcesClient.listLinks(verseId, pending.resourceId) : {};
      if (!operation.live()) return;
      if (resourceChangeMatches(pending, item.resource, placements.links)) {
        await operation.settle(pending.operationId); setDetail(item.resource); if (placements.links) setLinks(placements.links);
        if (pending.action === 'delete') { setSelectedId(null); setDetail(null); }
        setFormError(''); setEditOpen(false); setOperationNotice({ tone: 'success', message: pending.action === 'delete' ? 'Removal from the library is confirmed. File cleanup could not be confirmed.' : 'The saved resource matches your change.' });
        await loadResources(); notifyResourceChanged();
      } else setFormError('The saved resource does not confirm this change. Nothing was resent.');
    } catch (error) {
      const outcome = commandOutcome({ error });
      setFormError(error.response?.data?.details?.committed === true && outcome.outcomeState === 'uncertain'
        ? outcome.message : 'We couldn’t confirm this change. Nothing further was resent. Check its status again.');
    }
    finally { setBusy(false); }
  };
  const keepRecoveryDraft = async () => {
    const pending = operation.current(); if (busy || retryState !== 'missing_file' || !pending) return;
    // The journal retains the payload as a draft before the action is released.
    if (!await operation.checkpoint({ ...pending, phase: 'draft_only' })) return;
    setRecoveredDraft(pending.body);
    setFormError('The text is kept. Reopen this draft and choose the file again.');
    setRetryState(null);
  };
  const openStoredUpload = async () => {
    const pending = operation.current();
    if (busy || !pending?.resourceId) return;
    if (!await draftRecovery.persist(pending.body)) {
      setFormError('The upload is stored and held. Keep this screen open: its text could not be saved as a draft. Nothing was resent.');
      return;
    }
    if (!await operation.settle(pending.operationId)) return;
    setMode(null); setForm(newForm('link')); setSelectedId(String(pending.resourceId));
    setOperationNotice({ tone: 'warning', message: 'This upload is stored and held. Its check has not started. Remove it here if you no longer want it. Its text is kept as a draft.' }); setFormError(''); setRetryState(null);
  };
  const setFormField = (key, value) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  const openCreate = (nextMode) => {
    rememberOrigin();
    setOperationNotice(null);
    setSelectedId(null);
    setMode(nextMode);
    setForm(newForm(nextMode));
    setFormError("");
    setEditOpen(false);
  };

  const validateForm = () => {
    if (!form.title.trim()) return "Title is required.";
    if (mode === "link" && !form.url.trim()) return "URL is required.";
    if (mode === "link" && !externalHttp(form.url.trim())) return RESOURCE_URL_ERROR;
    if (mode === "text" && !form.body.trim()) return "Body is required.";
    if (mode === "file" && !form.file) return "Choose a file to upload.";
    return "";
  };

  const onCreate = async (event) => {
    event.preventDefault();
    if (!canCreate || busy || operation.current()) return;
    const invalid = validateForm();
    if (invalid) {
      setFormError(invalid);
      return;
    }
    setBusy(true);
    setFormError("");
    setOperationNotice(null);
    try {
      const shared = {
        title: form.title,
        description: form.description,
        visibility: form.visibility,
        ...(form.attachVerse ? { scope_type: "verse" } : {}),
      };
      const body = mode === 'file' ? { ...shared, resource_type: form.resourceType }
        : { ...shared, resource_type: mode, url: form.url, body: form.body, description: mode === 'text' ? form.body : form.description };
      const result = await write('create', body, pending => {
        heldFile.current = { operationId: pending.operationId, file: form.file };
        return mode === 'file' ? verseResourcesClient.uploadResource(verseId, { ...pending.body, file: form.file }, pending.operationId)
          : verseResourcesClient.createResource(verseId, pending.body, pending.operationId);
      });
      await finishAddition(result);
    } catch (error) {
      if (unusableFileError(error)) {
        // Keep title, description and visibility. Only the refused local file
        // is dropped, so Save cannot upload it again under a new identity.
        heldFile.current = null;
        if (uploadInput.current) uploadInput.current.value = '';
        setForm(previous => ({ ...previous, file: null }));
        await draftRecovery.persist({ title: form.title, description: form.description,
          visibility: form.visibility, resource_type: form.resourceType,
          ...(form.attachVerse ? { scope_type: 'verse' } : {}) });
      }
      setFormError(error.response?.status >= 500 && commandOutcome({ error }).outcomeState !== 'uncertain'
        ? 'We couldn’t confirm this addition. Keep your input and check its status before retrying.' : commandOutcome({ error }).message);
    } finally {
      setBusy(false);
    }
  };

  const onSaveEdit = async (event) => {
    event.preventDefault();
    if (!canManage || !selected || selected.managedBy || busy || operation.current()) return;
    if (!editForm.title.trim()) {
      setFormError("Title is required.");
      return;
    }
    setBusy(true);
    setFormError("");
    try {
      const result = await write("edit", editForm, () => verseResourcesClient.updateResource(verseId, resourceId(selected), editForm));
      if (result?.resource) setDetail(result.resource);
      await loadResources();
      notifyResourceChanged(result?.changedScopes || []);
      setEditOpen(false);
      setOperationNotice({ tone: "success", message: "Resource saved." });
    } catch (error) {
      setFormError(commandOutcome({ error }).message);
    } finally {
      setBusy(false);
    }
  };

  const onArchive = async () => {
    if (!canManage || !selected || selected.managedBy || busy || operation.current()) return;
    // Phase 0 — through the shared confirmation boundary, not a local
    // `window.confirm`. Same widget today; one place to change it, and one
    // place a test can read the catalogue from.
    if (!await confirmDestructive(DESTRUCTIVE_ACTION.RESOURCE_ARCHIVE, { name: selected?.title })) return;
    setBusy(true);
    setFormError("");
    try {
      const result = await write("archive", {}, () => verseResourcesClient.archiveResource(verseId, resourceId(selected)));
      if (result?.resource) setDetail(result.resource);
      await loadResources();
      notifyResourceChanged(result?.changedScopes || []);
      setOperationNotice({ tone: "success", message: "Archived. Restore it from Archived resources whenever you need it." });
    } catch (error) {
      setFormError(commandOutcome({ error }).message);
    } finally {
      setBusy(false);
    }
  };

  const onRestore = async () => {
    if (!canManage || !selected || selected.managedBy || busy || operation.current()) return;
    setBusy(true); setFormError("");
    try {
      const result = await write("restore", { status: "active" }, () => verseResourcesClient.updateResource(verseId, resourceId(selected), { status: "active" }));
      setDetail(result.resource); await loadResources(); notifyResourceChanged(result.changedScopes || []);
      setOperationNotice({ tone: "success", message: "Restored to the library and its placements." });
    } catch (error) { setFormError(commandOutcome({ error }).message); }
    finally { setBusy(false); }
  };

  const onRemoveFromLibrary = async () => {
    if (!canManage || !selected || selected.managedBy || busy || operation.current()) return;
    if (!await confirmDestructive(DESTRUCTIVE_ACTION.RESOURCE_DELETE, { name: selected?.title })) return;
    setBusy(true);
    setFormError("");
    try {
      const result = await write("delete", {}, () => verseResourcesClient.deleteResource(verseId, resourceId(selected)));
      setSelectedId(null);
      setDetail(null);
      setLinks([]);
      await loadResources();
      notifyResourceChanged(result?.changedScopes || []);
      setOperationNotice({
        tone: "warning",
        message: resourceRemovalMessage(result?.removal),
        reason: null,
      });
    } catch (error) {
      setFormError(commandOutcome({ error }).message);
    } finally {
      setBusy(false);
    }
  };

  // Attachment destinations and routing strategy come from the compiled
  // operations contract. The API adapter owns the allowlisted transport; this
  // component never constructs an endpoint from manifest data.
  const attach = async (scope) => {
    if (!canManage || !selected || selected.managedBy || busy || operation.current() || linksStatus !== "ready") return;
    const scopeType = lower(scope?.scopeType);
    const scopeId = scope?.scopeId ?? null;
    if (scopeType !== "verse" && (scopeId == null || String(scopeId).trim() === "")) {
      setFormError("That placement has no target to attach to right now.");
      return;
    }
    setBusy(true);
    setFormError("");
    try {
      const result = await write("attach", { scopeType, scopeId }, () => verseResourcesClient.attachDeclaredScope(verseId, resourceId(selected), {
        scopeType,
        scopeId,
        transport: scope?.transport,
        endpoint: scope?.endpoint,
      }));
      if (result?.link) setLinks((prev) => [result.link, ...prev]);
      notifyResourceChanged(result?.changedScopes || []);
    } catch (error) {
      setFormError(commandOutcome({ error }).message);
    } finally {
      setBusy(false);
    }
  };

  const detach = async (link) => {
    if (!canManage || !selected || selected.managedBy || !link?.id || busy || operation.current()) return;
    if (!await confirmDestructive(DESTRUCTIVE_ACTION.RESOURCE_DETACH, { name: selected?.title })) return;
    setBusy(true);
    setFormError("");
    try {
      const result = await write("detach", { linkId: link.id }, () => verseResourcesClient.detachLink(verseId, resourceId(selected), link.id));
      setLinks((prev) => prev.filter((item) => String(item.id) !== String(link.id)));
      notifyResourceChanged(result?.changedScopes || []);
    } catch (error) {
      setFormError(commandOutcome({ error }).message);
    } finally {
      setBusy(false);
    }
  };

  // R4 — report/flag the selected resource to the verse moderators. Available to
  // every viewer (members + managers). The moderation target is the resource;
  // placement context is the verse library (command-panel surface). Owner/mod
  // removal happens through the moderation queue's resolve-and-remove action.
  const reportSelected = () => {
    if (!selected?.id) return;
    emitIntent?.({
      type: "OPEN_REPORT_TARGET_SHEET",
      from: "CommandPanelResourcesSection",
      payload: buildResourceReportPayload({
        resource: selected,
        link: verseLink,
        surface: "command_panel_resources",
      }),
    });
  };

  const renderCreateForm = () => {
    if (!mode || !canCreate) return null;
    const isUpload = mode === "file";
    return (
      <form
        className="v-command-panel-resource-form"
        data-role={`resource-create-${mode}-form`}
        onSubmit={onCreate}
      >
        <div className="v-command-panel-resource-form-head">
          <strong>
            {mode === "link" ? "Add link" : mode === "text" ? "Add text note" : "Upload file"}
          </strong>
          <button type="button" className="v-command-panel-resource-iconbtn" onClick={back} aria-label="Close create form"><X size={18} aria-hidden="true" /></button>
        </div>
        {isUpload && (
          <div
            className="v-command-panel-resource-warning"
            data-role="resource-upload-warning"
            data-tone={fileStorageNotice(form.visibility).tone}
            data-access-mode={fileStorageNotice(form.visibility).mode}
          >
            {fileStorageNotice(form.visibility).text}
          </div>
        )}
        <label className="v-command-panel-resource-field">
          <span>Title</span>
          <input
            value={form.title}
            onChange={(e) => setFormField("title", e.target.value)}
            maxLength={200}
            disabled={busy || !!operation.pending}
            data-role="resource-title-input"
          />
        </label>
        {mode === "link" && (
          <label className="v-command-panel-resource-field">
            <span>URL</span>
            <input
              value={form.url}
              onChange={(e) => setFormField("url", e.target.value)}
              maxLength={2000}
              disabled={busy || !!operation.pending}
              placeholder="https://..."
              data-role="resource-url-input"
            />
          </label>
        )}
        {mode === "text" && (
          <label className="v-command-panel-resource-field">
            <span>Body</span>
            <textarea
              value={form.body}
              onChange={(e) => setFormField("body", e.target.value)}
              maxLength={5000}
              rows={5}
              disabled={busy || !!operation.pending}
              data-role="resource-body-input"
            />
          </label>
        )}
        {isUpload && (
          <>
            <div className="v-command-panel-resource-field">
              <span>Type</span>
              <CommandChoice
                label="Type"
                value={form.resourceType}
                options={UPLOAD_TYPE_OPTIONS}
                onChange={(value) => setFormField("resourceType", value)}
                disabled={busy || !!operation.pending}
                data-role="resource-upload-type"
              />
            </div>
            <label className="v-command-panel-resource-field">
              <span>File</span>
              <NativeFileInput
                ref={uploadInput}
                type="file"
                onChange={(e) => setFormField("file", e.target.files?.[0] || null)}
                disabled={busy || !!operation.pending}
                data-role="resource-file-input"
              />
            </label>
            <label className="v-command-panel-resource-field">
              <span>Description</span>
              <textarea
                value={form.description}
                onChange={(e) => setFormField("description", e.target.value)}
                maxLength={5000}
                rows={3}
                disabled={busy || !!operation.pending}
              />
            </label>
          </>
        )}
        {mode === "link" && (
          <label className="v-command-panel-resource-field">
            <span>Description</span>
            <textarea
              value={form.description}
              onChange={(e) => setFormField("description", e.target.value)}
              maxLength={5000}
              rows={3}
              disabled={busy || !!operation.pending}
            />
          </label>
        )}
        <div className="v-command-panel-resource-form-grid">
          <div className="v-command-panel-resource-field">
            <span>Visibility</span>
            <CommandChoice
              label="Visibility"
              value={form.visibility}
              options={VISIBILITY_OPTIONS}
              onChange={(value) => setFormField("visibility", value)}
              disabled={busy || !!operation.pending}
              data-role="resource-visibility-input"
            />
          </div>
          <label className="v-command-panel-resource-check">
            <input
              type="checkbox"
              checked={form.attachVerse}
              onChange={(e) => setFormField("attachVerse", e.target.checked)}
              disabled={busy || !!operation.pending}
            />
            <span>Attach to Verse library</span>
          </label>
        </div>
        {formError && !operation.pending && <div className="v-command-panel-resource-error" data-role="resource-form-error">{formError}</div>}
        <div className="v-command-panel-resource-actions">
          <button type="button" className="v-command-panel-resource-btn" onClick={back} disabled={busy || !!operation.pending} aria-label="Cancel"><X size={18} aria-hidden="true" /></button>
          <button type="submit" className="v-command-panel-resource-btn primary" disabled={busy || !!operation.pending} data-role="resource-form-submit">
            {busy ? "Saving..." : isUpload ? "Upload resource" : "Create resource"}
          </button>
        </div>
      </form>
    );
  };

  // R6 — open a file resource through the permission-gated access endpoint. The
  // backend returns a permanent public URL (public/legacy files) or a fresh
  // short-lived signed URL (private files); we open whatever it hands back and
  // never cache it.
  const openFile = useCallback(async (resource) => {
    const id = resourceId(resource);
    if (!id || verseId == null || fileBusy) return;
    setFileBusy(true);
    setFileNotice("");
    try {
      const data = await verseResourcesClient.getResourceAccess(verseId, id);
      const url = data?.access?.url ? String(data.access.url) : "";
      if (!openResourceUrl(url)) {
        setFileNotice("This file could not be opened.");
        return;
      }
    } catch (error) {
      setFileNotice(resourceErrorInfo(error).message);
    } finally {
      setFileBusy(false);
    }
  }, [verseId, fileBusy]);

  const renderDetail = () => {
    if (!selected) {
      return (
        <aside className="v-command-panel-resource-detail is-empty" data-role="resource-detail-empty">
          <FolderOpen size={22} strokeWidth={2} aria-hidden="true" />
          <p>Pick something to see its details and what you can do with it.</p>
        </aside>
      );
    }
    const type = resourceType(selected);
    const StoreIcon = iconForType(type);
    const store = storage(selected);
    return (
      <aside className="v-command-panel-resource-detail" data-role="resource-detail" data-resource-id={resourceId(selected)}>
        <div className="v-command-panel-resource-detail-head">
          <span className="v-command-panel-resource-type-icon" aria-hidden="true"><StoreIcon size={18} strokeWidth={2} /></span>
          <div>
            <strong>{selected.title || "Untitled resource"}</strong>
            <p>{TYPE_LABELS[type] || type} · {VISIBILITY_LABELS[selected.visibility] || selected.visibility || "Members"}</p>
          </div>
        </div>

        {isFileBacked(selected) && (
          <div
            className="v-command-panel-resource-warning"
            data-role="resource-detail-public-warning"
            data-access-mode={resourceAccessMode(selected)}
          >
            {resourceAccessMode(selected) === "private" ? PRIVATE_FILE_NOTE : PUBLIC_FILE_WARNING}
          </div>
        )}

        {editOpen && canManage ? (
          <form className="v-command-panel-resource-edit" data-role="resource-edit-form" onSubmit={onSaveEdit}>
            <label className="v-command-panel-resource-field">
              <span>Title</span>
              <input value={editForm.title} onChange={(e) => setEditForm((prev) => ({ ...prev, title: e.target.value }))} disabled={busy || !!operation.pending} />
            </label>
            <label className="v-command-panel-resource-field">
              <span>Description</span>
              <textarea value={editForm.description} onChange={(e) => setEditForm((prev) => ({ ...prev, description: e.target.value }))} rows={4} disabled={busy || !!operation.pending} />
            </label>
            <div className="v-command-panel-resource-field">
              <span>Visibility</span>
              <CommandChoice label="Visibility" value={editForm.visibility} options={VISIBILITY_OPTIONS}
                onChange={(value) => setEditForm((prev) => ({ ...prev, visibility: value }))} disabled={busy || !!operation.pending} />
            </div>
            {formError && !operation.pending && <div className="v-command-panel-resource-error">{formError}</div>}
            <div className="v-command-panel-resource-actions">
              <button type="button" className="v-command-panel-resource-btn" onClick={back} disabled={busy || !!operation.pending} aria-label="Cancel editing"><X size={18} aria-hidden="true" /></button>
              <button type="submit" className="v-command-panel-resource-btn primary" disabled={busy || !!operation.pending} data-role="resource-edit-save" aria-label="Save resource">
                <Save size={18} strokeWidth={2} aria-hidden="true" />
              </button>
            </div>
          </form>
        ) : (
          <>
            {selected.description && (
              <div className="v-command-panel-resource-description">{selected.description}</div>
            )}
            {type === "link" && externalHttp(selected.url) && (
              <a className="v-command-panel-resource-linkout" href={externalHttp(selected.url)} target="_blank" rel="noopener noreferrer">
                <ExternalLink size={14} strokeWidth={2} aria-hidden="true" /> {urlHost(selected.url)}
              </a>
            )}
            {isFileBacked(selected) && (
              <>
                <div className="v-command-panel-resource-kv">
                  <span>File</span>
                  <strong>{store.originalFilename || "Stored file"}</strong>
                  <span>MIME</span>
                  <strong>{store.mimeType || "Unknown"}</strong>
                  <span>Size</span>
                  <strong>{formatBytes(store.sizeBytes) || "Unknown"}</strong>
                  <span>Storage</span>
                  <strong data-role="resource-storage-mode" data-access-mode={resourceAccessMode(selected)}>
                    {resourceAccessMode(selected) === "private" ? "Private — only people here can open it" : "Public link"}
                  </strong>
                </div>
                <div className="v-command-panel-resource-actions">
                  <button
                    type="button"
                    className="v-command-panel-resource-btn"
                    data-role="resource-open-file"
                    onClick={() => openFile(selected)}
                    disabled={fileBusy}
                    aria-label={fileBusy ? "Opening file" : "Open file"}
                    aria-busy={fileBusy}
                  >
                    <ExternalLink size={18} strokeWidth={2} aria-hidden="true" />
                  </button>
                </div>
                {fileNotice && (
                  <div className="v-command-panel-resource-note" data-role="resource-file-notice">{fileNotice}</div>
                )}
              </>
            )}
            <div className="v-command-panel-resource-kv">
              <span>Status</span>
              <strong>{selected.status || "active"}</strong>
              <span>Moderation</span>
              <strong>{moderationStatus(selected)}</strong>
              <span>Created</span>
              <strong>{formatDate(selected.createdAt || selected.created_at) || "Unknown"}</strong>
              <span>Updated</span>
              <strong>{formatDate(selected.updatedAt || selected.updated_at) || "Unknown"}</strong>
            </div>
          </>
        )}

        {!editOpen && <>
        <div className="v-command-panel-resource-subhead">Where it’s used</div>
        {detailStatus === "loading" && <div className="v-command-panel-resource-note">Loading associations...</div>}
        {linksStatus === "error" && <p role="alert">Placements couldn’t be loaded. Reopen this resource to try again.</p>}
        {links.length === 0 && linksStatus === "ready" && (
          <div className="v-command-panel-resource-note" data-role="resource-links-empty">This isn’t placed anywhere in the Verse yet.</div>
        )}
        {links.length > 0 && (
          <div className="v-command-panel-resource-links" data-role="resource-links-list">
            {links.map((link) => (
              <div className="v-command-panel-resource-linkrow" key={link.id} data-role="resource-link-row" data-scope={linkScopeType(link)}>
                <span>
                  {placementLabel({ scopeType: linkScopeType(link), scopeId: linkScopeId(link) })}
                  {link.accessRestriction || link.access_restriction ? ` · ${link.accessRestriction || link.access_restriction}` : ""}
                </span>
                {canManage && (
                  <button type="button" data-tone="danger" onClick={() => detach(link)} disabled={busy || !!operation.pending} data-role="resource-detach-link">
                    Detach
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
        {canManage && !editOpen && (
          <div className="v-command-panel-resource-actions wrap">
            {linksStatus === "ready" && unattachedScopes.map((scope) => (
              <button
                key={scope.key}
                type="button"
                className="v-command-panel-resource-btn"
                onClick={() => attach(scope)}
                disabled={busy || !!operation.pending}
                data-role={`resource-attach-${scope.scopeType.replaceAll("_", "-")}`}
              >
                {scope.label}
              </button>
            ))}
            <button type="button" className="v-command-panel-resource-btn" onClick={openEdit} disabled={busy || !!operation.pending} data-role="resource-edit-open" aria-label="Edit resource">
              <Pencil size={18} aria-hidden="true" />
            </button>
            {selected.status === "archived" && <button type="button" className="v-command-panel-resource-btn" onClick={onRestore} disabled={busy || !!operation.pending} data-role="resource-restore"><RotateCcw size={18} aria-hidden="true" /> Restore</button>}
            {selected.status !== "archived" && (
              <button type="button" className="v-command-panel-resource-btn danger" onClick={onArchive} disabled={busy || !!operation.pending} data-role="resource-archive">
                <Archive size={14} strokeWidth={2} aria-hidden="true" /> Archive
              </button>
            )}
            <button type="button" className="v-command-panel-resource-btn danger" onClick={onRemoveFromLibrary} disabled={busy || !!operation.pending} data-role="resource-delete">
              <Trash2 size={14} strokeWidth={2} aria-hidden="true" /> Remove from library
            </button>
          </div>
        )}
        {canManage && !editOpen && (
          <div className="v-command-panel-resource-note" data-role="resource-removal-semantics">
            Archive hides this resource and keeps its file for Restore. Remove from library deletes the stored file and its placements and cannot be undone.
          </div>
        )}
        {!editOpen && (
          <div className="v-command-panel-resource-actions wrap" data-role="resource-report-actions">
            <button
              type="button"
              className="v-command-panel-resource-btn"
              onClick={reportSelected}
              disabled={busy || !!operation.pending}
              data-role="resource-report"
              aria-label="Report resource" title="Report this resource to the verse moderators"
            >
              <Flag size={18} strokeWidth={2} aria-hidden="true" />
            </button>
          </div>
        )}
        {!canManage && !mineOnly && (
          <div className="v-command-panel-resource-note" data-role="resource-readonly-note">
            Shared resources can be opened or reported here. Moderation actions are handled in the Verse queue.
          </div>
        )}
        </>}
        {formError && !editOpen && !operation.pending && <div className="v-command-panel-resource-error" role="alert">{formError}</div>}
      </aside>
    );
  };

  return (
    <div
      className="v-command-panel-resources"
      ref={pageRef}
      data-cp-owned-dirty="true"
      data-role="command-panel-resources"
      data-viewer-role={role || "member"}
      data-can-manage={canManage ? "true" : "false"}
      data-resource-audience={mineOnly ? "mine" : "verse"}
    >
      <CommandLeaveSheet open={leave} onKeepEditing={() => setLeave(false)} onDiscard={() => { setLeave(false); closePage(); }} />
      {operation.pending && operation.pending.phase !== 'draft_only' && <div ref={recoveryNotice} role="status"><p>{formError || 'This change is unconfirmed. Check its status before another change.'}</p><button className="v-command-panel-resource-btn" type="button" disabled={busy} onClick={() => checkPending(false)}>Check saved resource</button>
        {retryState === 'retry' && <button className="v-command-panel-resource-btn" type="button" disabled={busy} onClick={() => checkPending(true)}>Retry same addition</button>}
        {retryState === 'missing_file' && <button className="v-command-panel-resource-btn" type="button" disabled={busy} onClick={keepRecoveryDraft}>Keep text as a draft</button>}
        {retryState === 'stored_no_file' && <button className="v-command-panel-resource-btn" type="button" disabled={busy} onClick={openStoredUpload}>Open saved upload</button>}
      </div>}
      {(!mode && recoveredDraft || operation.pending?.phase === 'draft_only') && <button className="v-command-panel-resource-btn" type="button" disabled={busy} onClick={async () => {
        setOperationNotice(null);
        const body = recoveredDraft || operation.pending.body;
        setRecoveredDraft(body);
        if (operation.pending?.phase === 'draft_only') await operation.settle(operation.pending.operationId);
        const nextMode = ['link', 'text'].includes(body.resource_type) ? body.resource_type : 'file';
        setMode(nextMode); setForm({ ...newForm(nextMode), ...body, resourceType: body.resource_type, attachVerse: body.scope_type === 'verse', file: null });
        setFormError(nextMode === 'file' ? 'Choose the file again before saving this draft.' : '');
      }}>Continue saved resource draft</button>}
      {draftRecovery.notice && <p role="status">{draftRecovery.notice}</p>}
      {(mode || selectedId) && <CommandTaskPage title={mode ? (mode === 'link' ? 'Add link' : mode === 'text' ? 'Add text note' : 'Upload file') : editOpen ? 'Edit resource' : 'Resource'} onBack={back}>
        {operationNotice && <p role="status">{operationNotice.message}</p>}
        {mode ? renderCreateForm() : detailStatus === 'loading' ? <p role="status">Loading resource…</p> : detailStatus === 'error' ? <p role="alert">This resource couldn’t be loaded. Return to the library to try again.</p> : renderDetail()}
      </CommandTaskPage>}
      <div hidden={!!(mode || selectedId || showPacks)}>
      <CommandTaskPage verseScoped title="Resources" description="Shared links, notes and files. Choose an item to open or manage it."
        actions={canCreate ? <div className="v-command-panel-resource-title-actions">
          <button type="button" ref={addButtonRef} className="v-command-panel-resource-add" onClick={() => setAddOpen(true)}
            aria-haspopup="dialog" aria-expanded={addOpen} data-role="resource-add-open"><Plus size={18} aria-hidden="true" />Add</button>
          <button type="button" ref={infoButtonRef} className="v-command-panel-resource-info-btn" onClick={() => setShowStorageNote(true)}
            data-role="resource-storage-note-toggle" aria-label="About resource storage" aria-haspopup="dialog" aria-expanded={showStorageNote}>
            <Info size={18} aria-hidden="true" />
          </button>
        </div> : null}>
      <div className="v-command-panel-resources-toolbar">
        {/* A div, not a label: iOS handed a tap at the filter button's right edge to
            the label, which focused the search field (iMac, 28 Oct: FILTER-01). The
            input carries its own name. */}
        <div className="v-command-panel-resource-search">
          <Search size={15} strokeWidth={2} aria-hidden="true" />
          <input
            ref={searchRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label="Search resources"
            placeholder="Search resources…"
            data-role="resource-search-input"
          />
          {/* The three filters live behind one button inside the field
              (owner, 27 Oct). Lit while any filter differs from its default. */}
          <button type="button" ref={filterButtonRef} className="v-command-panel-resource-filter-btn"
            aria-label={filtersActive ? `Filters, ${filtersActive} on` : "Filters"} aria-haspopup="dialog" aria-expanded={filtersOpen}
            data-active={filtersActive ? "true" : undefined} data-role="resource-filter-open" onClick={() => setFiltersOpen(true)}>
            <Funnel size={17} strokeWidth={2} aria-hidden="true" />
          </button>
        </div>
      </div>
      <span className="cp-choice">
        <MobileBottomSheet open={filtersOpen} onClose={() => setFiltersOpen(false)} returnFocus={() => filterButtonRef.current}
          title="Filter resources" labelledBy="cp-resource-filters-title" handleLabel="filters" className="cp-choice-sheet cp-resource-filters">
          {[
            { key: "type", label: "Type", value: typeFilter, set: setTypeFilter, role: "resource-type-filter",
              options: [{ value: "", label: "All types" }, ...RESOURCE_TYPES.map((type) => ({ value: type, label: TYPE_LABELS[type] }))] },
            { key: "visibility", label: "Visibility", value: visibilityFilter, set: setVisibilityFilter, role: "resource-visibility-filter",
              options: [{ value: "", label: "All visibility" }, ...RESOURCE_VISIBILITIES.map((visibility) => ({ value: visibility, label: VISIBILITY_LABELS[visibility] }))] },
            { key: "status", label: "Status", value: statusFilter, set: setStatusFilter, role: "resource-status-filter",
              options: [{ value: "active", label: "Active" }, { value: "archived", label: "Archived" }] },
          ].map((group) => (
            <section key={group.key} className="cp-resource-filter-group" data-role={group.role} aria-label={group.label}>
              <h3>{group.label}</h3>
              <div className="cp-resource-filter-options" role="group" aria-label={group.label}>
                {group.options.map((option) => {
                  const on = String(option.value) === String(group.value);
                  return <button key={option.value || "all"} type="button" aria-pressed={on} data-value={option.value}
                    onClick={() => group.set(option.value)}>
                    {option.label}
                  </button>;
                })}
              </div>
            </section>
          ))}
          <div className="cp-leave-actions">
            <button type="button" className="cp-leave-primary" onClick={() => setFiltersOpen(false)}>Show resources</button>
            {filtersActive > 0 && <button type="button" onClick={() => { setTypeFilter(""); setVisibilityFilter(""); setStatusFilter("active"); }}>Clear filters</button>}
          </div>
        </MobileBottomSheet>
      </span>

      {initialPlacement?.scopeType && (
        <div className="v-command-panel-resource-warning" data-role="resource-placement-focus" data-scope={lower(initialPlacement.scopeType)}>
          Managing materials for <strong>{initialPlacement.label || placementLabel({ scopeType: initialPlacement.scopeType, scopeId: initialPlacement.scopeId })}</strong>. Select a resource to attach or detach it from this placement.
        </div>
      )}

      {operationNotice && (
        <div
          className="v-command-panel-resource-warning"
          data-role="resource-operation-notice"
          data-tone={operationNotice.tone}
          data-outcome={operationNotice.reason ? "partially_applied" : operationNotice.tone}
        >
          <span>{operationNotice.message}</span>

        </div>
      )}

      {!canCreate && <div className="v-command-panel-resource-createbar" data-role="resource-createbar">
        <h3 className="v-command-panel-resource-subtitle" data-role="resource-readonly-banner">
          {mineOnly ? "Your Resources" : "Shared Resources Available"}
        </h3>
        <button type="button" ref={infoButtonRef} className="v-command-panel-resource-info-btn" onClick={() => setShowStorageNote(true)}
          data-role="resource-storage-note-toggle" aria-label="About resource storage" aria-haspopup="dialog" aria-expanded={showStorageNote}>
          <Info size={18} aria-hidden="true" />
        </button>
      </div>}

      {/* Add: the three kinds, then starter packs, in a centred overlay. */}
      {canCreate && <span className="cp-choice">
        <MobileBottomSheet open={addOpen} onClose={() => setAddOpen(false)} returnFocus={() => addButtonRef.current}
          title="Add a resource" labelledBy="cp-resource-add-title" handleLabel="add a resource" placement="center" swipeToClose={false}
          className="cp-choice-sheet cp-center-sheet cp-resource-add-sheet">
          <div className="cp-resource-add-options" role="group" aria-label="Add a resource">
            <button type="button" onClick={() => { setAddOpen(false); openCreate("link"); }} data-role="resource-create-link">
              <Link2 size={20} aria-hidden="true" /><span><strong>Link</strong><small>A web address to share</small></span><ChevronRight size={18} aria-hidden="true" /></button>
            <button type="button" onClick={() => { setAddOpen(false); openCreate("text"); }} data-role="resource-create-text">
              <FileText size={20} aria-hidden="true" /><span><strong>Text note</strong><small>Guidelines, notes or a welcome</small></span><ChevronRight size={18} aria-hidden="true" /></button>
            <button type="button" onClick={() => { setAddOpen(false); openCreate("file"); }} data-role="resource-create-file">
              <Upload size={20} aria-hidden="true" /><span><strong>File</strong><small>Upload an image, PDF or document</small></span><ChevronRight size={18} aria-hidden="true" /></button>
          </div>
          {canManage && <button type="button" className="cp-resource-add-pack" disabled={!!operation.pending}
            onClick={() => { setAddOpen(false); rememberOrigin(); setShowPacks(true); }} data-role="resource-import-pack">
            <Package size={18} aria-hidden="true" />Import starter pack</button>}
        </MobileBottomSheet>
      </span>}

      {/* The storage notes open in the middle of the screen (owner, 27 Oct). */}
      <span className="cp-choice">
        <MobileBottomSheet open={showStorageNote} onClose={() => setShowStorageNote(false)} returnFocus={() => infoButtonRef.current}
          title="About resource storage" labelledBy="cp-resource-storage-title" handleLabel="storage notes" placement="center" swipeToClose={false}
          className="cp-choice-sheet cp-center-sheet">
          <div className="v-command-panel-resource-storage-note" data-role="resource-storage-note">
            <p>{PRIVATE_FILE_NOTE}</p>
            <p>{PUBLIC_FILE_WARNING}</p>
            <p>{LEGACY_PUBLIC_FILE_NOTE}</p>
          </div>
        </MobileBottomSheet>
      </span>



      {pendingMineState === "unavailable" && <div role="status" data-role="pending-uploads-unavailable">
        <p>Your uploads being checked couldn’t be loaded.</p>
        <button type="button" onClick={() => loadResources()}>Try again</button>
      </div>}

      {pendingMine?.length > 0 && <section className="v-command-panel-control-group" aria-label="Your uploads awaiting review">
        <h3>Your uploads</h3>
        <p>These uploads are yours. Others can’t see them yet.</p>
        {pendingMineState === "partial" && <p role="status">The review status couldn’t be loaded. Try again to check its progress.</p>}
        {pendingMine.map(item => <div key={item.id} className="v-command-panel-resource-row">
          <strong>{item.title || "Untitled upload"}</strong>
          <span>{pendingUploadLabel(item)}</span>
        </div>)}
      </section>}

      {status === "loading" && (
        <div className="v-command-panel-resources-state" data-role="resource-library-loading">Loading resources...</div>
      )}
      {status === "unavailable" && (
        <div className="v-command-panel-resources-state" data-role="resource-library-unavailable">
          <strong>Your shared things could not be loaded.</strong>
          <span>{notice || "Your shared things could not be reached just now."}</span>
          <button type="button" onClick={() => loadResources()} aria-label="Try again"><RotateCcw size={18} aria-hidden="true" /></button>
        </div>
      )}
      {status === "error" && (
        <div className="v-command-panel-resources-state" data-role="resource-library-error">
          <strong>These could not be loaded just now.</strong>
          <span>{notice || "Try again in a moment."}</span>
          <button type="button" onClick={() => loadResources()} aria-label="Try again"><RotateCcw size={18} aria-hidden="true" /></button>
        </div>
      )}

      {(status === "ready" || status === "refreshing") && (
        <div className="v-command-panel-resources-layout">
          <section className="v-command-panel-resource-list" data-role="resource-library-list">
            {filtered.length === 0 && (
              <div className="v-command-panel-resources-state" data-role="resource-library-empty">
                <strong>Nothing here yet.</strong>
                <span>
                  {audienceResources.length === 0
                    ? canCreate
                      ? "Links, notes and files you share appear here. Use Add to start."
                      : mineOnly
                        ? "You haven’t added any resources here yet."
                        : "Nothing has been shared here yet."
                    : "Nothing matches what you’re filtering by."}
                </span>
              </div>
            )}
            {filtered.map((resource) => {
              const type = resourceType(resource);
              const Icon = iconForType(type);
              const active = resourceId(resource) === String(selectedId || "");
              return (
                <button
                  key={resourceId(resource)}
                  type="button"
                  className={`v-command-panel-resource-row ${active ? "is-active" : ""}`}
                  data-role="resource-row"
                  data-resource-id={resourceId(resource)}
                  data-resource-type={type}
                  data-resource-visibility={resource.visibility || ""}
                  data-resource-status={resource.status || ""}
                  disabled={busy || !!operation.pending}
                  onClick={() => {
                    rememberOrigin();
                    setOperationNotice(null);
                    setSelectedId(resourceId(resource));
                    setEditOpen(false);
                    setFormError("");
                  }}
                >
                  <span className="v-command-panel-resource-type-icon" aria-hidden="true"><Icon size={17} strokeWidth={2} /></span>
                  <span className="v-command-panel-resource-row-main">
                    <strong>{resource.title || "Untitled resource"}</strong>
                    <span>
                      {type === "link" && resource.url
                        ? urlHost(resource.url)
                        : resource.description || storage(resource).originalFilename || "No description"}
                    </span>
                  </span>
                  <span className="v-command-panel-resource-tags">
                    <span>{TYPE_LABELS[type] || type}</span>
                    <span>{VISIBILITY_LABELS[resource.visibility] || resource.visibility || "Members"}</span>
                    {resource.status === "archived" && <span>Archived</span>}
                    {moderationStatus(resource) !== "clean" && <span>{moderationStatus(resource)}</span>}
                    {isFileBacked(resource) && (
                      <span data-access-mode={resourceAccessMode(resource)}>
                        {resourceAccessMode(resource) === "private" ? "private file" : "public file"}
                      </span>
                    )}
                  </span>
                  <ChevronRight className="v-command-panel-resource-row-chevron" size={20} aria-hidden="true" />
                  <span className="v-command-panel-resource-row-date">
                    {formatDate(resource.updatedAt || resource.updated_at || resource.createdAt || resource.created_at) || ""}
                  </span>
                </button>
              );
            })}
          </section>
          {nextCursor && <button type="button" disabled={status === "refreshing"} onClick={() => loadResources({ cursor: nextCursor })}>Load more</button>}

        </div>
      )}
      </CommandTaskPage>
      </div>
      {showPacks && canManage && <CommandPanelResourcePacksPanel onClose={() => setShowPacks(false)} onImported={async () => { await loadResources(); }} />}
    </div>
  );
}

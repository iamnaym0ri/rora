import { commandOutcome } from "../../commands/commandOutcome.js";
import NativeFileInput from "../../platform/NativeFileInput.jsx";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Archive,
  ExternalLink,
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
  Save,
  Search,
  Trash2,
  Upload,
} from "lucide-react";
import { useVerse } from "../../verseContext.js";
import { VERSE_CAPABILITY, can, resolveVerseActor } from "../../commands/verseAuthority.js";
import CommandPanelResourcePacksPanel from "./commandPanelResourcePacksPanel.jsx";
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

// Broadcast a verse-resource mutation so recipe surfaces that render the
// Reference Shelf outside this panel (e.g. the Reader archive) can re-fetch
// live instead of waiting for a full reload.
function notifyResourceChanged(changedScopes = []) {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("rora:resource-changed", { detail: { changedScopes } }));
  }
}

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

export default function CommandPanelResourcesSection({
  initialAction = null,
  initialPlacement = null,
  attachmentScopes = [],
  mineOnly = false,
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
  const [selectedId, setSelectedId] = useState(null);
  const [detail, setDetail] = useState(null);
  const [links, setLinks] = useState([]);
  const [detailStatus, setDetailStatus] = useState("idle");
  const [mode, setMode] = useState(() => initialMode(initialAction));
  const [form, setForm] = useState(() => newForm(initialMode(initialAction) || "link"));
  const [editOpen, setEditOpen] = useState(false);
  const [editForm, setEditForm] = useState({ title: "", description: "", visibility: "members" });
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState("");
  const [operationNotice, setOperationNotice] = useState(null);
  const [showStorageNote, setShowStorageNote] = useState(initialAction === "storageNote");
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
      const data = await verseResourcesClient.listResources(verseId, {
        includeArchived: statusFilter !== "active",
        q: query.trim(), cursor, limit: 50, resource_type: typeFilter || undefined, status: statusFilter, visibility: visibilityFilter || undefined,
      });
      if (generation !== readGeneration.current) return;
      const incoming = Array.isArray(data.resources) ? data.resources.filter(item => !item.managedBy) : [];
      setResources(previous => cursor ? [...new Map([...previous, ...incoming].map(item => [String(item.id), item])).values()] : incoming);
      if (!cursor) {
        setPendingMine(Array.isArray(data.pendingMine) ? data.pendingMine : null);
        setPendingMineState(data.pendingMineState || null);
      }
      setNextCursor(data.nextCursor || null);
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

  const selectedFromList = useMemo(
    () => audienceResources.find((resource) => resourceId(resource) === String(selectedId || "")) || null,
    [audienceResources, selectedId],
  );
  const selected = detail || selectedFromList;

  useEffect(() => {
    if (!selectedId || verseId == null) {
      setDetail(null);
      setLinks([]);
      setDetailStatus("idle");
      return undefined;
    }
    let cancelled = false;
    setDetailStatus("loading");
    setDetail(null);
    setLinks([]);
    Promise.allSettled([
      verseResourcesClient.getResource(verseId, selectedId),
      verseResourcesClient.listLinks(verseId, selectedId),
    ]).then(([resourceResult, linksResult]) => {
      if (cancelled) return;
      if (resourceResult.status === "fulfilled" && resourceResult.value?.resource) {
        setDetail(resourceResult.value.resource);
        if (Array.isArray(resourceResult.value.links)) setLinks(resourceResult.value.links);
      }
      if (linksResult.status === "fulfilled" && Array.isArray(linksResult.value?.links)) {
        setLinks(linksResult.value.links);
      }
      if (resourceResult.status === "rejected") {
        const info = resourceErrorInfo(resourceResult.reason);
        setNotice(info.message);
      }
      setDetailStatus("ready");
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

  const filtered = useMemo(() => {
    const q = lower(query);
    return audienceResources.filter((resource) => {
      const type = resourceType(resource);
      const statusValue = lower(resource.status || "active");
      if (typeFilter && type !== typeFilter) return false;
      if (visibilityFilter && resource.visibility !== visibilityFilter) return false;
      if (statusFilter && statusValue !== statusFilter) return false;
      if (!q) return true;
      const hay = [
        resource.title,
        resource.description,
        resource.url,
        urlHost(resource.url),
        storage(resource).originalFilename,
        type,
      ].filter(Boolean).join(" ").toLowerCase();
      return hay.includes(q);
    });
  }, [query, audienceResources, statusFilter, typeFilter, visibilityFilter]);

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

  const setFormField = (key, value) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  const openCreate = (nextMode) => {
    setMode(nextMode);
    setForm(newForm(nextMode));
    setFormError("");
    setEditOpen(false);
  };

  const validateForm = () => {
    if (!form.title.trim()) return "Title is required.";
    if (mode === "link" && !form.url.trim()) return "URL is required.";
    if (mode === "text" && !form.body.trim()) return "Body is required.";
    if (mode === "file" && !form.file) return "Choose a public-safe file to upload.";
    return "";
  };

  const onCreate = async (event) => {
    event.preventDefault();
    if (!canCreate || busy) return;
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
      const result = mode === "file"
        ? await verseResourcesClient.uploadResource(verseId, {
          ...shared,
          resource_type: form.resourceType,
          file: form.file,
        })
        : await verseResourcesClient.createResource(verseId, {
          ...shared,
          resource_type: mode,
          url: form.url,
          body: form.body,
          description: mode === "text" ? form.body : form.description,
        });
      const created = result?.resource;
      await loadResources();
      notifyResourceChanged(result?.changedScopes || []);
      if (created?.id) setSelectedId(String(created.id));
      setMode(null);
      setForm(newForm("link"));
      const outcome = commandOutcome({ response: { status: result?.pending ? 202 : 200, data: result }, message: "Saved in the library." });
      setOperationNotice({ tone: outcome.outcomeState === "confirmed" ? "success" : "warning", message: outcome.message });
    } catch (error) {
      setFormError(commandOutcome({ error }).message);
    } finally {
      setBusy(false);
    }
  };

  const onSaveEdit = async (event) => {
    event.preventDefault();
    if (!canManage || !selected || selected.managedBy || busy) return;
    if (!editForm.title.trim()) {
      setFormError("Title is required.");
      return;
    }
    setBusy(true);
    setFormError("");
    try {
      const result = await verseResourcesClient.updateResource(verseId, resourceId(selected), editForm);
      if (result?.resource) setDetail(result.resource);
      await loadResources();
      notifyResourceChanged(result?.changedScopes || []);
      setEditOpen(false);
    } catch (error) {
      setFormError(commandOutcome({ error }).message);
    } finally {
      setBusy(false);
    }
  };

  const onArchive = async () => {
    if (!canManage || !selected || selected.managedBy || busy) return;
    // Phase 0 — through the shared confirmation boundary, not a local
    // `window.confirm`. Same widget today; one place to change it, and one
    // place a test can read the catalogue from.
    if (!await confirmDestructive(DESTRUCTIVE_ACTION.RESOURCE_ARCHIVE, { name: selected?.title })) return;
    setBusy(true);
    setFormError("");
    try {
      const result = await verseResourcesClient.archiveResource(verseId, resourceId(selected));
      if (result?.resource) setDetail(result.resource);
      await loadResources();
      notifyResourceChanged(result?.changedScopes || []);
    } catch (error) {
      setFormError(commandOutcome({ error }).message);
    } finally {
      setBusy(false);
    }
  };

  const onRemoveFromLibrary = async () => {
    if (!canManage || !selected || selected.managedBy || busy) return;
    if (!await confirmDestructive(DESTRUCTIVE_ACTION.RESOURCE_DELETE, { name: selected?.title })) return;
    setBusy(true);
    setFormError("");
    try {
      const result = await verseResourcesClient.deleteResource(verseId, resourceId(selected));
      setSelectedId(null);
      setDetail(null);
      setLinks([]);
      await loadResources();
      notifyResourceChanged(result?.changedScopes || []);
      setOperationNotice({
        tone: "warning",
        message: result?.removal?.state !== "removed_from_library"
          ? "Removed from the library view."
          : result.removal.storedBytes === "cleanup_retry_required" || result.removal.placementLinks === "cleanup_retry_required"
            ? "Removed from the library. File and placement cleanup is still pending. This panel has no restore control."
            : result.removal.storedBytes === "retained_current_reference"
              ? "Removed from the library and its placements. A file still used elsewhere was kept. This panel has no restore control."
              : result.removal.storedBytes === "deleted" && result.removal.placementLinks === "deleted"
                ? "Removed from the library and its placements. Its stored file was deleted. This panel has no restore control."
                : "Removed from the library. File cleanup could not be confirmed. This panel has no restore control.",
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
    if (!canManage || !selected || selected.managedBy || busy) return;
    const scopeType = lower(scope?.scopeType);
    const scopeId = scope?.scopeId ?? null;
    if (scopeType !== "verse" && (scopeId == null || String(scopeId).trim() === "")) {
      setFormError("That placement has no target to attach to right now.");
      return;
    }
    setBusy(true);
    setFormError("");
    try {
      const result = await verseResourcesClient.attachDeclaredScope(verseId, resourceId(selected), {
        scopeType,
        scopeId,
        transport: scope?.transport,
        endpoint: scope?.endpoint,
      });
      if (result?.link) setLinks((prev) => [result.link, ...prev]);
      notifyResourceChanged(result?.changedScopes || []);
    } catch (error) {
      setFormError(commandOutcome({ error }).message);
    } finally {
      setBusy(false);
    }
  };

  const detach = async (link) => {
    if (!canManage || !selected || selected.managedBy || !link?.id || busy) return;
    if (!await confirmDestructive(DESTRUCTIVE_ACTION.RESOURCE_DETACH, { name: selected?.title })) return;
    setBusy(true);
    setFormError("");
    try {
      const result = await verseResourcesClient.detachLink(verseId, resourceId(selected), link.id);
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
          <button type="button" className="v-command-panel-resource-iconbtn" onClick={() => setMode(null)} aria-label="Close create form"><X size={18} aria-hidden="true" /></button>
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
            disabled={busy}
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
              disabled={busy}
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
              disabled={busy}
              data-role="resource-body-input"
            />
          </label>
        )}
        {isUpload && (
          <>
            <label className="v-command-panel-resource-field">
              <span>Type</span>
              <select
                value={form.resourceType}
                onChange={(e) => setFormField("resourceType", e.target.value)}
                disabled={busy}
                data-role="resource-upload-type"
              >
                <option value="file">File</option>
                <option value="image">Image</option>
                <option value="pdf">PDF</option>
              </select>
            </label>
            <label className="v-command-panel-resource-field">
              <span>File</span>
              <NativeFileInput
                type="file"
                onChange={(e) => setFormField("file", e.target.files?.[0] || null)}
                disabled={busy}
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
                disabled={busy}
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
              disabled={busy}
            />
          </label>
        )}
        <div className="v-command-panel-resource-form-grid">
          <label className="v-command-panel-resource-field">
            <span>Visibility</span>
            <select
              value={form.visibility}
              onChange={(e) => setFormField("visibility", e.target.value)}
              disabled={busy}
              data-role="resource-visibility-input"
            >
              {RESOURCE_VISIBILITIES.map((value) => (
                <option key={value} value={value}>{VISIBILITY_LABELS[value]}</option>
              ))}
            </select>
          </label>
          <label className="v-command-panel-resource-check">
            <input
              type="checkbox"
              checked={form.attachVerse}
              onChange={(e) => setFormField("attachVerse", e.target.checked)}
              disabled={busy}
            />
            <span>Attach to Verse library</span>
          </label>
        </div>
        {formError && <div className="v-command-panel-resource-error" data-role="resource-form-error">{formError}</div>}
        <div className="v-command-panel-resource-actions">
          <button type="button" className="v-command-panel-resource-btn" onClick={() => setMode(null)} disabled={busy} aria-label="Cancel"><X size={18} aria-hidden="true" /></button>
          <button type="submit" className="v-command-panel-resource-btn primary" disabled={busy} data-role="resource-form-submit">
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
      if (!url) {
        setFileNotice("This file could not be opened.");
        return;
      }
      if (typeof window !== "undefined") {
        try { window.open(url, "_blank", "noopener,noreferrer"); } catch { /* best effort */ }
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
              <input value={editForm.title} onChange={(e) => setEditForm((prev) => ({ ...prev, title: e.target.value }))} disabled={busy} />
            </label>
            <label className="v-command-panel-resource-field">
              <span>Description</span>
              <textarea value={editForm.description} onChange={(e) => setEditForm((prev) => ({ ...prev, description: e.target.value }))} rows={4} disabled={busy} />
            </label>
            <label className="v-command-panel-resource-field">
              <span>Visibility</span>
              <select value={editForm.visibility} onChange={(e) => setEditForm((prev) => ({ ...prev, visibility: e.target.value }))} disabled={busy}>
                {RESOURCE_VISIBILITIES.map((value) => (
                  <option key={value} value={value}>{VISIBILITY_LABELS[value]}</option>
                ))}
              </select>
            </label>
            {formError && <div className="v-command-panel-resource-error">{formError}</div>}
            <div className="v-command-panel-resource-actions">
              <button type="button" className="v-command-panel-resource-btn" onClick={() => setEditOpen(false)} disabled={busy} aria-label="Cancel editing"><X size={18} aria-hidden="true" /></button>
              <button type="submit" className="v-command-panel-resource-btn primary" disabled={busy} data-role="resource-edit-save" aria-label="Save resource">
                <Save size={18} strokeWidth={2} aria-hidden="true" />
              </button>
            </div>
          </form>
        ) : (
          <>
            {selected.description && (
              <div className="v-command-panel-resource-description">{selected.description}</div>
            )}
            {type === "link" && selected.url && (
              <a className="v-command-panel-resource-linkout" href={selected.url} target="_blank" rel="noreferrer">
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

        <div className="v-command-panel-resource-subhead">Where it’s used</div>
        {detailStatus === "loading" && <div className="v-command-panel-resource-note">Loading associations...</div>}
        {links.length === 0 && detailStatus !== "loading" && (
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
                  <button type="button" data-tone="danger" onClick={() => detach(link)} disabled={busy} data-role="resource-detach-link">
                    Detach
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
        {canManage && !editOpen && (
          <div className="v-command-panel-resource-actions wrap">
            {unattachedScopes.map((scope) => (
              <button
                key={scope.key}
                type="button"
                className="v-command-panel-resource-btn"
                onClick={() => attach(scope)}
                disabled={busy}
                data-role={`resource-attach-${scope.scopeType.replaceAll("_", "-")}`}
              >
                {scope.label}
              </button>
            ))}
            <button type="button" className="v-command-panel-resource-btn" onClick={() => setEditOpen(true)} disabled={busy} data-role="resource-edit-open" aria-label="Edit resource">
              <Pencil size={18} aria-hidden="true" />
            </button>
            {selected.status !== "archived" && (
              <button type="button" className="v-command-panel-resource-btn danger" onClick={onArchive} disabled={busy} data-role="resource-archive">
                <Archive size={14} strokeWidth={2} aria-hidden="true" /> Archive
              </button>
            )}
            <button type="button" className="v-command-panel-resource-btn danger" onClick={onRemoveFromLibrary} disabled={busy} data-role="resource-delete">
              <Trash2 size={14} strokeWidth={2} aria-hidden="true" /> Remove from library
            </button>
          </div>
        )}
        {canManage && !editOpen && (
          <div className="v-command-panel-resource-note" data-role="resource-removal-semantics">
            “Remove from library” soft-deletes the resource row. Stored bytes and placement links remain, and this panel has no restore control.
          </div>
        )}
        {!editOpen && (
          <div className="v-command-panel-resource-actions wrap" data-role="resource-report-actions">
            <button
              type="button"
              className="v-command-panel-resource-btn"
              onClick={reportSelected}
              disabled={busy}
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
        {formError && !editOpen && <div className="v-command-panel-resource-error">{formError}</div>}
      </aside>
    );
  };

  return (
    <div
      className="v-command-panel-resources"
      data-role="command-panel-resources"
      data-viewer-role={role || "member"}
      data-can-manage={canManage ? "true" : "false"}
      data-resource-audience={mineOnly ? "mine" : "verse"}
    >
      <div className="v-command-panel-resources-toolbar">
        <label className="v-command-panel-resource-search">
          <Search size={15} strokeWidth={2} aria-hidden="true" />
          <input
            ref={searchRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search resources..."
            data-role="resource-search-input"
          />
        </label>
        <select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)} data-role="resource-type-filter">
          <option value="">All types</option>
          {RESOURCE_TYPES.map((type) => <option key={type} value={type}>{TYPE_LABELS[type]}</option>)}
        </select>
        <select value={visibilityFilter} onChange={(e) => setVisibilityFilter(e.target.value)} data-role="resource-visibility-filter">
          <option value="">All visibility</option>
          {RESOURCE_VISIBILITIES.map((visibility) => <option key={visibility} value={visibility}>{VISIBILITY_LABELS[visibility]}</option>)}
        </select>
        <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} data-role="resource-status-filter">
          <option value="active">Active</option>
          <option value="archived">Archived</option>
        </select>

      </div>

      <div className="v-command-panel-resource-provenance" data-role="resource-data-provenance">
        Sizes, dates and placements come from the files themselves.
      </div>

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

      <div className="v-command-panel-resource-createbar" data-role="resource-createbar">
        {canCreate ? (
          <>
            <button type="button" onClick={() => openCreate("link")} data-role="resource-create-link"><Link2 size={15} strokeWidth={2} aria-hidden="true" /> Link</button>
            <button type="button" onClick={() => openCreate("text")} data-role="resource-create-text"><FileText size={15} strokeWidth={2} aria-hidden="true" /> Text</button>
            <button type="button" onClick={() => openCreate("file")} data-role="resource-create-file"><Upload size={15} strokeWidth={2} aria-hidden="true" /> File</button>
            <button type="button" onClick={() => setShowPacks(true)} data-role="resource-import-pack"><Package size={15} strokeWidth={2} aria-hidden="true" /> Import starter pack</button>
          </>
        ) : (
          <span data-role="resource-readonly-banner">
            {mineOnly ? "Resources added from your account in this Verse." : "Shared resources available in this Verse."}
          </span>
        )}
        <button type="button" className="ghost" onClick={() => setShowStorageNote((v) => !v)} data-role="resource-storage-note-toggle" aria-label="About resource storage" aria-expanded={showStorageNote}>
          <Info size={18} aria-hidden="true" />
        </button>
      </div>

      {showPacks && canCreate && (
        <CommandPanelResourcePacksPanel
          onClose={() => setShowPacks(false)}
          onImported={loadResources}
        />
      )}

      {showStorageNote && (
        <div className="v-command-panel-resource-warning" data-role="resource-storage-note">
          <p>{PRIVATE_FILE_NOTE}</p>
          <p>{PUBLIC_FILE_WARNING}</p>
          <p>{LEGACY_PUBLIC_FILE_NOTE}</p>
        </div>
      )}

      {renderCreateForm()}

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
          <span>{!item._moderation && pendingMineState === "partial" ? "Review status unavailable" : item._moderation?.admission?.state === "refused" ? "Not accepted" : item._moderation?.admission?.state === "checking" ? "Being checked" : "Awaiting review"}</span>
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
                      ? "Things you’ve shared in this Verse — links, notes and files."
                      : mineOnly
                        ? "You haven’t added any resources here yet."
                        : "Nothing has been shared here yet."
                    : "Nothing matches what you’re filtering by."}
                </span>
                {audienceResources.length === 0 && canCreate && (
                  <div className="v-command-panel-resource-empty-actions">
                    <button type="button" onClick={() => openCreate("link")}>Add Link</button>
                    <button type="button" onClick={() => openCreate("text")}>Add Text</button>
                    <button type="button" onClick={() => openCreate("file")}>Upload File</button>
                  </div>
                )}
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
                  disabled={busy}
                  onClick={() => {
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
                    <span>{resource.status || "active"}</span>
                    {moderationStatus(resource) !== "clean" && <span>{moderationStatus(resource)}</span>}
                    {isFileBacked(resource) && (
                      <span data-access-mode={resourceAccessMode(resource)}>
                        {resourceAccessMode(resource) === "private" ? "private file" : "public file"}
                      </span>
                    )}
                  </span>
                  <span className="v-command-panel-resource-row-date">
                    {formatDate(resource.updatedAt || resource.updated_at || resource.createdAt || resource.created_at) || ""}
                  </span>
                </button>
              );
            })}
          </section>
          {nextCursor && <button type="button" disabled={status === "refreshing"} onClick={() => loadResources({ cursor: nextCursor })}>Load more</button>}
          {renderDetail()}
        </div>
      )}
    </div>
  );
}

// VERSE RESOURCES — HC-R2 recipe runtime materials shelf (shared).
//
// One reusable, compact materials shelf for the Hybrid Club recipe adapters
// (Open Hours + Hearth). It is the runtime view over the certified Resource
// Core scope primitives — it never invents a second management panel, storage,
// or report target. The Open Hours / Hearth wrappers inject the scope, copy,
// and (for cadence) the ownership-validating attach operation; everything else
// (load → render → open via signed access → report → detach/attach) is shared.
//
// Authority: the backend owns permissions. Members get a read-only shelf (open
// permitted resources, report); managers also get attach/detach/manage, and
// every mutation hits a backend endpoint that re-checks. File-backed resources
// open ONLY through the R6 access endpoint (getResourceAccess) — no raw private
// URL/bucket/object-key is ever read here.
import { useCallback, useEffect, useMemo, useState } from "react";
import { externalHttp } from '../../platform/urlPolicy.js';
import { openResourceUrl, RESOURCE_URL_ERROR } from '../../api/resourceNavigation.js';
import {
  ChevronDown,
  ExternalLink,
  FileText,
  Flag,
  FolderOpen,
  Link2,
  Paperclip,
  Plus,
  RefreshCw,
  Settings2,
  X,
} from "lucide-react";
import { useVerse } from "../../verseContext.js";
import verseResourcesClient, { resourceErrorInfo } from "../../api/verseResources.js";
import {
  buildScopeResourceReportPayload,
  isFileBackedResource,
  itemsHaveFile,
  partitionAttachableLibrary,
  resourceOpenTarget,
  resourceType,
} from "../../api/resourceAdapterShared.js";
import { DESTRUCTIVE_ACTION, confirmDestructive } from "../../commands/commandConfirmation.js";

// File privacy is driven by visibility: members/owners-only files open through
// short-lived signed links; public files use a permanent public URL. Honest for
// a mixed shelf, identical to the Channel Hub runtime note.
const RUNTIME_FILE_WARNING =
  "Members & owners-only files open through short-lived signed links. Public files use a permanent public URL anyone can open.";

const TYPE_LABELS = Object.freeze({ link: "Link", text: "Note", file: "File", image: "Image", pdf: "PDF" });
const VISIBILITY_LABELS = Object.freeze({ owner_only: "Owner only", members: "Members", public: "Public" });

function iconForType(type) {
  if (type === "link") return Link2;
  if (type === "text") return FileText;
  if (type === "file" || type === "image" || type === "pdf") return Paperclip;
  return FolderOpen;
}

function urlHost(url) {
  try { return new URL(url).host; } catch { return url || ""; }
}

// Default scope operations (open_hours/main, hearth/main) use the generic
// Resource Core endpoints. The cadence wrapper overrides attachExistingFn /
// createLinkFn so attaches route through the ownership-validating cadence route.
function defaultAttachExisting({ scopeType, scopeId }) {
  return (verseId, resourceId) =>
    verseResourcesClient.attachLink(verseId, resourceId, { scope_type: scopeType, scope_id: String(scopeId) });
}
function defaultCreateLink({ scopeType, scopeId }) {
  return (verseId, { title, url }) =>
    verseResourcesClient.createResource(verseId, {
      resource_type: "link",
      title,
      url,
      visibility: "members",
      scope_type: scopeType,
      scope_id: String(scopeId),
    });
}

export default function RecipeResourceMaterials({
  scopeType,
  scopeId,
  surface,
  recipeKey,
  cadenceId = null,
  dataRole,
  variant = "open-hours",
  title = "Materials",
  kicker = null,
  managerEmptyCopy = "No shared materials here yet.",
  memberEmptyCopy = "No shared materials here yet.",
  loadFn,
  attachExistingFn,
  createLinkFn,
  attachmentTransport = "resource_link",
  attachmentEndpoint = null,
  compact = false,
}) {
  const { verseId, currentUserRole, emitIntent } = useVerse();

  // Manager detection mirrors the rest of the lounge (owner/mod/cohost/steward).
  const canManage = useMemo(() => {
    const r = String(currentUserRole || "").trim().toLowerCase();
    return ["owner", "cohost", "co_host", "co-host", "host", "steward", "mod", "moderator", "admin"].includes(r);
  }, [currentUserRole]);

  const load = useMemo(
    () => loadFn || (() => verseResourcesClient.listScopeResources?.(verseId, scopeType, scopeId)),
    [loadFn, verseId, scopeType, scopeId],
  );
  const attachExisting = useMemo(
    () => attachExistingFn || defaultAttachExisting({ scopeType, scopeId }),
    [attachExistingFn, scopeType, scopeId],
  );
  const createLink = useMemo(
    () => createLinkFn || defaultCreateLink({ scopeType, scopeId }),
    [createLinkFn, scopeType, scopeId],
  );

  const [items, setItems] = useState([]);
  const [status, setStatus] = useState("loading"); // loading | ready | error | unavailable
  const [notice, setNotice] = useState("");
  const [open, setOpen] = useState(false);
  const [busyId, setBusyId] = useState(null);
  const [expandedText, setExpandedText] = useState({});

  const [attachOpen, setAttachOpen] = useState(false);
  const [attachMode, setAttachMode] = useState("library"); // library | newLink
  const [library, setLibrary] = useState([]);
  const [libraryStatus, setLibraryStatus] = useState("idle");
  const [newLink, setNewLink] = useState({ title: "", url: "" });
  const [actionError, setActionError] = useState("");

  const loadResources = useCallback(async () => {
    if (verseId == null) {
      setStatus("ready");
      setItems([]);
      return;
    }
    setStatus((prev) => (prev === "ready" ? "ready" : "loading"));
    setNotice("");
    try {
      const data = await load(verseId);
      const next = Array.isArray(data?.items) ? data.items : [];
      setItems(next);
      setStatus("ready");
      setOpen((prevOpen) => prevOpen || next.length > 0);
    } catch (error) {
      const info = resourceErrorInfo(error);
      setNotice(info.message);
      setStatus(info.unavailable ? "unavailable" : "error");
      setItems([]);
    }
  }, [verseId, load]);

  // H32 — picker/editor state belongs to the scope identity, not the callback
  // identity. Parent rerenders used to recreate an inline loadFn, which changed
  // loadResources and closed an in-progress attachment picker here.
  useEffect(() => {
    setAttachOpen(false);
    setExpandedText({});
  }, [verseId, scopeType, scopeId]);

  useEffect(() => {
    void loadResources();
  }, [loadResources]);

  const loadLibrary = useCallback(async () => {
    if (verseId == null) return;
    setLibraryStatus("loading");
    try {
      const data = await verseResourcesClient.listResources(verseId, {});
      setLibrary(Array.isArray(data.resources) ? data.resources : []);
      setLibraryStatus("ready");
    } catch (error) {
      setActionError(resourceErrorInfo(error).message);
      setLibraryStatus("error");
    }
  }, [verseId]);

  const openAttach = () => {
    setAttachOpen(true);
    setAttachMode("library");
    setActionError("");
    setOpen(true);
    void loadLibrary();
  };

  const attachable = useMemo(() => partitionAttachableLibrary(library, items), [library, items]);
  const hasFile = useMemo(() => itemsHaveFile(items), [items]);
  const count = items.length;

  const attachFromLibrary = async (resource) => {
    if (!canManage || busyId) return;
    setBusyId(`attach-${resource.id}`);
    setActionError("");
    try {
      await attachExisting(verseId, resource.id);
      await loadResources();
    } catch (error) {
      setActionError(resourceErrorInfo(error).message);
    } finally {
      setBusyId(null);
    }
  };

  const createAndAttachLink = async (event) => {
    event.preventDefault();
    if (!canManage || busyId) return;
    if (!newLink.title.trim() || !newLink.url.trim()) {
      setActionError("Title and URL are required.");
      return;
    }
    if (!externalHttp(newLink.url.trim())) {
      setActionError(RESOURCE_URL_ERROR);
      return;
    }
    setBusyId("create-link");
    setActionError("");
    try {
      const result = await createLink(verseId, { title: newLink.title, url: newLink.url });
      setNewLink({ title: "", url: "" });
      setAttachMode("library");
      await loadResources();
      if (result?.outcome?.state === "partially_applied") {
        setActionError(result.outcome.message
          || "The resource was created in the Verse library, but it was not attached here. You can retry from the library list.");
      }
    } catch (error) {
      setActionError(resourceErrorInfo(error).message);
    } finally {
      setBusyId(null);
    }
  };

  const detach = async (entry) => {
    const link = entry?.link;
    const resource = entry?.resource;
    if (!canManage || !link?.id || !resource?.id || busyId) return;
    if (!await confirmDestructive(DESTRUCTIVE_ACTION.RESOURCE_DETACH, { name: resource?.title })) return;
    setBusyId(`detach-${link.id}`);
    setActionError("");
    try {
      await verseResourcesClient.detachLink(verseId, resource.id, link.id);
      await loadResources();
    } catch (error) {
      setActionError(resourceErrorInfo(error).message);
    } finally {
      setBusyId(null);
    }
  };

  const openResource = async (entry) => {
    const resource = entry?.resource;
    if (!resource) return;
    const target = resourceOpenTarget(resource);
    if (target.kind === "url") {
      if (!openResourceUrl(target.url)) setNotice("This link could not be opened.");
      return;
    }
    if (target.kind === "text") {
      setExpandedText((prev) => ({ ...prev, [resource.id]: !prev[resource.id] }));
      return;
    }
    if (target.kind === "access") {
      // R6 — private (or public-without-inline-URL) file. Fetch a fresh,
      // permission-gated URL through the access endpoint and open it. The signed
      // URL is short-lived and never cached.
      if (busyId) return;
      setBusyId(`open-${resource.id}`);
      setNotice("");
      try {
        const data = await verseResourcesClient.getResourceAccess(verseId, resource.id);
        const url = data?.access?.url ? String(data.access.url) : "";
        if (!openResourceUrl(url)) setNotice("This file could not be opened.");
      } catch (error) {
        setNotice(resourceErrorInfo(error).message);
      } finally {
        setBusyId(null);
      }
      return;
    }
    if (target.kind === "none" && target.fileBacked) {
      setNotice("This file is not available to open.");
    }
  };

  const openManageResources = () => {
    emitIntent?.({
      type: "OPEN_COMMAND_PANEL",
      from: "RecipeResourceMaterials",
      payload: {
        initialSection: "resources",
        // Focused placement (brief §7): open the single Resource Library focused
        // on this recipe scope so "Manage materials" lands on the right attach.
        resourcePlacement: {
          scopeType,
          scopeId: String(scopeId),
          label: title,
          cadenceId: cadenceId || null,
          recipeKey,
          attachmentScope: {
            label: `Attach to ${title}`,
            transport: attachmentTransport,
            endpoint: attachmentEndpoint,
          },
        },
      },
    });
  };

  // Report a resource to the verse moderators. Target is the resource itself;
  // the recipe placement (scope + link + surface + recipe) rides as context so a
  // moderator sees where it appeared. `resource_link` is never the target.
  const reportResource = (entry) => {
    const resource = entry?.resource;
    if (!resource?.id) return;
    emitIntent?.({
      type: "OPEN_REPORT_TARGET_SHEET",
      from: "RecipeResourceMaterials",
      payload: buildScopeResourceReportPayload({
        resource,
        link: entry?.link || null,
        scopeType,
        scopeId,
        surface,
        recipeKey,
        cadenceId,
      }),
    });
  };

  // Quiet for non-managers when there is nothing to show or the backend is
  // unavailable — empty rooms do not get heavy UI (brief §5.4 / §6.3).
  if (!canManage) {
    if (status === "loading") return null;
    if (status !== "ready" || count === 0) return null;
  }

  return (
    <section
      className="v-hc-section v-hc-resources"
      data-role={dataRole}
      data-variant={variant}
      data-scope-type={scopeType}
      data-scope-id={String(scopeId)}
      data-can-manage={canManage ? "true" : "false"}
      data-open={open ? "true" : "false"}
      data-count={count}
      data-compact={compact ? "true" : "false"}
    >
      <div className="v-hc-resources-head">
        <button
          type="button"
          className="v-hc-resources-toggle"
          data-role="recipe-resources-toggle"
          aria-expanded={open}
          onClick={() => setOpen((v) => !v)}
        >
          <Paperclip size={14} strokeWidth={2} aria-hidden="true" />
          {kicker && <span className="v-hc-resources-kicker">{kicker}</span>}
          <span className="v-hc-resources-title">{title}</span>
          <span className="v-hc-resources-count" data-role="recipe-resources-count">{count}</span>
          <ChevronDown
            size={15}
            strokeWidth={2}
            aria-hidden="true"
            className={`v-hc-resources-chev ${open ? "is-open" : ""}`}
          />
        </button>
        {canManage && (
          <div className="v-hc-resources-headactions">
            <button
              type="button"
              className="v-hc-resources-iconbtn"
              data-role="recipe-resources-attach-open"
              onClick={openAttach}
              title="Attach a material to this room"
            >
              <Plus size={14} strokeWidth={2} aria-hidden="true" /> Attach
            </button>
            <button
              type="button"
              className="v-hc-resources-iconbtn ghost"
              data-role="recipe-resources-manage"
              onClick={openManageResources}
              title="Open the resource library in the command panel"
            >
              <Settings2 size={14} strokeWidth={2} aria-hidden="true" /> Manage
            </button>
          </div>
        )}
      </div>

      {open && (
        <div className="v-hc-resources-body" data-role="recipe-resources-body">
          {status === "loading" && (
            <div className="v-hc-resources-state" data-role="recipe-resources-loading">Loading materials…</div>
          )}
          {status === "unavailable" && canManage && (
            <div className="v-hc-resources-state" data-role="recipe-resources-unavailable">
              <span>{notice || "Verse Resources are not available for this Verse yet."}</span>
              <button type="button" onClick={loadResources}><RefreshCw size={13} strokeWidth={2} aria-hidden="true" /> Retry</button>
            </div>
          )}
          {status === "error" && canManage && (
            <div className="v-hc-resources-state" data-role="recipe-resources-error">
              <span>{notice || "Could not load materials."}</span>
              <button type="button" onClick={loadResources}><RefreshCw size={13} strokeWidth={2} aria-hidden="true" /> Retry</button>
            </div>
          )}

          {status === "ready" && count === 0 && !attachOpen && (
            <div className="v-hc-resources-empty" data-role="recipe-resources-empty">
              {canManage ? (
                <>
                  <span>{managerEmptyCopy}</span>
                  <button type="button" data-role="recipe-resources-empty-attach" onClick={openAttach}>
                    <Plus size={13} strokeWidth={2} aria-hidden="true" /> Attach from library
                  </button>
                </>
              ) : (
                <span>{memberEmptyCopy}</span>
              )}
            </div>
          )}

          {status === "ready" && count > 0 && (
            <ul className="v-hc-resources-list" data-role="recipe-resources-list">
              {items.map((entry) => {
                const resource = entry.resource || {};
                const link = entry.link || {};
                const type = resourceType(resource);
                const Icon = iconForType(type);
                const target = resourceOpenTarget(resource);
                const fileBacked = isFileBackedResource(resource);
                const expanded = !!expandedText[resource.id];
                return (
                  <li
                    key={link.id || resource.id}
                    className="v-hc-resource-card"
                    data-role="recipe-resource-card"
                    data-resource-id={String(resource.id || "")}
                    data-resource-type={type}
                  >
                    <span className="v-hc-resource-card-icon" aria-hidden="true"><Icon size={16} strokeWidth={2} /></span>
                    <div className="v-hc-resource-card-main">
                      <button
                        type="button"
                        className="v-hc-resource-card-title"
                        data-role="recipe-resource-open"
                        onClick={() => openResource(entry)}
                        disabled={target.kind === "none" || busyId === `open-${resource.id}`}
                        title={resource.title || "Untitled material"}
                      >
                        {resource.title || "Untitled material"}
                        {(target.kind === "url" || target.kind === "access") && (
                          busyId === `open-${resource.id}` ? null : <ExternalLink size={12} strokeWidth={2} aria-hidden="true" />
                        )}
                      </button>
                      <span className="v-hc-resource-card-meta">
                        <span className="v-hc-resource-tag">{TYPE_LABELS[type] || type}</span>
                        <span className="v-hc-resource-tag">{VISIBILITY_LABELS[resource.visibility] || resource.visibility || "Members"}</span>
                        {fileBacked && (
                          <span
                            className="v-hc-resource-tag is-file"
                            data-role="recipe-resource-file-tag"
                            data-access-mode={target.accessMode === "private" ? "private" : "public"}
                          >
                            {target.accessMode === "private" ? "private file" : "public file"}
                          </span>
                        )}
                        {link.label && <span className="v-hc-resource-tag">{link.label}</span>}
                      </span>
                      {type === "link" && resource.url && (
                        <span className="v-hc-resource-card-sub">{urlHost(resource.url)}</span>
                      )}
                      {type !== "link" && (resource.description || link.note) && !expanded && (
                        <span className="v-hc-resource-card-sub">{link.note || resource.description}</span>
                      )}
                      {type === "text" && expanded && (
                        <p className="v-hc-resource-card-body" data-role="recipe-resource-text-body">
                          {target.body || resource.description || "No content."}
                        </p>
                      )}
                    </div>
                    <div className="v-hc-resource-card-actions">
                      <button
                        type="button"
                        className="v-hc-resource-card-report"
                        data-role="recipe-resource-report"
                        onClick={() => reportResource(entry)}
                        title="Report this material to the verse moderators"
                        aria-label="Report this material"
                      >
                        <Flag size={13} strokeWidth={2} aria-hidden="true" />
                      </button>
                      {canManage && (
                        <button
                          type="button"
                          className="v-hc-resource-card-detach"
                          data-role="recipe-resource-detach"
                          onClick={() => detach(entry)}
                          disabled={busyId === `detach-${link.id}`}
                          title="Remove from this room"
                          aria-label="Remove from this room"
                        >
                          <X size={14} strokeWidth={2} aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}

          {hasFile && status === "ready" && count > 0 && (
            <div className="v-hc-resources-filewarn" data-role="recipe-resources-file-warning">
              {RUNTIME_FILE_WARNING}
            </div>
          )}

          {canManage && attachOpen && (
            <div className="v-hc-resources-attach" data-role="recipe-resources-attach-panel">
              <div className="v-hc-resources-attach-head">
                <div className="v-hc-resources-attach-tabs">
                  <button
                    type="button"
                    className={attachMode === "library" ? "is-active" : ""}
                    data-role="recipe-resources-attach-tab-library"
                    onClick={() => { setAttachMode("library"); setActionError(""); }}
                  >
                    From library
                  </button>
                  <button
                    type="button"
                    className={attachMode === "newLink" ? "is-active" : ""}
                    data-role="recipe-resources-attach-tab-newlink"
                    onClick={() => { setAttachMode("newLink"); setActionError(""); }}
                  >
                    New link
                  </button>
                </div>
                <button
                  type="button"
                  className="v-hc-resources-iconbtn ghost"
                  onClick={() => setAttachOpen(false)}
                  aria-label="Close attach panel"
                >
                  <X size={14} strokeWidth={2} aria-hidden="true" />
                </button>
              </div>

              {attachMode === "library" && (
                <div className="v-hc-resources-attach-library" data-role="recipe-resources-attach-library">
                  {libraryStatus === "loading" && <div className="v-hc-resources-state">Loading library…</div>}
                  {libraryStatus === "ready" && attachable.length === 0 && (
                    <div className="v-hc-resources-state" data-role="recipe-resources-attach-empty">
                      {library.length === 0
                        ? "No resources in the Verse library yet. Create one with “New link” or in Manage."
                        : "Every library resource is already attached here."}
                    </div>
                  )}
                  {libraryStatus === "ready" && attachable.map((resource) => {
                    const type = resourceType(resource);
                    const Icon = iconForType(type);
                    return (
                      <button
                        key={resource.id}
                        type="button"
                        className="v-hc-resources-attach-row"
                        data-role="recipe-resources-attach-row"
                        data-resource-id={String(resource.id)}
                        onClick={() => attachFromLibrary(resource)}
                        disabled={busyId === `attach-${resource.id}`}
                      >
                        <span className="v-hc-resource-card-icon" aria-hidden="true"><Icon size={15} strokeWidth={2} /></span>
                        <span className="v-hc-resources-attach-row-main">
                          <strong>{resource.title || "Untitled resource"}</strong>
                          <span>{TYPE_LABELS[type] || type} · {VISIBILITY_LABELS[resource.visibility] || resource.visibility || "Members"}</span>
                        </span>
                        <span className="v-hc-resources-attach-row-add"><Plus size={14} strokeWidth={2} aria-hidden="true" /></span>
                      </button>
                    );
                  })}
                </div>
              )}

              {attachMode === "newLink" && (
                <form className="v-hc-resources-attach-form" data-role="recipe-resources-newlink-form" onSubmit={createAndAttachLink}>
                  <input
                    className="v-hc-resources-attach-input"
                    data-role="recipe-resources-newlink-title"
                    placeholder="Title"
                    value={newLink.title}
                    maxLength={200}
                    onChange={(e) => setNewLink((p) => ({ ...p, title: e.target.value }))}
                    disabled={busyId === "create-link"}
                  />
                  <input
                    className="v-hc-resources-attach-input"
                    data-role="recipe-resources-newlink-url"
                    placeholder="https://…"
                    value={newLink.url}
                    maxLength={2000}
                    onChange={(e) => setNewLink((p) => ({ ...p, url: e.target.value }))}
                    disabled={busyId === "create-link"}
                  />
                  <button type="submit" className="v-hc-resources-iconbtn" data-role="recipe-resources-newlink-submit" disabled={busyId === "create-link"}>
                    {busyId === "create-link" ? "Adding…" : "Add material"}
                  </button>
                </form>
              )}

              {actionError && <div className="v-hc-resources-error" data-role="recipe-resources-action-error">{actionError}</div>}
            </div>
          )}

          {actionError && !attachOpen && (
            <div className="v-hc-resources-error" data-role="recipe-resources-action-error">{actionError}</div>
          )}
        </div>
      )}
    </section>
  );
}

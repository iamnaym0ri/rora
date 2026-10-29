// VERSE RESOURCES — R3 Channel Hub runtime shelf.
//
// "Shared materials for this channel" — a compact, collapsible shelf that lists
// the resources linked to the active channel (scope_type=channel, scope_id=
// activeChannelId). It is the first runtime adapter over the R1/R2 resource
// substrate; it never invents a second management panel.
//
// Authority: the backend owns permissions. The shelf hides manager controls
// from non-managers, but every attach/detach hits the R1 endpoints which
// re-check. Channel placement lives ONLY in verse_resource_links — this shelf
// stores no resource ids in channel/pin/message metadata.
//
// Storage honesty: file-backed resources show the public-safe storage warning.
// The shelf never claims a file URL is private.
import { useCallback, useEffect, useMemo, useState } from "react";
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
import { DESTRUCTIVE_ACTION, confirmDestructive } from "../../commands/commandConfirmation.js";
import { externalHttp } from '../../platform/urlPolicy.js';
import { openResourceUrl, RESOURCE_URL_ERROR } from '../../api/resourceNavigation.js';
import { useVerse } from "../../verseContext.js";
import verseResourcesClient, {
  PUBLIC_FILE_WARNING,
  resourceErrorInfo,
} from "../../api/verseResources.js";
import {
  buildResourceReportPayload,
  channelResourcesHaveFile,
  isFileBackedResource,
  isManagerRole,
  partitionAttachableLibrary,
  resourceOpenTarget,
  resourceType,
} from "../../api/channelResourceShelf.js";

// R6 runtime storage note. File privacy now depends on visibility: members /
// owners-only files open through short-lived signed access links, while public
// files use a permanent public URL anyone can open. Honest for a mixed shelf.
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

export default function ChannelResourceShelf(props) {
  const { verseId, currentUserRole, routeState, emitIntent } = useVerse();

  const channelId = props.channelId ?? routeState?.activeChannelId ?? routeState?.activeChannel?.id ?? null;
  const channelName = props.channelName
    || routeState?.activeChannel?.name
    || routeState?.activeChannelSlug
    || null;

  const canManage = isManagerRole(currentUserRole);

  const [items, setItems] = useState([]);
  const [status, setStatus] = useState("loading"); // loading | ready | error | unavailable
  const [notice, setNotice] = useState("");
  const [open, setOpen] = useState(false);
  const [busyId, setBusyId] = useState(null);
  const [expandedText, setExpandedText] = useState({});

  // Attach panel (managers only).
  const [attachOpen, setAttachOpen] = useState(false);
  const [attachMode, setAttachMode] = useState("library"); // library | newLink
  const [library, setLibrary] = useState([]);
  const [libraryStatus, setLibraryStatus] = useState("idle");
  const [newLink, setNewLink] = useState({ title: "", url: "" });
  const [actionError, setActionError] = useState("");

  const loadChannelResources = useCallback(async () => {
    if (verseId == null || channelId == null) {
      setStatus("ready");
      setItems([]);
      return;
    }
    setStatus((prev) => (prev === "ready" ? "ready" : "loading"));
    setNotice("");
    try {
      const data = await verseResourcesClient.listChannelResources(verseId, channelId);
      const next = Array.isArray(data.items) ? data.items : [];
      setItems(next);
      setStatus("ready");
      setOpen((prevOpen) => prevOpen || next.length > 0);
    } catch (error) {
      const info = resourceErrorInfo(error);
      setNotice(info.message);
      setStatus(info.unavailable ? "unavailable" : "error");
      setItems([]);
    }
  }, [verseId, channelId]);

  useEffect(() => {
    setAttachOpen(false);
    setExpandedText({});
    void loadChannelResources();
  }, [loadChannelResources]);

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

  const attachable = useMemo(
    () => partitionAttachableLibrary(library, items),
    [library, items],
  );

  const hasFile = useMemo(() => channelResourcesHaveFile(items), [items]);
  const count = items.length;

  const attachFromLibrary = async (resource) => {
    if (!canManage || channelId == null || busyId) return;
    setBusyId(`attach-${resource.id}`);
    setActionError("");
    try {
      await verseResourcesClient.attachLink(verseId, resource.id, {
        scope_type: "channel",
        scope_id: String(channelId),
      });
      await loadChannelResources();
    } catch (error) {
      setActionError(resourceErrorInfo(error).message);
    } finally {
      setBusyId(null);
    }
  };

  const createAndAttachLink = async (event) => {
    event.preventDefault();
    if (!canManage || channelId == null || busyId) return;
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
      await verseResourcesClient.createResource(verseId, {
        resource_type: "link",
        title: newLink.title,
        url: newLink.url,
        visibility: "members",
        scope_type: "channel",
        scope_id: String(channelId),
      });
      setNewLink({ title: "", url: "" });
      setAttachMode("library");
      await loadChannelResources();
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
    // Phase 0 §K-8 left this on a bare `window.confirm` because the shelf is a
    // recipe runtime surface rather than a panel destination. It is now on the
    // boundary, which also fixes a defect the move exposed: the old guard was
    // `typeof window === "undefined" || window.confirm(…)`, so a non-browser
    // caller got `true` and DETACHED WITHOUT ASKING. `confirmDestructive`
    // refuses in that case — the safe direction, and the one every other
    // destructive path in the product already took.
    if (!await confirmDestructive(DESTRUCTIVE_ACTION.RESOURCE_DETACH, { name: resource?.title })) return;
    setBusyId(`detach-${link.id}`);
    setActionError("");
    try {
      await verseResourcesClient.detachLink(verseId, resource.id, link.id);
      await loadChannelResources();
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
      from: "ChannelResourceShelf",
      payload: { initialSection: "resources" },
    });
  };

  // R4 — report a resource to the verse moderators. The moderation target is the
  // resource itself; the channel placement (link + scope) rides as context so a
  // moderator can see where it appeared. Reuses the shared report sheet.
  const reportResource = (entry) => {
    const resource = entry?.resource;
    if (!resource?.id) return;
    emitIntent?.({
      type: "OPEN_REPORT_TARGET_SHEET",
      from: "ChannelResourceShelf",
      payload: buildResourceReportPayload({
        resource,
        link: entry?.link || null,
        channelId,
        channelName,
        surface: "channel_resource_shelf",
      }),
    });
  };

  if (channelId == null) return null;

  // Quiet for non-managers when there is nothing to show or the backend is
  // unavailable — empty channels do not get heavy UI (brief §6.3).
  if (!canManage) {
    if (status === "loading") return null;
    if (status !== "ready" || count === 0) return null;
  }

  return (
    <section
      className="v-channel-resource-shelf"
      data-role="channel-resource-shelf"
      data-channel-id={String(channelId)}
      data-can-manage={canManage ? "true" : "false"}
      data-open={open ? "true" : "false"}
      data-count={count}
    >
      <div className="v-channel-resource-shelf-head">
        <button
          type="button"
          className="v-channel-resource-shelf-toggle"
          data-role="channel-resource-shelf-toggle"
          aria-expanded={open}
          onClick={() => setOpen((v) => !v)}
        >
          <Paperclip size={14} strokeWidth={2} aria-hidden="true" />
          <span className="v-channel-resource-shelf-title">Resources</span>
          <span className="v-channel-resource-shelf-count" data-role="channel-resource-shelf-count">{count}</span>
          <ChevronDown
            size={15}
            strokeWidth={2}
            aria-hidden="true"
            className={`v-channel-resource-shelf-chev ${open ? "is-open" : ""}`}
          />
        </button>
        {canManage && (
          <div className="v-channel-resource-shelf-headactions">
            <button
              type="button"
              className="v-channel-resource-shelf-iconbtn"
              data-role="channel-resource-attach-open"
              onClick={openAttach}
              title="Attach a resource to this channel"
            >
              <Plus size={14} strokeWidth={2} aria-hidden="true" /> Attach
            </button>
            <button
              type="button"
              className="v-channel-resource-shelf-iconbtn ghost"
              data-role="channel-resource-manage"
              onClick={openManageResources}
              title="Open the resource library in the command panel"
            >
              <Settings2 size={14} strokeWidth={2} aria-hidden="true" /> Manage
            </button>
          </div>
        )}
      </div>

      {open && (
        <div className="v-channel-resource-shelf-body" data-role="channel-resource-shelf-body">
          {status === "loading" && (
            <div className="v-channel-resource-shelf-state" data-role="channel-resource-loading">Loading resources…</div>
          )}
          {status === "unavailable" && canManage && (
            <div className="v-channel-resource-shelf-state" data-role="channel-resource-unavailable">
              <span>{notice || "Verse Resources are not available for this Verse yet."}</span>
              <button type="button" onClick={loadChannelResources}><RefreshCw size={13} strokeWidth={2} aria-hidden="true" /> Retry</button>
            </div>
          )}
          {status === "error" && canManage && (
            <div className="v-channel-resource-shelf-state" data-role="channel-resource-error">
              <span>{notice || "Could not load channel resources."}</span>
              <button type="button" onClick={loadChannelResources}><RefreshCw size={13} strokeWidth={2} aria-hidden="true" /> Retry</button>
            </div>
          )}

          {status === "ready" && count === 0 && !attachOpen && (
            <div className="v-channel-resource-shelf-empty" data-role="channel-resource-empty">
              {canManage ? (
                <>
                  <span>No shared materials in {channelName ? `#${channelName}` : "this channel"} yet.</span>
                  <button type="button" data-role="channel-resource-empty-attach" onClick={openAttach}>
                    <Plus size={13} strokeWidth={2} aria-hidden="true" /> Attach from library
                  </button>
                </>
              ) : (
                <span>No shared materials in this channel yet.</span>
              )}
            </div>
          )}

          {status === "ready" && count > 0 && (
            <ul className="v-channel-resource-shelf-list" data-role="channel-resource-list">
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
                    className="v-channel-resource-card"
                    data-role="channel-resource-card"
                    data-resource-id={String(resource.id || "")}
                    data-resource-type={type}
                    data-pinned={link.pinned ? "true" : "false"}
                  >
                    <span className="v-channel-resource-card-icon" aria-hidden="true"><Icon size={16} strokeWidth={2} /></span>
                    <div className="v-channel-resource-card-main">
                      <button
                        type="button"
                        className="v-channel-resource-card-title"
                        data-role="channel-resource-open"
                        onClick={() => openResource(entry)}
                        disabled={target.kind === "none" || busyId === `open-${resource.id}`}
                        title={resource.title || "Untitled resource"}
                      >
                        {resource.title || "Untitled resource"}
                        {(target.kind === "url" || target.kind === "access") && (
                          busyId === `open-${resource.id}`
                            ? null
                            : <ExternalLink size={12} strokeWidth={2} aria-hidden="true" />
                        )}
                      </button>
                      <span className="v-channel-resource-card-meta">
                        <span className="v-channel-resource-tag">{TYPE_LABELS[type] || type}</span>
                        <span className="v-channel-resource-tag">{VISIBILITY_LABELS[resource.visibility] || resource.visibility || "Members"}</span>
                        {fileBacked && (
                          <span
                            className="v-channel-resource-tag is-file"
                            data-role="channel-resource-file-tag"
                            data-access-mode={target.accessMode === "private" ? "private" : "public"}
                          >
                            {target.accessMode === "private" ? "private file" : "public file"}
                          </span>
                        )}
                        {link.label && <span className="v-channel-resource-tag">{link.label}</span>}
                      </span>
                      {type === "link" && resource.url && (
                        <span className="v-channel-resource-card-sub">{urlHost(resource.url)}</span>
                      )}
                      {type !== "link" && (resource.description || link.note) && !expanded && (
                        <span className="v-channel-resource-card-sub">{link.note || resource.description}</span>
                      )}
                      {type === "text" && expanded && (
                        <p className="v-channel-resource-card-body" data-role="channel-resource-text-body">
                          {target.body || resource.description || "No content."}
                        </p>
                      )}
                    </div>
                    <div className="v-channel-resource-card-actions">
                      <button
                        type="button"
                        className="v-channel-resource-card-report"
                        data-role="channel-resource-report"
                        onClick={() => reportResource(entry)}
                        title="Report this resource to the verse moderators"
                        aria-label="Report this resource"
                      >
                        <Flag size={13} strokeWidth={2} aria-hidden="true" />
                      </button>
                      {canManage && (
                        <button
                          type="button"
                          className="v-channel-resource-card-detach"
                          data-role="channel-resource-detach"
                          onClick={() => detach(entry)}
                          disabled={busyId === `detach-${link.id}`}
                          title="Remove from this channel"
                          aria-label="Remove from this channel"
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

          {hasFile && (status === "ready") && count > 0 && (
            <div className="v-channel-resource-shelf-filewarn" data-role="channel-resource-file-warning" title={PUBLIC_FILE_WARNING}>
              {RUNTIME_FILE_WARNING}
            </div>
          )}

          {canManage && attachOpen && (
            <div className="v-channel-resource-attach" data-role="channel-resource-attach-panel">
              <div className="v-channel-resource-attach-head">
                <div className="v-channel-resource-attach-tabs">
                  <button
                    type="button"
                    className={attachMode === "library" ? "is-active" : ""}
                    data-role="channel-resource-attach-tab-library"
                    onClick={() => { setAttachMode("library"); setActionError(""); }}
                  >
                    From library
                  </button>
                  <button
                    type="button"
                    className={attachMode === "newLink" ? "is-active" : ""}
                    data-role="channel-resource-attach-tab-newlink"
                    onClick={() => { setAttachMode("newLink"); setActionError(""); }}
                  >
                    New link
                  </button>
                </div>
                <button
                  type="button"
                  className="v-channel-resource-shelf-iconbtn ghost"
                  onClick={() => setAttachOpen(false)}
                  aria-label="Close attach panel"
                >
                  <X size={14} strokeWidth={2} aria-hidden="true" />
                </button>
              </div>

              {attachMode === "library" && (
                <div className="v-channel-resource-attach-library" data-role="channel-resource-attach-library">
                  {libraryStatus === "loading" && <div className="v-channel-resource-shelf-state">Loading library…</div>}
                  {libraryStatus === "ready" && attachable.length === 0 && (
                    <div className="v-channel-resource-shelf-state" data-role="channel-resource-attach-empty">
                      {library.length === 0
                        ? "No resources in the Verse library yet. Create one with “New link” or in Manage."
                        : "Every library resource is already attached to this channel."}
                    </div>
                  )}
                  {libraryStatus === "ready" && attachable.map((resource) => {
                    const type = resourceType(resource);
                    const Icon = iconForType(type);
                    return (
                      <button
                        key={resource.id}
                        type="button"
                        className="v-channel-resource-attach-row"
                        data-role="channel-resource-attach-row"
                        data-resource-id={String(resource.id)}
                        onClick={() => attachFromLibrary(resource)}
                        disabled={busyId === `attach-${resource.id}`}
                      >
                        <span className="v-channel-resource-card-icon" aria-hidden="true"><Icon size={15} strokeWidth={2} /></span>
                        <span className="v-channel-resource-attach-row-main">
                          <strong>{resource.title || "Untitled resource"}</strong>
                          <span>{TYPE_LABELS[type] || type} · {VISIBILITY_LABELS[resource.visibility] || resource.visibility || "Members"}</span>
                        </span>
                        <span className="v-channel-resource-attach-row-add"><Plus size={14} strokeWidth={2} aria-hidden="true" /></span>
                      </button>
                    );
                  })}
                </div>
              )}

              {attachMode === "newLink" && (
                <form className="v-channel-resource-attach-form" data-role="channel-resource-newlink-form" onSubmit={createAndAttachLink}>
                  <input
                    className="v-channel-resource-attach-input"
                    data-role="channel-resource-newlink-title"
                    placeholder="Title"
                    value={newLink.title}
                    maxLength={200}
                    onChange={(e) => setNewLink((p) => ({ ...p, title: e.target.value }))}
                    disabled={busyId === "create-link"}
                  />
                  <input
                    className="v-channel-resource-attach-input"
                    data-role="channel-resource-newlink-url"
                    placeholder="https://…"
                    value={newLink.url}
                    maxLength={2000}
                    onChange={(e) => setNewLink((p) => ({ ...p, url: e.target.value }))}
                    disabled={busyId === "create-link"}
                  />
                  <button type="submit" className="v-channel-resource-shelf-iconbtn" data-role="channel-resource-newlink-submit" disabled={busyId === "create-link"}>
                    {busyId === "create-link" ? "Adding…" : "Add link to channel"}
                  </button>
                </form>
              )}

              {actionError && <div className="v-channel-resource-shelf-error" data-role="channel-resource-action-error">{actionError}</div>}
            </div>
          )}

          {actionError && !attachOpen && (
            <div className="v-channel-resource-shelf-error" data-role="channel-resource-action-error">{actionError}</div>
          )}
        </div>
      )}
    </section>
  );
}

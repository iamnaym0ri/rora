// Channel Hub Switchboard — Material surface (Phase 4A-R3A presentation, R5B live).
//
// Material is Resource Core items placed at the exact Verse/room/channel scope —
// not an attachment gallery, generic file browser, or second Resource system. It
// never renders or retains a URL, bucket, storage key, or access-policy internal.
// A deliberate open routes the server-issued typed target to the existing
// Resource Core open owner; it never navigates a projected URL.

import { FileText, Image as ImageIcon, Link2, FileType2, StickyNote } from "lucide-react";
import SwitchboardControl from "./SwitchboardControl.jsx";
import { MonoTag } from "./switchboardBits.jsx";
import { makeIntent, INTENT, normalizeControl } from "./switchboardViewModel.js";
import { deriveMaterialView, CONTEXT_VIEW_STATUS } from "./contextPresentationAdapter.js";
import {
  ContextSkeleton,
  ContextEmpty,
  ContextNotice,
  ContextOffline,
  ContextStaleBanner,
  ContextLoadMore,
} from "./SwitchboardContextStates.jsx";

const KIND_ICON = { image: ImageIcon, link: Link2, file: FileText, text: StickyNote, pdf: FileType2 };
const PLACEMENT_LABEL = { channel: "In channel", verse: "Verse-wide" };

function MaterialRow({ resource, onAction }) {
  const Ico = KIND_ICON[resource.kind] || FileText;
  const inner = (
    <>
      <span className="sbw-material-glyph"><Ico size={16} strokeWidth={2} aria-hidden="true" /></span>
      <span className="sbw-material-meta">
        <span className="sbw-material-title">{resource.title}</span>
        <span className="sbw-material-tags">
          <MonoTag tone="mute">{resource.mediaType || resource.kind}</MonoTag>
          {resource.placementScope && (
            <MonoTag tone="iris" className="sbw-material-place">{PLACEMENT_LABEL[resource.placementScope]}</MonoTag>
          )}
        </span>
      </span>
    </>
  );

  if (resource.openIntent) {
    return (
      <li className="sbw-material-row">
        <button
          type="button"
          className="sbw-material-btn"
          aria-label={`Open material: ${resource.title}`}
          onClick={() => onAction && onAction(resource.openIntent)}
        >
          {inner}
        </button>
      </li>
    );
  }
  // Unavailable target → inert, intelligible, and not clickable.
  return (
    <li className="sbw-material-row">
      <div className="sbw-material-btn sbw-material-static" aria-label={`${resource.title} — unavailable`}>
        {inner}
        <span className="sbw-material-inert">Unavailable</span>
      </div>
    </li>
  );
}

function MaterialLive({ pane, onAction, onAppend, onRetry }) {
  const view = deriveMaterialView(pane);

  if (view.initialLoading) return <ContextSkeleton rows={5} label="Loading material…" />;
  if (view.denied) return <ContextNotice httpStatus={view.httpStatus} />;
  if (!view.hasData) {
    if (view.status === CONTEXT_VIEW_STATUS.OFFLINE) return <ContextOffline />;
    if (view.status === CONTEXT_VIEW_STATUS.UNAVAILABLE) {
      return <ContextNotice httpStatus={view.httpStatus} onRetry={onRetry} />;
    }
    return <ContextEmpty>No material placed in this channel yet.</ContextEmpty>;
  }
  if (view.resources.length === 0) return <ContextEmpty>No material placed in this channel yet.</ContextEmpty>;

  const stale = view.status === CONTEXT_VIEW_STATUS.STALE || view.status === CONTEXT_VIEW_STATUS.OFFLINE;

  return (
    <div className="sbw-material">
      {stale && <ContextStaleBanner rateLimited={view.rateLimited} onRetry={view.retriable ? onRetry : null} />}
      <ul className="sbw-material-list">
        {view.resources.map((resource) => (
          <MaterialRow key={resource.resourceId} resource={resource} onAction={onAction} />
        ))}
      </ul>
      {view.nextCursor && (
        <ContextLoadMore onClick={onAppend} appending={view.appending} label="Load more material" />
      )}
    </div>
  );
}

export default function SwitchboardMaterialView({ material, pane, verseId, onIntent, onAction, onAppend, onRetry }) {
  // R5B live path.
  if (pane) return <MaterialLive pane={pane} onAction={onAction} onAppend={onAppend} onRetry={onRetry} />;

  // Legacy R3 standalone-harness path (material envelope).
  const resources = Array.isArray(material?.resources) ? material.resources : [];
  const controls = Array.isArray(material?.controls) ? material.controls.map(normalizeControl).filter(Boolean) : [];
  if (resources.length === 0) {
    return <p className="sbw-context-empty">No material placed in this channel yet.</p>;
  }
  return (
    <div className="sbw-material">
      <ul className="sbw-material-list">
        {resources.map((r) => {
          const Ico = KIND_ICON[r.kind] || FileText;
          return (
            <li key={r.resourceId} className="sbw-material-row">
              <button
                type="button"
                className="sbw-material-btn"
                aria-label={`Open material: ${r.title}`}
                onClick={() => onIntent && onIntent(makeIntent(INTENT.OPEN_RESOURCE, { verseId, resourceId: r.resourceId }))}
              >
                <span className="sbw-material-glyph"><Ico size={16} strokeWidth={2} aria-hidden="true" /></span>
                <span className="sbw-material-meta">
                  <span className="sbw-material-title">{r.title}</span>
                  <MonoTag tone="mute">{r.mediaType || r.kind}</MonoTag>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      {controls.length > 0 && (
        <div className="sbw-material-controls">
          {controls.map((c, i) => (
            <SwitchboardControl key={c.id || i} control={c} onIntent={onIntent} variant="chip" />
          ))}
        </div>
      )}
    </div>
  );
}

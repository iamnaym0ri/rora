// Channel Hub Switchboard — Reference surface (Phase 4A-R3A presentation, R5B live).
//
// Reference is the existing pin system (message / note / rule) — not a general
// knowledge database and not Resource Core. Pins stay visibly distinct from
// Material and ordinary messages. Missing / deleted / moderated / foreign-scope
// targets are authorless restricted tombstones: no original text, no author, no
// reason, no working open action. Opening routes the server-issued typed target
// to the existing pinned/reference owner.

import { Pin, StickyNote, Scale, ShieldOff, BookMarked, ScrollText } from "lucide-react";
import { MonoTag } from "./switchboardBits.jsx";
import { makeIntent, INTENT } from "./switchboardViewModel.js";
import { deriveReferenceView, CONTEXT_VIEW_STATUS } from "./contextPresentationAdapter.js";
import {
  ContextSkeleton,
  ContextEmpty,
  ContextNotice,
  ContextOffline,
  ContextStaleBanner,
  ContextLoadMore,
} from "./SwitchboardContextStates.jsx";

const KIND = {
  message: { icon: Pin, label: "Pin" },
  note: { icon: StickyNote, label: "Note" },
  rule: { icon: Scale, label: "Rule" },
};
// Legacy R3 kinds retained for the standalone harness.
const LEGACY_KIND = {
  message: { icon: Pin, label: "Pin" },
  resource: { icon: BookMarked, label: "Resource" },
  rule: { icon: Scale, label: "Rule" },
  policy: { icon: ScrollText, label: "Policy" },
};

function ReferenceRow({ reference, onAction }) {
  const restricted = reference.state === "restricted";
  const meta = restricted ? { icon: ShieldOff, label: "Restricted" } : (KIND[reference.kind] || KIND.message);
  const Ico = meta.icon;

  const inner = (
    <>
      <span className={`sbw-refer-glyph${restricted ? " sbw-refer-glyph-restricted" : ""}`}>
        <Ico size={15} strokeWidth={2} aria-hidden="true" />
      </span>
      <span className="sbw-refer-meta">
        <span className="sbw-refer-top">
          <MonoTag tone={restricted ? "mute" : "iris"}>{meta.label}</MonoTag>
          <span className="sbw-refer-label">{reference.label}</span>
        </span>
        {reference.safeExcerpt && <span className="sbw-refer-excerpt">{reference.safeExcerpt}</span>}
        {restricted && <span className="sbw-refer-tombstone">This reference is no longer available.</span>}
      </span>
    </>
  );

  if (!restricted && reference.openIntent) {
    return (
      <li className="sbw-refer-row">
        <button
          type="button"
          className="sbw-refer-btn"
          aria-label={`Open ${meta.label.toLowerCase()}: ${reference.label}`}
          onClick={() => onAction && onAction(reference.openIntent)}
        >
          {inner}
        </button>
      </li>
    );
  }
  return (
    <li className="sbw-refer-row">
      <div
        className="sbw-refer-btn sbw-refer-static"
        aria-label={restricted ? `Restricted reference: ${reference.label}, unavailable` : `${meta.label}: ${reference.label}`}
      >
        {inner}
      </div>
    </li>
  );
}

function ReferenceLive({ pane, onAction, onAppend, onRetry }) {
  const view = deriveReferenceView(pane);

  if (view.initialLoading) return <ContextSkeleton rows={5} label="Loading references…" />;
  if (view.denied) return <ContextNotice httpStatus={view.httpStatus} />;
  if (!view.hasData) {
    if (view.status === CONTEXT_VIEW_STATUS.OFFLINE) return <ContextOffline />;
    if (view.status === CONTEXT_VIEW_STATUS.UNAVAILABLE) {
      return <ContextNotice httpStatus={view.httpStatus} onRetry={onRetry} />;
    }
    return <ContextEmpty>No pins or references here yet.</ContextEmpty>;
  }
  if (view.references.length === 0) return <ContextEmpty>No pins or references here yet.</ContextEmpty>;

  const stale = view.status === CONTEXT_VIEW_STATUS.STALE || view.status === CONTEXT_VIEW_STATUS.OFFLINE;

  return (
    <div className="sbw-refer">
      {stale && <ContextStaleBanner rateLimited={view.rateLimited} onRetry={view.retriable ? onRetry : null} />}
      <ul className="sbw-refer-list">
        {view.references.map((reference) => (
          <ReferenceRow key={reference.id} reference={reference} onAction={onAction} />
        ))}
      </ul>
      {view.nextCursor && (
        <ContextLoadMore onClick={onAppend} appending={view.appending} label="Load more references" />
      )}
    </div>
  );
}

export default function SwitchboardReferenceView({ references, pane, verseId, onIntent, onAction, onAppend, onRetry }) {
  // R5B live path.
  if (pane) return <ReferenceLive pane={pane} onAction={onAction} onAppend={onAppend} onRetry={onRetry} />;

  // Legacy R3 standalone-harness path (references envelope).
  const list = Array.isArray(references?.references) ? references.references : [];
  const roomId = references?.roomId;
  const channelId = references?.channelId;
  if (list.length === 0) {
    return <p className="sbw-context-empty">No pins or references here yet.</p>;
  }
  return (
    <ul className="sbw-refer-list">
      {list.map((ref) => {
        const meta = LEGACY_KIND[ref.kind] || LEGACY_KIND.message;
        const Ico = meta.icon;
        return (
          <li key={ref.id} className="sbw-refer-row">
            <button
              type="button"
              className="sbw-refer-btn"
              aria-label={`Open ${meta.label.toLowerCase()}: ${ref.label}`}
              onClick={() => onIntent && onIntent(makeIntent(INTENT.OPEN_REFERENCE, { verseId, roomId, channelId }))}
            >
              <span className="sbw-refer-glyph"><Ico size={15} strokeWidth={2} aria-hidden="true" /></span>
              <span className="sbw-refer-meta">
                <span className="sbw-refer-top">
                  <MonoTag tone="iris">{meta.label}</MonoTag>
                  <span className="sbw-refer-label">{ref.label}</span>
                </span>
                {ref.safeExcerpt && <span className="sbw-refer-excerpt">{ref.safeExcerpt}</span>}
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

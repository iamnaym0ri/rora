// Channel Hub Switchboard — shared contextual state primitives (Phase 4A-R5B).
//
// Presentation only. Renders the honest, calm, non-attention-seeking states a
// context concern can be in: first-load skeleton, concern-specific emptiness,
// cleared/denied/unavailable notice, a transient stale banner, and a deliberate
// pagination control. No color-only status: every state carries text/shape.

import { AlertTriangle, RefreshCw, WifiOff } from "lucide-react";
import { contextNoticeForStatus } from "./contextPresentationAdapter.js";
import { SERVICE_COPY } from '../../../../api/servicePresentation.js';

export function ContextSkeleton({ rows = 5, label = "Loading…" }) {
  return (
    <div className="sbw-ctx-skeleton" role="status" aria-live="polite" aria-busy="true">
      <span className="sbw-visually-hidden">{label}</span>
      {Array.from({ length: rows }).map((_, index) => (
        <span key={index} className="sbw-ctx-skeleton-row" aria-hidden="true" />
      ))}
    </div>
  );
}

export function ContextEmpty({ children }) {
  return <p className="sbw-context-empty">{children}</p>;
}

// A cleared/unavailable/denied pane: protected content is gone; only an honest
// message (and an optional bounded retry for transient failures) remains.
export function ContextNotice({ httpStatus = null, onRetry = null, retryLabel = "Try again" }) {
  const notice = contextNoticeForStatus(httpStatus);
  const Icon = notice.tone === "unavailable" || notice.tone === "retry" ? AlertTriangle : WifiOff;
  return (
    <div className={`sbw-ctx-notice sbw-ctx-notice-${notice.tone}`} role="status" aria-live="polite">
      <span className="sbw-ctx-notice-glyph" aria-hidden="true">
        <Icon size={16} strokeWidth={2} />
      </span>
      <span className="sbw-ctx-notice-copy">
        <span className="sbw-ctx-notice-title">{notice.title}</span>
        <span className="sbw-ctx-notice-body">{notice.body}</span>
      </span>
      {typeof onRetry === "function" && (
        <button type="button" className="sbw-ctx-retry" onClick={onRetry}>
          <RefreshCw size={13} strokeWidth={2} aria-hidden="true" />
          <span>{retryLabel}</span>
        </button>
      )}
    </div>
  );
}

export function ContextOffline() {
  return (
    <div className="sbw-ctx-notice sbw-ctx-notice-offline" role="status" aria-live="polite">
      <span className="sbw-ctx-notice-glyph" aria-hidden="true"><AlertTriangle size={16} strokeWidth={2} /></span>
      <span className="sbw-ctx-notice-copy">
        <span className="sbw-ctx-notice-title">{SERVICE_COPY.uncertain.title}</span>
        <span className="sbw-ctx-notice-body">{SERVICE_COPY.uncertain.body}</span>
      </span>
    </div>
  );
}

// Transient failure while same-scope rows are still shown: keep the rows, mark
// them stale, and offer one manual retry (never a countdown / hot loop).
export function ContextStaleBanner({ rateLimited = false, onRetry = null }) {
  return (
    <div className="sbw-ctx-stale" role="status" aria-live="polite">
      <span className="sbw-ctx-stale-dot" aria-hidden="true" />
      <span className="sbw-ctx-stale-text">
        {rateLimited
          ? "Refreshing too often — showing the last loaded view."
          : "Showing the last loaded view — couldn't refresh just now."}
      </span>
      {typeof onRetry === "function" && (
        <button type="button" className="sbw-ctx-stale-retry" onClick={onRetry}>Retry</button>
      )}
    </div>
  );
}

// Deliberate, accessible continuation. Never auto-loads on scroll. Disabled and
// self-describing while an append is in flight.
export function ContextLoadMore({ onClick, appending = false, label = "Load more" }) {
  return (
    <div className="sbw-ctx-more">
      <button
        type="button"
        className="sbw-ctx-more-btn"
        onClick={onClick}
        disabled={appending}
        aria-disabled={appending || undefined}
      >
        {appending ? "Loading…" : label}
      </button>
    </div>
  );
}

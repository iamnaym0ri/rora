// Channel Hub Switchboard — honest status / freshness / failure (Phase 4A-R3A).
//
// Calm and truthful. R3A does NOT perform HTTP handling, polling, or retry — it
// only renders exact presentational variants R3B can map real transport onto.
// A 503 never triggers or suggests a per-card fallback (the wall is one
// aggregate read). Empty/error states are never attention-begging.
//
// Non-color pairing: every state carries an icon + text label. Live regions
// announce reconnect (polite) and blocking failure (assertive).

import { WifiOff, Clock, AlertTriangle, ShieldAlert, RefreshCw } from "lucide-react";
import { NETWORK_STATE, httpErrorPresentation, formatActivityTime } from "./switchboardViewModel.js";

const FALLBACK_TEXT = {
  archived_target: "That channel was archived. You're back on The Floor.",
  cross_verse_target: "That link points outside this Verse. You're back on The Floor.",
  private_denied: "That channel isn't available to you. You're back on The Floor.",
  target_unavailable: "That channel isn't available. You're back on The Floor.",
  invalid_id: "That link was invalid. You're back on The Floor.",
  missing_target: "That channel could not be found. You're back on The Floor.",
  resume_invalid: "Your last channel is no longer available. You're back on The Floor.",
};

function content({ network, fallbackReason, generatedAt, nowMs }) {
  const httpError = network?.httpError;
  if (httpError && httpError.status) {
    const p = httpErrorPresentation(httpError.status);
    const icon = p.tone === "denied" || p.tone === "recipe" ? ShieldAlert : p.tone === "retry" ? RefreshCw : AlertTriangle;
    return { icon, tone: p.tone, title: p.title, body: p.body, live: p.tone === "unavailable" || p.tone === "denied" ? "assertive" : "polite" };
  }
  switch (network?.state) {
    case NETWORK_STATE.STALE:
      return {
        icon: Clock,
        tone: "stale",
        title: "Showing a saved view",
        body: generatedAt ? `Last refreshed ${formatActivityTime(generatedAt, nowMs)}. Presence may be out of date.` : "This view may be a little out of date.",
        live: "polite",
      };
    case NETWORK_STATE.OFFLINE:
      return { icon: WifiOff, tone: "offline", title: "You're offline", body: "Showing a cached view. Sending is unavailable until you reconnect.", live: "polite" };
    case NETWORK_STATE.RECOVERABLE_ERROR:
      return { icon: AlertTriangle, tone: "error", title: "Couldn't refresh the wall", body: "The community summary didn't load. It will refresh when the connection recovers.", live: "assertive" };
    case NETWORK_STATE.TYPED_DENIAL:
      return { icon: ShieldAlert, tone: "denied", title: "Channel unavailable", body: FALLBACK_TEXT[fallbackReason] || "That channel isn't available to you. You're back on The Floor.", live: "polite" };
    default:
      return null;
  }
}

export default function SwitchboardStatus({
  network,
  fallbackReason = null,
  generatedAt = null,
  nowMs = null,
  variant = "banner",
  reconnecting = false,
}) {
  const c = content({ network, fallbackReason, generatedAt, nowMs });

  // Always-present live regions so async state changes are announced even when
  // no visible banner is showing at mount.
  const liveRegions = (
    <>
      <div className="sbw-visually-hidden" role="status" aria-live="polite">
        {reconnecting ? "Reconnecting…" : ""}
      </div>
      <div className="sbw-visually-hidden" role="alert" aria-live="assertive">
        {c && c.live === "assertive" ? `${c.title}. ${c.body}` : ""}
      </div>
    </>
  );

  if (!c) return liveRegions;

  const Icon = c.icon;
  return (
    <div className={`sbw-status sbw-status-${variant} sbw-status-${c.tone}`} role="note">
      <Icon className="sbw-status-icon" size={variant === "panel" ? 22 : 16} strokeWidth={2} aria-hidden="true" />
      <div className="sbw-status-text">
        <p className="sbw-status-title">{c.title}</p>
        <p className="sbw-status-body">{c.body}</p>
      </div>
      {liveRegions}
    </div>
  );
}

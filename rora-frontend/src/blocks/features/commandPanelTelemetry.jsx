const VALUE_REASON_COPY = Object.freeze({
  read_failed: "The source could not be read right now.",
  dependency_down: "A required dependency is unavailable.",
  backend_missing: "This source is not installed in this environment.",
  not_computed: "This value has not been computed yet.",
  invalid_telemetry_scope: "This Verse has no valid telemetry scope.",
  recipe_declares_no_such_entity: "This recipe does not declare this value.",
  no_such_entity: "This recipe does not declare this value.",
  never_reported: "No retained observation is available for this signal; it cannot be treated as healthy.",
  never_reported_in_window: "No observation was recorded for this signal in the selected window.",
  no_successful_write: "Writes were observed, but none succeeded in retained history.",
  platform_heartbeat_not_installed: "A trusted platform heartbeat store is not installed, so quiet time cannot prove telemetry coverage.",
});

export function telemetryEnvelopeState(envelope) {
  if (!envelope || typeof envelope !== "object") return "unavailable";
  if (envelope.state === "ok") return "ok";
  if (envelope.state === "not_applicable") return "not_applicable";
  return "unavailable";
}

export function telemetryReason(envelope) {
  const reason = envelope?.reason;
  return VALUE_REASON_COPY[reason] || (typeof reason === "string" && reason.trim()
    ? reason.replaceAll("_", " ")
    : "This value is unavailable right now.");
}

function formatNumber(value) {
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) return "—";
  try {
    return new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 }).format(numeric);
  } catch {
    return String(numeric);
  }
}

function formatTimestamp(value) {
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) return "—";
  if (numeric === 0) return "No activity yet";
  const date = new Date(numeric);
  if (Number.isNaN(date.getTime())) return "—";
  try {
    return date.toLocaleString(undefined, {
      year: "numeric",
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
    });
  } catch {
    return date.toISOString();
  }
}

export function formatTelemetryValue(envelope, { kind = "gauge" } = {}) {
  if (telemetryEnvelopeState(envelope) !== "ok") return "—";
  return kind === "timestamp" ? formatTimestamp(envelope.value) : formatNumber(envelope.value);
}

export function TelemetryValue({ envelope, kind = "gauge", compact = false, hideNotApplicable = true }) {
  const state = telemetryEnvelopeState(envelope);
  if (state === "not_applicable" && hideNotApplicable) return null;
  const reason = state === "ok" ? null : telemetryReason(envelope);
  return (
    <span
      className={`v-command-panel-telemetry-value is-${state}${compact ? " is-compact" : ""}`}
      data-role="telemetry-value"
      data-value-state={state}
      title={reason || undefined}
    >
      <span className="v-command-panel-telemetry-number">
        {state === "ok" ? formatTelemetryValue(envelope, { kind }) : (state === "not_applicable" ? "n/a" : "Unavailable")}
      </span>
      {reason && <span className="v-command-panel-telemetry-reason">{reason}</span>}
    </span>
  );
}

export function TelemetryReadState({ status, error, onRetry, label = "telemetry" }) {
  if (status === "loading") {
    return <div className="v-command-panel-insights-state" data-role="telemetry-loading">Loading {label}…</div>;
  }
  if (status !== "error") return null;
  return (
    <div
      className="v-command-panel-insights-state is-unavailable"
      data-role="telemetry-read-unavailable"
      data-value-state="unavailable"
    >
      <strong>Unavailable</strong>
      <span>{error?.message || "Telemetry could not be read right now."}</span>
      {typeof onRetry === "function" && (
        <button type="button" className="v-command-panel-insights-retry" onClick={onRetry}>Retry</button>
      )}
    </div>
  );
}

export function TelemetryAvailabilityState({ telemetry, onRetry, label = "Telemetry" }) {
  if (telemetry?.available !== false) return null;
  return (
    <div
      className="v-command-panel-insights-state is-unavailable"
      data-role="telemetry-source-unavailable"
      data-value-state="unavailable"
    >
      <strong>{label} unavailable</strong>
      <span>{telemetryReason({ state: "unavailable", reason: telemetry?.reason })}</span>
      {typeof onRetry === "function" && (
        <button type="button" className="v-command-panel-insights-retry" onClick={onRetry}>Retry</button>
      )}
    </div>
  );
}

export function HistoryPresence({ historyStartsAt, children }) {
  if (!historyStartsAt) {
    return (
      <div
        className="v-command-panel-history-empty"
        data-role="telemetry-no-history"
        data-history-state="none"
      >
        <strong>No history yet</strong>
        <span>History begins after this Verse records its first post-cutover observation.</span>
      </div>
    );
  }
  const date = new Date(historyStartsAt);
  const readable = Number.isNaN(date.getTime()) ? null : date.toLocaleString();
  return (
    <div className="v-command-panel-history" data-role="telemetry-history" data-history-state="available">
      <div className="v-command-panel-history-since">
        {readable ? `History since ${readable}` : "Recorded history"}
      </div>
      {children}
    </div>
  );
}

import { RotateCcw } from 'lucide-react';
// ── NAMING AND TONE PASS — the four kinds of nothing, in the DOM ────────────
//
// Every phase enforced that a failed read never renders as a zero and that the
// four kinds of silence stay distinguishable. They stayed distinguishable in the
// PAYLOAD — `reason` has always carried which one it is. They did not stay
// distinguishable on SCREEN: `telemetryEnvelopeState` folds everything that is
// not `ok` or `not_applicable` into one `unavailable`, that word is the only one
// rendered, and the CSS paints it pink. So a brand-new Verse that has simply not
// recorded anything yet was indistinguishable, in words and in colour, from a
// Verse whose database was refusing to answer.
//
// `TONE` is that missing distinction, derived from the reason the payload
// already sends. It is ADDITIVE: `data-value-state` keeps its exact three values
// and its exact meaning, because the three-state rule is a prior guarantee and
// other surfaces key off it. Tone changes how a state is SAID and PAINTED, never
// what it claims.
export const TELEMETRY_TONE = Object.freeze({
  OK: "ok",
  /** Nothing has been recorded yet. Expected, unremarkable, not a problem. */
  PENDING: "pending",
  /** This does not exist or is not switched on here. Neutral, not a problem. */
  NOT_HERE: "not_here",
  /** We tried to read it and could not. The only one that is a problem. */
  FAILED: "failed",
});

const REASON_TONE = Object.freeze({
  read_failed: TELEMETRY_TONE.FAILED,
  dependency_down: TELEMETRY_TONE.FAILED,

  not_computed: TELEMETRY_TONE.PENDING,
  never_reported: TELEMETRY_TONE.PENDING,
  never_reported_in_window: TELEMETRY_TONE.PENDING,
  no_successful_write: TELEMETRY_TONE.PENDING,
  no_latency_observed: TELEMETRY_TONE.PENDING,
  insufficient_history: TELEMETRY_TONE.PENDING,

  backend_missing: TELEMETRY_TONE.NOT_HERE,
  invalid_telemetry_scope: TELEMETRY_TONE.NOT_HERE,
  recipe_declares_no_such_entity: TELEMETRY_TONE.NOT_HERE,
  no_such_entity: TELEMETRY_TONE.NOT_HERE,
  platform_heartbeat_not_installed: TELEMETRY_TONE.NOT_HERE,
  write_probe_not_authorized: TELEMETRY_TONE.NOT_HERE,
  not_probed: TELEMETRY_TONE.NOT_HERE,
  probe_binding_undeclared: TELEMETRY_TONE.NOT_HERE,

  // The heartbeat and probe planes have their own reason vocabularies and they
  // reach exactly the same value renderer. Without these, a brand-new Verse
  // rendered `Couldn't read` over the coverage number when the truth is that the
  // heartbeat is younger than the window — the heartbeat's own youth shown as an
  // outage, which is the thing `STARTED_AFTER_WINDOW` was invented to avoid.
  platform_heartbeat_never_reported: TELEMETRY_TONE.PENDING,
  platform_heartbeat_started_after_window: TELEMETRY_TONE.PENDING,
  platform_heartbeat_read_failed: TELEMETRY_TONE.FAILED,
  probe_never_ran: TELEMETRY_TONE.PENDING,
  probe_observation_stale: TELEMETRY_TONE.PENDING,
  probe_read_failed: TELEMETRY_TONE.FAILED,

  // Three more the coverage plane can emit. None is a failure of this Verse:
  // two are the window being unusable, and the third is a truncated read, which
  // 7.1 deliberately treats as a failed read rather than a smaller one — so it
  // is the only one of the three that is FAILED.
  window_shorter_than_cadence: TELEMETRY_TONE.PENDING,
  coverage_window_unresolved: TELEMETRY_TONE.PENDING,
  coverage_window_exceeds_read_limit: TELEMETRY_TONE.FAILED,
});

// The short word that stands in place of a number. One per tone, so a person
// can tell the four apart at a glance without reading the sentence under it.
const TONE_WORD = Object.freeze({
  [TELEMETRY_TONE.PENDING]: "Nothing yet",
  [TELEMETRY_TONE.NOT_HERE]: "Not here",
  [TELEMETRY_TONE.FAILED]: "Couldn't read",
});

// The sentence beside it. Plain language, and no weaker or stronger than the
// reason it is translating — `no_successful_write` still says that writes were
// attempted and none has succeeded, because that is what the data supports.
const VALUE_REASON_COPY = Object.freeze({
  read_failed: "This could not be read just now. Refresh may resolve it.",
  dependency_down: "Something this depends on isn't answering at the moment.",
  backend_missing: "This isn't switched on for this Verse.",
  not_computed: "Nothing recorded yet. This fills in once your Verse has some activity.",
  invalid_telemetry_scope: "This Verse isn't set up to record activity yet.",
  recipe_declares_no_such_entity: "This kind of Verse doesn't have that.",
  no_such_entity: "This kind of Verse doesn't have that.",
  never_reported: "Nothing has been recorded for this yet, so there's nothing to judge it by.",
  never_reported_in_window: "Nothing was recorded in the time range you picked. Try a longer one.",
  no_successful_write: "Saves were attempted here, but none has succeeded yet in retained history.",
  no_latency_observed: "Nothing was timed in this hour.",
  platform_heartbeat_not_installed: "Nothing is recording check-ins, so a quiet hour cannot be distinguished from an unwatched one.",

  platform_heartbeat_never_reported: "Nothing has checked in yet, so monitoring coverage cannot be confirmed.",
  platform_heartbeat_started_after_window: "Records begin part-way through this period, so the earlier part is unconfirmed.",
  platform_heartbeat_read_failed: "Check-in records could not be read just now.",
  probe_never_ran: "This hasn't been checked yet.",
  probe_observation_stale: "The last check is too old to speak for right now.",
  probe_read_failed: "Check results could not be read just now.",
  write_probe_not_authorized: "Saving is not tested on a schedule; write health is observed only when someone saves.",
  probe_binding_undeclared: "Nothing checks this automatically yet.",
  window_shorter_than_cadence: "The period you picked is shorter than the gap between check-ins, so there's nothing to show for it yet.",
  coverage_window_unresolved: "There are no records yet, so there's no period to report on.",
  coverage_window_exceeds_read_limit: "That period is too long to check in one pass. Try a shorter one.",
});

export function telemetryEnvelopeState(envelope) {
  if (!envelope || typeof envelope !== "object") return "unavailable";
  if (envelope.state === "ok") return "ok";
  if (envelope.state === "not_applicable") return "not_applicable";
  return "unavailable";
}

/** Which of the four this is. Derived from the reason; never widens the claim. */
export function telemetryEnvelopeTone(envelope) {
  const state = telemetryEnvelopeState(envelope);
  if (state === "ok") return TELEMETRY_TONE.OK;
  if (state === "not_applicable") return TELEMETRY_TONE.NOT_HERE;
  // An unavailable value with an unrecognised reason is treated as a FAILURE,
  // not as pending. Guessing "nothing yet" about a reason we do not know would
  // quietly reassure someone about a value that may genuinely be broken.
  return REASON_TONE[envelope?.reason] || TELEMETRY_TONE.FAILED;
}

export function telemetryToneWord(envelope) {
  return TONE_WORD[telemetryEnvelopeTone(envelope)] || "Couldn't read";
}

export function telemetryReason(envelope) {
  const reason = envelope?.reason;
  if (VALUE_REASON_COPY[reason]) return VALUE_REASON_COPY[reason];
  // Unknown server keys remain diagnostic data, never product copy.
  return "This could not be read just now.";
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
  const tone = telemetryEnvelopeTone(envelope);
  const reason = state === "ok" ? null : telemetryReason(envelope);
  return (
    <span
      className={`v-command-panel-telemetry-value is-${state} is-tone-${tone}${compact ? " is-compact" : ""}`}
      data-role="telemetry-value"
      data-value-state={state}
      data-value-tone={tone}
      title={reason || undefined}
    >
      <span className="v-command-panel-telemetry-number">
        {state === "ok" ? formatTelemetryValue(envelope, { kind }) : telemetryToneWord(envelope)}
      </span>
      {reason && <span className="v-command-panel-telemetry-reason">{reason}</span>}
    </span>
  );
}

export function TelemetryReadState({ status, error, onRetry, label = "this" }) {
  if (status === "loading") {
    return <div className="v-command-panel-insights-state" data-role="telemetry-loading">Loading {label}…</div>;
  }
  if (status !== "error") return null;
  // A read that ERRORED is genuinely a problem, and this is the one place that
  // should look like one.
  return (
    <div
      className="v-command-panel-insights-state is-unavailable is-tone-failed"
      data-role="telemetry-read-unavailable"
      data-value-state="unavailable"
      data-value-tone={TELEMETRY_TONE.FAILED}
    >
      <strong>Couldn&apos;t load this</strong>
      <span>{error?.reason === 'permission_denied'
        ? "You don't have permission to view this."
        : error?.reason === 'rate_limited' ? 'Please wait a moment, then try again.'
          : 'This information could not be loaded. Try again in a moment.'}</span>
      {typeof onRetry === "function" && (
        <button type="button" className="v-command-panel-insights-retry" onClick={onRetry} aria-label="Try again"><RotateCcw size={18} aria-hidden="true" /></button>
      )}
    </div>
  );
}

export function TelemetryAvailabilityState({ telemetry, onRetry, label = "This" }) {
  if (telemetry?.available !== false) return null;
  // The source SAID it was unavailable, and it said why. A Verse that simply has
  // no telemetry scope yet is not a failure and must not be painted as one, so
  // the heading and the colour both follow the reason rather than the fact that
  // a value is missing.
  const envelope = { state: "unavailable", reason: telemetry?.reason };
  const tone = telemetryEnvelopeTone(envelope);
  const heading = tone === TELEMETRY_TONE.FAILED
    ? `Couldn't load ${String(label).toLowerCase()}`
    : tone === TELEMETRY_TONE.PENDING
      ? "Nothing to show yet"
      : "Not switched on here";
  return (
    <div
      className={`v-command-panel-insights-state is-unavailable is-tone-${tone}`}
      data-role="telemetry-source-unavailable"
      data-value-state="unavailable"
      data-value-tone={tone}
    >
      <strong>{heading}</strong>
      <span>{telemetryReason(envelope)}</span>
      {typeof onRetry === "function" && tone === TELEMETRY_TONE.FAILED && (
        <button type="button" className="v-command-panel-insights-retry" onClick={onRetry} aria-label="Try again"><RotateCcw size={18} aria-hidden="true" /></button>
      )}
    </div>
  );
}

export function HistoryPresence({ historyStartsAt, children }) {
  if (!historyStartsAt) {
    // A new Verse has no history because it is new. That is the expected case,
    // not a fault, and it says when it will change.
    return (
      <div
        className="v-command-panel-history-empty is-tone-pending"
        data-role="telemetry-no-history"
        data-history-state="none"
        data-value-tone={TELEMETRY_TONE.PENDING}
      >
        <strong>Nothing to show over time yet</strong>
        <span>This starts filling in once your Verse has been used for a while. Nothing is wrong.</span>
      </div>
    );
  }
  const date = new Date(historyStartsAt);
  const readable = Number.isNaN(date.getTime()) ? null : date.toLocaleString();
  return (
    <div className="v-command-panel-history" data-role="telemetry-history" data-history-state="available">
      <div className="v-command-panel-history-since">
        {readable ? `Retained since ${readable}` : "Retained history"}
      </div>
      {children}
    </div>
  );
}

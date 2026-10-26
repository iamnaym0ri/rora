import {
  HistoryPresence,
  TelemetryValue,
  telemetryEnvelopeState,
  telemetryEnvelopeTone,
} from "./commandPanelTelemetry.jsx";
import { metricGridStyle } from "./commandPanelMetricGrid.js";

const MAX_POINTS_PER_SIGNAL = 12;
const MAX_COMMAND_BUCKETS = 6;

const HEALTH_TONE = Object.freeze({
  GOOD: "good",
  BAD: "bad",
  NONE: "none",
});

const MEASURE_MEANING = Object.freeze({
  last_successful_write: "When your Verse last saved successfully.",
  failed_writes: "Saves that failed in this period.",
  degraded_reads: "Loads that were slow or incomplete.",
  dependencies_unavailable: "Parts of your Verse that did not answer.",
  slowest_observed_read_hour: "The slowest observed load time in one hour.",
});

const ISSUE_COUNT_MEASURES = new Set([
  "failed_writes",
  "degraded_reads",
  "dependencies_unavailable",
]);

const CLAIM_COPY = Object.freeze({
  dependency_last_observed_unavailable: "A service your Verse needs did not answer the last time it was used.",
  write_failure_rate_elevated: "Save failures are above this Verse’s usual rate.",
  read_degradation_rate_elevated: "Slow or incomplete loads are above this Verse’s usual rate.",
  dependency_probe_unavailable: "An automatic service check did not answer.",
});

const EVIDENCE_LABEL = Object.freeze({
  dependencies_last_observed_unavailable: "Services affected",
  declared_dependencies_failing_a_check: "Checks failing",
  substrates_not_answering: "Services not answering",
  last_observed_at: "Last observed",
  observation_age_seconds: "Age in seconds",
  max_observation_age_seconds: "Maximum trusted age",
  write_observed: "Saves checked",
  write_failed: "Saves failed",
  read_observed: "Loads checked",
  read_degraded: "Loads degraded",
  rate_percent: "Current rate",
  baseline_rate_percent: "Usual rate",
  baseline_days: "History days",
  threshold_rate_percent: "Alert threshold",
});

const COMMAND_FIELD = Object.freeze({
  events: { label: "Commands run", tone: "neutral" },
  completed: { label: "Completed", tone: "positive" },
  succeeded: { label: "Succeeded", tone: "positive" },
  partially_applied: { label: "Partly completed", tone: "negative" },
  failed: { label: "Failed", tone: "negative" },
  unavailable: { label: "Couldn’t run", tone: "negative" },
  cancelled: { label: "Cancelled", tone: "negative" },
});

function envelopeNumber(envelope) {
  const value = Number(envelope?.value);
  return envelope?.state === "ok" && Number.isFinite(value) ? value : null;
}

function unavailableHealthTone(envelope) {
  return telemetryEnvelopeTone(envelope) === "failed" ? HEALTH_TONE.BAD : HEALTH_TONE.NONE;
}

function measureHealthTone(measure) {
  const value = envelopeNumber(measure?.envelope);
  if (value == null) return unavailableHealthTone(measure?.envelope);
  if (ISSUE_COUNT_MEASURES.has(measure.key)) return value > 0 ? HEALTH_TONE.BAD : HEALTH_TONE.GOOD;
  if (measure.key === "last_successful_write") return value > 0 ? HEALTH_TONE.GOOD : HEALTH_TONE.NONE;
  return HEALTH_TONE.NONE;
}

function measureSummary(measure, tone) {
  if (telemetryEnvelopeState(measure?.envelope) !== "ok") {
    return tone === HEALTH_TONE.BAD
      ? "This reading could not be loaded. Refresh and try again."
      : "No activity has produced this value yet.";
  }
  return MEASURE_MEANING[measure.key] || "What was recorded for this Verse.";
}

function coverageHealthTone(coverage) {
  if (telemetryEnvelopeState(coverage?.envelope) !== "ok") return unavailableHealthTone(coverage?.envelope);
  return coverage?.attestation === "complete" ? HEALTH_TONE.GOOD : HEALTH_TONE.BAD;
}

function probeHealthTone(signal) {
  if (["unavailable", "degraded"].includes(signal?.substrateState)) return HEALTH_TONE.BAD;
  if (["stale", "read_failed"].includes(signal?.freshness)) return HEALTH_TONE.BAD;
  if (signal?.freshness === "fresh" && signal?.substrateState === "available") return HEALTH_TONE.GOOD;
  return HEALTH_TONE.NONE;
}

function probeSummary(signal) {
  if (signal?.substrateState === "available") return "The latest automatic check answered.";
  if (signal?.substrateState === "degraded") return "The latest automatic check was slow.";
  if (signal?.substrateState === "unavailable") return "The latest automatic check did not answer.";
  if (signal?.freshness === "stale") return "The last result is too old to trust.";
  if (signal?.freshness === "read_failed") return "The latest result could not be read.";
  if (signal?.freshness === "not_probed") return "Checked only when someone uses this feature.";
  return "Waiting for the first automatic check.";
}

function claimStatusTone(status, count) {
  if (count > 0 || status === "read_failed") return HEALTH_TONE.BAD;
  if (status === "nothing_unusual") return HEALTH_TONE.GOOD;
  return HEALTH_TONE.NONE;
}

function claimStatusLabel(status, count) {
  if (count > 0) return `${count} need${count === 1 ? "s" : ""} attention`;
  if (status === "nothing_unusual") return "Checks passed";
  if (status === "insufficient_history") return "Still learning";
  if (status === "read_failed") return "Couldn’t check";
  return "Waiting for data";
}

function baselineProgress(withheld) {
  const match = (withheld || [])
    .map((item) => String(item?.detail || "").match(/(\d+)\/(\d+) covered days/i))
    .find(Boolean);
  return match ? { ready: Number(match[1]), required: Number(match[2]) } : null;
}

function claimStatusSummary(claimStatus) {
  const progress = baselineProgress(claimStatus?.withheld);
  if (claimStatus?.status === "nothing_unusual") return "No monitored condition needs attention.";
  if (claimStatus?.status === "insufficient_history") {
    return progress
      ? `Trend checks need ${progress.required} days of history; ${progress.ready} ${progress.ready === 1 ? "day is" : "days are"} ready.`
      : "Trend checks need more of this Verse’s own history.";
  }
  if (claimStatus?.status === "coverage_unattested") return "Trend checks are paused until monitoring coverage is confirmed.";
  if (claimStatus?.status === "read_failed") return "The checks could not read their source data. Refresh and try again.";
  return "There is not enough Verse activity to evaluate trends yet.";
}

function seriesHealthTone(series, points) {
  if (telemetryEnvelopeState(series?.availability) !== "ok") return unavailableHealthTone(series?.availability);
  if (points.length === 0) return HEALTH_TONE.NONE;
  return points.some((point) => (envelopeNumber(point?.envelope) || 0) > 0)
    ? HEALTH_TONE.BAD
    : HEALTH_TONE.GOOD;
}

function commandFieldTone(field, envelope) {
  const state = telemetryEnvelopeState(envelope);
  if (state !== "ok") return unavailableHealthTone(envelope);
  const value = envelopeNumber(envelope) || 0;
  if (COMMAND_FIELD[field]?.tone === "negative") return value > 0 ? HEALTH_TONE.BAD : HEALTH_TONE.GOOD;
  if (COMMAND_FIELD[field]?.tone === "positive") return value > 0 ? HEALTH_TONE.GOOD : HEALTH_TONE.NONE;
  return HEALTH_TONE.NONE;
}

function humanizeToken(value) {
  return String(value || "").replaceAll("_", " ");
}

// ── NAMING PASS — provenance without identifiers ────────────────────────────
//
// `sourceLabel` used to render the metric keys, the aggregate field name, the
// coordinate kind and key, the bucket kind, both window bounds as raw ISO, and a
// `metricKey@timestamp` list — five times per Diagnostics screen. That is the
// "arrays and objects and key uuids" the owner named, and none of it is
// information a person can act on.
//
// What IS worth keeping is how much was counted and over what period, because
// that is what tells someone whether to trust the number. So provenance stays
// available behind a disclosure; it just stops being a key dump.

function localTime(value) {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toLocaleString();
}

function windowLabel(window) {
  if (!window) return "an unknown period";
  if (window.key === "retained_history") return `retained history (up to ${window.retentionDays || 400} days)`;
  if (window.key === "utc_hour") return "a single hour";
  if (window.key === "24h") return "the last 24 hours";
  if (window.key === "7d") return "the last 7 days";
  if (window.key === "30d") return "the last 30 days";
  return "the period you picked";
}

function windowBounds(window) {
  const from = localTime(window?.from);
  const to = localTime(window?.to);
  if (!from && !to) return null;
  if (from && to) return `${from} to ${to}`;
  return from ? `from ${from}` : `up to ${to}`;
}

function sourceLabel(source) {
  const count = Number(source?.rowCount);
  const rows = Number.isFinite(count)
    ? `${count} recorded check${count === 1 ? "" : "s"}`
    : "recorded checks";
  const bounds = windowBounds(source?.window);
  return bounds
    ? `Based on ${rows} covering ${bounds}.`
    : `Based on ${rows} over ${windowLabel(source?.window)}.`;
}

// The probe payload already carries a plain state token; these turn the last
// few machine words a person could see into ordinary ones.
const PROBE_STATE_WORD = Object.freeze({
  // substrate states
  available: "Working",
  degraded: "Slow",
  unavailable: "Not answering",
  // freshness tokens
  fresh: "Working",
  stale: "Last check is too old to count",
  never_ran: "Not checked yet",
  read_failed: "Couldn't check",
  not_probed: "Not checked automatically",
  // the finer reason tokens, which are what actually arrive when there is no
  // substrate state — `write_probe_not_authorized` was rendering verbatim.
  write_probe_not_authorized: "Not checked automatically",
  probe_binding_undeclared: "Not checked automatically",
  probe_never_ran: "Not checked yet",
  probe_observation_stale: "Last check is too old to count",
  probe_read_failed: "Couldn't check",
});

function probeStateWord(signal) {
  const token = signal?.substrateState || signal?.reason || signal?.freshness;
  return PROBE_STATE_WORD[token] || humanizeToken(token);
}

function describeAge(seconds) {
  const n = Number(seconds);
  if (!Number.isFinite(n)) return "a moment";
  if (n < 90) return `${Math.max(1, Math.round(n))} seconds`;
  if (n < 5400) return `${Math.round(n / 60)} minutes`;
  return `${Math.round(n / 3600)} hours`;
}

// One sentence for the whole withheld list rather than a parenthesised reason
// after each token. The reasons repeat, and the person only needs to know why
// once.
function withheldWhy(withheld) {
  const reasons = new Set((withheld || []).map((item) => item.reason));
  if (reasons.has("insufficient_history")) return "They need more of this Verse's own history first.";
  if (reasons.has("coverage_unattested")) return "Monitoring coverage is unconfirmed, so no result is guessed.";
  if (reasons.has("read_failed")) return "Required inputs could not be read.";
  return "There isn't enough recorded yet for them to say anything.";
}

function Provenance({ children, label = "How this was measured" }) {
  if (!children) return null;
  return (
    <details className="v-command-panel-health-disclosure">
      <summary>{label}</summary>
      <small data-role="health-provenance">{children}</small>
    </details>
  );
}

function TelemetryRowFields({ row }) {
  const values = row?.values || {};
  const fields = Object.keys(COMMAND_FIELD)
    .filter((field) => values[field] != null)
    .filter((field) => field !== "succeeded" || values.completed == null)
    .slice(0, 6);
  return (
    <div className="v-sheet-telemetry-fields" style={metricGridStyle(fields.length)}>
      {fields.map((field) => (
        <div
          key={field}
          className="v-sheet-telemetry-field"
          data-field={field}
          data-health-tone={commandFieldTone(field, values[field])}
        >
          <span>{COMMAND_FIELD[field].label}</span>
          <TelemetryValue envelope={values[field]} kind={row.kind} compact />
        </div>
      ))}
    </div>
  );
}

function CurrentMeasure({ measure }) {
  const state = telemetryEnvelopeState(measure?.envelope);
  const tone = telemetryEnvelopeTone(measure?.envelope);
  const healthTone = measureHealthTone(measure);
  return (
    <article
      className={`v-command-panel-health-measure is-${state} is-tone-${tone}`}
      data-role="health-current-measure"
      data-health-measure={measure.key}
      data-value-state={state}
      data-value-tone={tone}
      data-health-tone={healthTone}
    >
      <span className="v-command-panel-health-label">{measure.label}</span>
      <div className="v-command-panel-health-primary-value">
        <TelemetryValue envelope={measure.envelope} kind={measure.kind} hideNotApplicable={false} />
        {measure.kind === "duration" && state === "ok" ? <span>ms</span> : null}
      </div>
      <p className="v-command-panel-health-summary">{measureSummary(measure, healthTone)}</p>
      {measure.coverage && (
        <small data-role="health-measure-coverage" data-attestation={measure.coverage.attestation}>
          {measure.coverage.attestation === "complete"
            ? "Full period monitored."
            : measure.coverage.attestation === "incomplete"
              ? `${measure.coverage.missedSlots} scheduled check${measure.coverage.missedSlots === 1 ? " was" : "s were"} missed.`
              : "Monitoring is not confirmed for this period."}
        </small>
      )}
      {measure.freshness && (
        <small data-role="health-measure-freshness" data-freshness={measure.freshness.freshness}>
          {measure.freshness.freshness === "fresh"
            ? `Checked ${Math.round(measure.freshness.observationAgeSeconds / 60)} minutes ago`
            : measure.freshness.freshness === "stale"
              ? "Automatic result is out of date."
              : measure.freshness.freshness === "not_probed"
                ? (measure.freshness.reason === "write_probe_not_authorized"
                  ? "Checked when someone saves."
                  : "No automatic check.")
                : measure.freshness.freshness === "never_ran"
                  ? "Waiting for the first check."
                  : "Automatic result could not be read."}
        </small>
      )}
      <Provenance>
        {measure.kind === "duration" && telemetryEnvelopeState(measure.envelope) === "ok" ? (
          <>
            {measure.medianInThatHour?.state === "ok" ? `Typical: ${measure.medianInThatHour.value} ms. ` : ""}
            {measure.maxInThatHour?.state === "ok" ? `Slowest: ${measure.maxInThatHour.value} ms. ` : ""}
            {measure.samplesInThatHour?.state === "ok" ? `${measure.samplesInThatHour.value} timed requests. ` : ""}
          </>
        ) : null}
        {sourceLabel(measure.source)}
      </Provenance>
    </article>
  );
}

/**
 * PHASE 7.2 §3 — the scheduled checks.
 *
 * A sibling of platform coverage, rendered the same way for the same reason:
 * this is a claim about shared services, not proof that every Verse path works.
 * The summary stays within that boundary and the declaration's exact claim is
 * retained in the disclosure.
 *
 * `writeProbe` is rendered as a first-class row rather than omitted. An owner
 * looking at green checks has to be able to see, on the same surface, that
 * nothing checked whether a write would succeed — and why nothing did.
 */
function PlatformProbes({ probes }) {
  const signals = Array.isArray(probes?.signals) ? probes.signals : [];
  if (!probes) return null;
  const tones = signals.map(probeHealthTone);
  const sectionTone = probes.readOk === false || tones.includes(HEALTH_TONE.BAD)
    ? HEALTH_TONE.BAD
    : tones.includes(HEALTH_TONE.GOOD)
      ? HEALTH_TONE.GOOD
      : HEALTH_TONE.NONE;
  const working = tones.filter((tone) => tone === HEALTH_TONE.GOOD).length;
  const failing = tones.filter((tone) => tone === HEALTH_TONE.BAD).length;
  return (
    <section
      className="v-sheet-row v-command-panel-diagnostic-section"
      data-role="health-probes"
      data-read-ok={probes.readOk ? "true" : "false"}
      data-health-tone={sectionTone}
    >
      <div className="v-command-panel-health-section-head">
        <strong>{probes.label || "Automatic check-ins"}</strong>
        <span>
          {failing > 0
            ? `${failing} need${failing === 1 ? "s" : ""} attention`
            : working > 0
              ? `${working} working`
              : "Waiting for results"}
        </span>
      </div>
      <p className="v-command-panel-health-section-summary" data-role="health-probes-claim">
        Checks the shared services your Verse depends on
        {probes.cadenceSeconds ? ` every ${Math.round(probes.cadenceSeconds / 60)} minutes.` : "."}
      </p>
      {signals.length === 0 ? (
        <p data-role="health-probes-empty">
          Check results could not be read. Refresh and try again.
        </p>
      ) : (
        <div className="v-command-panel-health-probe-list" style={metricGridStyle(signals.length)}>
          {signals.map((signal) => (
            <article
              key={signal.metricKey}
              className="v-command-panel-health-probe"
              data-role="health-probe-signal"
              data-metric-key={signal.metricKey}
              data-freshness={signal.freshness}
              data-substrate-state={signal.substrateState || "none"}
              data-health-tone={probeHealthTone(signal)}
            >
              <span className="v-command-panel-health-label">{signal.label}</span>
              <span data-role="health-probe-state">{probeStateWord(signal)}</span>
              <p className="v-command-panel-health-summary" data-role="health-probe-freshness">
                {probeSummary(signal)}
              </p>
              {signal.observationAge?.state === "ok" && (
                <small data-role="health-probe-age">
                  Checked {describeAge(signal.observationAge.value)} ago
                </small>
              )}
              {signal.targets?.length > 0 && (
                <Provenance label="Probe details">
                  {signal.targets.map((target) => `${target.label || target.probeKey}: ${humanizeToken(target.outcome || target.reason)}`).join(" · ")}
                </Provenance>
              )}
            </article>
          ))}
        </div>
      )}
      {(probes.claimText || probes.writeProbe?.text) && (
        <Provenance label="What these checks cover">
          {probes.claimText} {probes.writeProbe?.text}
        </Provenance>
      )}
    </section>
  );
}

function HealthHistorySeries({ series }) {
  const points = Array.isArray(series?.points) ? series.points.slice(-MAX_POINTS_PER_SIGNAL) : [];
  const unavailable = telemetryEnvelopeState(series?.availability) !== "ok";
  const healthTone = seriesHealthTone(series, points);
  const latest = points.at(-1)?.envelope || series?.availability;
  return (
    <details
      className="v-command-panel-health-series"
      data-role="health-history-series"
      data-metric-key={series.metricKey}
      data-signal-kind={series.signalKind}
      data-point-count={points.length}
      data-health-tone={healthTone}
    >
      <summary className="v-command-panel-health-series-head">
        <span className="v-command-panel-health-series-title">
          <strong>{series.label}</strong>
          <small>{series.issueLabel}</small>
        </span>
        <TelemetryValue envelope={latest} compact hideNotApplicable={false} />
      </summary>
      {unavailable ? (
        <>
          <p className="v-command-panel-health-summary">
            {healthTone === HEALTH_TONE.BAD ? "This history could not be loaded." : "No history has been recorded yet."}
          </p>
          <Provenance>{sourceLabel(series.source)}</Provenance>
        </>
      ) : (
        <div className="v-command-panel-health-points">
          {points.map((point) => (
            <div
              key={point.bucket.start}
              className="v-command-panel-health-point"
              data-role="health-history-point"
              data-value-state={telemetryEnvelopeState(point.envelope)}
              data-health-tone={(envelopeNumber(point.envelope) || 0) > 0 ? HEALTH_TONE.BAD : HEALTH_TONE.GOOD}
            >
              <time dateTime={point.bucket.start}>{new Date(point.bucket.start).toLocaleString()}</time>
              <TelemetryValue envelope={point.envelope} compact />
              <small data-role="health-point-latency" data-value-state={telemetryEnvelopeState(point.latency)}>
                {point.latency?.state === "ok"
                  ? `Slowest 5%: ${point.latency.value} ms`
                  : point.latency?.reason === "no_latency_observed"
                    ? "No timing this hour"
                    : "Timing unavailable"}
              </small>
              <Provenance>{sourceLabel(point.source)}</Provenance>
            </div>
          ))}
        </div>
      )}
    </details>
  );
}

/**
 * Platform coverage.
 *
 * The plain summary describes scheduled check-ins only. The exact §4.2 claim
 * remains available in the disclosure because "at least one instance checked
 * in" and "every instance was alive" are different claims.
 *
 * When coverage is unattested there is a reason and NO number. There is
 * deliberately no percentage anywhere: covered slots and the expected count are
 * shown side by side so a reader can see both, and a ratio is the shape a score
 * wears.
 */
function PlatformCoverage({ coverage }) {
  const state = telemetryEnvelopeState(coverage?.envelope);
  const healthTone = coverageHealthTone(coverage);
  const covered = envelopeNumber(coverage?.envelope);
  const expected = envelopeNumber(coverage?.expected);
  const missed = envelopeNumber(coverage?.missed);
  const coverageSummary = state !== "ok"
    ? healthTone === HEALTH_TONE.BAD
      ? "Monitoring records could not be read. Refresh and try again."
      : "Monitoring has not recorded enough to confirm this period."
    : coverage?.attestation === "complete"
      ? "Every expected monitoring check-in was recorded."
      : `${missed || 0} expected check-in${missed === 1 ? " was" : "s were"} missed.`;
  return (
    <section
      className="v-sheet-row v-command-panel-diagnostic-section"
      data-role="health-coverage"
      data-value-state={state}
      data-attestation={coverage?.attestation}
      data-health-tone={healthTone}
    >
      <div className="v-command-panel-health-section-head">
        <strong>{coverage?.label || "Monitoring coverage"}</strong>
        <span>{coverage?.attestation === "complete" ? "Complete" : coverage?.attestation === "incomplete" ? "Gaps recorded" : "Unconfirmed"}</span>
      </div>
      <div className="v-command-panel-health-primary-value">
        <TelemetryValue envelope={coverage?.envelope} hideNotApplicable={false} />
        {covered != null && expected != null ? <span>of {expected} check-ins</span> : null}
      </div>
      <p className="v-command-panel-health-section-summary">{coverageSummary}</p>
      {state === "ok" && (
        <div className="v-command-panel-health-coverage-facts" data-role="health-coverage-facts">
          {missed > 0 && (
            <span data-role="health-coverage-missed">{missed} missed</span>
          )}
          {coverage.longestGapSeconds?.state === "ok" && coverage.longestGapSeconds.value > 0 && (
            <span data-role="health-coverage-gap">Longest gap: {Math.round(coverage.longestGapSeconds.value / 60)} minutes</span>
          )}
          {coverage.writersObserved?.state === "ok" && (
            <span data-role="health-coverage-writers">{coverage.writersObserved.value} server{coverage.writersObserved.value === 1 ? "" : "s"} reported</span>
          )}
        </div>
      )}
      {coverage?.source && (
        <Provenance label="What this proves">
          {coverage?.attestationText} {coverage?.claimText}{" "}
          {coverage.cadenceSeconds ? `A server checks in every ${Math.round(coverage.cadenceSeconds / 60)} minutes.` : "A server checks in on a fixed schedule."}
          {coverage.window && windowBounds(coverage.window) ? ` Covering ${windowBounds(coverage.window)}.` : ""}
        </Provenance>
      )}
    </section>
  );
}

/**
 * The anomaly rules.
 *
 * SILENCE IS THE COMMON CASE, and this renders the silence explicitly rather
 * than omitting the section — 5d's discipline: a Verse behaving normally must be
 * told it is behaving normally, and a Verse nobody could check must be told
 * that instead. Those are different sentences and the payload distinguishes
 * them, so the panel does too.
 *
 * Claim identity and evidence come from the payload. The first sentence is a
 * deliberately small UI vocabulary keyed by that closed claim identity; the
 * declaration's exact prose and false-positive warning remain in a disclosure.
 */
function HealthClaims({ claims, claimStatus }) {
  const standing = Array.isArray(claims) ? claims : [];
  const healthTone = claimStatusTone(claimStatus?.status, standing.length);
  return (
    <section
      className="v-sheet-row v-command-panel-diagnostic-section"
      data-role="health-claims"
      data-claim-status={claimStatus?.status}
      data-health-tone={healthTone}
    >
      <div className="v-command-panel-health-section-head">
        <strong>Conditions monitored</strong>
        <span>{claimStatusLabel(claimStatus?.status, standing.length)}</span>
      </div>
      {standing.length === 0 ? (
        <p className="v-command-panel-health-section-summary" data-role="health-claims-silent">
          {claimStatusSummary(claimStatus)}
        </p>
      ) : (
        <div className="v-command-panel-health-claim-list">
          {standing.map((claim) => (
            <article
              key={claim.token}
              className="v-command-panel-health-claim"
              data-role="health-claim"
              data-claim-token={claim.token}
              data-health-tone={HEALTH_TONE.BAD}
            >
              <strong>{claim.label}</strong>
              <p className="v-command-panel-health-summary" data-role="health-claim-text">
                {CLAIM_COPY[claim.token] || claim.text}
              </p>
              <div className="v-command-panel-health-claim-evidence" style={metricGridStyle(claim.evidence.length)}>
                {claim.evidence.map((item) => (
                  <div
                    key={item.key}
                    className="v-sheet-telemetry-field"
                    data-role="health-claim-evidence"
                    data-field={item.key}
                    data-health-tone={HEALTH_TONE.BAD}
                  >
                    <span>{EVIDENCE_LABEL[item.key] || item.label}</span>
                    <TelemetryValue
                      envelope={item.envelope}
                      kind={item.key.endsWith("_at") ? "timestamp" : "gauge"}
                      compact
                    />
                  </div>
                ))}
              </div>
              <Provenance label="Why this may be wrong">
                {claim.falsePositive} {claim.text}
              </Provenance>
            </article>
          ))}
        </div>
      )}
      {Array.isArray(claimStatus?.withheld) && claimStatus.withheld.length > 0 && (
        <Provenance label="Checks still waiting">
          {withheldWhy(claimStatus.withheld)}
        </Provenance>
      )}
    </section>
  );
}

function CommandOutcomeHistory({ rows }) {
  const commandRows = (Array.isArray(rows) ? rows : [])
    .filter((row) => row?.family === "command" && row?.sliced !== true)
    .slice(-MAX_COMMAND_BUCKETS);
  if (commandRows.length === 0) return null;
  return (
    <section className="v-sheet-row v-command-panel-diagnostic-section" data-role="diagnostics-command-outcomes">
      <div className="v-command-panel-health-section-head">
        <strong>Commands you’ve run</strong>
        <span>Last {commandRows.length} recorded hour{commandRows.length === 1 ? "" : "s"}</span>
      </div>
      <div className="v-command-panel-health-command-list">
        {commandRows.map((row) => (
          <article key={`${row.metricKey}:${row.bucket.start}`} className="v-command-panel-health-command-hour">
            <time dateTime={row.bucket.start}>{new Date(row.bucket.start).toLocaleString()}</time>
            <TelemetryRowFields row={row} />
          </article>
        ))}
      </div>
    </section>
  );
}

/**
 * The verdict line, ABOVE the detail and never instead of it.
 *
 * It restates what the rules below already concluded and adds no claim of its
 * own: the count is `claims.length`, and the two silent cases are the two the
 * payload already distinguishes. It deliberately does NOT say "everything is
 * fine" when the rules were withheld rather than evaluated — that is the
 * overclaim §0.4 exists to prevent, and it is exactly the case a brand-new
 * Verse is in.
 */
export function HealthVerdict({ health }) {
  const dateLabel = value => {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? 'Unknown date' : new Intl.DateTimeFormat('en-GB', {
      day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit',
    }).format(date).replace(/\bSept\b/g, 'Sep');
  };
  if (health?.summary) {
    const summary = health.summary;
    return <section className="v-command-panel-health-verdict v-command-panel-diagnostic-section" data-role="health-verdict"
      data-health-tone={summary.verdict?.state === "fine" ? "good" : summary.verdict?.state === "attention" ? "bad" : "none"}>
      <strong>{summary.verdict?.text || "Health status unavailable"}</strong>
      {summary.monitoring?.text && <span>{summary.monitoring.text}</span>}
      {summary.monitoring?.lastCheckInAt && <small>Last checked in: {dateLabel(summary.monitoring.lastCheckInAt)}</small>}
      {!summary.monitoring?.lastCheckInAt && summary.monitoring?.lastCheckInBefore && <small>Last check-in was before {dateLabel(summary.monitoring.lastCheckInBefore)}.</small>}
      {summary.monitoring?.reason === "read_failed" && <span>The monitoring history couldn’t be loaded.</span>}
      {summary.monitoring?.reason === "unattested" && <span>The monitoring history could not be confirmed.</span>}
      <small>A check-in shows that monitoring ran. A check tests whether a feature is working.</small>
      {summary.checks?.newestAt && <small>Newest check: {dateLabel(summary.checks.newestAt)}{summary.checks.state === "stale" ? " · Out of date" : ""}</small>}
    </section>;
  }
  const standing = Array.isArray(health?.claims) ? health.claims : [];
  const status = health?.claimStatus?.status;
  const healthTone = status === "nothing_unusual" ? "none" : claimStatusTone(status, standing.length);
  const headline = standing.length > 0
    ? `${standing.length} issue${standing.length === 1 ? "" : "s"} need attention`
    : status === "nothing_unusual"
      ? "Monitoring freshness unavailable"
      : status === "read_failed"
        ? "Some checks couldn’t run"
        : status === "insufficient_history"
          ? "Still learning this Verse"
          : status === "coverage_unattested"
            ? "Monitoring isn’t confirmed"
            : "No Verse activity yet";
  const detail = standing.length > 0
    ? standing.map((claim) => claim.label).join(" · ")
    : claimStatusSummary(health?.claimStatus);

  return (
    <section
      className="v-command-panel-health-verdict v-command-panel-diagnostic-section"
      data-role="health-verdict"
      data-health-tone={healthTone}
    >
      <strong>{headline}</strong>
      <span>{detail}</span>
    </section>
  );
}

export function HealthDiagnostics({ telemetry }) {
  const health = telemetry?.health;
  if (!health || !Array.isArray(health.current) || !Array.isArray(health.history)) {
    return (
      <div className="v-command-panel-insights-state is-unavailable is-tone-failed" data-role="health-projection-unavailable" data-value-tone="failed">
        <strong>Health information unavailable</strong>
        <span>The health information didn’t come back. Try again in a moment.</span>
      </div>
    );
  }

  return (
    <div className="v-command-panel-health" data-role="health-diagnostics" data-health-version={health.version}>
      <HealthVerdict health={health} />

      <details className="v-command-panel-technical"><summary>Technical details</summary>
      <PlatformCoverage coverage={health.coverage} />

      <PlatformProbes probes={health.probes} />

      <HealthClaims claims={health.claims} claimStatus={health.claimStatus} />

      <section className="v-sheet-row v-command-panel-diagnostic-section" data-role="health-current">
        <div className="v-command-panel-health-section-head">
          <strong>Current checks</strong>
          <span>{health.current.length} measurements</span>
        </div>
        <div className="v-command-panel-health-current-grid" style={metricGridStyle(health.current.length)}>
          {health.current.map((measure) => <CurrentMeasure key={measure.key} measure={measure} />)}
        </div>
      </section>

      <section className="v-sheet-row v-command-panel-diagnostic-section" data-role="health-history">
        <div className="v-command-panel-health-section-head">
          <strong>Recent check history</strong>
          <span>Up to {MAX_POINTS_PER_SIGNAL} hours per check</span>
        </div>
        <HistoryPresence historyStartsAt={health.historyStartsAt}>
          <div className="v-command-panel-health-history-list" style={metricGridStyle(health.history.length)}>
            {health.history.map((series) => <HealthHistorySeries key={series.metricKey} series={series} />)}
          </div>
        </HistoryPresence>
      </section>

      <CommandOutcomeHistory rows={telemetry.rows} />
      </details>
    </div>
  );
}

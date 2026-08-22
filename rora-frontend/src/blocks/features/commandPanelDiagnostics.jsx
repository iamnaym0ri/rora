import {
  HistoryPresence,
  TelemetryValue,
  telemetryEnvelopeState,
  telemetryEnvelopeTone,
} from "./commandPanelTelemetry.jsx";

const MAX_POINTS_PER_SIGNAL = 12;
const MAX_COMMAND_BUCKETS = 6;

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
// visible and stays out of a toggle; it just stops being a key dump.

function localTime(value) {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toLocaleString();
}

function windowLabel(window) {
  if (!window) return "an unknown period";
  if (window.key === "retained_history") return `everything we've kept (up to ${window.retentionDays || 400} days)`;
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
    : "the checks we recorded";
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
  if (reasons.has("coverage_unattested")) return "We can't confirm we were watching, so we'd rather not guess.";
  if (reasons.has("read_failed")) return "We couldn't read what they need.";
  return "There isn't enough recorded yet for them to say anything.";
}

function TelemetryRowFields({ row }) {
  return (
    <div className="v-sheet-telemetry-fields">
      {Object.entries(row?.values || {}).map(([field, envelope]) => (
        <div key={field} className="v-sheet-telemetry-field" data-field={field}>
          <span>{humanizeToken(field)}</span>
          <TelemetryValue envelope={envelope} kind={row.kind} compact />
        </div>
      ))}
    </div>
  );
}

function CurrentMeasure({ measure }) {
  const state = telemetryEnvelopeState(measure?.envelope);
  const tone = telemetryEnvelopeTone(measure?.envelope);
  return (
    <article
      className={`v-command-panel-health-measure is-${state} is-tone-${tone}`}
      data-role="health-current-measure"
      data-health-measure={measure.key}
      data-value-state={state}
      data-value-tone={tone}
    >
      <span className="v-command-panel-health-label">{measure.label}</span>
      <TelemetryValue envelope={measure.envelope} kind={measure.kind} hideNotApplicable={false} />
      {/* §5.1 — the qualifier travels WITH the number rather than sitting in a
          banner above four of them. A count over a window with holes is a floor,
          not a total, and the reader has to be able to see which they are
          looking at without correlating two parts of the sheet. */}
      {measure.coverage && (
        <small data-role="health-measure-coverage" data-attestation={measure.coverage.attestation}>
          {measure.coverage.attestation === "complete"
            ? "We were watching for this whole period"
            : measure.coverage.attestation === "incomplete"
              ? `We missed ${measure.coverage.missedSlots} check${measure.coverage.missedSlots === 1 ? "" : "s"} in this period, so this is at least this many — possibly more`
              : "We can't confirm we were watching the whole period, so a quiet stretch here might just be an unwatched one"}
        </small>
      )}
      {/* PHASE 7.2 §3.1 — the freshness qualifier, beside the coverage one and
          for the same reason. The write measurements sit next to the read ones,
          and the ONLY thing that stops an owner reading a green scheduled check
          as evidence about writes is a token on each of them saying which is
          which. */}
      {measure.freshness && (
        <small data-role="health-measure-freshness" data-freshness={measure.freshness.freshness}>
          {measure.freshness.freshness === "fresh"
            ? `Checked ${Math.round(measure.freshness.observationAgeSeconds / 60)} minutes ago`
            : measure.freshness.freshness === "stale"
              ? "The last automatic check is too old to count as current"
              : measure.freshness.freshness === "not_probed"
                ? (measure.freshness.reason === "write_probe_not_authorized"
                  ? "Not checked automatically. We only learn about saving when someone actually saves something."
                  : "Nothing checks this automatically.")
                : measure.freshness.freshness === "never_ran"
                  ? "No automatic check has ever run for this."
                  : "We couldn't read the automatic check results."}
        </small>
      )}
      {/* The tail's own siblings, from the SAME bucket. A p95 with no median
          beside it is a number an owner cannot calibrate. */}
      {measure.kind === "duration" && telemetryEnvelopeState(measure.envelope) === "ok" && (
        <small data-role="health-measure-latency-context">
          {measure.medianInThatHour?.state === "ok" ? `typical ${measure.medianInThatHour.value} ms` : "typical time unknown"}
          {measure.maxInThatHour?.state === "ok" ? ` · slowest ${measure.maxInThatHour.value} ms` : ""}
          {measure.samplesInThatHour?.state === "ok" ? ` · from ${measure.samplesInThatHour.value} timed in that hour` : ""}
          {measure.source?.summable === false ? " · can't be added up across hours" : ""}
        </small>
      )}
      <small data-role="health-provenance">{sourceLabel(measure.source)}</small>
    </article>
  );
}

/**
 * PHASE 7.2 §3 — the scheduled checks.
 *
 * A sibling of platform coverage, rendered the same way for the same reason:
 * this is a CLAIM about a substrate, so the one sentence the declaration allows
 * is rendered verbatim and nothing here paraphrases it. Shortening "the shared
 * substrate answered" into "your Verse is fine" is the overclaim the probe plane
 * exists to prevent.
 *
 * `writeProbe` is rendered as a first-class row rather than omitted. An owner
 * looking at green checks has to be able to see, on the same surface, that
 * nothing checked whether a write would succeed — and why nothing did.
 */
function PlatformProbes({ probes }) {
  const signals = Array.isArray(probes?.signals) ? probes.signals : [];
  if (!probes) return null;
  return (
    <section className="v-sheet-row" data-role="health-probes" data-read-ok={probes.readOk ? "true" : "false"}>
      <div className="v-command-panel-health-section-head">
        <strong>{probes.label || "Automatic check-ins"}</strong>
        <span>
          {probes.cadenceSeconds ? `Runs every ${Math.round(probes.cadenceSeconds / 60)} minutes, for the whole platform` : "Runs for the whole platform"}
        </span>
      </div>
      {probes.claimText && <p data-role="health-probes-claim">{probes.claimText}</p>}
      {signals.length === 0 ? (
        <p data-role="health-probes-empty">
          We couldn’t read the check results, so we can’t tell you whether a check ran, worked or failed.
        </p>
      ) : (
        <div className="v-command-panel-health-probe-list">
          {signals.map((signal) => (
            <article
              key={signal.metricKey}
              className="v-command-panel-health-probe"
              data-role="health-probe-signal"
              data-metric-key={signal.metricKey}
              data-freshness={signal.freshness}
              data-substrate-state={signal.substrateState || "none"}
            >
              <span className="v-command-panel-health-label">{signal.label}</span>
              <span data-role="health-probe-state">{probeStateWord(signal)}</span>
              <small data-role="health-probe-freshness">{signal.freshnessText}</small>
              {signal.observationAge?.state === "ok" && (
                <small data-role="health-probe-age">
                  Checked {describeAge(signal.observationAge.value)} ago
                </small>
              )}
              {signal.targets?.length > 0 && (
                <small data-role="health-provenance">
                  {signal.targets.map((target) => `${target.label || target.probeKey}: ${humanizeToken(target.outcome || target.reason)}`).join(" · ")}
                </small>
              )}
            </article>
          ))}
        </div>
      )}
      {probes.writeProbe && (
        <p data-role="health-probes-write">{probes.writeProbe.text}</p>
      )}
      {/* The `kind · scope · table` line that used to sit here was three
          identifiers and no information. What it was really saying — that these
          checks are platform-wide and run on a fixed clock — is now in the
          section heading, where a person will actually read it. */}
    </section>
  );
}

function HealthHistorySeries({ series }) {
  const points = Array.isArray(series?.points) ? series.points.slice(-MAX_POINTS_PER_SIGNAL) : [];
  const unavailable = telemetryEnvelopeState(series?.availability) !== "ok";
  return (
    <section
      className="v-command-panel-health-series"
      data-role="health-history-series"
      data-metric-key={series.metricKey}
      data-signal-kind={series.signalKind}
    >
      <div className="v-command-panel-health-series-head">
        <strong>{series.label}</strong>
        <span>{series.issueLabel}{series.latencyLabel ? ` · ${series.latencyLabel}` : ""}</span>
      </div>
      {unavailable ? (
        <>
          <TelemetryValue envelope={series.availability} hideNotApplicable={false} />
          <small data-role="health-provenance">{sourceLabel(series.source)}</small>
        </>
      ) : (
        <div className="v-command-panel-health-points">
          {points.map((point) => (
            <div
              key={point.bucket.start}
              className="v-command-panel-health-point"
              data-role="health-history-point"
              data-value-state={telemetryEnvelopeState(point.envelope)}
            >
              <time dateTime={point.bucket.start}>{new Date(point.bucket.start).toLocaleString()}</time>
              <TelemetryValue envelope={point.envelope} compact />
              {/* PHASE 7.2 §4 — the tail for THIS hour, beside this hour's
                  issue count. Both describe one stored row. */}
              <small data-role="health-point-latency" data-value-state={telemetryEnvelopeState(point.latency)}>
                {point.latency?.state === "ok"
                  ? `slowest 5% took ${point.latency.value} ms`
                  : point.latency?.reason === "no_latency_observed"
                    ? "nothing timed this hour"
                    : "timing unavailable"}
              </small>
              <small data-role="health-provenance">{sourceLabel(point.source)}</small>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

/**
 * Platform coverage.
 *
 * Renders the §4.2 CLAIM SENTENCE verbatim from the payload. The panel must not
 * paraphrase it: "at least one instance was alive" and "every instance was
 * alive" are different claims, and a surface that shortens the first into
 * something that sounds like the second is the overclaim the heartbeat was
 * built to prevent.
 *
 * When coverage is unattested there is a reason and NO number. There is
 * deliberately no percentage anywhere: covered slots and the expected count are
 * shown side by side so a reader can see both, and a ratio is the shape a score
 * wears.
 */
function PlatformCoverage({ coverage }) {
  const state = telemetryEnvelopeState(coverage?.envelope);
  return (
    <section className="v-sheet-row" data-role="health-coverage" data-value-state={state} data-attestation={coverage?.attestation}>
      <div className="v-command-panel-health-section-head">
        <strong>{coverage?.label || "Were we watching?"}</strong>
        <span>{coverage?.attestation === "complete" ? "Yes, the whole time" : coverage?.attestation === "incomplete" ? "Yes, with some gaps" : "We can’t confirm"}</span>
      </div>
      <TelemetryValue envelope={coverage?.envelope} hideNotApplicable={false} />
      {state === "ok" && (
        <div className="v-command-panel-health-coverage-facts" data-role="health-coverage-facts">
          <span>of {coverage.expected?.state === "ok" ? coverage.expected.value : "—"} expected check-ins</span>
          {coverage.missed?.state === "ok" && coverage.missed.value > 0 && (
            <span data-role="health-coverage-missed">{coverage.missed.value} missed</span>
          )}
          {coverage.longestGapSeconds?.state === "ok" && coverage.longestGapSeconds.value > 0 && (
            <span data-role="health-coverage-gap">longest gap {Math.round(coverage.longestGapSeconds.value / 60)} minutes</span>
          )}
          {coverage.writersObserved?.state === "ok" && (
            <span data-role="health-coverage-writers">{coverage.writersObserved.value} server{coverage.writersObserved.value === 1 ? "" : "s"} reporting in</span>
          )}
        </div>
      )}
      {coverage?.attestationText && <p data-role="health-coverage-meaning">{coverage.attestationText}</p>}
      {coverage?.claimText && <p data-role="health-coverage-claim">{coverage.claimText}</p>}
      {coverage?.source && (
        <small data-role="health-provenance">
          {coverage.cadenceSeconds ? `A server checks in every ${Math.round(coverage.cadenceSeconds / 60)} minutes.` : "A server checks in on a fixed schedule."}
          {coverage.window && windowBounds(coverage.window) ? ` Covering ${windowBounds(coverage.window)}.` : ""}
        </small>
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
 * Every sentence here comes FROM the payload. Nothing is composed in React.
 */
function HealthClaims({ claims, claimStatus }) {
  const standing = Array.isArray(claims) ? claims : [];
  return (
    <section className="v-sheet-row" data-role="health-claims" data-claim-status={claimStatus?.status}>
      <div className="v-command-panel-health-section-head">
        <strong>Things we watch for</strong>
        <span>{standing.length === 0 ? "Nothing looks wrong" : `${standing.length} need${standing.length === 1 ? "s" : ""} a look`}</span>
      </div>
      {standing.length === 0 ? (
        <p data-role="health-claims-silent">{claimStatus?.text}</p>
      ) : (
        <div className="v-command-panel-health-claim-list">
          {standing.map((claim) => (
            <article key={claim.token} className="v-command-panel-health-claim" data-role="health-claim" data-claim-token={claim.token}>
              <strong>{claim.label}</strong>
              <p data-role="health-claim-text">{claim.text}</p>
              <div className="v-command-panel-health-claim-evidence">
                {claim.evidence.map((item) => (
                  <div key={item.key} className="v-sheet-telemetry-field" data-role="health-claim-evidence" data-field={item.key}>
                    <span>{item.label}</span>
                    <TelemetryValue envelope={item.envelope} compact />
                    <small data-role="health-provenance">
                      Measured over {windowLabel(item.window)}.
                    </small>
                  </div>
                ))}
              </div>
              {/* Where an owner can see it, not only in a report. */}
              <p data-role="health-claim-false-positive"><em>This can be a false alarm when:</em> {claim.falsePositive}</p>
            </article>
          ))}
        </div>
      )}
      {Array.isArray(claimStatus?.withheld) && claimStatus.withheld.length > 0 && (
        <small data-role="health-claims-withheld">
          Not checked yet: {claimStatus.withheld.map((item) => humanizeToken(item.token)).join(", ")}. {withheldWhy(claimStatus.withheld)}
        </small>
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
    <section className="v-sheet-row" data-role="diagnostics-command-outcomes">
      <div className="v-command-panel-health-section-head">
        <strong>Commands you’ve run</strong>
        <span>Grouped by the hour</span>
      </div>
      <div className="v-command-panel-health-command-list">
        {commandRows.map((row) => (
          <div key={`${row.metricKey}:${row.bucket.start}`} className="v-sheet-pin-body">
            <time dateTime={row.bucket.start}>{new Date(row.bucket.start).toLocaleString()}</time>
            <TelemetryRowFields row={row} />
          </div>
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
function HealthVerdict({ health }) {
  const standing = Array.isArray(health?.claims) ? health.claims : [];
  const status = health?.claimStatus?.status;
  const evaluated = status === "claims" || status === "nothing_unusual";

  const tone = standing.length > 0 ? "failed" : evaluated ? "ok" : "pending";
  const headline = standing.length > 0
    ? `${standing.length} thing${standing.length === 1 ? "" : "s"} to look at`
    : evaluated
      ? "Nothing looks wrong"
      : "Nothing to report yet";
  const detail = standing.length > 0
    ? standing.map((claim) => claim.label).join(" · ")
    : evaluated
      ? "We checked everything we watch for."
      : "We haven't been able to run these checks yet. That's normal for a new Verse.";

  return (
    <section
      className={`v-command-panel-health-verdict is-tone-${tone}`}
      data-role="health-verdict"
      data-value-tone={tone}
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
        <strong>We couldn’t load this</strong>
        <span>The health information didn’t come back. Try again in a moment.</span>
      </div>
    );
  }

  return (
    <div className="v-command-panel-health" data-role="health-diagnostics" data-health-version={health.version}>
      <HealthVerdict health={health} />

      <PlatformCoverage coverage={health.coverage} />

      <PlatformProbes probes={health.probes} />

      <HealthClaims claims={health.claims} claimStatus={health.claimStatus} />

      <section className="v-sheet-row" data-role="health-current">
        <div className="v-command-panel-health-section-head">
          <strong>Right now</strong>
          <span>Plain facts. We don’t turn these into a score.</span>
        </div>
        <div className="v-command-panel-health-current-grid">
          {health.current.map((measure) => <CurrentMeasure key={measure.key} measure={measure} />)}
        </div>
      </section>

      <section className="v-sheet-row" data-role="health-history">
        <div className="v-command-panel-health-section-head">
          <strong>Recently</strong>
          <span>The last {MAX_POINTS_PER_SIGNAL} hours we recorded for each, within {windowLabel(health.window)}</span>
        </div>
        <HistoryPresence historyStartsAt={health.historyStartsAt}>
          <div className="v-command-panel-health-history-list">
            {health.history.map((series) => <HealthHistorySeries key={series.metricKey} series={series} />)}
          </div>
        </HistoryPresence>
      </section>

      <CommandOutcomeHistory rows={telemetry.rows} />
    </div>
  );
}

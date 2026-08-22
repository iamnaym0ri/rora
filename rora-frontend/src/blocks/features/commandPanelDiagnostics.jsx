import {
  HistoryPresence,
  TelemetryValue,
  telemetryEnvelopeState,
} from "./commandPanelTelemetry.jsx";

const MAX_POINTS_PER_SIGNAL = 12;
const MAX_COMMAND_BUCKETS = 6;

function humanizeToken(value) {
  return String(value || "").replaceAll("_", " ");
}

function windowLabel(window) {
  if (!window) return "unknown window";
  if (window.key === "retained_history") return `retained history (up to ${window.retentionDays || 400} days)`;
  if (window.key === "utc_hour") return "one UTC hour";
  return window.key || "selected window";
}

function windowBounds(window) {
  if (!window?.from && !window?.to) return "bounds unavailable";
  return `${window.from || "start unavailable"} → ${window.to || "end unavailable"}`;
}

function sourceLabel(source) {
  const metrics = Array.isArray(source?.metricKeys) ? source.metricKeys.join(", ") : "unknown metric";
  const rowCount = Number.isFinite(Number(source?.rowCount)) ? ` · ${Number(source.rowCount)} stored row${Number(source.rowCount) === 1 ? "" : "s"}` : "";
  const observations = Array.isArray(source?.observations) && source.observations.length
    ? ` · latest ${source.observations.map((item) => `${item.metricKey}@${item.at}`).join(", ")}`
    : "";
  return `${metrics} · ${source?.field || "unknown field"} · ${source?.coordinate?.kind || "verse"}/${source?.coordinate?.key || "all"} ${source?.bucketKind || "hour"} rows · ${windowLabel(source?.window)} · ${windowBounds(source?.window)}${rowCount}${observations}`;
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
  return (
    <article
      className={`v-command-panel-health-measure is-${state}`}
      data-role="health-current-measure"
      data-health-measure={measure.key}
      data-value-state={state}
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
            ? "Window fully covered"
            : measure.coverage.attestation === "incomplete"
              ? `Window has ${measure.coverage.missedSlots} unrecorded check${measure.coverage.missedSlots === 1 ? "" : "s"} — this is a floor, not a total`
              : "Window coverage unknown — an absence here may be unobserved rather than quiet"}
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
            ? `Checked ${Math.round(measure.freshness.observationAgeSeconds / 60)} min ago`
            : measure.freshness.freshness === "stale"
              ? "Last scheduled check is older than its declared maximum age — not current"
              : measure.freshness.freshness === "not_probed"
                ? (measure.freshness.reason === "write_probe_not_authorized"
                  ? "Not checked on a schedule — write health is traffic-only"
                  : "No scheduled check is declared for this signal")
                : measure.freshness.freshness === "never_ran"
                  ? "No scheduled check has ever run for this signal"
                  : "The scheduled-check store could not be read"}
        </small>
      )}
      {/* The tail's own siblings, from the SAME bucket. A p95 with no median
          beside it is a number an owner cannot calibrate. */}
      {measure.kind === "duration" && telemetryEnvelopeState(measure.envelope) === "ok" && (
        <small data-role="health-measure-latency-context">
          {measure.medianInThatHour?.state === "ok" ? `median ${measure.medianInThatHour.value} ms` : "median unavailable"}
          {measure.maxInThatHour?.state === "ok" ? ` · slowest ${measure.maxInThatHour.value} ms` : ""}
          {measure.samplesInThatHour?.state === "ok" ? ` · ${measure.samplesInThatHour.value} observed in that hour` : ""}
          {measure.source?.summable === false ? " · not combinable across hours" : ""}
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
        <strong>{probes.label || "Scheduled checks"}</strong>
        <span>
          Platform-scoped
          {probes.cadenceSeconds ? ` · every ${Math.round(probes.cadenceSeconds / 60)} min` : ""}
        </span>
      </div>
      {probes.claimText && <p data-role="health-probes-claim">{probes.claimText}</p>}
      {signals.length === 0 ? (
        <p data-role="health-probes-empty">
          No scheduled-check result could be read, so nothing here can say whether a check ran, succeeded or failed.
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
              <span data-role="health-probe-state">
                {signal.substrateState
                  ? humanizeToken(signal.substrateState)
                  : humanizeToken(signal.reason || signal.freshness)}
              </span>
              <small data-role="health-probe-freshness">{signal.freshnessText}</small>
              {signal.observationAge?.state === "ok" && (
                <small data-role="health-probe-age">
                  checked {signal.observationAge.value}s ago · declared maximum {signal.maxObservationAgeSeconds}s
                </small>
              )}
              {signal.targets?.length > 0 && (
                <small data-role="health-provenance">
                  {signal.targets.map((target) => `${target.probeKey}: ${target.outcome || target.reason}`).join(" · ")}
                </small>
              )}
            </article>
          ))}
        </div>
      )}
      {probes.writeProbe && (
        <p data-role="health-probes-write">{probes.writeProbe.text}</p>
      )}
      {probes.source && (
        <small data-role="health-provenance">
          {probes.source.kind} · {probes.source.scope} scope · {probes.source.table}
        </small>
      )}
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
        <span>{humanizeToken(series.signalKind)} · {series.issueLabel}{series.latencyLabel ? ` · ${series.latencyLabel}` : ""}</span>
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
                  ? `p95 ${point.latency.value} ms`
                  : point.latency?.reason === "no_latency_observed"
                    ? "no duration observed"
                    : "p95 unavailable"}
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
        <strong>{coverage?.label || "Telemetry coverage"}</strong>
        <span>Platform-scoped · {humanizeToken(coverage?.attestation || "unattested")}</span>
      </div>
      <TelemetryValue envelope={coverage?.envelope} hideNotApplicable={false} />
      {state === "ok" && (
        <div className="v-command-panel-health-coverage-facts" data-role="health-coverage-facts">
          <span>of {coverage.expected?.state === "ok" ? coverage.expected.value : "—"} scheduled checks</span>
          {coverage.missed?.state === "ok" && coverage.missed.value > 0 && (
            <span data-role="health-coverage-missed">{coverage.missed.value} not recorded</span>
          )}
          {coverage.longestGapSeconds?.state === "ok" && coverage.longestGapSeconds.value > 0 && (
            <span data-role="health-coverage-gap">longest gap {Math.round(coverage.longestGapSeconds.value / 60)} min</span>
          )}
          {coverage.writersObserved?.state === "ok" && (
            <span data-role="health-coverage-writers">{coverage.writersObserved.value} instance{coverage.writersObserved.value === 1 ? "" : "s"} observed</span>
          )}
        </div>
      )}
      {coverage?.attestationText && <p data-role="health-coverage-meaning">{coverage.attestationText}</p>}
      {coverage?.claimText && <p data-role="health-coverage-claim">{coverage.claimText}</p>}
      {coverage?.source && (
        <small data-role="health-provenance">
          {coverage.source.kind} · {coverage.source.scope} scope
          {coverage.cadenceSeconds ? ` · every ${Math.round(coverage.cadenceSeconds / 60)} min` : ""}
          {coverage.window ? ` · ${windowBounds(coverage.window)}` : ""}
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
        <strong>Rules</strong>
        <span>{standing.length === 0 ? "Nothing stands" : `${standing.length} standing`}</span>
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
                      {windowLabel(item.window)} · {windowBounds(item.window)}
                      {Array.isArray(item.metricKeys) ? ` · ${item.metricKeys.join(", ")}` : ""}
                    </small>
                  </div>
                ))}
              </div>
              {/* Where an owner can see it, not only in a report. */}
              <p data-role="health-claim-false-positive"><em>Most likely false positive:</em> {claim.falsePositive}</p>
            </article>
          ))}
        </div>
      )}
      {Array.isArray(claimStatus?.withheld) && claimStatus.withheld.length > 0 && (
        <small data-role="health-claims-withheld">
          Withheld: {claimStatus.withheld.map((item) => `${humanizeToken(item.token)} (${humanizeToken(item.reason)}${item.detail ? `, ${item.detail}` : ""})`).join(" · ")}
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
        <strong>Typed command outcomes</strong>
        <span>Canonical command.results UTC-hour rows</span>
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

export function HealthDiagnostics({ telemetry }) {
  const health = telemetry?.health;
  if (!health || !Array.isArray(health.current) || !Array.isArray(health.history)) {
    return (
      <div className="v-command-panel-insights-state is-unavailable" data-role="health-projection-unavailable">
        <strong>Health diagnostics unavailable</strong>
        <span>The server did not return the canonical health projection.</span>
      </div>
    );
  }

  return (
    <div className="v-command-panel-health" data-role="health-diagnostics" data-health-version={health.version}>
      <PlatformCoverage coverage={health.coverage} />

      <PlatformProbes probes={health.probes} />

      <HealthClaims claims={health.claims} claimStatus={health.claimStatus} />

      <section className="v-sheet-row" data-role="health-current">
        <div className="v-command-panel-health-section-head">
          <strong>What is wrong now</strong>
          <span>Facts only · no score, no grade</span>
        </div>
        <div className="v-command-panel-health-current-grid">
          {health.current.map((measure) => <CurrentMeasure key={measure.key} measure={measure} />)}
        </div>
      </section>

      <section className="v-sheet-row" data-role="health-history">
        <div className="v-command-panel-health-section-head">
          <strong>What has been wrong</strong>
          <span>Most recent {MAX_POINTS_PER_SIGNAL} stored UTC-hour rows per signal in {windowLabel(health.window)}</span>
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

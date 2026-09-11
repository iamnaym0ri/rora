// Command Panel V2, Phase 4. FIXTURE_ONLY browser evidence.
//
// This fixture mounts the real shared read hook and real three-state/history
// primitives. The transport is the only fixture seam: it deterministically
// returns a Phase 3 response or rejects like Axios so the operator-visible
// states can be captured without auth or mutable production data.

import { useMemo, useState } from "react";

import "../../verse-channel-hub.css";
import {
  HistoryPresence,
  TelemetryAvailabilityState,
  TelemetryReadState,
  TelemetryValue,
} from "../../blocks/features/commandPanelTelemetry.jsx";
import { useOperationalTelemetry } from "../useOperationalTelemetry.js";
import { useVerseServices } from "../useVerseServices.js";
import { AttachedServicesSection } from "../../blocks/features/commandPanelServices.jsx";
import { HealthDiagnostics } from "../../blocks/features/commandPanelDiagnostics.jsx";
import CommandPanelWindowPicker from "../../blocks/features/commandPanelWindowPicker.jsx";

// Command Panel V2, Phase 5d. FIXTURE_ONLY attached-services evidence. The keys
// below are fixtures, not services; every label, sentence and evidence key
// arrives as data, exactly as a real declaration carries them.
const SERVICE_FIXTURE = Object.freeze({
  outletSchemaVersion: 1,
  state: "ok",
  reason: null,
  available: [
    { serviceKey: "fixture_reviewer", label: "Fixture reviewer", summary: "A second declared service, not attached.", ownerManaged: true },
  ],
  attached: [{
    serviceKey: "fixture_interpreter",
    label: "Fixture interpreter",
    summary: "Reads this Verse's own closed history and says when something is unusual. Silent when nothing is.",
    state: "active",
    ownerManaged: true,
    boundaryHealth: { lastResultAt: "2026-08-20T12:00:00.000Z", lastResultOutcome: "ok" },
    taps: [{ classKey: "rollups", label: "Computed history", posture: "caught_up" }],
    results: [
      { resultKey: "fixture.status", label: "Interpretation", kind: "state", bucketKind: "current", envelope: { state: "ok", value: "statements" }, statement: null },
      { resultKey: "fixture.statements", label: "Standing statements", kind: "gauge", bucketKind: "current", envelope: { state: "ok", value: 1 }, statement: null },
      { resultKey: "fixture.history_since", label: "Observed history since", kind: "timestamp", bucketKind: "current", envelope: { state: "ok", value: Date.parse("2026-07-15T00:00:00.000Z") }, statement: null },
      { resultKey: "fixture.history_days", label: "Days observed in the last 91", kind: "gauge", bucketKind: "current", envelope: { state: "ok", value: 35 }, statement: null },
      { resultKey: "fixture.computed_through", label: "Computed through", kind: "timestamp", bucketKind: "current", envelope: { state: "unavailable", reason: "read_failed" }, statement: null },
      {
        resultKey: "fixture.level", label: "Weekly activity against this Verse's own recent weeks", kind: "state", bucketKind: "current",
        coversFrom: "2026-08-12T00:00:00.000Z", coversTo: "2026-08-19T00:00:00.000Z",
        envelope: { state: "ok", value: "much_quieter" },
        statement: {
          text: "Over the last seven observed days, activity in this Verse fell to a quarter or less of its own median for the four weeks before it.",
          category: "deviation",
          evidence: ["fixture.level.current", "fixture.level.baseline", "fixture.level.confidence"],
          about: { metricKey: "activity.requests", field: "events", coordinateKind: "verse", coordinateKey: "all", grain: "hour" },
        },
      },
      { resultKey: "fixture.level.current", label: "Observed requests, last 7 observed days", kind: "counter", bucketKind: "current", envelope: { state: "ok", value: 28 }, statement: null },
      { resultKey: "fixture.level.baseline", label: "Median of the 4 weeks before", kind: "counter", bucketKind: "current", envelope: { state: "ok", value: 252 }, statement: null },
      { resultKey: "fixture.level.confidence", label: "Confidence", kind: "state", bucketKind: "current", envelope: { state: "ok", value: "high" }, statement: null },
      // A withdrawn statement: not_applicable with a reason. It must render as SILENCE.
      { resultKey: "fixture.silence", label: "Activity has stopped", kind: "state", bucketKind: "current", envelope: { state: "not_applicable", reason: "nothing_unusual" }, statement: null },
      { resultKey: "fixture.silence.weeks", label: "Weeks without observed activity", kind: "gauge", bucketKind: "current", envelope: { state: "not_applicable", reason: "nothing_unusual" }, statement: null },
    ],
  }],
});

const SILENT_SERVICE_FIXTURE = Object.freeze({
  ...SERVICE_FIXTURE,
  attached: [{
    ...SERVICE_FIXTURE.attached[0],
    results: [
      { resultKey: "fixture.status", label: "Interpretation", kind: "state", bucketKind: "current", envelope: { state: "ok", value: "nothing_unusual" }, statement: null },
      { resultKey: "fixture.statements", label: "Standing statements", kind: "gauge", bucketKind: "current", envelope: { state: "ok", value: 0 }, statement: null },
      { resultKey: "fixture.history_days", label: "Days observed in the last 91", kind: "gauge", bucketKind: "current", envelope: { state: "ok", value: 63 }, statement: null },
      { resultKey: "fixture.level", label: "Weekly activity against this Verse's own recent weeks", kind: "state", bucketKind: "current", envelope: { state: "not_applicable", reason: "nothing_unusual" }, statement: null },
      { resultKey: "fixture.silence", label: "Activity has stopped", kind: "state", bucketKind: "current", envelope: { state: "not_applicable", reason: "nothing_unusual" }, statement: null },
    ],
  }],
});

const STATES = Object.freeze({
  available: Object.freeze({ state: "ok", value: 0 }),
  unavailable: Object.freeze({ state: "unavailable", reason: "dependency_down" }),
  notApplicable: Object.freeze({ state: "not_applicable", reason: "recipe_declares_no_such_entity" }),
});

function healthSource(metricKey, field, key = "24h") {
  return {
    metricKeys: [metricKey],
    field,
    bucketKind: "hour",
    coordinate: { kind: "verse", key: "all" },
    window: { key, from: "2026-08-19T12:00:00.000Z", to: "2026-08-20T12:00:00.000Z", retentionDays: key === "retained_history" ? 400 : undefined },
  };
}

function healthFixture(mode) {
  const dependencyNeverReported = mode === "health_never_reported";
  const readFailed = mode === "health_read_failure";
  const unavailable = { state: "unavailable", reason: "read_failed" };
  const dependencyEnvelope = dependencyNeverReported
    ? { state: "unavailable", reason: "never_reported" }
    : { state: "ok", value: 0 };
  const fullCoverage = {
    attestation: "complete",
    attestationText: "Every expected check-in was recorded for this period.",
    claimText: "At least one backend instance checked in at every expected slot.",
    cadenceSeconds: 300,
    envelope: { state: "ok", value: 288 },
    expected: { state: "ok", value: 288 },
    missed: { state: "ok", value: 0 },
    longestGapSeconds: { state: "ok", value: 0 },
    writersObserved: { state: "ok", value: 2 },
    window: { key: "24h", from: "2026-08-19T12:00:00.000Z", to: "2026-08-20T12:00:00.000Z" },
    source: { kind: "platform_heartbeat", scope: "platform" },
  };
  const completeQualifier = { attestation: "complete", reason: null, missedSlots: 0 };
  const freshQualifier = { freshness: "fresh", observationAgeSeconds: 120 };
  return {
    available: !readFailed,
    reason: readFailed ? "read_failed" : null,
    scope: "diagnostics",
    window: "24h",
    historyStartsAt: "2026-08-19T12:00:00.000Z",
    rows: [],
    health: {
      version: 3,
      window: { key: "24h", from: "2026-08-19T12:00:00.000Z", to: "2026-08-20T12:00:00.000Z" },
      historyStartsAt: "2026-08-19T12:00:00.000Z",
      coverage: {
        label: "Monitoring coverage",
        ...fullCoverage,
      },
      probes: {
        label: "Automatic check-ins",
        cadenceSeconds: 300,
        readOk: true,
        claimText: "These checks reach shared services, not this Verse’s exact content and permissions.",
        signals: [
          {
            metricKey: "health.fixture-writes", label: "Saving changes", freshness: "not_probed",
            reason: "write_probe_not_authorized", substrateState: null, targets: [],
          },
          {
            metricKey: "health.fixture-reads", label: "Loading the Verse", freshness: "fresh",
            substrateState: "available", observationAge: { state: "ok", value: 120 }, targets: [],
          },
          {
            metricKey: "health.fixture-dependency", label: "Shared services", freshness: "fresh",
            substrateState: "available", observationAge: { state: "ok", value: 120 }, targets: [],
          },
        ],
        writeProbe: { text: "Saving is checked only when someone saves." },
      },
      current: [
        {
          key: "last_successful_write", label: "Last successful write", kind: "timestamp",
          envelope: readFailed ? unavailable : { state: "ok", value: Date.parse("2026-08-20T11:42:00.000Z") },
          source: healthSource("health.fixture-writes", "last_successful_at", "retained_history"),
          coverage: completeQualifier,
          freshness: { freshness: "not_probed", reason: "write_probe_not_authorized" },
        },
        {
          key: "failed_writes", label: "Failed writes", kind: "counter",
          envelope: readFailed ? unavailable : { state: "ok", value: 0 },
          source: healthSource("health.fixture-writes", "failed"),
          coverage: completeQualifier,
          freshness: { freshness: "not_probed", reason: "write_probe_not_authorized" },
        },
        {
          key: "degraded_reads", label: "Degraded reads", kind: "counter",
          envelope: readFailed ? unavailable : { state: "ok", value: 0 },
          source: healthSource("health.fixture-reads", "degraded"),
          coverage: completeQualifier,
          freshness: freshQualifier,
        },
        {
          key: "dependencies_unavailable", label: "Dependencies last observed unavailable", kind: "counter",
          envelope: readFailed ? unavailable : dependencyEnvelope,
          source: healthSource("health.fixture-dependency", "current_unavailable", "retained_history"),
          coverage: completeQualifier,
          freshness: freshQualifier,
        },
        {
          key: "slowest_observed_read_hour", label: "Slowest hour for loading", kind: "duration",
          envelope: readFailed ? unavailable : { state: "ok", value: 842 },
          medianInThatHour: { state: "ok", value: 120 },
          maxInThatHour: { state: "ok", value: 1090 },
          samplesInThatHour: { state: "ok", value: 18 },
          source: healthSource("health.fixture-reads", "duration_p95_ms"),
          coverage: completeQualifier,
          freshness: freshQualifier,
        },
      ],
      history: [
        {
          metricKey: "health.fixture-writes", label: "Fixture writes", signalKind: "write", issueLabel: "Failed observations",
          availability: { state: "ok", value: 1 },
          source: healthSource("health.fixture-writes", "failed"),
          points: [{
            bucket: { kind: "hour", start: "2026-08-20T11:00:00.000Z" },
            envelope: { state: "ok", value: 1 },
            source: healthSource("health.fixture-writes", "failed", "utc_hour"),
          }],
        },
        {
          metricKey: "health.fixture-reads", label: "Fixture reads", signalKind: "read", issueLabel: "Degraded observations",
          availability: { state: "ok", value: 1 },
          source: healthSource("health.fixture-reads", "degraded"),
          points: [{
            bucket: { kind: "hour", start: "2026-08-20T10:00:00.000Z" },
            envelope: { state: "ok", value: 2 },
            source: healthSource("health.fixture-reads", "degraded", "utc_hour"),
          }],
        },
        {
          metricKey: "health.fixture-dependency", label: "Fixture dependency", signalKind: "dependency", issueLabel: "Unavailable observations",
          availability: dependencyNeverReported ? { state: "unavailable", reason: "never_reported_in_window" } : { state: "ok", value: 1 },
          source: healthSource("health.fixture-dependency", "unavailable"),
          points: dependencyNeverReported ? [] : [{
            bucket: { kind: "hour", start: "2026-08-20T09:00:00.000Z" },
            envelope: { state: "ok", value: 1 },
            source: healthSource("health.fixture-dependency", "unavailable", "utc_hour"),
          }],
        },
      ],
      claims: [],
      claimStatus: {
        status: "insufficient_history",
        text: "Trend checks need more history.",
        withheld: [{ token: "write_failure_rate_elevated", reason: "insufficient_history", detail: "1/35 covered days" }],
      },
    },
  };
}

function responseFor(mode) {
  if (mode.startsWith("health")) {
    return { data: { telemetry: healthFixture(mode), traceId: "phase7-browser-evidence" } };
  }
  return {
    data: {
      telemetry: {
        available: true,
        scope: "analytics",
        window: "7d",
        historyStartsAt: mode === "no_history" ? null : "2026-08-19T00:00:00.000Z",
        rows: [{
          metricKey: "fixture.three_state",
          family: "platform",
          label: "Fixture state",
          kind: "gauge",
          bucket: { kind: "current", start: "2026-08-19T00:00:00.000Z" },
          values: STATES,
        }],
      },
      traceId: "phase4-browser-evidence",
    },
  };
}

export default function OperationalTelemetryHarness() {
  const [mode, setMode] = useState("states");
  const servicesMode = mode.startsWith("services");
  const healthMode = mode.startsWith("health");
  const transport = useMemo(() => ({
    async get(url) {
      // Phase 5d — the same fixture transport answers the attached-services
      // read, so the REAL hook and the REAL block render fixture data.
      if (String(url).endsWith("/services")) {
        if (mode === "services_unavailable") {
          return { data: { services: { outletSchemaVersion: 1, state: "unavailable", reason: "backend_missing", attached: [], available: [] } } };
        }
        return { data: { services: mode === "services_silent" ? SILENT_SERVICE_FIXTURE : SERVICE_FIXTURE } };
      }
      if (mode === "read_failure") {
        const error = new Error("fixture read failed");
        error.response = {
          status: 503,
          data: { error: "Operational telemetry store is unavailable.", traceId: "phase4-forced-read-failure" },
        };
        throw error;
      }
      return responseFor(mode);
    },
  }), [mode]);
  const state = useOperationalTelemetry({
    transport,
    verseId: 4242,
    scope: healthMode ? "diagnostics" : "analytics",
    window: healthMode ? "24h" : "7d",
  });
  const servicesState = useVerseServices({ transport, verseId: 4242, enabled: servicesMode });
  const values = state.telemetry?.rows?.[0]?.values || STATES;

  return (
    <main className="telemetry-harness v-command-panel" data-role="operational-telemetry-harness" data-mode={mode}>
      <header>
        <p>Command Panel V2 · Phase 4 and 5d · browser evidence</p>
        <h1>Operational telemetry states</h1>
        <div className="telemetry-harness-controls">
          <button type="button" data-role="show-three-states" onClick={() => setMode("states")}>Three states</button>
          <button type="button" data-role="show-no-history" onClick={() => setMode("no_history")}>No history</button>
          <button type="button" data-role="force-read-failure" onClick={() => setMode("read_failure")}>Force read failure</button>
          <button type="button" data-role="show-services" onClick={() => setMode("services")}>Attached services</button>
          <button type="button" data-role="show-services-silent" onClick={() => setMode("services_silent")}>Attached services, silent</button>
          <button type="button" data-role="show-services-unavailable" onClick={() => setMode("services_unavailable")}>Services unavailable</button>
          <button type="button" data-role="show-health" onClick={() => setMode("health")}>Health diagnostics</button>
          <button type="button" data-role="show-health-never-reported" onClick={() => setMode("health_never_reported")}>Dependency never reported</button>
          <button type="button" data-role="show-health-read-failure" onClick={() => setMode("health_read_failure")}>Health read failure</button>
        </div>
      </header>

      <section className="telemetry-harness-panel" aria-live="polite">
        {servicesMode ? (
          <AttachedServicesSection state={servicesState} />
        ) : healthMode ? (
          <>
            <CommandPanelWindowPicker value="24h" onChange={() => {}} onReload={state.reload} label="diagnostics" />
            {state.status !== "ready" ? (
              <TelemetryReadState status={state.status} error={state.error} onRetry={state.reload} label="health diagnostics" />
            ) : state.telemetry?.available === false ? (
              <TelemetryAvailabilityState telemetry={state.telemetry} onRetry={state.reload} label="Health diagnostics" />
            ) : (
              <HealthDiagnostics telemetry={state.telemetry} />
            )}
          </>
        ) : state.status !== "ready" ? (
          <TelemetryReadState status={state.status} error={state.error} onRetry={state.reload} label="operational telemetry" />
        ) : state.telemetry?.available === false ? (
          <TelemetryAvailabilityState telemetry={state.telemetry} onRetry={state.reload} />
        ) : (
          <>
            <div className="telemetry-harness-grid" data-role="telemetry-three-state-grid">
              <article data-state-card="ok">
                <span>Successful empty read</span>
                <TelemetryValue envelope={values.available} />
              </article>
              <article data-state-card="unavailable">
                <span>Unavailable source</span>
                <TelemetryValue envelope={values.unavailable} />
              </article>
              <article data-state-card="not_applicable">
                <span>Not declared by recipe</span>
                <TelemetryValue envelope={values.notApplicable} hideNotApplicable={false} />
              </article>
            </div>
            <div className="telemetry-harness-history">
              <h2>Retained history</h2>
              <HistoryPresence historyStartsAt={state.telemetry?.historyStartsAt}>
                <div className="telemetry-harness-observation">Recorded observations render here.</div>
              </HistoryPresence>
            </div>
          </>
        )}
      </section>
    </main>
  );
}

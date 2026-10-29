// Command Panel V2 — SHEET ELIMINATION. Analytics and Diagnostics, embedded.
//
// THESE TWO NEEDED NO DECLARATION, and saying why is the point.
//
// The other eighteen migrated rows were hand-written forms and lists whose
// content was recipe knowledge — a channel has a slug, a kind, a write policy —
// and that knowledge moved into a declaration so the panel could stop holding
// it. Analytics and Diagnostics never held any. They render telemetry
// ENVELOPES through components Phase 4 and Phase 7 already built
// (`TelemetryValue`, `TelemetryReadState`, `TelemetryAvailabilityState`,
// `HistoryPresence`, `HealthDiagnostics`), every one of them recipe-neutral and
// driven by the declared `metricDimensions` coordinate.
//
// Their only recipe-specific part was the HOST: a sheet that replaced the panel
// to show them. Expressing them as field declarations would mean re-describing
// Phase 4's three-state envelope rendering in a form language, which would be
// strictly worse than mounting the components that already do it. So the sheet
// is deleted and the components move into the body unchanged.
//
// The structural rule travels with them: a recipe with no declared dimension
// has no corresponding breakdown surface. A declared dimension with no values
// may render an empty state inside that real surface; an undeclared concept is
// omitted instead of being explained to the user.
import { CommandTaskPage } from '../../commands/pages/CommandTaskPage.jsx';
import CommandRefreshButton from '../../commands/pages/CommandRefreshButton.jsx';
import { useMemo, useState } from "react";
import axios from "../../axios.jsx";
import { useVerse } from "../../verseContext.js";
import { VERSE_CAPABILITY, can } from "../../commands/verseAuthority.js";
import { useOperationalTelemetry } from "../../commands/useOperationalTelemetry.js";
import {
  HistoryPresence,
  TelemetryAvailabilityState,
  TelemetryReadState,
  TelemetryValue,
} from "./commandPanelTelemetry.jsx";
import { HealthDiagnostics } from "./commandPanelDiagnostics.jsx";
import { CommandPanelServicesForSection } from "./commandPanelServices.jsx";
import {
  declaredMetricBreakdowns,
  metricGridStyle,
  visibleMetricRows,
} from "./commandPanelMetricGrid.js";
import CommandPanelWindowPicker from "./commandPanelWindowPicker.jsx";

/**
 * Analytics. The Verse's own current gauges and every contract-declared
 * breakdown live in one section. No recipe vocabulary is embedded here: a
 * dimension, its label, its values, and its rows all travel in the response.
 */
export function CommandPanelAnalyticsSection() {
  const { verseId, verseActor } = useVerse();
  const [window, setWindow] = useState("7d");
  const allowed = verseActor ? can(verseActor, VERSE_CAPABILITY.ANALYTICS_VIEW) : false;
  const telemetryState = useOperationalTelemetry({
    transport: axios,
    verseId,
    scope: "analytics",
    window,
    enabled: allowed,
  });

  const currentRows = useMemo(
    () => (Array.isArray(telemetryState.telemetry?.rows) ? telemetryState.telemetry.rows : [])
      .filter((row) => row?.bucket?.kind === "current"),
    [telemetryState.telemetry],
  );
  // A slice is a breakdown of one of these numbers, not another one of them.
  // Mixing them is how "42 messages" ends up beside seven smaller numbers with
  // nothing saying how they relate.
  const rows = useMemo(() => currentRows.filter((row) => row?.sliced !== true), [currentRows]);
  const visibleRows = useMemo(() => visibleMetricRows(rows), [rows]);
  const dimensions = Array.isArray(telemetryState.telemetry?.dimensions) ? telemetryState.telemetry.dimensions : [];
  const dimensionSections = useMemo(
    () => declaredMetricBreakdowns(dimensions, currentRows),
    [currentRows, dimensions],
  );

  if (!allowed) {
    return (
      <div className="v-command-panel-insights" data-role="command-panel-analytics">
        <div className="v-command-panel-insights-note is-unavailable" data-value-state="unavailable">
          The owner hasn’t given you access to this Verse’s numbers.
        </div>
      </div>
    );
  }

  return (
    <div className="v-command-panel-insights" data-role="command-panel-analytics">
      <CommandPanelWindowPicker value={window} onChange={setWindow} onReload={telemetryState.reload} label="analytics" />

      {telemetryState.status !== "ready" ? (
        <TelemetryReadState status={telemetryState.status} error={telemetryState.error} onRetry={telemetryState.reload} label="these numbers" />
      ) : telemetryState.telemetry?.available === false ? (
        <TelemetryAvailabilityState telemetry={telemetryState.telemetry} onRetry={telemetryState.reload} label="these numbers" />
      ) : (
        <>
          <section className="v-command-panel-analytics-block" data-role="analytics-totals">
            <div className="v-command-panel-insights-subhead">Verse totals</div>
            <div className="v-command-panel-insights-note">
              Values below are current gauges. The history window scopes retained-history presence; it does not turn gauges into window totals.
            </div>
            <div
              className="v-command-panel-insights-metrics"
              data-role="verse-stats-list"
              style={metricGridStyle(visibleRows.length)}
            >
              {visibleRows.map((row) => (
                <div key={row.metricKey} className="v-command-panel-insights-metric" data-role="verse-stats-row" data-key={row.metricKey}>
                  <TelemetryValue envelope={row?.values?.value} kind={row.kind} />
                  <span className="v-command-panel-insights-metric-label">{row.label}</span>
                </div>
              ))}
            </div>
          </section>

          {dimensionSections.map(({ dimension, rows: breakdownRows }) => (
            <section
              key={dimension.key}
              className="v-command-panel-analytics-block"
              data-role="analytics-metric-breakdown"
              data-dimension={dimension.key}
            >
              <div className="v-command-panel-insights-subhead">
                Broken down by {dimension.label.toLowerCase()}
              </div>
              {breakdownRows.length === 0 ? (
                <div className="v-command-panel-insights-note" data-role="metric-breakdown-empty">
                  No values have been recorded for this breakdown yet.
                </div>
              ) : (
                <>
                  <div className="v-command-panel-insights-note" data-role="metric-breakdown-scope">
                    Current gauges grouped by {dimension.label.toLowerCase()}. Each recorded slice belongs to the
                    Verse total above.
                  </div>
                  <div
                    className="v-command-panel-insights-metrics"
                    data-role="metric-breakdown-list"
                    style={metricGridStyle(breakdownRows.length)}
                  >
                    {breakdownRows.map((row) => (
                      <div
                        key={`${row.metricKey}:${row.coordinate.key}`}
                        className="v-command-panel-insights-metric"
                        data-role="metric-breakdown-row"
                        data-key={row.metricKey}
                        data-coordinate={row.coordinate.key}
                      >
                        {/* The label travels in the response. A lookup here would be
                            a recipe branch inside a shared surface. */}
                        <strong className="v-command-panel-insights-metric-name">
                          {dimension.values?.[row.coordinate.key] || row.coordinate.key}
                        </strong>
                        <span className="v-command-panel-insights-metric-label">{row.label}</span>
                        <TelemetryValue envelope={row?.values?.value} kind={row.kind} />
                      </div>
                    ))}
                  </div>
                  <div className="v-command-panel-insights-note" data-role="metric-breakdown-retention">
                    Breakdown history is retained {telemetryState.telemetry?.retention?.slicedDays ?? 400} days,
                    which is shorter than the Verse-wide row.
                  </div>
                </>
              )}
            </section>
          ))}

          <HistoryPresence historyStartsAt={telemetryState.telemetry?.historyStartsAt}>
            <div className="v-command-panel-insights-note">The full history is under Insights.</div>
          </HistoryPresence>
        </>
      )}
      <CommandPanelServicesForSection section="analytics" />
    </div>
  );
}

/**
 * Diagnostics. `HealthDiagnostics` was already panel code — its only production
 * importer was the sheet host — so this is the wrapper being removed, not the
 * work being redone.
 */
export function CommandPanelDiagnosticsSection() {
  const { verseId, verseActor } = useVerse();
  const [window, setWindow] = useState("24h");
  const allowed = verseActor ? can(verseActor, VERSE_CAPABILITY.DIAGNOSTICS_VIEW) : false;
  const telemetryState = useOperationalTelemetry({
    transport: axios,
    verseId,
    scope: "diagnostics",
    window,
    enabled: allowed,
  });

  if (!allowed) {
    return (
      <div className="v-command-panel-insights" data-role="command-panel-diagnostics">
        <div className="v-command-panel-insights-note is-unavailable" data-value-state="unavailable">
          You cannot view Verse diagnostics.
        </div>
      </div>
    );
  }

  return (
    <CommandTaskPage verseScoped title="Health" data-role="command-panel-diagnostics-page"
      description="See what is working, what needs attention, and what has not been checked yet."
      actions={<CommandRefreshButton label="Refresh health" onRefresh={telemetryState.reload} confirmation="Health refreshed" />}>
    <div className="v-command-panel-insights" data-role="command-panel-diagnostics">
      <CommandPanelWindowPicker value={window} onChange={setWindow} label="diagnostics" />
      {telemetryState.status !== "ready" ? (
        <TelemetryReadState status={telemetryState.status} error={telemetryState.error} onRetry={telemetryState.reload} label="diagnostics" />
      ) : telemetryState.telemetry?.available === false ? (
        <TelemetryAvailabilityState telemetry={telemetryState.telemetry} onRetry={telemetryState.reload} label="Diagnostics" />
      ) : (
        <HealthDiagnostics telemetry={telemetryState.telemetry} />
      )}
    </div>
    </CommandTaskPage>
  );
}

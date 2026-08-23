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
// The absence rule travels with them: a recipe with no channel dimension has no
// per-channel numbers, and that is rendered as an absence, never as a zero.
import { useMemo, useState } from "react";
import axios from "../../axios.jsx";
import { useVerse } from "../../verseContext.js";
import { VERSE_CAPABILITY, can } from "../../commands/verseAuthority.js";
import { OPERATIONAL_TELEMETRY_WINDOWS } from "../../commands/operationalTelemetry.js";
import { useOperationalTelemetry } from "../../commands/useOperationalTelemetry.js";
import {
  HistoryPresence,
  TelemetryAvailabilityState,
  TelemetryReadState,
  TelemetryValue,
  telemetryEnvelopeState,
} from "./commandPanelTelemetry.jsx";
import { HealthDiagnostics } from "./commandPanelDiagnostics.jsx";
import { CommandPanelServicesForSection } from "./commandPanelServices.jsx";

function WindowPicker({ value, onChange, onReload, label }) {
  return (
    <div className="v-command-panel-insights-controls" data-role={`${label}-controls`}>
      <label className="v-command-panel-insights-note">
        <span>Show</span>
        <select value={value} onChange={(event) => onChange(event.target.value)} data-role={`${label}-window`}>
          {OPERATIONAL_TELEMETRY_WINDOWS.map((option) => <option key={option} value={option}>{option}</option>)}
        </select>
      </label>
      <button type="button" className="v-command-panel-insights-retry" onClick={onReload}>Refresh</button>
    </div>
  );
}

/**
 * Analytics. Both halves of what `verseStats` showed — the Verse's own current
 * gauges, and the per-channel breakdown — in one section rather than two
 * openings of one sheet. Nothing is added: the sheet rendered whichever half
 * the opening command asked for, and an embedded section has no opener to ask.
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
  const dimensions = Array.isArray(telemetryState.telemetry?.dimensions) ? telemetryState.telemetry.dimensions : [];
  const channelDimension = dimensions.find((dimension) => dimension.key === "channel") || null;
  const slicedRows = useMemo(
    () => currentRows.filter((row) => row?.sliced === true && row?.coordinate?.kind === "channel"),
    [currentRows],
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
      <WindowPicker value={window} onChange={setWindow} onReload={telemetryState.reload} label="analytics" />
      <div className="v-command-panel-insights-note">
        Values below are current gauges. The selector scopes retained-history presence; it does not turn gauges into window totals.
      </div>

      {telemetryState.status !== "ready" ? (
        <TelemetryReadState status={telemetryState.status} error={telemetryState.error} onRetry={telemetryState.reload} label="these numbers" />
      ) : telemetryState.telemetry?.available === false ? (
        <TelemetryAvailabilityState telemetry={telemetryState.telemetry} onRetry={telemetryState.reload} label="these numbers" />
      ) : (
        <>
          <div className="v-command-panel-insights-metrics" data-role="verse-stats-list">
            {rows.map((row) => {
              const envelope = row?.values?.value;
              if (telemetryEnvelopeState(envelope) === "not_applicable") return null;
              return (
                <div key={row.metricKey} className="v-command-panel-insights-metric" data-role="verse-stats-row" data-key={row.metricKey}>
                  <strong>{row.label}</strong>
                  <TelemetryValue envelope={envelope} kind={row.kind} />
                </div>
              );
            })}
          </div>

          <div className="v-command-panel-insights-subhead">Broken down by channel</div>
          {!channelDimension ? (
            // NOT ZERO. A recipe with no channels has no channel numbers, and
            // rendering "0" per channel would be the absence-as-a-number defect
            // Phase 4 spent a phase removing.
            <div className="v-command-panel-insights-note" data-role="channel-stats-not-applicable">
              This recipe has no channels, so there is nothing to slice by channel. That is not a count of zero.
            </div>
          ) : slicedRows.length === 0 ? (
            <div className="v-command-panel-insights-note" data-role="channel-stats-empty">
              No per-channel values have been recorded yet.
            </div>
          ) : (
            <>
              <div className="v-command-panel-insights-note" data-role="channel-stats-scope">
                Current gauges, broken down by {channelDimension.label.toLowerCase()}. Slices include an explicit
                “Not in a channel” share, so they add up to the Verse total above.
              </div>
              <div className="v-command-panel-insights-metrics" data-role="channel-stats-list">
                {slicedRows.map((row) => (
                  <div
                    key={`${row.metricKey}:${row.coordinate.key}`}
                    className="v-command-panel-insights-metric"
                    data-role="channel-stats-row"
                    data-key={row.metricKey}
                    data-coordinate={row.coordinate.key}
                  >
                    {/* The label travels in the response. A lookup here would be
                        a recipe branch inside a shared surface. */}
                    <strong>{channelDimension.values?.[row.coordinate.key] || row.coordinate.key}</strong>
                    <span className="v-command-panel-insights-note">{row.label}</span>
                    <TelemetryValue envelope={row?.values?.value} kind={row.kind} />
                  </div>
                ))}
              </div>
              <div className="v-command-panel-insights-note" data-role="channel-stats-retention">
                Per-channel history is retained {telemetryState.telemetry?.retention?.slicedDays ?? 400} days,
                which is shorter than the Verse-wide row.
              </div>
            </>
          )}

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
    <div className="v-command-panel-insights" data-role="command-panel-diagnostics">
      <div className="v-command-panel-insights-note" data-role="recipe-diagnostics-hint">
        Platform-side measurements for this Verse. A quiet stretch counts as healthy only when monitoring coverage is confirmed.
      </div>
      <WindowPicker value={window} onChange={setWindow} onReload={telemetryState.reload} label="diagnostics" />
      {telemetryState.status !== "ready" ? (
        <TelemetryReadState status={telemetryState.status} error={telemetryState.error} onRetry={telemetryState.reload} label="diagnostics" />
      ) : telemetryState.telemetry?.available === false ? (
        <TelemetryAvailabilityState telemetry={telemetryState.telemetry} onRetry={telemetryState.reload} label="Diagnostics" />
      ) : (
        <HealthDiagnostics telemetry={telemetryState.telemetry} />
      )}
    </div>
  );
}

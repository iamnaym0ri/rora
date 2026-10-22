import { useCallback, useEffect, useMemo, useState } from "react";
import { RotateCcw } from "lucide-react";

import axios from "../../axios.jsx";
import { useOperationalTelemetry } from "../../commands/useOperationalTelemetry.js";
import { useVerse } from "../../verseContext.js";
import {
  HistoryPresence,
  TelemetryAvailabilityState,
  TelemetryReadState,
  TelemetryValue,
  formatTelemetryValue,
  telemetryEnvelopeState,
  telemetryEnvelopeTone,
} from "./commandPanelTelemetry.jsx";
import {
  metricGridStyle,
  visibleMetricRows,
} from "./commandPanelMetricGrid.js";
import CommandPanelWindowPicker from "./commandPanelWindowPicker.jsx";

const OVERVIEW_PLATFORM_KEYS = Object.freeze([
  "platform.members.active",
  "moderation.reports.actionable",
  "platform.access_requests.pending",
  "platform.activity.last_at",
]);

// NAMING PASS. "Countable", "gauge" and "observed request activity" are the
// system's words for these groups, not a person's. The replacements say what is
// in the group; none of them claims more than the group contains.
const FAMILY_LABELS = Object.freeze({
  entity: "What's in this Verse",
  platform: "People and activity",
  moderation: "Reports",
  activity: "Recorded activity",
});

// A SLICE IS NOT A METRIC OF ITS OWN, and these two lists are of metrics.
//
// Analytics has always filtered `sliced` out and rendered each contract-declared
// breakdown in its own block; Verse Home and Insights never did. That
// was invisible for as long as no slice existed — and no slice existed, because
// `withSlices` was writing an invalid coordinate key and failing the whole
// rollup batch. With that repaired, the first Channel Hub to render showed the
// Verse-wide "Messages 6" beside seven more cards each also labelled "Messages",
// one per channel. Declared breakdowns belong in Analytics; this is the metric list.
function currentRows(telemetry) {
  return (Array.isArray(telemetry?.rows) ? telemetry.rows : [])
    .filter((row) => row?.bucket?.kind === "current" && row?.sliced !== true);
}

function historyRows(telemetry) {
  return (Array.isArray(telemetry?.rows) ? telemetry.rows : [])
    .filter((row) => row?.bucket?.kind !== "current" && row?.sliced !== true);
}

function rowsByFamily(rows) {
  const grouped = new Map();
  for (const row of rows) {
    const key = row?.family || "other";
    if (!grouped.has(key)) grouped.set(key, []);
    grouped.get(key).push(row);
  }
  return grouped;
}

function formatAuditTime(value) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleString();
}

function auditTone(actionType) {
  const value = String(actionType || "").toLowerCase();
  if (value.includes("moder") || value.includes("ban") || value.includes("remove")) return "danger";
  if (value.includes("config") || value.includes("design") || value.includes("update")) return "config";
  if (value.includes("member") || value.includes("invite")) return "member";
  return "default";
}

function metricField(row) {
  return row?.family === "activity" ? "events" : "value";
}

function renderableMetricRows(rows) {
  return visibleMetricRows(rows, metricField);
}

function MetricCard({ row }) {
  const envelope = row?.values?.[metricField(row)];
  if (telemetryEnvelopeState(envelope) === "not_applicable") return null;
  return (
    <div
      className={`v-command-panel-insights-metric is-tone-${telemetryEnvelopeTone(envelope)}`}
      data-role="telemetry-metric"
      data-metric-key={row.metricKey}
      data-value-state={telemetryEnvelopeState(envelope)}
      data-value-tone={telemetryEnvelopeTone(envelope)}
    >
      <TelemetryValue envelope={envelope} kind={row.kind} />
      <span className="v-command-panel-insights-metric-label">{row.label}</span>
      {row.family === "activity" && (
        <span className="v-command-panel-insights-metric-secondary">
          Counted by the hour. Each hour is its own number — they don&apos;t add up to a total.
        </span>
      )}
    </div>
  );
}

function QuickActions({ commands, onRunCommand }) {
  const actions = useMemo(() => {
    const chosen = [];
    const groups = new Set();
    for (const command of Array.isArray(commands) ? commands : []) {
      if (!command?.enabled || !command?.intent || groups.has(command.group)) continue;
      if (["stats", "diagnostics", "support", "navigation"].includes(command.group)) continue;
      chosen.push(command);
      groups.add(command.group);
      if (chosen.length === 5) break;
    }
    return chosen;
  }, [commands]);

  return (
    <section className="v-command-panel-home-actions v-command-panel-section-card" data-role="command-panel-home-actions">
      <div className="v-command-panel-insights-subhead">Quick Access</div>
      {actions.length === 0 ? (
        <div className="v-command-panel-insights-note">
          There is nothing here for you to do right now.
        </div>
      ) : actions.map((command) => (
        <button
          key={command.id}
          type="button"
          className="v-command-panel-home-action"
          data-command-id={command.id}
          data-tone={command.danger ? "danger" : undefined}
          onClick={() => { void onRunCommand?.(command); }}
        >
          <span>{command.label}</span>
          <small>{command.description || command.group}</small>
        </button>
      ))}
    </section>
  );
}

// The former Overview command list is now the recipe-neutral Verse landing
// surface. "Verse Home" is the Phase 4 proposed label; the report records the
// naming decision explicitly.
export default function CommandPanelOverviewSection({ commands = [], onRunCommand = null }) {
  const { verseId } = useVerse();
  const telemetryState = useOperationalTelemetry({
    transport: axios,
    verseId,
    scope: "analytics",
    window: "7d",
  });

  const rows = useMemo(() => {
    const available = currentRows(telemetryState.telemetry);
    return renderableMetricRows([
      ...available.filter((row) => row.family === "entity"),
      ...OVERVIEW_PLATFORM_KEYS
        .map((key) => available.find((row) => row.metricKey === key))
        .filter(Boolean),
    ]);
  }, [telemetryState.telemetry]);

  if (telemetryState.status !== "ready") {
    return (
      <div className="v-command-panel-insights" data-role="command-panel-home">
        <TelemetryReadState
          status={telemetryState.status}
          error={telemetryState.error}
          onRetry={telemetryState.reload}
          label="your Verse"
        />
        <QuickActions commands={commands} onRunCommand={onRunCommand} />
      </div>
    );
  }

  if (telemetryState.telemetry?.available === false) {
    return (
      <div className="v-command-panel-insights" data-role="command-panel-home">
        <TelemetryAvailabilityState telemetry={telemetryState.telemetry} onRetry={telemetryState.reload} label="your Verse" />
        <QuickActions commands={commands} onRunCommand={onRunCommand} />
      </div>
    );
  }

  return (
    <div className="v-command-panel-insights" data-role="command-panel-home">
      <section className="v-command-panel-metric-family" data-family="overview">
        <div className="v-command-panel-insights-head">
          <span className="v-command-panel-insights-count">How your Verse is doing right now</span>
          <button type="button" className="v-command-panel-insights-refresh v-command-panel-utility" onClick={telemetryState.reload} aria-label="Refresh overview">
            <RotateCcw className="v-command-panel-phone-icon" size={18} aria-hidden="true" /><span className="v-command-panel-utility-label">Refresh</span>
          </button>
        </div>
        <div
          className="v-command-panel-insights-metrics"
          data-role="command-panel-home-metrics"
          style={metricGridStyle(rows.length)}
        >
          {rows.map((row) => <MetricCard key={row.metricKey} row={row} />)}
        </div>
      </section>
      <QuickActions commands={commands} onRunCommand={onRunCommand} />
    </div>
  );
}

function HistorySeries({ row, field, fieldLabel }) {
  const points = row.points;
  const densityClass = points.length <= 2 ? "is-summary" : points.length <= 6 ? "is-compact" : "";
  const timestampSeries = points.some((point) => point?.kind === "timestamp");
  if (timestampSeries) {
    return (
      <div
        className={`v-command-panel-history-series ${densityClass}`.trim()}
        data-metric-key={row.metricKey}
        data-field={field}
        data-point-count={points.length}
      >
        <div className="v-command-panel-history-series-head">
          <strong>{row.label}</strong>
          {fieldLabel && <span>{fieldLabel}</span>}
        </div>
        <div className="v-command-panel-history-timestamps" role="list">
          {points.map((point) => {
            const envelope = point?.values?.[field];
            const valueState = telemetryEnvelopeState(envelope);
            const bucket = new Date(point.bucket.start);
            const bucketLabel = Number.isNaN(bucket.getTime()) ? point.bucket.start : bucket.toLocaleString();
            return (
              <div
                key={`${point.bucket.kind}:${point.bucket.start}:${field}`}
                className={`v-command-panel-history-timestamp is-${valueState}`}
                data-value-state={valueState}
                role="listitem"
              >
                <time dateTime={point.bucket.start}>{bucketLabel}</time>
                <TelemetryValue envelope={envelope} kind="timestamp" compact />
              </div>
            );
          })}
        </div>
      </div>
    );
  }
  const okayValues = points
    .map((point) => point?.values?.[field])
    .filter((value) => telemetryEnvelopeState(value) === "ok")
    .map((value) => Number(value.value))
    .filter(Number.isFinite);
  const max = Math.max(1, ...okayValues);
  return (
    <div
      className={`v-command-panel-history-series ${densityClass}`.trim()}
      data-metric-key={row.metricKey}
      data-field={field}
      data-point-count={points.length}
    >
      <div className="v-command-panel-history-series-head">
        <strong>{row.label}</strong>
        {fieldLabel && <span>{fieldLabel}</span>}
      </div>
      <div className="v-command-panel-history-points" role="list">
        {points.map((point) => {
          const envelope = point?.values?.[field];
          const valueState = telemetryEnvelopeState(envelope);
          const numeric = valueState === "ok" ? Number(envelope.value) : 0;
          const height = valueState === "ok" ? Math.max(3, Math.round((numeric / max) * 100)) : 100;
          const bucket = new Date(point.bucket.start);
          const bucketLabel = Number.isNaN(bucket.getTime()) ? point.bucket.start : bucket.toLocaleString();
          return (
            <div
              key={`${point.bucket.kind}:${point.bucket.start}:${field}`}
              className={`v-command-panel-history-point is-${valueState}`}
              data-value-state={valueState}
              role="listitem"
              title={`${bucketLabel}: ${formatTelemetryValue(envelope, { kind: point.kind })}`}
            >
              <span className="v-command-panel-history-bar" style={{ height: `${height}%` }} aria-hidden="true" />
              <span className="v-command-panel-history-point-value">
                <TelemetryValue envelope={envelope} kind={point.kind} compact />
              </span>
              <time dateTime={point.bucket.start}>{bucketLabel}</time>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function HistoricalTelemetry({ telemetry }) {
  const series = useMemo(() => {
    const byMetric = new Map();
    for (const point of historyRows(telemetry)) {
      if (!byMetric.has(point.metricKey)) {
        byMetric.set(point.metricKey, { metricKey: point.metricKey, label: point.label, family: point.family, points: [] });
      }
      byMetric.get(point.metricKey).points.push(point);
    }
    return [...byMetric.values()];
  }, [telemetry]);

  const grouped = useMemo(() => rowsByFamily(series), [series]);

  return (
    <HistoryPresence historyStartsAt={telemetry?.historyStartsAt}>
      <div className="v-command-panel-history-family-list">
        {[...grouped.entries()].map(([family, familyRows]) => (
          <section key={family} className="v-command-panel-history-family" data-family={family}>
            <div className="v-command-panel-history-family-title">{FAMILY_LABELS[family] || family}</div>
            <div className="v-command-panel-history-series-grid">
              {familyRows.flatMap((row) => row.family === "activity" ? [
                <HistorySeries key={`${row.metricKey}:events`} row={row} field="events" fieldLabel="Actions per hour, counted in UTC" />,
                <HistorySeries key={`${row.metricKey}:unique_actors`} row={row} field="unique_actors" fieldLabel="People active in each UTC hour; hours do not add up" />,
              ] : [
                <HistorySeries key={`${row.metricKey}:value`} row={row} field="value" fieldLabel="Value recorded at each check" />,
              ])}
            </div>
          </section>
        ))}
      </div>
    </HistoryPresence>
  );
}

export function CommandPanelVerseLogsSection() {
  const { verseId } = useVerse();
  const [state, setState] = useState({ status: "loading", audit: null, error: "" });
  const load = useCallback(async () => {
    if (!verseId) return;
    setState((current) => ({ ...current, status: "loading", error: "" }));
    try {
      const response = await axios.get(`/verses/${encodeURIComponent(String(verseId))}/admin/audit`, {
        params: { limit: 25 },
      });
      setState({ status: "ready", audit: response.data?.audit || null, error: "" });
    } catch (error) {
      setState({
        status: "error",
        audit: null,
        error: error?.response?.data?.error || "This could not be loaded just now.",
      });
    }
  }, [verseId]);

  useEffect(() => { void load(); }, [load]);

  const entries = Array.isArray(state.audit?.entries) ? state.audit.entries : [];
  return (
    <div className="v-command-panel-insights v-command-panel-verse-logs" data-role="command-panel-verse-logs">
      <section className="v-command-panel-insights-auditwrap" data-role="owner-control-activity">
        <div className="v-command-panel-insights-subhead">What you and your moderators have done</div>
        <div className="v-command-panel-insights-note">
          Recorded control audit entries for this Verse. Runtime errors, ordinary member activity, and events that were not written to this audit stream are not included.
        </div>
        {state.status === "loading" ? (
          <div className="v-command-panel-insights-note">Loading…</div>
        ) : state.status === "error" || state.audit?.available === false ? (
          <div className="v-command-panel-insights-note is-unavailable" data-value-state="unavailable">
            {state.error || state.audit?.reason || "This could not be loaded just now."}
            <button type="button" className="v-command-panel-insights-retry" onClick={load}>Retry</button>
          </div>
        ) : entries.length === 0 ? (
          <div className="v-command-panel-insights-note">Nothing yet. Actions you take in this panel are recorded here.</div>
        ) : (
          <ul className="v-command-panel-insights-audit">
            {entries.map((entry) => (
              <li key={entry.id} className="v-command-panel-insights-audit-row">
                <span className={`v-command-panel-insights-audit-tag tag-${auditTone(entry.actionType)}`}>
                  {String(entry.actionType || "event").split(".").pop()}
                </span>
                <span className="v-command-panel-insights-audit-summary">
                  {entry.summary || entry.actionType || "An action in this Verse"}
                </span>
                <time className="v-command-panel-insights-audit-time" dateTime={entry.createdAt || undefined}>
                  {formatAuditTime(entry.createdAt)}
                </time>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

export function CommandPanelInsightsSection() {
  const { verseId } = useVerse();
  const [window, setWindow] = useState("7d");
  const telemetryState = useOperationalTelemetry({
    transport: axios,
    verseId,
    scope: "analytics",
    window,
  });
  const grouped = useMemo(
    () => rowsByFamily(currentRows(telemetryState.telemetry)),
    [telemetryState.telemetry],
  );

  return (
    <div className="v-command-panel-insights" data-role="command-panel-insights">
      <CommandPanelWindowPicker
        value={window}
        onChange={setWindow}
        onReload={telemetryState.reload}
        label="insights"
      />

      {telemetryState.status !== "ready" ? (
        <TelemetryReadState
          status={telemetryState.status}
          error={telemetryState.error}
          onRetry={telemetryState.reload}
          label="insights"
        />
      ) : telemetryState.telemetry?.available === false ? (
        <TelemetryAvailabilityState telemetry={telemetryState.telemetry} onRetry={telemetryState.reload} label="Insights" />
      ) : (
        <>
          {[...grouped.entries()].map(([family, familyRows]) => {
            const rows = renderableMetricRows(familyRows);
            if (rows.length === 0) return null;
            return (
              <section key={family} className="v-command-panel-metric-family" data-family={family}>
                <div className="v-command-panel-insights-subhead">{FAMILY_LABELS[family] || family}</div>
                <div className="v-command-panel-insights-metrics" style={metricGridStyle(rows.length)}>
                  {rows.map((row) => <MetricCard key={row.metricKey} row={row} />)}
                </div>
              </section>
            );
          })}
          <div className="v-command-panel-insights-subhead">Over time</div>
          <HistoricalTelemetry telemetry={telemetryState.telemetry} />
        </>
      )}
    </div>
  );
}

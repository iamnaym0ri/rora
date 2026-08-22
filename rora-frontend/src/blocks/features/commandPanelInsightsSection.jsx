import { useCallback, useEffect, useMemo, useState } from "react";

import axios from "../../axios.jsx";
import { OPERATIONAL_TELEMETRY_WINDOWS } from "../../commands/operationalTelemetry.js";
import { useOperationalTelemetry } from "../../commands/useOperationalTelemetry.js";
import { useVerseServices } from "../../commands/useVerseServices.js";
import { useVerse } from "../../verseContext.js";
import { VERSE_CAPABILITY, can } from "../../commands/verseAuthority.js";
import { AttachedServicesSection } from "./commandPanelServices.jsx";
import {
  HistoryPresence,
  TelemetryAvailabilityState,
  TelemetryReadState,
  TelemetryValue,
  formatTelemetryValue,
  telemetryEnvelopeState,
} from "./commandPanelTelemetry.jsx";

const OVERVIEW_PLATFORM_KEYS = Object.freeze([
  "platform.members.active",
  "moderation.reports.actionable",
  "platform.access_requests.pending",
  "platform.activity.last_at",
]);

const FAMILY_LABELS = Object.freeze({
  entity: "Recipe countables",
  platform: "Platform gauges",
  moderation: "Moderation status",
  activity: "Observed request activity",
});

const WINDOW_LABELS = Object.freeze({
  "24h": "24 hours",
  "7d": "7 days",
  "30d": "30 days",
  all: "All retained",
});

function currentRows(telemetry) {
  return (Array.isArray(telemetry?.rows) ? telemetry.rows : [])
    .filter((row) => row?.bucket?.kind === "current");
}

function historyRows(telemetry) {
  return (Array.isArray(telemetry?.rows) ? telemetry.rows : [])
    .filter((row) => row?.bucket?.kind !== "current");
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

function MetricCard({ row }) {
  const envelope = row?.values?.[metricField(row)];
  if (telemetryEnvelopeState(envelope) === "not_applicable") return null;
  return (
    <div
      className="v-command-panel-insights-metric"
      data-role="telemetry-metric"
      data-metric-key={row.metricKey}
      data-value-state={telemetryEnvelopeState(envelope)}
    >
      <TelemetryValue envelope={envelope} kind={row.kind} />
      <span className="v-command-panel-insights-metric-label">{row.label}</span>
      {row.family === "activity" && (
        <span className="v-command-panel-insights-metric-secondary">
          Hourly requests; actors are shown in history without window-summing.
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
    <div className="v-command-panel-home-actions" data-role="command-panel-home-actions">
      <div className="v-command-panel-insights-subhead">Quick actions</div>
      {actions.length === 0 ? (
        <div className="v-command-panel-insights-note">
          No runnable quick actions are declared for this actor.
        </div>
      ) : actions.map((command) => (
        <button
          key={command.id}
          type="button"
          className="v-command-panel-home-action"
          data-command-id={command.id}
          onClick={() => { void onRunCommand?.(command); }}
        >
          <span>{command.label}</span>
          <small>{command.description || command.group}</small>
        </button>
      ))}
    </div>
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
    return [
      ...available.filter((row) => row.family === "entity"),
      ...OVERVIEW_PLATFORM_KEYS
        .map((key) => available.find((row) => row.metricKey === key))
        .filter(Boolean),
    ];
  }, [telemetryState.telemetry]);

  if (telemetryState.status !== "ready") {
    return (
      <div className="v-command-panel-insights" data-role="command-panel-home">
        <TelemetryReadState
          status={telemetryState.status}
          error={telemetryState.error}
          onRetry={telemetryState.reload}
          label="Verse Home"
        />
        <QuickActions commands={commands} onRunCommand={onRunCommand} />
      </div>
    );
  }

  if (telemetryState.telemetry?.available === false) {
    return (
      <div className="v-command-panel-insights" data-role="command-panel-home">
        <TelemetryAvailabilityState telemetry={telemetryState.telemetry} onRetry={telemetryState.reload} label="Verse Home" />
        <QuickActions commands={commands} onRunCommand={onRunCommand} />
      </div>
    );
  }

  return (
    <div className="v-command-panel-insights" data-role="command-panel-home">
      <div className="v-command-panel-insights-head">
        <span className="v-command-panel-insights-count">Current Verse state</span>
        <button type="button" className="v-command-panel-insights-refresh" onClick={telemetryState.reload}>
          Refresh
        </button>
      </div>
      <div className="v-command-panel-insights-metrics" data-role="command-panel-home-metrics">
        {rows.map((row) => <MetricCard key={row.metricKey} row={row} />)}
      </div>
      <QuickActions commands={commands} onRunCommand={onRunCommand} />
    </div>
  );
}

function HistorySeries({ row, field, fieldLabel }) {
  const points = row.points;
  const timestampSeries = points.some((point) => point?.kind === "timestamp");
  if (timestampSeries) {
    return (
      <div className="v-command-panel-history-series" data-metric-key={row.metricKey} data-field={field}>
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
    <div className="v-command-panel-history-series" data-metric-key={row.metricKey} data-field={field}>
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

  return (
    <HistoryPresence historyStartsAt={telemetry?.historyStartsAt}>
      <div className="v-command-panel-history-series-list">
        {series.map((row) => row.family === "activity" ? (
          <div key={row.metricKey}>
            <HistorySeries row={row} field="events" fieldLabel="Requests per UTC hour" />
            <HistorySeries row={row} field="unique_actors" fieldLabel="Unique actors per UTC hour; not a window total" />
          </div>
        ) : (
          <HistorySeries key={row.metricKey} row={row} field="value" fieldLabel="Recorded gauge snapshot" />
        ))}
      </div>
    </HistoryPresence>
  );
}

function OwnerAudit({ verseId }) {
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
        error: error?.response?.data?.error || "Owner/control activity could not be read right now.",
      });
    }
  }, [verseId]);

  useEffect(() => { void load(); }, [load]);

  const entries = Array.isArray(state.audit?.entries) ? state.audit.entries : [];
  return (
    <div className="v-command-panel-insights-auditwrap" data-role="owner-control-activity">
      <div className="v-command-panel-insights-subhead">Owner and control activity</div>
      <div className="v-command-panel-insights-note">
        Audit events from owner and moderation controls. This is not member activity or a complete Verse event log.
      </div>
      {state.status === "loading" ? (
        <div className="v-command-panel-insights-note">Loading owner/control activity…</div>
      ) : state.status === "error" || state.audit?.available === false ? (
        <div className="v-command-panel-insights-note is-unavailable" data-value-state="unavailable">
          {state.error || state.audit?.reason || "Owner/control activity is unavailable."}
          <button type="button" className="v-command-panel-insights-retry" onClick={load}>Retry</button>
        </div>
      ) : entries.length === 0 ? (
        <div className="v-command-panel-insights-note">No audited owner or control actions yet.</div>
      ) : (
        <ul className="v-command-panel-insights-audit">
          {entries.map((entry) => (
            <li key={entry.id} className="v-command-panel-insights-audit-row">
              <span className={`v-command-panel-insights-audit-tag tag-${auditTone(entry.actionType)}`}>
                {String(entry.actionType || "event").split(".").pop()}
              </span>
              <span className="v-command-panel-insights-audit-summary">
                {entry.summary || entry.actionType || "Control activity"}
              </span>
              <time className="v-command-panel-insights-audit-time" dateTime={entry.createdAt || undefined}>
                {formatAuditTime(entry.createdAt)}
              </time>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function CommandPanelInsightsSection() {
  const { verseId, verseActor } = useVerse();
  const [window, setWindow] = useState("7d");
  const telemetryState = useOperationalTelemetry({
    transport: axios,
    verseId,
    scope: "analytics",
    window,
  });
  // Phase 5d — the attached-services read, called HERE rather than inside the
  // rendered block so the command freeze's destination classifier sees the
  // route this section now reads, exactly as it sees the telemetry read.
  const servicesState = useVerseServices({ transport: axios, verseId });
  const grouped = useMemo(
    () => rowsByFamily(currentRows(telemetryState.telemetry)),
    [telemetryState.telemetry],
  );

  return (
    <div className="v-command-panel-insights" data-role="command-panel-insights">
      <div className="v-command-panel-insights-head">
        <label className="v-command-panel-window-select">
          History window
          <select value={window} onChange={(event) => setWindow(event.target.value)}>
            {OPERATIONAL_TELEMETRY_WINDOWS.map((value) => (
              <option key={value} value={value}>{WINDOW_LABELS[value]}</option>
            ))}
          </select>
        </label>
        <button type="button" className="v-command-panel-insights-refresh" onClick={telemetryState.reload}>
          Refresh
        </button>
      </div>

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
          {[...grouped.entries()].map(([family, rows]) => (
            <section key={family} className="v-command-panel-metric-family" data-family={family}>
              <div className="v-command-panel-insights-subhead">{FAMILY_LABELS[family] || family}</div>
              <div className="v-command-panel-insights-metrics">
                {rows.map((row) => <MetricCard key={row.metricKey} row={row} />)}
              </div>
            </section>
          ))}
          <div className="v-command-panel-insights-subhead">History</div>
          <HistoricalTelemetry telemetry={telemetryState.telemetry} />
        </>
      )}
      {/* PHASE 6 — 5d §H10 answered. The section now carries the owner's
          authority to attach, pause, resume and detach, gated on
          `verse.services.manage` (owner-exclusive) rather than on the section's
          own visibility, which is `verse.settings.manage`. The two are both
          owner-exclusive today, so this is belt and braces — but they are
          different capabilities and a later phase could widen one. */}
      <AttachedServicesSection
        state={servicesState}
        transport={axios}
        verseId={verseId}
        canManage={can(verseActor, VERSE_CAPABILITY.SERVICES_MANAGE)}
      />
      <OwnerAudit verseId={verseId} />
    </div>
  );
}

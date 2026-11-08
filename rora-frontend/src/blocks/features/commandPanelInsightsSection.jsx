import { useMemo, useState } from "react";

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

import { can, VERSE_CAPABILITY } from '../../commands/verseAuthority.js';
import { attentionItems, auditDisplay, quickCreateCommands } from '../../commands/commandInformation.js';
import useCommandRead from '../../commands/pages/useCommandRead.js';
import useVersePostOutcomes from '../../commands/pages/useVersePostOutcomes.js';
import { useCommandPageBack } from '../../commands/pages/commandPageGuard.js';
import { CommandTaskPage, CommandTaskGroup, CommandTaskRow, CommandTaskState } from '../../commands/pages/CommandTaskPage.jsx';
import CommandRefreshButton from '../../commands/pages/CommandRefreshButton.jsx';
import { ChevronDown, CircleAlert, Plus, SlidersHorizontal } from 'lucide-react';
import { declaredMetricBreakdowns } from './commandPanelMetricGrid.js';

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
  const notApplicable = new Set(currentRows(telemetry).filter(row => row.values?.[metricField(row)]?.state === 'not_applicable').map(row => row.metricKey));
  return (Array.isArray(telemetry?.rows) ? telemetry.rows : [])
    .filter((row) => row?.bucket?.kind !== "current" && row?.sliced !== true && !notApplicable.has(row.metricKey));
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

export default function CommandPanelOverviewSection({ commands = [], onRunCommand = null, sections = [], onNavigate }) {
  const { verseId, verseActor: actor, recipeState } = useVerse();
  const allowed = can(actor, VERSE_CAPABILITY.ANALYTICS_VIEW);
  const telemetryState = useOperationalTelemetry({ transport: axios, verseId, scope: 'analytics', window: '7d', enabled: allowed });
  const attention = attentionItems({ telemetry: allowed && telemetryState.status === 'ready' ? telemetryState.telemetry : null, actor, recipeState, sections });
  const rows = renderableMetricRows(currentRows(telemetryState.telemetry).filter(row => row.family === 'entity' || OVERVIEW_PLATFORM_KEYS.includes(row.metricKey)));
  const quick = quickCreateCommands(commands);
  return <CommandTaskPage verseScoped title="Overview" description="Your Verse at a glance.">
    {attention.length > 0 && <CommandTaskGroup title="Needs your attention" icon={CircleAlert}>{attention.map(item => <CommandTaskRow key={item.key} label={item.label} value={item.count} onOpen={() => onNavigate?.(item.payload)} />)}</CommandTaskGroup>}
    {allowed && <section className="v-command-panel-metric-family">
      <div className="v-command-panel-insights-head"><h3>In this Verse</h3><CommandRefreshButton label="Refresh overview" onRefresh={telemetryState.reload} confirmation="Overview refreshed" /></div>
      {telemetryState.status !== 'ready' ? <TelemetryReadState status={telemetryState.status} error={telemetryState.error} onRetry={telemetryState.reload} label="this Verse" />
        : telemetryState.telemetry?.available === false ? <TelemetryAvailabilityState telemetry={telemetryState.telemetry} onRetry={telemetryState.reload} label="this Verse" />
        : <div className="v-command-panel-insights-metrics" style={metricGridStyle(rows.length)}>{rows.map(row => <MetricCard key={row.metricKey} row={row} />)}</div>}
    </section>}
    {quick.length > 0 && <CommandTaskGroup title="Create" icon={Plus}>{quick.map(row => <CommandTaskRow key={row.id} label={row.label} description={row.description} onOpen={() => onRunCommand?.(row)} />)}</CommandTaskGroup>}
    <CommandTaskGroup title="Manage" icon={SlidersHorizontal}>{sections.filter(section => ['recipe', 'resources', 'members', 'about'].includes(section.key) && section.status !== 'unavailable').map(section => <CommandTaskRow key={section.key} label={section.label} onOpen={() => onNavigate?.({ initialSection: section.key })} />)}</CommandTaskGroup>
  </CommandTaskPage>;
}

const dayLabel = (date) => `${date.getMonth() + 1}/${date.getDate()}`;

function HistorySeries({ row, field, fieldLabel, scaleMax = null }) {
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
  const max = Math.max(1, scaleMax || 0, ...okayValues);
  const years = [...new Set(points.map((point) => new Date(point.bucket.start)).filter((date) => !Number.isNaN(date.getTime())).map((date) => date.getFullYear()))];
  let previous = null;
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
        {years.length > 0 && <small className="v-command-panel-history-year">{years.length === 1 ? `Year: ${years[0]}` : `Years: ${years[0]}–${years[years.length - 1]}`}</small>}
      </div>
      <div className="v-command-panel-history-points" role="list">
        {points.map((point) => {
          const envelope = point?.values?.[field];
          const valueState = telemetryEnvelopeState(envelope);
          const numeric = valueState === "ok" ? Number(envelope.value) : 0;
          const height = valueState === "ok" ? Math.max(3, Math.round((numeric / max) * 100)) : 100;
          const bucket = new Date(point.bucket.start);
          const bucketLabel = Number.isNaN(bucket.getTime()) ? point.bucket.start : bucket.toLocaleString();
          const change = valueState === "ok" && previous != null ? numeric - previous : null;
          if (valueState === "ok") previous = numeric;
          const trend = change == null || change === 0 ? "flat" : change > 0 ? "up" : "down";
          return (
            <div
              key={`${point.bucket.kind}:${point.bucket.start}:${field}`}
              className={`v-command-panel-history-point is-${valueState}`}
              data-value-state={valueState}
              data-trend={valueState === "ok" ? trend : undefined}
              role="listitem"
              title={`${bucketLabel}: ${formatTelemetryValue(envelope, { kind: point.kind })}`}
            >
              <span className="v-command-panel-history-bar" style={{ height: `${height}%` }} aria-hidden="true" />
              <span className="v-command-panel-history-point-value">
                <TelemetryValue envelope={envelope} kind={point.kind} compact />
                {change != null && change !== 0 && <span className="v-command-panel-history-change" data-trend={trend}>{change > 0 ? `+${change}` : `${change}`}</span>}
              </span>
              <time dateTime={point.bucket.start}>{Number.isNaN(bucket.getTime()) ? point.bucket.start : dayLabel(bucket)}</time>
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
  // One scale for every bar chart, so a bigger number stands taller in any of
  // them (owner, 28 Oct). Only the fields drawn as bars count: a timestamp or
  // a field no chart shows would flatten the rest.
  const scaleMax = useMemo(() => Math.max(1, ...series.flatMap((row) => row.points.filter((point) => point?.kind !== "timestamp")
    .flatMap((point) => (row.family === "activity" ? ["events", "unique_actors"] : ["value"]).map((field) => point?.values?.[field])))
    .filter((value) => telemetryEnvelopeState(value) === "ok").map((value) => Number(value.value)).filter(Number.isFinite)), [series]);

  return (
    <HistoryPresence historyStartsAt={telemetry?.historyStartsAt}>
      <div className="v-command-panel-history-family-list">
        {[...grouped.entries()].map(([family, familyRows]) => (
          <section key={family} className="v-command-panel-history-family" data-family={family}>
            <div className="v-command-panel-history-family-title">{FAMILY_LABELS[family] || family}</div>
            <div className="v-command-panel-history-series-grid">
              {familyRows.flatMap((row) => row.family === "activity" ? [
                <HistorySeries key={`${row.metricKey}:events`} row={row} field="events" fieldLabel="Actions per hour, counted in UTC" scaleMax={scaleMax} />,
                <HistorySeries key={`${row.metricKey}:unique_actors`} row={row} field="unique_actors" fieldLabel="People active in each UTC hour; hours do not add up" scaleMax={scaleMax} />,
              ] : [
                <HistorySeries key={`${row.metricKey}:value`} row={row} field="value" fieldLabel="Value recorded at each check" scaleMax={scaleMax} />,
              ])}
            </div>
          </section>
        ))}
      </div>
    </HistoryPresence>
  );
}

export function CommandPanelVerseLogsSection() {
  const { verseId, verseActor: actor, rawPayload } = useVerse();
  const [technical, setTechnical] = useState(false);
  const [postProblems, setPostProblems] = useState(false);
  useCommandPageBack(technical || postProblems, () => { setTechnical(false); setPostProblems(false); });
  const allowed = can(actor, VERSE_CAPABILITY.SETTINGS_MANAGE);
  const read = useCommandRead(`verse:${verseId}:audit`, async ({ signal }) => {
    const response = await axios.get(`/verses/${encodeURIComponent(String(verseId))}/admin/audit`, { signal, params: { limit: 100 }, roraLocalVerseRead: true });
    return response.data?.audit;
  }, allowed && !postProblems);
  const outcomes = useVersePostOutcomes(verseId, allowed && postProblems);
  if (!allowed) return <CommandTaskState state="denied" title="Only the owner can read these changes." />;
  if (postProblems) return <CommandTaskPage title="Post problems" description="Recorded problems with posts in this Verse."
    onBack={() => setPostProblems(false)} actions={<CommandRefreshButton label="Refresh post problems" onRefresh={outcomes.refresh} confirmation="Post problems refreshed" />}>
    {outcomes.state !== 'ready' && <CommandTaskState state={outcomes.state}
      title={outcomes.state === 'loading' ? 'Loading post problems…' : outcomes.state === 'denied' ? 'Access to these changes was removed.' : 'Post problems could not be loaded.'}
      onRetry={outcomes.refresh} />}
    {outcomes.state === 'ready' && !outcomes.entries.length && <CommandTaskState state="empty" title="No recorded post problems" />}
    <ol className="cp-activity-list">{outcomes.entries.map(entry => <li key={entry.id}>
      <p>{entry.summary}</p><time dateTime={entry.createdAt || undefined}>{formatAuditTime(entry.createdAt)}</time>
    </li>)}</ol>
    {outcomes.nextCursor && <CommandTaskRow label="Load earlier post problems" onOpen={outcomes.loadMore} disabled={outcomes.reading} />}
  </CommandTaskPage>;
  const entries = (read.data?.entries || []).map(entry => ({ ...auditDisplay(entry, rawPayload?.verse?.members), id: entry.id }));
  const shown = entries.filter(entry => technical ? !entry.authored : entry.authored);
  return <CommandTaskPage verseScoped={!technical} title={technical ? 'Technical activity' : 'Activity'}
    description={technical ? 'Rora’s setup, resource and recipe checks.' : 'Recent recorded changes. Member decisions are in member history and Reports.'}
    onBack={technical ? () => setTechnical(false) : undefined}
    actions={<CommandRefreshButton label="Refresh activity" onRefresh={read.load} confirmation="Activity refreshed" />}>
    {read.state !== 'ready' && <CommandTaskState state={read.state} title={read.state === 'loading' ? 'Loading changes…' : read.state === 'denied' ? 'Access to these changes was removed.' : 'Changes could not be loaded'} onRetry={read.load} />}
    {read.state === 'ready' && <>
      {!shown.length && <CommandTaskState state="empty" title="No recorded changes in this read" />}
      <ol className="cp-activity-list">{shown.map(entry => <li key={entry.id}>
        <strong className="cp-native-name">{entry.actor}</strong><p>{entry.action}</p><span>{entry.target}</span>
        <time dateTime={entry.at || undefined}>{formatAuditTime(entry.at)}</time>
        {technical && <code>{entry.technical}</code>}
      </li>)}</ol>
      <p className="cp-task-description">Showing the latest {entries.length} recorded events, up to 100. This is not a complete history.</p>
    </>}
    {!technical && <><CommandTaskRow label="Post problems" description="Posts that could not be published or were removed" onOpen={() => setPostProblems(true)} />
      <CommandTaskRow label="Technical activity" description="System checks and recipe updates" onOpen={() => setTechnical(true)} /></>}
  </CommandTaskPage>;
}

export function CommandPanelInsightsSection() {
  const { verseId, verseActor } = useVerse();
  const allowed = can(verseActor, VERSE_CAPABILITY.ANALYTICS_VIEW);
  const [window, setWindow] = useState("7d");
  const telemetryState = useOperationalTelemetry({
    transport: axios,
    verseId,
    scope: "analytics",
    window,
    enabled: allowed,
  });
  const grouped = useMemo(
    () => rowsByFamily(currentRows(telemetryState.telemetry)),
    [telemetryState.telemetry],
  );

  const breakdowns = declaredMetricBreakdowns(telemetryState.telemetry?.dimensions || [], (telemetryState.telemetry?.rows || []).filter(row => row.bucket?.kind === 'current'));
  if (!allowed) return <CommandTaskState state="denied" title="The owner hasn’t given you access to this Verse’s numbers." />;
  return (
    <CommandTaskPage verseScoped title="Insights" data-role="command-panel-insights-page"
      actions={<CommandRefreshButton label="Refresh insights" onRefresh={telemetryState.reload} confirmation="Insights refreshed" />}>
    <div className="v-command-panel-insights" data-role="command-panel-insights">
      <CommandPanelWindowPicker
        value={window}
        onChange={setWindow}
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
          {breakdowns.map(({ dimension, rows }) => <details key={dimension.key} className="cp-info-detail"><summary>By {dimension.label.toLowerCase()}</summary>
            {!rows.length && <p>No values have been recorded for this breakdown yet.</p>}
            {rows.map(row => <CommandTaskRow key={`${row.metricKey}:${row.coordinate.key}`} label={dimension.values?.[row.coordinate.key] || row.coordinate.key} description={row.label} value={<TelemetryValue envelope={row.values?.value} kind={row.kind} />} />)}
          </details>)}
          <details className="cp-info-detail cp-over-time"><summary><span>Over time</span><ChevronDown size={22} aria-hidden="true" /></summary><HistoricalTelemetry telemetry={telemetryState.telemetry} /></details>
        </>
      )}
    </div>
    </CommandTaskPage>
  );
}

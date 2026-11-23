import { useCallback, useEffect, useMemo, useState } from "react";
import PageHeading from "../components/PageHeading.jsx";
import PortalTime from "../components/PortalTime.jsx";
import StatusBadge from "../components/StatusBadge.jsx";
import TimeSeriesChart from "../components/TimeSeriesChart.jsx";
import { api } from "../lib/api.js";

// UPTIME (2.2.19z, owner 23 Nov 2026) — is Rora up, as seen from outside?
//
// A checker on the data VPS (outside Railway and Vercel) requests each target once a minute with a 10 s timeout and
// records the result (migration 68). Two failed checks in a row open an incident, the first pass closes it, and each
// end emails the operator. Everything here is what that checker RECORDED:
//
//   UPTIME % is passing checks / checks made. COVERAGE says how much of the window was watched at all, so a window
//   the checker did not run in reads as unwatched, never as up.
//
//   THE BLIND SPOT is stated on the page: when the data VPS is down the checker cannot run; the API then emails after
//   2 minutes without the database. If both are down at once, nobody is alerted.
//
// Refreshes once a minute, which is how often there is anything new.

const REFRESH_MS = 60_000;
const WINDOWS = [
  { id: "h24", label: "24 h" },
  { id: "d7", label: "7 d" },
  { id: "d30", label: "30 d" },
];
const TONES = ["accent", "success", "warning", "muted"];
const STATE_BADGE = {
  up: { tone: "accent", text: "Up" },
  failing: { tone: "warning", text: "Failing" },
  down: { tone: "danger", text: "Down" },
  unknown: { tone: "neutral", text: "No checks yet" },
};

function hourLabel(iso) {
  const date = new Date(iso);
  return `${String(date.getUTCHours()).padStart(2, "0")}:00`;
}

function dayLabel(day) {
  const date = new Date(`${day}T00:00:00.000Z`);
  return `${date.getUTCDate()} ${date.toLocaleString("en-GB", { month: "short", timeZone: "UTC" })}`;
}

function pct(window) {
  if (!window || window.uptimePct === null || window.uptimePct === undefined) return "—";
  return `${window.uptimePct.toFixed(window.uptimePct === 100 ? 0 : 2)} %`;
}

function duration(from, to) {
  const ms = new Date(to || Date.now()).getTime() - new Date(from).getTime();
  if (!Number.isFinite(ms) || ms < 0) return "—";
  const minutes = Math.round(ms / 60000);
  if (minutes < 60) return `${Math.max(1, minutes)} min`;
  const hours = Math.floor(minutes / 60);
  return `${hours} h ${minutes % 60} min`;
}

/** One entry per bucket (hour or day), one key per target: avg response time of passing checks, null when none. */
function buildSeries(rows, bucketKey, targets, buckets) {
  const byBucket = new Map(buckets.map((bucket) => [bucket, { day: bucket, recorded: false }]));
  for (const row of rows) {
    const key = bucketKey(row);
    const entry = byBucket.get(key);
    if (!entry || !targets.includes(row.target)) continue;
    entry.recorded = true;
    entry[row.target] = typeof row.avgMs === "number" ? row.avgMs : null;
  }
  return [...byBucket.values()];
}

function lastHours(now, count) {
  const top = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), now.getUTCHours());
  return Array.from({ length: count }, (_, i) => new Date(top - (count - 1 - i) * 3_600_000).toISOString().slice(0, 13));
}

function lastDays(now, count) {
  const top = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  return Array.from({ length: count }, (_, i) => new Date(top - (count - 1 - i) * 86_400_000).toISOString().slice(0, 10));
}

export default function UptimeScreen() {
  const [payload, setPayload] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [chart, setChart] = useState("h24");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setPayload(await api.get("/platform/uptime"));
      setError("");
    } catch (loadError) {
      setError(loadError?.message || "Uptime records could not be loaded.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
    const timer = setInterval(load, REFRESH_MS);
    return () => clearInterval(timer);
  }, [load]);

  const targets = useMemo(() => (payload?.targets || []).filter((target) => !target.isTest), [payload]);
  const lines = useMemo(() => targets.map((target, index) => ({ key: target.target, label: target.label, tone: TONES[index % TONES.length] })), [targets]);
  const series = useMemo(() => {
    const keys = targets.map((target) => target.target);
    const now = new Date();
    return chart === "h24"
      ? buildSeries(payload?.hourly || [], (row) => new Date(row.hour).toISOString().slice(0, 13), keys, lastHours(now, 24))
      : buildSeries(payload?.daily || [], (row) => String(row.day).slice(0, 10), keys, lastDays(now, 30));
  }, [payload, targets, chart]);
  const incidents = payload?.incidents || [];
  const openCount = targets.filter((target) => target.openIncident).length;

  return (
    <section className="screen-panel">
      <PageHeading />
      <p className="screen-note">
        Checked from the data server, outside Railway and Vercel: each target once a minute, 10 s timeout. Two failed checks
        in a row open an incident and email the operator; the first pass closes it and emails again.
      </p>

      <div className="toolbar toolbar--compact">
        <span className="muted">
          {payload?.generatedAt ? <>Read <PortalTime value={payload.generatedAt} relative seconds /></> : null}
          {openCount ? <> · <strong>{openCount} open incident{openCount === 1 ? "" : "s"}</strong></> : null}
        </span>
        <div className="toolbar__action">
          <button type="button" className="button" onClick={load} disabled={loading}>{loading ? "Refreshing…" : "Refresh"}</button>
        </div>
      </div>

      {error ? <div className="inline-error" role="alert">{error}</div> : null}

      <h2 className="section-subheading">Now</h2>
      <div className="table-shell">
        <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr>
                <th>Target</th>
                <th>State</th>
                <th>Last check</th>
                <th>Response</th>
                {WINDOWS.map((window) => <th key={window.id}>Uptime {window.label}</th>)}
                <th>24 h p50 / p95</th>
              </tr>
            </thead>
            <tbody>
              {!loading && !targets.length ? (
                <tr><td colSpan={8}><div className="empty-state">No targets.</div></td></tr>
              ) : null}
              {targets.map((target) => {
                const badge = STATE_BADGE[target.state] || STATE_BADGE.unknown;
                const last = target.last;
                return (
                  <tr key={target.target}>
                    <td>
                      <strong>{target.label}</strong>
                      {target.detail ? <div className="muted">{target.detail}</div> : null}
                    </td>
                    <td>
                      <StatusBadge tone={badge.tone}>{badge.text}</StatusBadge>
                      {target.openIncident ? (
                        <div className="muted">since <PortalTime value={target.openIncident.startedAt} relative /></div>
                      ) : null}
                    </td>
                    <td>{last ? <PortalTime value={last.checkedAt} relative seconds /> : <span className="muted">—</span>}</td>
                    <td className="mono">
                      {last ? (last.ok ? `${last.latencyMs} ms` : <span className="metric-amber">{last.errorCode}{last.httpStatus ? ` (${last.httpStatus})` : ""}</span>) : "—"}
                    </td>
                    {WINDOWS.map((window) => {
                      const figures = target.uptime?.[window.id];
                      return (
                        <td key={window.id} className="mono" title={figures?.checks ? `${figures.okChecks} of ${figures.checks} checks passed; ${figures.coveragePct} % of the window watched` : "No checks in this window"}>
                          {pct(figures)}
                          {figures?.checks && figures.coveragePct < 95 ? <div className="muted">watched {figures.coveragePct} %</div> : null}
                        </td>
                      );
                    })}
                    <td className="mono">{target.latency24h ? `${target.latency24h.p50} / ${target.latency24h.p95} ms` : "—"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      <div className="audience-chart">
        <h2 className="section-subheading">Response time</h2>
        <div className="toolbar toolbar--compact">
          <div className="segmented" role="group" aria-label="Chart period">
            {[{ id: "h24", label: "24 h, by hour" }, { id: "d30", label: "30 d, by day" }].map((entry) => (
              <button
                key={entry.id}
                type="button"
                className={`segmented__option${entry.id === chart ? " is-active" : ""}`}
                aria-pressed={entry.id === chart}
                onClick={() => setChart(entry.id)}
              >
                {entry.label}
              </button>
            ))}
          </div>
        </div>
        <TimeSeriesChart
          series={series}
          lines={lines}
          height={220}
          unit={chart === "h24" ? "hour" : "day"}
          labelOf={chart === "h24" ? (key) => hourLabel(`${key}:00:00Z`) : dayLabel}
          valueLabel="average milliseconds of passing checks"
          format={(value) => `${value.toLocaleString()} ms`}
          emptyLabel="Nothing recorded yet."
        />
        <p className="screen-note">Times are UTC. A gap is a period with no passing check: down, or not watched.</p>
      </div>

      <h2 className="section-subheading">Incidents</h2>
      <div className="table-shell">
        <div className="table-meta"><span>{incidents.length ? `The ${incidents.length} newest` : "None recorded"}</span></div>
        <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr>
                <th>Target</th>
                <th>Started</th>
                <th>Closed</th>
                <th>Duration</th>
                <th>Failed checks</th>
                <th>Errors</th>
                <th>Emails</th>
              </tr>
            </thead>
            <tbody>
              {incidents.map((incident) => (
                <tr key={incident.id}>
                  <td>
                    {incident.isTest ? <StatusBadge tone="neutral" outlined>TEST</StatusBadge> : null} {incident.label}
                  </td>
                  <td><PortalTime value={incident.startedAt} seconds /></td>
                  <td>{incident.closedAt ? <PortalTime value={incident.closedAt} seconds /> : <StatusBadge tone="danger">Open</StatusBadge>}</td>
                  <td className="mono">{duration(incident.startedAt, incident.closedAt)}</td>
                  <td className="mono">{incident.failedChecks}</td>
                  <td className="mono">{incident.firstError === incident.lastError ? incident.firstError : `${incident.firstError} → ${incident.lastError}`}</td>
                  <td className="muted">
                    {incident.openAlertSentAt ? "down ✓" : "down —"}
                    {" · "}
                    {incident.isTest ? "up: none (test)" : incident.closeAlertSentAt ? "up ✓" : incident.closedAt ? "up pending" : "up —"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <p className="screen-note">
        {payload?.checker?.blindSpot || "If the data server is down the checker cannot run; the API emails after 2 minutes without the database. If both are down at once, no alert is sent."}
        {" "}Checks are kept {payload?.checker?.retentionDays || 90} days; incidents are kept.
      </p>
    </section>
  );
}

import { useState } from "react";
import { api, apiDownload } from "../lib/api.js";
import PortalTime from "../components/PortalTime.jsx";
import { DEFAULT_TRANSPARENCY_RANGE_DAYS, TRANSPARENCY_FORMATS } from "../lib/constants.js";
import { formatDateInput, formatPercentage } from "../lib/format.js";

function defaultRange() {
  const now = new Date();
  const from = new Date(now.getTime() - DEFAULT_TRANSPARENCY_RANGE_DAYS * 24 * 60 * 60 * 1000);
  return {
    from: formatDateInput(from.toISOString()),
    to: formatDateInput(now.toISOString()),
  };
}

function StatGridSection({ title, entries }) {
  return (
    <div className="detail-panel__section">
      <h2>{title}</h2>
      <div className="stats-grid stats-grid--dense">
        {entries.map((entry) => (
          <div key={entry.label} className="stat-card stat-card--compact">
            <span className="stat-card__label">{entry.label}</span>
            <strong className="stat-card__value stat-card__value--compact">{entry.value}</strong>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function TransparencyScreen() {
  const [range, setRange] = useState(defaultRange);
  const [exportFormat, setExportFormat] = useState("json");
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [exporting, setExporting] = useState(false);
  const [exportNotice, setExportNotice] = useState("");

  async function loadReport() {
    setLoading(true);
    setError("");
    try {
      const payload = await api.get("/reports/transparency", {
        query: {
          from: range.from ? new Date(`${range.from}T00:00:00`).toISOString() : undefined,
          to: range.to ? new Date(`${range.to}T23:59:59`).toISOString() : undefined,
          format: "json",
        },
      });
      setReport(payload);
    } catch (loadError) {
      setError(loadError?.message || "Unable to generate the transparency report.");
    } finally {
      setLoading(false);
    }
  }

  /**
   * F-20 — this called `fetch` directly, never checked `response.ok`, and
   * blobbed whatever came back. A 403 or a 500 body was written to disk as
   * `rora-transparency.json`: a failure that looked exactly like a successful
   * report. `apiDownload` validates status and content type first and throws
   * with the server's own message otherwise.
   */
  async function handleExport() {
    setError("");
    setExportNotice("");
    setExporting(true);
    try {
      const result = await apiDownload("/reports/transparency", {
        query: {
          from: range.from ? new Date(`${range.from}T00:00:00`).toISOString() : undefined,
          to: range.to ? new Date(`${range.to}T23:59:59`).toISOString() : undefined,
          format: exportFormat,
        },
        filename: `rora-transparency-${range.from || "start"}-to-${range.to || "now"}.${exportFormat === "csv" ? "csv" : "json"}`,
        expectContentType: exportFormat === "csv" ? "csv" : "json",
      });
      setExportNotice(`Exported ${(result.bytes / 1024).toFixed(1)} KB as ${exportFormat.toUpperCase()}.`);
    } catch (exportFailure) {
      setError(`Export failed, nothing was saved: ${exportFailure?.message || "the server rejected the request."}`);
    } finally {
      setExporting(false);
    }
  }

  return (
    <section className="screen-panel">
      <div className="panel-header">
        <div>
          <p className="eyebrow">Read-only report</p>
          <h1>Transparency</h1>
        </div>
      </div>

      <div className="toolbar">
        <label className="field">
          <span>From</span>
          <input type="date" value={range.from} onChange={(event) => setRange((current) => ({ ...current, from: event.target.value }))} />
        </label>
        <label className="field">
          <span>To</span>
          <input type="date" value={range.to} onChange={(event) => setRange((current) => ({ ...current, to: event.target.value }))} />
        </label>
        <label className="field">
          <span>Format</span>
          <select value={exportFormat} onChange={(event) => setExportFormat(event.target.value)}>
            {TRANSPARENCY_FORMATS.map((format) => (
              <option key={format} value={format}>{format.toUpperCase()}</option>
            ))}
          </select>
        </label>
        <div className="toolbar__action">
          <button type="button" className="button button--accent" onClick={loadReport} disabled={loading}>
            {loading ? "Generating…" : "Generate"}
          </button>
        </div>
      </div>

      {error ? <div className="inline-error" role="alert">{error}</div> : null}
      {exportNotice ? <div className="inline-success" role="status">{exportNotice}</div> : null}

      {!report ? (
        <div className="empty-state">Generate a report to review aggregate moderation numbers for the selected period.</div>
      ) : (
        <div className="detail-panel">
          <div className="inline-actions inline-actions--between">
            <p className="screen-note">
              Period <PortalTime value={report?.period?.from} absentLabel="—" /> to <PortalTime value={report?.period?.to} absentLabel="—" />
            </p>
            <button type="button" className="button button--secondary" onClick={handleExport} disabled={exporting}>
              {exporting ? "Exporting…" : `Export ${exportFormat.toUpperCase()}`}
            </button>
          </div>

          <StatGridSection
            title="Content Actions"
            entries={[
              { label: "Total", value: report.content_actions?.total || 0 },
              { label: "Reasons tracked", value: Object.keys(report.content_actions?.by_reason_code || {}).length },
              { label: "Subject types", value: Object.keys(report.content_actions?.by_subject_type || {}).length },
            ]}
          />

          <StatGridSection
            title="Reports"
            entries={[
              { label: "Received", value: report.reports?.total_received || 0 },
              { label: "Resolved with action", value: report.reports?.resolved_with_action || 0 },
              { label: "Resolved no action", value: report.reports?.resolved_no_action || 0 },
              { label: "Escalated", value: report.reports?.escalated || 0 },
              { label: "Pending", value: report.reports?.pending || 0 },
            ]}
          />

          <StatGridSection
            title="Appeals"
            entries={[
              { label: "Received", value: report.appeals?.total_received || 0 },
              { label: "Upheld", value: report.appeals?.upheld || 0 },
              { label: "Overturned", value: report.appeals?.overturned || 0 },
              { label: "Pending", value: report.appeals?.pending || 0 },
              { label: "Overturn rate", value: formatPercentage(report.appeals?.overturn_rate) },
            ]}
          />

          <StatGridSection
            title="User Actions"
            entries={[
              { label: "Bans", value: report.user_actions?.total_bans || 0 },
              { label: "Restrictions", value: report.user_actions?.total_restrictions || 0 },
              { label: "Bans lifted", value: report.user_actions?.bans_lifted || 0 },
            ]}
          />

          <StatGridSection
            title="Bug Reports"
            entries={[
              { label: "Received", value: report.bug_reports?.total_received || 0 },
              { label: "Resolved", value: report.bug_reports?.resolved || 0 },
              { label: "Critical", value: report.bug_reports?.by_severity?.critical || 0 },
              { label: "Moderate", value: report.bug_reports?.by_severity?.moderate || 0 },
              { label: "Minor", value: report.bug_reports?.by_severity?.minor || 0 },
            ]}
          />
        </div>
      )}
    </section>
  );
}

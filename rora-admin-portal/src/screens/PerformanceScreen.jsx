import { useEffect, useState } from "react";
import { api } from "../lib/api.js";
import { DEFAULT_PERFORMANCE_RANGE_DAYS } from "../lib/constants.js";
import { formatDateInput, formatDurationMinutes, formatPercentage } from "../lib/format.js";

function defaultDateRange() {
  const now = new Date();
  const from = new Date(now.getTime() - DEFAULT_PERFORMANCE_RANGE_DAYS * 24 * 60 * 60 * 1000);
  return {
    from: formatDateInput(from.toISOString()),
    to: formatDateInput(now.toISOString()),
  };
}

export default function PerformanceScreen() {
  const [range, setRange] = useState(defaultDateRange);
  const [mods, setMods] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  async function loadMetrics() {
    setLoading(true);
    setError("");
    try {
      const payload = await api.get("/accounts/performance", {
        query: {
          from: range.from ? new Date(`${range.from}T00:00:00`).toISOString() : undefined,
          to: range.to ? new Date(`${range.to}T23:59:59`).toISOString() : undefined,
        },
      });
      setMods(Array.isArray(payload?.mods) ? payload.mods : []);
    } catch (loadError) {
      setError(loadError?.message || "Unable to load performance metrics.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadMetrics();
  }, []);

  return (
    <section className="screen-panel">
      <div className="panel-header">
        <div>
          <p className="eyebrow">Moderator metrics</p>
          <h1>Performance</h1>
        </div>
      </div>

      <div className="toolbar toolbar--compact">
        <label className="field">
          <span>From</span>
          <input type="date" value={range.from} onChange={(event) => setRange((current) => ({ ...current, from: event.target.value }))} />
        </label>
        <label className="field">
          <span>To</span>
          <input type="date" value={range.to} onChange={(event) => setRange((current) => ({ ...current, to: event.target.value }))} />
        </label>
        <div className="toolbar__action">
          <button type="button" className="button button--accent" onClick={loadMetrics} disabled={loading}>
            {loading ? "Refreshing…" : "Refresh"}
          </button>
        </div>
      </div>

      {error ? <div className="inline-error">{error}</div> : null}

      <div className="table-shell">
        <div className="table-meta">
          <span>{loading ? "Loading metrics…" : `${mods.length} moderators in range`}</span>
        </div>
        <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr>
                <th>Username</th>
                <th>Actions</th>
                <th>Cleared</th>
                <th>Soft-hidden</th>
                <th>Quarantined</th>
                <th>Removed</th>
                <th>Reports resolved</th>
                <th>Escalation rate</th>
                <th>Reversal rate</th>
                <th>Avg time to decision</th>
              </tr>
            </thead>
            <tbody>
              {!loading && !mods.length ? (
                <tr>
                  <td colSpan={10}><div className="empty-state">No mod metrics are available for this range.</div></td>
                </tr>
              ) : null}

              {mods.map((mod) => (
                <tr key={mod.account_id}>
                  <td className="mono">{mod.username}</td>
                  <td>{mod.actions_taken}</td>
                  <td>{mod.items_cleared}</td>
                  <td>{mod.items_soft_hidden}</td>
                  <td>{mod.items_quarantined}</td>
                  <td>{mod.items_removed}</td>
                  <td>{mod.reports_resolved}</td>
                  <td className={Number(mod.escalation_rate || 0) > 0.4 ? "metric-amber mono" : "mono"}>{formatPercentage(mod.escalation_rate)}</td>
                  <td className={Number(mod.reversal_rate || 0) > 0.2 ? "metric-amber mono" : "mono"}>{formatPercentage(mod.reversal_rate)}</td>
                  <td className="mono">{formatDurationMinutes(null)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}

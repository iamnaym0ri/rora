import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import StatusBadge from "../components/StatusBadge.jsx";
import { api } from "../lib/api.js";
import { APPEAL_STATUSES } from "../lib/constants.js";
import { formatDateTime, formatStatusLabel, formatSubjectType, shortId } from "../lib/format.js";

function appealTone(status) {
  if (status === "overturned") return "accent";
  if (status === "upheld" || status === "escalated") return "warning";
  return "neutral";
}

export default function AppealsScreen() {
  const navigate = useNavigate();
  const [statusFilter, setStatusFilter] = useState("");
  const [appeals, setAppeals] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;

    async function load() {
      setLoading(true);
      setError("");
      try {
        const payload = await api.get("/appeals", {
          query: {
            status: statusFilter || undefined,
            limit: 50,
            offset: 0,
          },
        });
        if (!cancelled) {
          setAppeals(Array.isArray(payload?.appeals) ? payload.appeals : []);
        }
      } catch (loadError) {
        if (!cancelled) {
          setError(loadError?.message || "Unable to load appeals.");
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    load();
    return () => {
      cancelled = true;
    };
  }, [statusFilter]);

  return (
    <section className="screen-panel">
      <div className="panel-header">
        <div>
          <p className="eyebrow">Appeals</p>
          <h1>Appeals</h1>
        </div>
      </div>

      <div className="toolbar toolbar--compact">
        <label className="field">
          <span>Status</span>
          <select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}>
            <option value="">All statuses</option>
            {APPEAL_STATUSES.map((status) => (
              <option key={status} value={status}>{formatStatusLabel(status)}</option>
            ))}
          </select>
        </label>
      </div>

      {error ? <div className="inline-error">{error}</div> : null}

      <div className="table-shell">
        <div className="table-meta">
          <span>{loading ? "Loading appeals…" : `${appeals.length} appeals loaded`}</span>
        </div>
        <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr>
                <th>Subject</th>
                <th>Subject ID</th>
                <th>Original decision</th>
                <th>Statement</th>
                <th>Status</th>
                <th>Created</th>
              </tr>
            </thead>
            <tbody>
              {!loading && !appeals.length ? (
                <tr>
                  <td colSpan={6}><div className="empty-state">No appeals match the current filter.</div></td>
                </tr>
              ) : null}

              {appeals.map((appeal) => (
                <tr key={appeal.id} className="data-table__interactive-row" onClick={() => navigate(`/appeals/${appeal.id}`)}>
                  <td><StatusBadge tone="neutral">{formatSubjectType(appeal.subject_type)}</StatusBadge></td>
                  <td className="mono">{shortId(appeal.subject_id, 12)}</td>
                  <td><StatusBadge tone="warning">{formatStatusLabel(appeal.original_decision)}</StatusBadge></td>
                  <td>{String(appeal.appellant_statement || "").slice(0, 120) || "No statement provided."}</td>
                  <td><StatusBadge tone={appealTone(appeal.status)}>{formatStatusLabel(appeal.status)}</StatusBadge></td>
                  <td className="mono">{formatDateTime(appeal.created_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}

import { useCallback, useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import Paginator from "./Paginator.jsx";
import PortalTime from "./PortalTime.jsx";
import StatusBadge from "./StatusBadge.jsx";
import { api } from "../lib/api.js";
import { formatReasonCode, formatSubjectType } from "../lib/format.js";
import {
  HELD_MEDIA_SUBJECT_TYPES,
  HELD_MEDIA_VIEW_LABEL,
  formatWaiting,
  heldStageLabel,
  heldTargetLabel,
} from "../lib/mediaSafety.js";

// HELD MEDIA — media admissions waiting for a person (GET /held-media).
//
// The pending and flagged tabs list moderation subjects. A slot admission (a
// profile or persona picture, a board cover, a Verse visual, a Resource, a
// group avatar) is not a subject anyone has held — the live field keeps its
// released value — so it never appeared there and nobody could decide it.
// This tab lists the admissions themselves: everything awaiting a person, and
// automated checks that are overdue. Oldest first.

const PAGE_SIZE = 50;

export default function HeldMediaList() {
  const navigate = useNavigate();
  const location = useLocation();
  const [view, setView] = useState("open");
  const [subjectType, setSubjectType] = useState("all");
  const [items, setItems] = useState([]);
  const [page, setPage] = useState(null);
  const [threshold, setThreshold] = useState(null);
  const [offset, setOffset] = useState(0);
  const [limit, setLimit] = useState(PAGE_SIZE);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const payload = await api.get("/held-media", {
        query: { view, subjectType: subjectType !== "all" ? subjectType : undefined, limit, offset },
      });
      setItems(Array.isArray(payload?.items) ? payload.items : []);
      setPage(payload?.page || null);
      setThreshold(payload?.checkingThresholdSeconds ?? null);
    } catch (loadError) {
      setError(loadError?.status === 503 && loadError?.code !== "held_media_unavailable" ? "" : loadError?.message || "Unable to load held media.");
      setItems([]);
      setPage(null);
    } finally {
      setLoading(false);
    }
  }, [limit, offset, subjectType, view]);

  useEffect(() => { load(); }, [load]);

  function open(item) {
    const params = new URLSearchParams({ admission: item.admissionId });
    navigate(`/queue/item/${encodeURIComponent(item.subjectType)}/${encodeURIComponent(item.subjectId)}?${params}`, {
      state: { from: { pathname: location.pathname, search: location.search }, fromLabel: "Back to held media" },
    });
  }

  return (
    <div className="held-media">
      <div className="toolbar">
        <label className="field">
          <span>Show</span>
          <select value={view} onChange={(event) => { setOffset(0); setView(event.target.value); }}>
            {Object.entries(HELD_MEDIA_VIEW_LABEL).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>
        <label className="field">
          <span>Subject type</span>
          <select value={subjectType} onChange={(event) => { setOffset(0); setSubjectType(event.target.value); }}>
            <option value="all">All</option>
            {HELD_MEDIA_SUBJECT_TYPES.map((type) => <option key={type} value={type}>{formatSubjectType(type)}</option>)}
          </select>
        </label>
        <button type="button" className="button button--ghost" onClick={load} disabled={loading}>
          {loading ? "Refreshing…" : "Refresh"}
        </button>
      </div>

      <p className="inline-hint" role="note">
        Media waiting for a decision, including profile and persona pictures, board covers, Verse visuals, Resources and
        group avatars that have no queue item. Nothing here is visible to anyone else until it is released.
        {threshold ? ` Automated checks are listed once they have run for ${Math.round(threshold / 60)} minutes.` : ""}
      </p>

      {error ? <div className="inline-error" role="alert">{error}</div> : null}

      <div className="table-shell">
        <div className="table-meta">
          <span>
            {loading
              ? "Loading held media…"
              : page?.totalIsKnown ? `${page.total.toLocaleString()} ${page.total === 1 ? "item" : "items"} waiting` : `${items.length} shown`}
          </span>
        </div>
        <div className="table-scroll" data-rows style={{ "--table-rows": 12, "--table-row-height": "3.1rem" }}>
          <table className="data-table data-table--compact">
            <thead>
              <tr>
                <th>Subject</th>
                <th>Owner</th>
                <th>Stage</th>
                <th>Hold reason</th>
                <th>Admitted</th>
                <th>Waiting</th>
                <th className="data-table__actions">Review</th>
              </tr>
            </thead>
            <tbody>
              {!loading && !items.length ? (
                <tr><td colSpan={7}><div className="empty-state">Nothing is waiting.</div></td></tr>
              ) : null}
              {items.map((item) => (
                <tr key={item.admissionId} data-held-stage={item.stage}>
                  <td>
                    <div className="queue-row__subject">
                      <StatusBadge tone="neutral">{formatSubjectType(item.subjectType)}</StatusBadge>
                      <span className="mono queue-row__id">{item.subjectId}</span>
                      <span className="muted">{heldTargetLabel(item)}</span>
                    </div>
                  </td>
                  <td>
                    {item.owner?.userId != null
                      ? <span className="mono">{item.owner.username || `user ${item.owner.userId}`}</span>
                      : <span className="muted">—</span>}
                  </td>
                  <td>
                    <StatusBadge tone={item.stage === "automated" ? "neutral" : "warning"}>{heldStageLabel(item)}</StatusBadge>
                  </td>
                  <td>
                    {item.restricted ? <StatusBadge tone="danger">Restricted</StatusBadge> : null}
                    <span>{item.holdReason ? formatReasonCode(item.holdReason) : "—"}</span>
                  </td>
                  <td><PortalTime value={item.admittedAt} relative /></td>
                  <td className="mono">{formatWaiting(item.waitingSeconds)}</td>
                  <td className="data-table__actions">
                    <button type="button" className="button button--secondary" onClick={() => open(item)}>Review</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <Paginator
          offset={offset}
          limit={limit}
          loadedCount={items.length}
          page={page}
          disabled={loading}
          label="held items"
          onChange={(next) => { setOffset(next.offset); setLimit(next.limit); }}
        />
      </div>
    </div>
  );
}

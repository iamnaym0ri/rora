import { useCallback, useEffect, useState } from "react";
import JsonBlock from "../components/JsonBlock.jsx";
import PageHeading from "../components/PageHeading.jsx";
import StatusBadge from "../components/StatusBadge.jsx";
import { api } from "../lib/api.js";
import { formatDateTime } from "../lib/format.js";
import { usePortal } from "../portal/PortalContext.jsx";

// PS-SAFE-API-012: TAKE IT DOWN notices. The law gives 48 hours from receipt;
// the deadline below is the database's, fixed when the notice arrived.
function remaining(ms) {
  if (ms === null || ms === undefined) return "closed";
  if (ms <= 0) return "OVERDUE";
  const hours = Math.floor(ms / 3_600_000);
  const minutes = Math.floor((ms % 3_600_000) / 60_000);
  return `${hours}h ${minutes}m left`;
}

export default function TakedownRequestsScreen() {
  const { can } = usePortal();
  const [requests, setRequests] = useState([]);
  const [showAll, setShowAll] = useState(false);
  const [selected, setSelected] = useState(null);
  const [decision, setDecision] = useState("removed");
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    setError("");
    try {
      const payload = await api.get("/takedown-requests", { query: showAll ? { status: "all" } : {} });
      setRequests(Array.isArray(payload?.requests) ? payload.requests : []);
    } catch (loadError) { setError(loadError?.message || "Unable to load takedown requests."); }
  }, [showAll]);
  useEffect(() => { load(); }, [load]);

  async function open(reference) {
    setError(""); setNotice("");
    try { setSelected((await api.get(`/takedown-requests/${reference}`)).request); }
    catch (loadError) { setError(loadError?.message || "Unable to open the request."); }
  }

  async function decide() {
    setError("");
    try {
      await api.post(`/takedown-requests/${selected.reference}/decision`, { decision, note });
      setNotice(`Recorded: ${decision}.`); setNote(""); setSelected(null); await load();
    } catch (actionError) { setError(actionError?.message || "Unable to record the decision."); }
  }

  return (
    <section className="screen-panel">
      <PageHeading />
      <p className="muted">Notices under the TAKE IT DOWN Act. Remove the content and its identical copies with the moderation actions, then record what was done here, inside 48 hours of receipt.</p>
      {error ? <div className="inline-error" role="alert">{error}</div> : null}
      {notice ? <div className="inline-notice" role="status">{notice}</div> : null}
      <label className="field field--inline"><input type="checkbox" checked={showAll} onChange={(e) => setShowAll(e.target.checked)} /> <span>Include closed notices</span></label>
      {!requests.length ? <div className="empty-state">No {showAll ? "" : "open "}notices.</div> : (
        <table className="data-table">
          <thead><tr><th>Reference</th><th>Status</th><th>Received</th><th>Deadline</th><th>Clock</th><th>Locations</th><th>Alerted</th><th /></tr></thead>
          <tbody>
            {requests.map((r) => (
              <tr key={r.reference}>
                <td className="mono">{r.reference}</td>
                <td><StatusBadge tone={r.overdue ? "danger" : r.remainingMs === null ? "neutral" : "warning"}>{r.status}</StatusBadge></td>
                <td>{formatDateTime(r.receivedAt)}</td>
                <td>{formatDateTime(r.dueAt)}</td>
                <td>{remaining(r.remainingMs)}</td>
                <td>{r.locationCount}</td>
                <td>{r.alerted ? "yes" : "no"}</td>
                <td><button type="button" className="button button--ghost" onClick={() => open(r.reference)}>Open</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {selected ? (
        <div className="detail-card">
          <h3 className="mono">{selected.reference}</h3>
          <p>Received {formatDateTime(selected.received_at)}; remove by <strong>{formatDateTime(selected.due_at)}</strong>. Requester: {selected.requester_role}, signed “{selected.signature_name}”, {selected.contact_email}{selected.contact_phone ? `, ${selected.contact_phone}` : ""}.</p>
          <h4>Where the content is</h4>
          <JsonBlock value={selected.content_locations} />
          <h4>Description</h4>
          <p className="preserve-whitespace">{selected.description}</p>
          {can("decide_takedown_request") && (selected.status === "received" || selected.status === "in_review") ? (
            <>
              <label className="field"><span>Decision</span>
                <select value={decision} onChange={(e) => setDecision(e.target.value)}>
                  <option value="in_review">In review</option>
                  <option value="removed">Removed (content and identical copies)</option>
                  <option value="not_found">Content not found on Rora</option>
                  <option value="invalid">Not a valid notice</option>
                </select>
              </label>
              <label className="field"><span>What was done (required to close)</span><textarea rows={3} maxLength={2000} value={note} onChange={(e) => setNote(e.target.value)} /></label>
              <div className="inline-actions">
                <button type="button" className="button" onClick={decide}>Record decision</button>
                <button type="button" className="button button--ghost" onClick={() => setSelected(null)}>Close</button>
              </div>
            </>
          ) : <p className="muted">Closed {formatDateTime(selected.decided_at)}: {selected.decision_note}</p>}
        </div>
      ) : null}
    </section>
  );
}

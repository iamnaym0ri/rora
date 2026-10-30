import { useCallback, useEffect, useState } from "react";
import JsonBlock from "../components/JsonBlock.jsx";
import PageHeading from "../components/PageHeading.jsx";
import StatusBadge from "../components/StatusBadge.jsx";
import { api, errorPayload } from "../lib/api.js";
import { formatDateTime } from "../lib/format.js";
import { usePortal } from "../portal/PortalContext.jsx";
import { CLOCK_TICK_MS, LIST_REFRESH_MS, remainingFor, remainingLabel } from "../lib/takedownClock.js";

// PS-SAFE-API-012: TAKE IT DOWN notices. The law gives 48 hours from receipt;
// the deadline is the database's, fixed when the notice arrived. The clock is
// computed from it and the current time, ticks while the page is open, and the
// list reloads on a bounded interval (012-A; lib/takedownClock.js).
//
// Copy removal (30 Oct): a "Removed" decision names the Rora items the notice
// points to. The server removes them and every live item showing the same image
// (the hash recorded at upload), through the ordinary removal. Each decision is
// one removal run, kept append-only; the notice closes only when a run is
// complete: every named item and copy removed, every copy a person must remove
// ticked as removed by hand, nothing left beyond the batch (#1377 R3). Until
// then it stays open with its original deadline; deciding again continues past
// what is already removed.
const ITEM_TYPES = ["post", "comment", "main_dm_message", "verse_dm_message", "verse_chat_message", "user_profile", "verse_profile"];

export function parseRemovalItems(text) {
  return String(text || "").split(/\r?\n/).map((line) => line.trim()).filter(Boolean)
    .map((line) => { const [subjectType, subjectId] = line.split(/\s+/); return { subjectType, subjectId }; });
}

function RemovalRecord({ record, open = false, run = null }) {
  if (!record) return null;
  const named = record.subjects.filter((s) => s.via === "named");
  const copies = record.subjects.filter((s) => s.via === "copy");
  const label = (s) => `${s.subjectType} ${s.subjectId}: ${s.outcome.replace("_", " ")}${s.code ? ` (${s.code})` : ""}`;
  return (
    <div className="detail-card">
      <h4>{open ? "Removal incomplete: the notice stays open" : "Removal record"}{run ? ` (run ${run})` : ""}</h4>
      <p>Named items: {named.map(label).join("; ") || "none"}.</p>
      <p>Identical copies removed: {record.copiesRemoved}{record.copiesAlreadyRemoved ? `; already removed earlier: ${record.copiesAlreadyRemoved}` : ""}. Outstanding: {record.copiesOutstanding}.{record.unhashedObjects ? ` ${record.unhashedObjects} named image(s) have no upload hash, so their copies can't be matched.` : ""}{record.copiesTruncated ? ` ${record.copiesRemaining} more copies remain after this batch: decide again to continue.` : ""}{record.scanLimited ? " The copy lookup reached its scan limit: more copies may exist, so the notice can't close here." : ""}</p>
      {copies.length ? <ul>{copies.map((s) => <li key={`${s.subjectType}:${s.subjectId}`}>{label(s)}</li>)}</ul> : null}
      {record.manual.length ? (<>
        <p><strong>Remove these by hand</strong> (not moderation items), then tick them when you decide again:</p>
        <ul>{record.manual.map((m) => <li key={`${m.sourceTable}:${m.sourceId}`} className="mono">{m.sourceTable} {m.sourceId}{m.resolved ? " (removed by hand)" : ""}</li>)}</ul>
      </>) : null}
    </div>
  );
}

export default function TakedownRequestsScreen() {
  const { can } = usePortal();
  const [requests, setRequests] = useState([]);
  const [showAll, setShowAll] = useState(false);
  const [selected, setSelected] = useState(null);
  const [decision, setDecision] = useState("removed");
  const [note, setNote] = useState("");
  const [items, setItems] = useState("");
  const [removal, setRemoval] = useState(null);
  const [handRemoved, setHandRemoved] = useState({});
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [now, setNow] = useState(() => Date.now());
  const [loadedAt, setLoadedAt] = useState(null);

  const load = useCallback(async () => {
    setError("");
    try {
      const payload = await api.get("/takedown-requests", { query: showAll ? { status: "all" } : {} });
      setRequests(Array.isArray(payload?.requests) ? payload.requests : []);
      setLoadedAt(Date.now());
    } catch (loadError) { setError(loadError?.message || "Unable to load takedown requests."); }
  }, [showAll]);
  useEffect(() => { load(); }, [load]);
  // The countdown advances on its own; new notices appear without a reload.
  useEffect(() => {
    const tick = setInterval(() => setNow(Date.now()), CLOCK_TICK_MS);
    const refresh = setInterval(() => { load(); }, LIST_REFRESH_MS);
    return () => { clearInterval(tick); clearInterval(refresh); };
  }, [load]);

  async function open(reference) {
    setError(""); setNotice("");
    try { setSelected((await api.get(`/takedown-requests/${reference}`)).request); }
    catch (loadError) { setError(loadError?.message || "Unable to open the request."); }
  }

  // The copies a person must remove that the latest run still lists as open.
  const lastRun = selected?.removal_runs?.length ? selected.removal_runs[selected.removal_runs.length - 1] : null;
  const pendingManual = (lastRun?.record?.manual || []).filter((m) => !m.resolved);

  async function decide() {
    setError(""); setRemoval(null);
    try {
      const manualResolved = pendingManual.filter((m) => handRemoved[`${m.sourceTable}:${m.sourceId}`]).map((m) => ({ sourceTable: m.sourceTable, sourceId: m.sourceId }));
      const body = decision === "removed" ? { decision, note, subjects: parseRemovalItems(items), manualResolved } : { decision, note };
      const result = await api.post(`/takedown-requests/${selected.reference}/decision`, body);
      setRemoval(result?.removal ? { ...result.removal, run: result.run } : null);
      setNotice(`Recorded: ${decision}.`); setNote(""); setItems(""); setHandRemoved({}); setSelected(null); await load();
    } catch (actionError) {
      const payload = errorPayload(actionError);
      if (payload?.removal) setRemoval({ ...payload.removal, open: true, run: payload.run });
      setError(actionError?.message || "Unable to record the decision.");
      // An incomplete run is recorded: reopen the notice to show it and what is left.
      if (payload?.run && selected) { setHandRemoved({}); await open(selected.reference); await load(); }
    }
  }

  return (
    <section className="screen-panel">
      <PageHeading />
      <p className="muted">Notices under the TAKE IT DOWN Act, to act on inside 48 hours of receipt. To remove, name the Rora items the notice points to: Rora removes them and every live copy of the same image, and lists any copy a person must remove.</p>
      {removal ? <RemovalRecord record={removal} open={removal.open} run={removal.run} /> : null}
      {error ? <div className="inline-error" role="alert">{error}</div> : null}
      {notice ? <div className="inline-notice" role="status">{notice}</div> : null}
      <div className="inline-actions">
        <label className="field field--inline"><input type="checkbox" checked={showAll} onChange={(e) => setShowAll(e.target.checked)} /> <span>Include closed notices</span></label>
        <button type="button" className="button button--ghost" onClick={() => { setNow(Date.now()); load(); }}>Refresh</button>
        <span className="muted">{loadedAt ? `Updated ${formatDateTime(new Date(loadedAt).toISOString())}` : ""}</span>
      </div>
      {!requests.length ? <div className="empty-state">No {showAll ? "" : "open "}notices.</div> : (
        <table className="data-table">
          <thead><tr><th>Reference</th><th>Status</th><th>Received</th><th>Deadline</th><th>Clock</th><th>Locations</th><th>Alerted</th><th /></tr></thead>
          <tbody>
            {requests.map((r) => {
              const left = remainingFor(r, now);
              return (
              <tr key={r.reference}>
                <td className="mono">{r.reference}</td>
                <td><StatusBadge tone={left === null ? "neutral" : left <= 0 ? "danger" : "warning"}>{r.status}</StatusBadge></td>
                <td>{formatDateTime(r.receivedAt)}</td>
                <td>{formatDateTime(r.dueAt)}</td>
                <td>{remainingLabel(left)}</td>
                <td>{r.locationCount}</td>
                <td>{r.alerted ? "yes" : "no"}</td>
                <td><button type="button" className="button button--ghost" onClick={() => open(r.reference)}>Open</button></td>
              </tr>
              );
            })}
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
              {selected.removal_runs?.length ? (
                <p className="muted">Removal runs so far: {selected.removal_runs.map((r) => `${r.run} (${r.complete ? "complete" : `${r.record?.copiesOutstanding ?? "?"} outstanding`}, ${formatDateTime(r.at)})`).join("; ")}.</p>
              ) : null}
              {decision === "removed" ? (<>
                <label className="field"><span>Rora items to remove, one per line: type and id (types: {ITEM_TYPES.join(", ")})</span>
                  <textarea rows={3} value={items} onChange={(e) => setItems(e.target.value)} placeholder="post 101" /></label>
                {pendingManual.length ? (
                  <fieldset className="field"><legend>Copies a person must remove: tick each one you removed by hand</legend>
                    {pendingManual.map((m) => { const key = `${m.sourceTable}:${m.sourceId}`; return (
                      <label key={key} className="field field--inline"><input type="checkbox" checked={Boolean(handRemoved[key])}
                        onChange={(e) => setHandRemoved((prev) => ({ ...prev, [key]: e.target.checked }))} /> <span className="mono">{m.sourceTable} {m.sourceId}</span></label>
                    ); })}
                  </fieldset>
                ) : null}
              </>) : null}
              <label className="field"><span>What was done (required to close)</span><textarea rows={3} maxLength={2000} value={note} onChange={(e) => setNote(e.target.value)} /></label>
              <div className="inline-actions">
                <button type="button" className="button" onClick={decide}>Record decision</button>
                <button type="button" className="button button--ghost" onClick={() => setSelected(null)}>Close</button>
              </div>
            </>
          ) : (<>
            <p className="muted">Closed {formatDateTime(selected.decided_at)}: {selected.decision_note}</p>
            <RemovalRecord record={selected.removal_record} run={selected.removal_record?.run} />
          </>)}
        </div>
      ) : null}
    </section>
  );
}

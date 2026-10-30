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
// (the hash recorded at upload), through the ordinary removal. The notice keeps
// its removal work: every item found (named, copy, or one a person must remove)
// stays outstanding until it is removed, gone, ticked as removed by hand, or
// withdrawn with a reason (#1377 R3, #1387 R3). Each decision is one run, kept
// append-only; the notice closes only when nothing is outstanding. Until then
// it stays open with its original deadline; deciding again continues the work.
const ITEM_TYPES = ["post", "comment", "main_dm_message", "verse_dm_message", "verse_chat_message", "user_profile", "verse_profile"];

export function parseWithdrawals(text) {
  return String(text || "").split(/\r?\n/).map((line) => line.trim()).filter(Boolean)
    .map((line) => { const [itemKey, ...rest] = line.split(/\s+/); return { itemKey, reason: rest.join(" ") }; });
}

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
      <p>Identical copies removed: {record.copiesRemoved}{record.copiesAlreadyRemoved ? `; already removed earlier: ${record.copiesAlreadyRemoved}` : ""}. Still outstanding: {record.namedOutstanding ?? 0} named, {record.copiesOutstanding} copies.{record.unhashedObjects ? ` ${record.unhashedObjects} named image(s) have no upload hash, so their copies can't be matched.` : ""}{record.copiesTruncated ? ` ${record.copiesRemaining} more copies remain after this batch: decide again to continue.` : ""}{record.scanLimited ? " The copy lookup reached its scan limit: more copies may exist, so the notice can't close here." : ""}</p>
      {copies.length ? <ul>{copies.map((s) => <li key={`${s.subjectType}:${s.subjectId}`}>{label(s)}</li>)}</ul> : null}
      {record.manual.length ? (<>
        <p><strong>Remove these by hand</strong> (not moderation items), then tick them when you decide again:</p>
        <ul>{record.manual.map((m) => <li key={`${m.sourceTable}:${m.sourceId}`} className="mono">{m.sourceTable} {m.sourceId}{m.resolved ? " (removed by hand)" : ""}</li>)}</ul>
      </>) : null}
      {record.withdrawn?.length ? <p>Withdrawn: {record.withdrawn.map((w) => `${w.itemKey} (${w.reason})`).join("; ")}.</p> : null}
    </div>
  );
}

export default function TakedownRequestsScreen() {
  const { can } = usePortal();
  const [requests, setRequests] = useState([]);
  const [truncated, setTruncated] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const [selected, setSelected] = useState(null);
  const [decision, setDecision] = useState("removed");
  const [note, setNote] = useState("");
  const [items, setItems] = useState("");
  const [removal, setRemoval] = useState(null);
  const [handRemoved, setHandRemoved] = useState({});
  const [withdrawText, setWithdrawText] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [now, setNow] = useState(() => Date.now());
  const [loadedAt, setLoadedAt] = useState(null);

  const load = useCallback(async () => {
    setError("");
    try {
      const payload = await api.get("/takedown-requests", { query: showAll ? { status: "all" } : {} });
      setRequests(Array.isArray(payload?.requests) ? payload.requests : []);
      setTruncated(Boolean(payload?.truncated));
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

  // `after` continues the outstanding list (500 a page, read directly by the server; #1392).
  async function open(reference, after = null) {
    setError(""); setNotice("");
    try { setSelected((await api.get(`/takedown-requests/${reference}`, after ? { query: { after } } : {})).request); }
    catch (loadError) { setError(loadError?.message || "Unable to open the request."); }
  }

  // The notice's outstanding removal work (kept by the server across decisions).
  const outstanding = selected?.removal_work?.outstanding || [];
  const pendingManual = outstanding.filter((w) => w.kind === "manual").map((w) => ({ sourceTable: w.detail.sourceTable, sourceId: w.detail.sourceId }));

  async function decide() {
    setError(""); setRemoval(null);
    try {
      const manualResolved = pendingManual.filter((m) => handRemoved[`${m.sourceTable}:${m.sourceId}`]).map((m) => ({ sourceTable: m.sourceTable, sourceId: m.sourceId }));
      const withdraw = parseWithdrawals(withdrawText);
      const body = decision === "removed" ? { decision, note, subjects: parseRemovalItems(items), manualResolved, ...(withdraw.length ? { withdraw } : {}) } : { decision, note };
      const result = await api.post(`/takedown-requests/${selected.reference}/decision`, body);
      setRemoval(result?.removal ? { ...result.removal, run: result.run } : null);
      setNotice(`Recorded: ${decision}.`); setNote(""); setItems(""); setHandRemoved({}); setWithdrawText(""); setSelected(null); await load();
    } catch (actionError) {
      const payload = errorPayload(actionError);
      if (payload?.removal) setRemoval({ ...payload.removal, open: true, run: payload.run });
      setError(actionError?.message || "Unable to record the decision.");
      // An incomplete run is recorded: reopen the notice to show it and what is left.
      if (payload?.run && selected) { setHandRemoved({}); setWithdrawText(""); await open(selected.reference); await load(); }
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
      {truncated ? <p className="muted">Showing the first {requests.length} notices by deadline. Every open notice is always listed when closed notices are not included.</p> : null}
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
                <p className="muted">Removal runs so far: {selected.removal_runs.map((r) => `${r.run} (${r.complete ? "complete" : `${(r.record?.namedOutstanding ?? 0) + (r.record?.copiesOutstanding ?? 0)} outstanding`}, ${formatDateTime(r.at)})`).join("; ")}.</p>
              ) : null}
              {outstanding.length ? (<>
                <p><strong>Still outstanding ({selected.removal_work.counts.outstanding} of {selected.removal_work.counts.total} items):</strong> deciding "Removed" again works through these.{selected.removal_work.after || selected.removal_work.nextAfter ? ` This page lists ${outstanding.length} of them.` : ""}</p>
                <ul>{outstanding.slice(0, 50).map((w) => <li key={w.itemKey} className="mono">{w.itemKey} ({w.kind})</li>)}</ul>
                {selected.removal_work.after || selected.removal_work.nextAfter ? (
                  <div className="inline-actions">
                    {selected.removal_work.after ? <button type="button" className="button button--ghost" onClick={() => open(selected.reference)}>First outstanding items</button> : null}
                    {selected.removal_work.nextAfter ? <button type="button" className="button button--ghost" onClick={() => open(selected.reference, selected.removal_work.nextAfter)}>Next outstanding items</button> : null}
                  </div>
                ) : null}
              </>) : null}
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
                {outstanding.length ? (
                  <label className="field"><span>Withdraw items from this notice (not part of it), one per line: the item key and the reason</span>
                    <textarea rows={2} value={withdrawText} onChange={(e) => setWithdrawText(e.target.value)} placeholder="post:102 not the reported image" /></label>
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

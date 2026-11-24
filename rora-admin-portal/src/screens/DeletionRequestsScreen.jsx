import { useCallback, useEffect, useState } from "react";
import InlineStepUpPanel from "../components/InlineStepUpPanel.jsx";
import PageHeading from "../components/PageHeading.jsx";
import StatusBadge from "../components/StatusBadge.jsx";
import { api } from "../lib/api.js";
import { formatDateTime } from "../lib/format.js";
import { obtainExecutionIntent } from "../lib/stepUp.js";

const CATEGORIES = { managed_media: "Managed media", staff_records: "Staff records", backups: "Backups", provider_derivatives: "Provider copies", historical_copies: "Historical copies" };
// REFINEMENT #2752: the automatic check's outcome for an open item (waiting for a copy window is normal).
const SYSTEM_LABEL = { waiting: "waiting for copy window", exception: "needs attention", copies_found: "copies found", verified: "verified" };
function statusLabel(item) {
  if (item.state === "pending" && item.system_outcome) return SYSTEM_LABEL[item.system_outcome] || item.state;
  return item.state.replaceAll("_", " ");
}
function statusTone(item) {
  if (item.state === "verified") return "success";
  return item.state === "pending" && item.system_outcome === "waiting" ? "neutral" : "warning";
}
function systemDetail(entry = {}) {
  if (entry.status === "waiting") return `waiting until ${formatDateTime(entry.until)}`;
  if (entry.status === "pass") return "passed";
  return `${String(entry.status || "unknown").replaceAll("_", " ")}${entry.reason ? `: ${entry.reason.replaceAll("_", " ")}` : ""}`;
}
export default function DeletionRequestsScreen() {
  const [items, setItems] = useState([]);
  const [selected, setSelected] = useState(null);
  const [reference, setReference] = useState("");
  const [all, setAll] = useState(false);
  const [after, setAfter] = useState(null);
  const [next, setNext] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const load = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const result = await api.get("/deletion-requests/verifications", { query: { state: all ? "all" : "open", ...(after ? { after } : {}) } });
      setItems(result.items || []); setNext(result.next);
    } catch (e) { setError(e.message || "Unable to load deletion verifications."); }
    finally { setLoading(false); }
  }, [all, after]);
  useEffect(() => { load(); }, [load]);
  return <section className="screen-panel">
    <PageHeading />
    <p className="muted">Accounts purge automatically after the recovery period, subject to legal holds. Review completed deletions here and record any copies found later.</p>
    <label className="field field--inline"><input type="checkbox" checked={all} onChange={(e) => { setAll(e.target.checked); setAfter(null); setSelected(null); }} /> Include verified deletions</label>
    <button type="button" className="button button--ghost" onClick={load} disabled={loading}>Refresh</button>
    {error ? <div className="inline-error" role="alert">{error}</div> : null}
    {loading ? <p className="muted">Loading…</p> : !items.length ? <div className="empty-state">No completed deletions awaiting verification.</div> : null}
    {items.length ? <table className="data-table"><thead><tr><th>Verification</th><th>Completed</th><th>Status</th><th /></tr></thead><tbody>
      {items.map((item) => <tr key={item.request_id}>
        <td>{item.request_id}</td><td>{formatDateTime(item.completed_at)}</td>
        <td><StatusBadge tone={statusTone(item)}>{statusLabel(item)}</StatusBadge></td>
        <td><button type="button" className="button button--ghost" onClick={() => setSelected(item)}>Open</button></td>
      </tr>)}
    </tbody></table> : null}
    <div className="inline-actions">
      {after ? <button type="button" className="button button--ghost" onClick={() => { setAfter(null); setSelected(null); }}>First page</button> : null}
      {next ? <button type="button" className="button button--ghost" onClick={() => { setAfter(next); setSelected(null); }}>Next page</button> : null}
    </div>
    <details><summary>Report copies after a verification record has expired</summary>
      <p className="muted">Use the completed deletion reference from the restricted case record. This opens a new copy investigation without recreating the account.</p>
      <label className="field"><span>Completed deletion reference</span><input inputMode="numeric" value={reference} onChange={e => setReference(e.target.value)} /></label>
      <button type="button" className="button button--ghost" disabled={!/^[1-9][0-9]{0,11}$/.test(reference)} onClick={() => setSelected({request_id: reference, revision: 0, state: "pending", inventory: {}})}>Report copies</button>
    </details>
    {selected ? <Verification key={`${selected.request_id}:${selected.revision}`} item={selected} onClose={() => setSelected(null)} onChanged={async () => { setSelected(null); await load(); }} /> : null}
  </section>;
}

function Verification({ item, onClose, onChanged }) {
  const [step, setStep] = useState(null);
  const [category, setCategory] = useState("managed_media");
  const [count, setCount] = useState(1);
  const inventory = item.inventory || {};
  async function submit(credentials) {
    const decision = { revision: Number(item.revision), action: step, category: step === "copies_found" ? category : null, count: step === "copies_found" ? Number(count) : null };
    const requestId = Number(item.request_id);
    const intentToken = await obtainExecutionIntent({ password: credentials.password, totpCode: credentials.totpCode,
      action: "verify_account_deletion", targetType: "platform", targetId: `deletion-verification:${requestId}`, scope: { requestId, ...decision } });
    await api.post(`/deletion-requests/verifications/${requestId}`, { ...decision, intentToken });
    await onChanged();
  }
  return <div className="detail-card">
    <div className="inline-actions"><h3>Deletion verification {item.request_id}</h3><button type="button" className="button button--ghost" onClick={onClose}>Close</button></div>
    <h4>Automated copy inventory</h4>
    <p className="muted">Cleanup results are evidence of the managed purge. Unknown external copies still need investigation. Policy retention and legal holds remain restricted; historical audience totals contain no recoverable individual contribution.</p>
    <table className="data-table"><tbody>
      {Object.entries(inventory.cleanup_steps || {}).map(([name, status]) => <tr key={name}><td>{name.replaceAll("_", " ")}</td><td>{status}</td></tr>)}
      {Object.entries(inventory.staff_records || {}).map(([name, value]) => <tr key={name}><td>Staff records: {name.replaceAll("_", " ")}</td><td>{value}</td></tr>)}
      {["backups", "provider_derivatives", "historical_copies"].map((name) => <tr key={name}><td>{CATEGORIES[name]}</td><td>{inventory[name] || "unknown"}</td></tr>)}
    </tbody></table>
    {item.system_check?.categories ? <><h4>Automatic check</h4>
      <p className="muted">Checked {formatDateTime(item.system_check.checked_at)}. The system verifies the deletion once every copy window has passed and every category passes; anything it finds or cannot confirm stays here for you.</p>
      <table className="data-table"><tbody>
        {Object.entries(CATEGORIES).map(([key, label]) => <tr key={key}><td>{label}</td><td>{systemDetail(item.system_check.categories[key])}</td></tr>)}
      </tbody></table></> : null}
    {item.verified_at ? <p>Last verified by <span className="mono">{item.verified_by || (item.system_outcome === "verified" ? "the automatic check" : "former operator")}</span> on {formatDateTime(item.verified_at)}.</p> : null}
    {Object.keys(item.copy_findings || {}).length ? <><h4>Copies reported</h4><ul>{Object.entries(item.copy_findings).map(([name, value]) => <li key={name}>{CATEGORIES[name] || name}: {value}</li>)}</ul></> : null}
    <label className="field"><span>Where copies were found</span><select value={category} onChange={(e) => setCategory(e.target.value)}>{Object.entries(CATEGORIES).map(([key, label]) => <option value={key} key={key}>{label}</option>)}</select></label>
    <label className="field"><span>Number of copies</span><input type="number" min="1" max="1000000" value={count} onChange={(e) => setCount(e.target.value)} /></label>
    {step ? <InlineStepUpPanel title={step === "verified" ? "Mark deletion verified" : "Record copies found"}
      description={step === "verified" ? "Confirm you investigated unknown and reported copies, removed what must be erased, and checked the permitted retention or legal holds for anything kept." : "This reopens verification and alerts the operator. It never delays the completed account purge."}
      confirmLabel={step === "verified" ? "Verified" : "Record copies"} onSubmit={submit} onCancel={() => setStep(null)} /> : <div className="inline-actions">
      <button type="button" className="button" onClick={() => setStep("copies_found")} disabled={!Number.isInteger(Number(count)) || Number(count) < 1 || Number(count) > 1000000}>Record copies found</button>
      {item.state !== "verified" && Number(item.revision) > 0 ? <button type="button" className="button" onClick={() => setStep("verified")}>Verified</button> : null}
    </div>}
  </div>;
}

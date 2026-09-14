import { useEffect, useState } from "react";
import StatusBadge from "../components/StatusBadge.jsx";
import InlineStepUpPanel from "../components/InlineStepUpPanel.jsx";
import { api } from "../lib/api.js";
import PortalTime from "../components/PortalTime.jsx";
import { obtainExecutionIntent } from "../lib/stepUp.js";
import { usePortal } from "../portal/PortalContext.jsx";
import PageHeading from "../components/PageHeading.jsx";

const STATUS_TONE = {
  reserved: "accent",
  claimed: "neutral",
  released: "warning",
  expired: "warning",
  cancelled: "warning",
};

const SORT_OPTIONS = [
  { value: "id_desc", label: "Newest first (id)" },
  { value: "id_asc", label: "Oldest first (id)" },
  { value: "reserved_at_desc", label: "Reserved — newest" },
  { value: "reserved_at_asc", label: "Reserved — oldest" },
  // No address sorts: reserved addresses are stored encrypted, and an
  // encrypted value has no order the database can sort by.
];

function SearchPanel({ refreshVersion = 0, onChanged }) {
  const [filters, setFilters] = useState({ email: "", username: "", status: "", tier: "", sort: "id_desc" });
  const [results, setResults] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [selected, setSelected] = useState(null);

  const { hasAnyAction } = usePortal();
  const canReissue = hasAnyAction(["reissue_username_claim_code"]);

  async function search({ preserveSelected = false } = {}) {
    setLoading(true);
    setError("");
    if (!preserveSelected) setSelected(null);
    try {
      const query = Object.fromEntries(
        Object.entries(filters).filter(([key, value]) => {
          if (key === "sort") return true;
          return typeof value === "string" && value.trim();
        }),
      );
      const payload = await api.get("/fulfillment/reservations", { query });
      setResults(payload);
    } catch (err) {
      setError(err?.message || "Search failed.");
    } finally {
      setLoading(false);
    }
  }

  async function openDetail(id) {
    try {
      const detail = await api.get(`/fulfillment/reservations/${id}`);
      setSelected(detail);
    } catch (err) {
      setError(err?.message || "Detail load failed.");
    }
  }

  useEffect(() => {
    if (!refreshVersion || (!results && !selected)) return;
    const selectedId = selected?.id || null;
    search({ preserveSelected: Boolean(selectedId) });
    if (selectedId) openDetail(selectedId);
  }, [refreshVersion]);

  return (
    <div className="emergency-panel">
      <h2>Reservation search</h2>
      <p className="screen-note">Search reserved usernames by email (all or part of the address), username, status, or reward tier.</p>

      {error ? <div className="inline-error" role="alert">{error}</div> : null}

      <div className="inline-actions inline-actions--wrap">
        <input placeholder="Email" value={filters.email} onChange={(e) => setFilters((s) => ({ ...s, email: e.target.value }))} />
        <input placeholder="Username" value={filters.username} onChange={(e) => setFilters((s) => ({ ...s, username: e.target.value }))} />
        <select value={filters.status} onChange={(e) => setFilters((s) => ({ ...s, status: e.target.value }))}>
          <option value="">Any status</option>
          <option value="reserved">Reserved</option>
          <option value="claimed">Claimed</option>
          <option value="released">Released</option>
          <option value="expired">Expired</option>
          <option value="cancelled">Cancelled</option>
        </select>
        <select value={filters.tier} onChange={(e) => setFilters((s) => ({ ...s, tier: e.target.value }))}>
          <option value="">Any tier</option>
          <option value="username_priority">username_priority</option>
          <option value="username_standard">username_standard</option>
        </select>
        <select value={filters.sort} onChange={(e) => setFilters((s) => ({ ...s, sort: e.target.value }))} aria-label="Sort results">
          {SORT_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>{opt.label}</option>
          ))}
        </select>
        <button type="button" className="button button--accent" onClick={search} disabled={loading}>
          {loading ? "Searching…" : "Search"}
        </button>
      </div>

      {results ? (
        <div className="stacked-cell">
          <p className="screen-note">{results.total} match{results.total === 1 ? "" : "es"} — showing {results.items.length}</p>
          {/* Addresses are stored encrypted. Part of an address is matched
              within a bounded number of reservations; a full address is
              searched everywhere. Say so when the bound was reached. */}
          {results.emailSearch && results.emailSearch.complete === false ? (
            <p className="screen-note" role="status">
              {results.emailSearch.completeAddressSearchedEverywhere
                ? `Part-address matching covered the first ${results.emailSearch.scanned} reservations; the full address was searched across all of them.`
                : `Part-address matching covered the first ${results.emailSearch.scanned} reservations. Enter the full address to search all of them.`}
            </p>
          ) : null}
          {/* R2 / F-36 — the only `data-table` in the portal with no
              `.table-scroll` wrapper, so its 58rem minimum overflowed the panel
              and pushed a horizontal scrollbar onto the main content scroller,
              taking the sticky panel header sideways with it. */}
          <div className="table-scroll" data-rows style={{ "--table-rows": 10 }}>
          <table className="data-table">
            <thead>
              <tr><th>ID</th><th>Username</th><th>Email</th><th>Status</th><th>Tier</th><th>Reserved</th><th /></tr>
            </thead>
            <tbody>
              {results.items.map((r) => (
                <tr key={r.id}>
                  <td className="mono">{r.id}</td>
                  <td className="mono">{r.username}</td>
                  <td className="mono">{r.reserved_for_email}</td>
                  <td><StatusBadge tone={STATUS_TONE[r.status] || "neutral"}>{r.status}</StatusBadge></td>
                  <td className="mono">{r.reward_tier}</td>
                  <td><PortalTime value={r.reserved_at} absentLabel="—" /></td>
                  <td><button type="button" className="button button--ghost" onClick={() => openDetail(r.id)}>View</button></td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>
        </div>
      ) : null}

      {selected ? (
        <ReservationDetail
          reservation={selected}
          canReissue={canReissue}
          onClose={() => setSelected(null)}
          onUpdated={(fresh) => setSelected(fresh)}
          onChanged={onChanged}
        />
      ) : null}
    </div>
  );
}

function ReservationDetail({ reservation, canReissue, onClose, onUpdated, onChanged }) {
  const [reason, setReason] = useState("manual_reissue");
  const [noEmail, setNoEmail] = useState(false);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");

  async function reissue(dryRun) {
    setBusy(true);
    setError("");
    setResult(null);
    try {
      const payload = await api.post(`/fulfillment/reservations/${reservation.id}/reissue-claim-code`, {
        reason, dryRun, noEmail,
      });
      setResult(payload);
      if (!dryRun) {
        const detail = await api.get(`/fulfillment/reservations/${reservation.id}`);
        onUpdated(detail);
        onChanged?.();
      }
    } catch (err) {
      setError(err?.message || "Reissue failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="emergency-panel">
      <div className="emergency-panel__header">
        <div>
          <h3>Reservation #{reservation.id} — {reservation.username}</h3>
          <p className="mono">{reservation.reserved_for_email}</p>
        </div>
        <button type="button" className="button button--ghost" onClick={onClose}>Close</button>
      </div>

      <div className="detail-meta-grid">
        <div><span className="detail-meta-grid__label">Status</span><span>{reservation.status}</span></div>
        <div><span className="detail-meta-grid__label">Tier</span><span>{reservation.reward_tier}</span></div>
        <div><span className="detail-meta-grid__label">Reserved at</span><span>{reservation.reserved_at || "—"}</span></div>
        <div><span className="detail-meta-grid__label">Claim code prefix</span><span className="mono">{reservation.claim_code_prefix || "—"} … {reservation.claim_code_last4 || ""}</span></div>
        <div><span className="detail-meta-grid__label">Opening invite</span><span>{reservation.opening_invite_sent_at || "—"}</span></div>
        <div><span className="detail-meta-grid__label">Claim deadline</span><span>{reservation.claim_deadline_at || "—"}</span></div>
        <div><span className="detail-meta-grid__label">Claimed at</span><span>{reservation.claimed_at || "—"}</span></div>
        <div><span className="detail-meta-grid__label">Released at</span><span>{reservation.released_at || "—"}</span></div>
      </div>

      <MetadataBlock metadata={reservation.metadata} />

      {canReissue && reservation.status === "reserved" ? (
        <div className="stacked-cell">
          <hr />
          <h4>Reissue claim code</h4>
          <p className="screen-note">Invalidates the current claim code and sends a fresh one to the reserved email.</p>
          <input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Reason (for audit)" disabled={busy} />
          <label className="stacked-cell">
            <span><input type="checkbox" checked={noEmail} onChange={(e) => setNoEmail(e.target.checked)} disabled={busy} /> Suppress email (raw code returned in response)</span>
          </label>
          {error ? <div className="inline-error" role="alert">{error}</div> : null}
          {result ? (
            <div className={result.email?.sent === false && result.email?.attempted ? "inline-error" : "inline-success"}>
              {result.dryRun
                ? `Dry run — new code would be ${result.claimCodePrefix}-****-${result.claimCodeLast4}`
                : result.rawCode
                  ? `Reissued. Raw code: ${result.rawCode} (show once)`
                  : `Reissued. Emailed — new code prefix ${result.claimCodePrefix}-****-${result.claimCodeLast4}`}
            </div>
          ) : null}
          <div className="inline-actions inline-actions--wrap">
            <button type="button" className="button button--ghost" disabled={busy} onClick={() => reissue(true)}>Dry run</button>
            <button type="button" className="button button--accent" disabled={busy} onClick={() => reissue(false)}>{busy ? "Working…" : "Reissue now"}</button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function formatMetadataValue(value) {
  if (value === null || value === undefined) return "—";
  if (typeof value === "boolean") return value ? "true" : "false";
  if (typeof value === "string" || typeof value === "number") return String(value);
  return JSON.stringify(value);
}

function MetadataBlock({ metadata }) {
  if (!metadata) return null;
  if (typeof metadata !== "object" || Array.isArray(metadata)) {
    return (
      <div className="stacked-cell">
        <span className="detail-meta-grid__label">Metadata</span>
        <pre className="mono">{JSON.stringify(metadata, null, 2)}</pre>
      </div>
    );
  }
  const entries = Object.entries(metadata);
  if (!entries.length) return null;
  return (
    <div className="stacked-cell">
      <span className="detail-meta-grid__label">Metadata</span>
      <div className="detail-meta-grid">
        {entries.map(([key, value]) => (
          <div key={key}>
            <span className="detail-meta-grid__label">{key}</span>
            <span className="mono">{formatMetadataValue(value)}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function ImportPanel({ onChanged }) {
  const [csvText, setCsvText] = useState("");
  const [source, setSource] = useState("kickstarter");
  const [preview, setPreview] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function run(commit) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const payload = await api.post("/fulfillment/reservations/import", { csvText, source, commit });
      setPreview(payload);
      if (commit) {
        setNotice(`Imported ${payload.inserted} row(s).`);
        onChanged?.();
      }
    } catch (err) {
      setError(err?.message || "Import failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="emergency-panel">
      <h2>Reservation CSV import</h2>
      <p className="screen-note">Paste Kickstarter CSV with columns: backer_number, backer_name, email, reward_tier, preferred_username, backup_1..backup_5.</p>
      {error ? <div className="inline-error" role="alert">{error}</div> : null}
      {notice ? <div className="inline-success" role="status">{notice}</div> : null}

      <label className="stacked-cell">
        <span className="detail-meta-grid__label">Source tag</span>
        <input value={source} onChange={(e) => setSource(e.target.value)} disabled={busy} />
      </label>
      <label className="stacked-cell">
        <span className="detail-meta-grid__label">CSV content</span>
        <textarea rows={6} value={csvText} onChange={(e) => setCsvText(e.target.value)} disabled={busy} />
      </label>

      {preview ? (
        <div className="stacked-cell">
          <p>Total rows: {preview.total} · Accepted: {preview.accepted} · Errors: {(preview.errors || []).length}{preview.committed ? ` · Inserted: ${preview.inserted}` : ""}</p>
          {preview.errors?.length ? (
            <details><summary>Row errors</summary><pre className="mono">{JSON.stringify(preview.errors, null, 2)}</pre></details>
          ) : null}
        </div>
      ) : null}

      <div className="inline-actions inline-actions--wrap">
        <button type="button" className="button button--ghost" disabled={busy || !csvText.trim()} onClick={() => run(false)}>{busy ? "Parsing…" : "Preview"}</button>
        <button type="button" className="button button--accent" disabled={busy || !csvText.trim() || !preview || !preview.accepted} onClick={() => run(true)}>Commit import</button>
      </div>
    </div>
  );
}

function ProcessPanel({ onChanged }) {
  const [tier, setTier] = useState("");
  const [limit, setLimit] = useState("");
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function run(dryRun) {
    setBusy(true);
    setError("");
    setResult(null);
    try {
      const payload = await api.post("/fulfillment/reservations/process", {
        dryRun,
        limit: limit ? Number(limit) : 0,
        tier: tier || null,
      });
      setResult(payload);
      if (!dryRun) onChanged?.();
    } catch (err) {
      setError(err?.message || "Processing failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="emergency-panel">
      <h2>Process pending reservation requests</h2>
      <p className="screen-note">Assigns preferred/backup username to each pending request, in tier-priority order. Dry-run first.</p>
      {error ? <div className="inline-error" role="alert">{error}</div> : null}

      <div className="inline-actions inline-actions--wrap">
        <select value={tier} onChange={(e) => setTier(e.target.value)} disabled={busy}>
          <option value="">All tiers (priority first)</option>
          <option value="username_priority">username_priority only</option>
          <option value="username_standard">username_standard only</option>
        </select>
        <input type="number" min={0} placeholder="Limit (0 = all)" value={limit} onChange={(e) => setLimit(e.target.value)} disabled={busy} />
        <button type="button" className="button button--ghost" onClick={() => run(true)} disabled={busy}>Dry run</button>
        <button type="button" className="button button--accent" onClick={() => run(false)} disabled={busy}>Execute</button>
      </div>

      {result ? (
        <div className="stacked-cell">
          <p>{result.dryRun ? "Dry run" : "Executed"} · reserved: {result.stats.reserved || 0} · needs_followup: {result.stats.needs_followup || 0} · failed: {result.stats.failed || 0}</p>
          {result.details?.length ? (
            <details><summary>First {result.details.length} outcomes</summary><pre className="mono">{JSON.stringify(result.details, null, 2)}</pre></details>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

function ConfirmationBlastPanel({ onChanged }) {
  const [preview, setPreview] = useState(null);
  const [limit, setLimit] = useState(500);
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [armed, setArmed] = useState(false);

  async function loadPreview() {
    setBusy(true);
    setError("");
    try {
      const payload = await api.post("/fulfillment/reservations/confirmation-blast/preview", { limit: Number(limit) || 500 });
      setPreview(payload);
    } catch (err) {
      setError(err?.message || "Preview failed.");
    } finally {
      setBusy(false);
    }
  }

  async function executeDry() {
    setBusy(true);
    setError("");
    setResult(null);
    try {
      const payload = await api.post("/fulfillment/reservations/confirmation-blast/execute", { limit: Number(limit) || 500, dryRun: true });
      setResult(payload);
      setArmed(false);
    } catch (err) {
      setError(err?.message || "Blast failed.");
    } finally {
      setBusy(false);
    }
  }

  // CLOSURE PHASE — THE PREVIEW BINDING.
  //
  // `high_blast` sets `previewBinding: "required"`: the preview the operator
  // reviewed must be hashed into the execution intent and re-hashed on
  // consumption, so an approval cannot be replayed against a different send.
  // That was the one thing missing, and it is three lines — the SAME preview
  // object goes to intent issuance and to execute.
  //
  // It must be the object the server returned, unmodified. Rebuilding it here,
  // or passing a subset, changes its hash and the intent is refused — which is
  // the mechanism working, not a bug to route around.
  async function executeLive({ password, totpCode, reason, typedAck }) {
    setBusy(true);
    setError("");
    setResult(null);
    try {
      if (!preview) {
        setError("Load the preview first. A blast cannot be approved without one.");
        setBusy(false);
        return;
      }
      const approval = { typedAck, reason };
      const normalizedLimit = Number(limit) || 500;
      const intentScope = { limit: normalizedLimit, approval };
      const intentToken = await obtainExecutionIntent({
        password, totpCode,
        action: "execute_username_confirmation_blast",
        targetType: "platform",
        targetId: "username_reservations",
        scope: intentScope,
        previewPayload: preview,
      });
      const payload = await api.post("/fulfillment/reservations/confirmation-blast/execute", {
        limit: normalizedLimit,
        dryRun: false,
        intentToken,
        intentScope,
        previewPayload: preview,
        reason,
        typedAck,
      });
      setResult(payload);
      setArmed(false);
      onChanged?.();
    } catch (err) {
      setError(err?.message || "Blast failed.");
      throw err;
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="emergency-panel">
      <h2>Confirmation blast (root)</h2>
      <p className="screen-note">Sends the "reserved" confirmation email to backers who have not yet received one.</p>
      {error ? <div className="inline-error" role="alert">{error}</div> : null}

      <div className="inline-actions inline-actions--wrap">
        <input type="number" value={limit} onChange={(e) => setLimit(e.target.value)} min={1} max={1000} disabled={busy} />
        <button type="button" className="button button--ghost" onClick={loadPreview} disabled={busy}>Preview pending</button>
      </div>

      {preview ? (
        <>
          <p>Pending: <strong>{preview.pending}</strong>. Sample: {preview.sample?.map((s) => s.email).join(", ") || "—"}</p>
          {/* CLOSURE PHASE — the cohort the approval is bound to. Shown because
              the operator is approving THESE recipients, not a count: if new
              reservations arrive before the send, the run records the drift
              and stays open rather than quietly mailing a different set. */}
          <p className="screen-note">
            This approval will be bound to a cohort of <strong>{preview.cohortSize}</strong> recipient
            {preview.cohortSize === 1 ? "" : "s"}
            {preview.cohortFingerprint ? <> (<code className="mono">{String(preview.cohortFingerprint).slice(0, 12)}</code>)</> : null}.
            If that set changes before the send, the blast still runs and the run stays open for review.
          </p>
        </>
      ) : null}

      {!armed ? (
        <div className="inline-actions inline-actions--wrap">
          <button type="button" className="button button--ghost" onClick={executeDry} disabled={busy}>Dry run</button>
          <button type="button" className="button button--danger" onClick={() => setArmed(true)} disabled={busy || !preview || !preview.pending}>Arm execute</button>
        </div>
      ) : (
        <InlineStepUpPanel
          title={`Send up to ${limit} confirmation emails`}
          description="This triggers outbound mail to backers. Re-enter credentials to confirm."
          confirmLabel={busy ? "Sending…" : "Send now"}
          reasonLabel="Reason"
          reasonPlaceholder="e.g. reserved-email catch-up batch"
          reasonRequired
          typedAckLabel="Type SEND CONFIRMATION BLAST"
          typedAckExpected="SEND CONFIRMATION BLAST"
          onSubmit={executeLive}
          onCancel={() => setArmed(false)}
        />
      )}

      {result ? (
        <div className={result._controlPlane && !result._controlPlane.verification?.outcome?.startsWith("verified") && !result.dryRun
          ? "inline-error" : "inline-success"}>
          {result.dryRun ? "Dry run — " : ""}sent {result.stats.sent} · failed {result.stats.failed} · skipped {result.stats.skipped}
          {result._controlPlane?.verification ? (
            <>
              <br />
              {result._controlPlane.verification.outcome === "verified"
                ? "Verified: the cohort that received mail is the cohort you approved."
                : result._controlPlane.verification.evidence?.note
                  || `Verification: ${result._controlPlane.verification.outcome}.`}
              {result._controlPlane.runId ? <> Run #{result._controlPlane.runId}.</> : null}
            </>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

function ReopenBlastPanel({ onChanged }) {
  const [preview, setPreview] = useState(null);
  const [limit, setLimit] = useState(500);
  const [days, setDays] = useState(30);
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [armed, setArmed] = useState(false);

  async function loadPreview() {
    setBusy(true);
    setError("");
    try {
      // `days` travels with the preview because it is a material send input:
      // it decides how long every minted claim code lives, and it is bound into
      // the approval alongside the recipient cohort (C-1).
      const payload = await api.post("/fulfillment/reservations/reopen-blast/preview", {
        limit: Number(limit) || 500,
        days: Number(days) || 30,
      });
      setPreview(payload);
    } catch (err) {
      setError(err?.message || "Preview failed.");
    } finally {
      setBusy(false);
    }
  }

  async function executeDry() {
    setBusy(true);
    setError("");
    setResult(null);
    try {
      const payload = await api.post("/fulfillment/reservations/reopen-blast/execute", {
        limit: Number(limit) || 500,
        days: Number(days) || 30,
        dryRun: true,
      });
      setResult(payload);
      setArmed(false);
    } catch (err) {
      setError(err?.message || "Blast failed.");
    } finally {
      setBusy(false);
    }
  }

  // C-1 — THE APPROVAL IS NOW BOUND TO THE RECIPIENTS.
  //
  // This used to issue an intent over `{limit, days}` alone and let the server
  // re-query "everyone eligible right now", so the approval said "up to 500,
  // 30-day window" while the send decided who. The preview object the operator
  // reviewed is now hashed into the intent and is the dispatch list itself.
  //
  // It must be the object the server returned, unmodified. Rebuilding it here,
  // or sending a subset, changes its hash and the intent is refused — which is
  // the mechanism working, not a bug to route around.
  async function executeLive({ password, totpCode, reason, typedAck }) {
    setBusy(true);
    setError("");
    setResult(null);
    try {
      if (!preview) {
        setError("Load the preview first. A blast cannot be approved without one.");
        setBusy(false);
        return;
      }
      const approval = { typedAck, reason };
      const normalizedLimit = Number(preview.limit) || Number(limit) || 500;
      const normalizedDays = Number(preview.days) || Number(days) || 30;
      const intentScope = { limit: normalizedLimit, days: normalizedDays, approval };
      const intentToken = await obtainExecutionIntent({
        password, totpCode,
        action: "execute_username_reopen_blast",
        targetType: "platform",
        targetId: "username_reservations",
        scope: intentScope,
        previewPayload: preview,
      });
      const payload = await api.post("/fulfillment/reservations/reopen-blast/execute", {
        limit: normalizedLimit,
        days: normalizedDays,
        dryRun: false,
        intentToken,
        intentScope,
        previewPayload: preview,
        reason,
        typedAck,
      });
      setResult(payload);
      setArmed(false);
      onChanged?.();
    } catch (err) {
      setError(err?.message || "Blast failed.");
      throw err;
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="emergency-panel">
      <h2>Reopen invite blast (root)</h2>
      <p className="screen-note">Issues fresh claim codes + sends the reopen invite email. Use only when the platform re-opens.</p>
      {error ? <div className="inline-error" role="alert">{error}</div> : null}

      <div className="inline-actions inline-actions--wrap">
        {/* Changing either input invalidates the approval basis: the preview
            an operator reviewed was built for a specific window and cap. */}
        <label className="stacked-cell"><span>Claim window (days)</span><input type="number" value={days} onChange={(e) => { setDays(e.target.value); setPreview(null); setArmed(false); }} min={1} max={365} disabled={busy} /></label>
        <label className="stacked-cell"><span>Limit</span><input type="number" value={limit} onChange={(e) => { setLimit(e.target.value); setPreview(null); setArmed(false); }} min={1} max={1000} disabled={busy} /></label>
        <button type="button" className="button button--ghost" onClick={loadPreview} disabled={busy}>Preview pending</button>
      </div>

      {preview ? (
        <>
          <p>Pending: <strong>{preview.pending}</strong>. Sample: {preview.sample?.map((s) => s.email).join(", ") || "—"}</p>
          <p className="screen-note">
            This approval binds a cohort of <strong>{preview.cohortSize}</strong> recipient
            {preview.cohortSize === 1 ? "" : "s"}
            {preview.cohortFingerprint ? <> (<code className="mono">{String(preview.cohortFingerprint).slice(0, 12)}</code>)</> : null}
            {" "}and a <strong>{preview.days}-day</strong> claim window. Only these recipients are mailed — anyone who
            becomes eligible after this preview is recorded and deliberately not sent a claim code, so re-preview to
            include them.
          </p>
        </>
      ) : null}

      {!armed ? (
        <div className="inline-actions inline-actions--wrap">
          <button type="button" className="button button--ghost" onClick={executeDry} disabled={busy}>Dry run</button>
          <button type="button" className="button button--danger" onClick={() => setArmed(true)} disabled={busy || !preview || !preview.pending}>Arm execute</button>
        </div>
      ) : (
        <InlineStepUpPanel
          title={`Send up to ${limit} reopen invites (${days}-day claim window)`}
          description="Issues fresh claim codes and emails the reopen invite. Re-enter credentials to confirm."
          confirmLabel={busy ? "Sending…" : "Send now"}
          reasonLabel="Reason"
          reasonPlaceholder="e.g. public reopen campaign"
          reasonRequired
          typedAckLabel="Type SEND REOPEN BLAST"
          typedAckExpected="SEND REOPEN BLAST"
          onSubmit={executeLive}
          onCancel={() => setArmed(false)}
        />
      )}

      {result ? (
        <div className={result._controlPlane && !result._controlPlane.verification?.outcome?.startsWith("verified") && !result.dryRun
          ? "inline-error" : "inline-success"}>
          {result.dryRun ? "Dry run — " : ""}sent {result.stats.sent} · failed {result.stats.failed} · skipped {result.stats.skipped}
          {result._controlPlane?.verification ? (
            <>
              <br />
              {result._controlPlane.verification.outcome === "verified"
                ? result._controlPlane.verification.evidence?.note
                  || "Verified: everyone approved was mailed or accountably skipped."
                : result._controlPlane.verification.evidence?.note
                  || `Verification: ${result._controlPlane.verification.outcome}.`}
              {result._controlPlane.runId ? <> Run #{result._controlPlane.runId}.</> : null}
            </>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

function ReleaseSweepPanel({ onChanged }) {
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [reason, setReason] = useState("claim_window_expired");

  async function run(dryRun) {
    setBusy(true);
    setError("");
    setResult(null);
    try {
      const payload = await api.post("/fulfillment/reservations/release-expired", { dryRun, reason });
      setResult(payload);
      if (!dryRun) onChanged?.();
    } catch (err) {
      setError(err?.message || "Release failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="emergency-panel">
      <h2>Release expired reservations</h2>
      <p className="screen-note">Sweeps reservations whose claim deadline has passed and marks them released.</p>
      {error ? <div className="inline-error" role="alert">{error}</div> : null}

      <label className="stacked-cell">
        <span className="detail-meta-grid__label">Release reason (for audit)</span>
        <input value={reason} onChange={(e) => setReason(e.target.value)} disabled={busy} />
      </label>

      <div className="inline-actions inline-actions--wrap">
        <button type="button" className="button button--ghost" onClick={() => run(true)} disabled={busy}>Dry run</button>
        <button type="button" className="button button--accent" onClick={() => run(false)} disabled={busy}>Sweep now</button>
      </div>

      {result ? (
        <div className="inline-success" role="status">
          {result.dryRun ? "Dry run — " : ""}found {result.found} · released {result.released} · failed {result.failed}
        </div>
      ) : null}
    </div>
  );
}

export default function ReservationsScreen() {
  const { hasAnyAction } = usePortal();
  const canImport = hasAnyAction(["execute_username_import"]);
  const canProcess = hasAnyAction(["execute_username_processing"]);
  const canConfirmationBlast = hasAnyAction(["execute_username_confirmation_blast"]);
  const canReopenBlast = hasAnyAction(["execute_username_reopen_blast"]);
  const canReleaseSweep = hasAnyAction(["execute_username_release_sweep"]);
  const [refreshVersion, setRefreshVersion] = useState(0);
  const markChanged = () => setRefreshVersion((version) => version + 1);

  return (
    <section className="screen-panel screen-panel--system">
      <PageHeading />

      <div className="emergency-stack">
        <SearchPanel refreshVersion={refreshVersion} onChanged={markChanged} />
        {canImport ? <ImportPanel onChanged={markChanged} /> : null}
        {canProcess ? <ProcessPanel onChanged={markChanged} /> : null}
        {canReleaseSweep ? <ReleaseSweepPanel onChanged={markChanged} /> : null}
        {canConfirmationBlast ? <ConfirmationBlastPanel onChanged={markChanged} /> : null}
        {canReopenBlast ? <ReopenBlastPanel onChanged={markChanged} /> : null}
      </div>
    </section>
  );
}

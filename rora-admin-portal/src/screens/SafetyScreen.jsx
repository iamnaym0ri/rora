import { useEffect, useMemo, useState } from "react";
import Paginator from "../components/Paginator.jsx";
import PageHeading from "../components/PageHeading.jsx";
import { api } from "../lib/api.js";
import { formatDateTime } from "../lib/format.js";
import { LEGACY_DERIVED_LABEL, isLegacyDerivedCase } from "../lib/mediaSafety.js";
import { caseAge, caseSubjectLabel, isReportPending, ownerAlertLabel } from "../lib/caseClock.js";
import { usePortal } from "../portal/PortalContext.jsx";

// Round 2.2.6 S-03: the automated CyberTipline report on a case (migration 44). While it is in progress the owner
// does not file by hand; "manual" means it did not complete and the owner files it.
const NCMEC_REPORT_LABEL = {
  claimed: "In progress (do not file by hand)",
  opened: "In progress (do not file by hand)",
  uploaded: "In progress (do not file by hand)",
  described: "In progress (do not file by hand)",
  finished: "Filed with NCMEC",
  manual: "Not completed: file it by hand, then record the report ID",
};

/**
 * Child-safety cases.
 *
 * Two axes, kept visually apart because conflating them is the mistake this
 * whole workflow is built to prevent:
 *
 *   STATE                   how far the internal handling has got
 *   EXTERNAL REPORT STATUS  whether a referral was actually made to an
 *                           authority, by a person, through the established
 *                           process
 *
 * Resolving a case never touches the second one. The screen says so where an
 * operator is about to resolve, not only in a document nobody has open.
 */

const STATE_LABEL = {
  open: "Open",
  assessing: "Assessing",
  awaiting_external_report: "Awaiting external report",
  resolved: "Resolved (escalated)",
  closed_no_escalation: "Closed — no escalation",
};

const EXTERNAL_LABEL = {
  not_reported: "Not reported",
  reported: "Reported",
  acknowledged: "Acknowledged",
};

// CHILD-SAFETY-L1: how long a case has waited for its external report.
function PendingClock({ row, now }) {
  if (!isReportPending(row)) return null;
  const age = caseAge(row.reportPendingSince || row.opened_at, now);
  if (!age) return null;
  return (
    <div className={`cs-clock${age.attention ? " cs-clock-attention" : ""}`} data-report-pending="true">
      Report pending · {age.label}
    </div>
  );
}

function Axis({ kind, value }) {
  const label = (kind === "state" ? STATE_LABEL : EXTERNAL_LABEL)[value] || value;
  return <span className={`cs-axis cs-axis-${kind} cs-${value}`}>{label}</span>;
}

export default function SafetyScreen() {
  const { can } = usePortal();
  const [cases, setCases] = useState([]);
  const [operators, setOperators] = useState([]);
  const [stateFilter, setStateFilter] = useState("");
  const [externalFilter, setExternalFilter] = useState("");
  const [openOnly, setOpenOnly] = useState(true);
  const [pendingOnly, setPendingOnly] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const [selected, setSelected] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [actionError, setActionError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [page, setPage] = useState({ offset: 0, limit: 50 });
  const [pageInfo, setPageInfo] = useState(null);

  const canOpen = can("open_child_safety_case");
  const canAssign = can("assign_child_safety_case");
  const canResolve = can("resolve_child_safety_case");
  const canRecord = can("record_child_safety_report");
  const canAcknowledge = can("acknowledge_child_safety_report");
  const canPreserve = can("preserve_child_safety_evidence");

  async function loadCases() {
    setLoading(true);
    setError("");
    try {
      const payload = await api.get("/safety/cases", {
        query: {
          state: pendingOnly ? undefined : (stateFilter || undefined),
          externalReportStatus: pendingOnly ? undefined : (externalFilter || undefined),
          reportPending: pendingOnly ? "true" : undefined,
          limit: page.limit,
          offset: page.offset,
        },
      });
      const rows = payload.cases || [];
      setCases(openOnly ? rows.filter((c) => !c.resolved_at) : rows);
      setPageInfo(payload.page || null);
    } catch (err) {
      setError(err.message || "Could not load cases");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { loadCases(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ },
    [stateFilter, externalFilter, openOnly, pendingOnly, page.offset, page.limit]);

  // The report-pending clocks tick without reloading the list.
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    api.get("/safety/operators").then((p) => setOperators(p.operators || [])).catch(() => {});
  }, []);

  async function openDetail(reference) {
    setActionError(""); setNotice("");
    try {
      const payload = await api.get(`/safety/cases/${reference}`);
      setSelected(payload.case);
    } catch (err) {
      setActionError(err.message || "Could not open the case");
    }
  }

  async function act(path, body, successNotice) {
    if (!selected) return;
    setBusy(true); setActionError(""); setNotice("");
    try {
      const result = await api.post(`/safety/cases/${selected.case_reference}/${path}`, body);
      setNotice(result.note || successNotice);
      await openDetail(selected.case_reference);
      await loadCases();
    } catch (err) {
      setActionError(err.message || "The action was refused");
    } finally {
      setBusy(false);
    }
  }

  const unreported = selected?.external_report_status === "not_reported";

  const summary = useMemo(() => {
    const open = cases.filter((c) => !c.resolved_at).length;
    const awaiting = cases.filter((c) => c.external_report_status === "not_reported" && !c.resolved_at).length;
    const pending = cases.filter((c) => isReportPending(c)).length;
    return { open, awaiting, pending };
  }, [cases]);

  return (
    <div className="screen">
      <PageHeading
        title="Child safety"
        subtitle="Internal cases. Resolving a case is not a report to an authority — the two are tracked separately and shown separately."
      />

      {!canOpen && (
        <p className="notice">
          You can view cases. Acting on one needs admin authority, and recording an
          external referral needs root — the database enforces the same rule, so a
          button you cannot use is not shown rather than shown and refused.
        </p>
      )}

      <div className="filters">
        <label>
          State
          <select value={stateFilter} onChange={(e) => { setStateFilter(e.target.value); setPage((p) => ({ ...p, offset: 0 })); }}>
            <option value="">Any</option>
            {Object.entries(STATE_LABEL).map(([value, label]) => (
              <option key={value} value={value}>{label}</option>
            ))}
          </select>
        </label>
        <label>
          External report
          <select value={externalFilter} onChange={(e) => { setExternalFilter(e.target.value); setPage((p) => ({ ...p, offset: 0 })); }}>
            <option value="">Any</option>
            {Object.entries(EXTERNAL_LABEL).map(([value, label]) => (
              <option key={value} value={value}>{label}</option>
            ))}
          </select>
        </label>
        <label className="checkbox">
          <input type="checkbox" checked={openOnly} onChange={(e) => setOpenOnly(e.target.checked)} />
          Unresolved only
        </label>
        <label className="checkbox">
          <input type="checkbox" checked={pendingOnly}
            onChange={(e) => { setPendingOnly(e.target.checked); setPage((p) => ({ ...p, offset: 0 })); }} />
          Report pending only (oldest first)
        </label>
        <span className="filter-summary">{summary.open} unresolved · {summary.awaiting} with no referral recorded · {summary.pending} report pending</span>
      </div>

      {error && <p className="error">{error}</p>}
      {loading ? <p>Loading…</p> : (
        <table className="data-table">
          <thead>
            <tr>
              <th>Case</th><th>Subject</th><th>State</th><th>External report</th>
              <th>Assigned</th><th>Opened</th><th />
            </tr>
          </thead>
          <tbody>
            {cases.length === 0 && (
              <tr><td colSpan={7}>No cases match these filters.</td></tr>
            )}
            {cases.map((row) => (
              <tr key={row.case_reference}>
                <td className="mono">{row.case_reference}</td>
                <td>
                  {caseSubjectLabel(row)}
                  {isLegacyDerivedCase(row) ? <div className="muted" data-legacy-derived="true">{LEGACY_DERIVED_LABEL}</div> : null}
                </td>
                <td>
                  <Axis kind="state" value={row.state} /><PendingClock row={row} now={now} />
                  {row.ownerAlert && row.ownerAlert.state !== "sent" ? <div className="cs-clock cs-clock-attention" data-owner-alert={row.ownerAlert.state}>{ownerAlertLabel(row.ownerAlert)}</div> : null}
                </td>
                <td><Axis kind="external" value={row.external_report_status} /></td>
                <td>{operators.find((o) => o.id === row.assigned_to)?.username || "—"}</td>
                <td>{formatDateTime(row.opened_at)}</td>
                <td><button type="button" onClick={() => openDetail(row.case_reference)}>Open</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <Paginator page={pageInfo} onChange={(next) => setPage(next)} />

      {selected && (
        <section className="detail-panel">
          <header>
            <h2 className="mono">{selected.case_reference}</h2>
            <button type="button" onClick={() => setSelected(null)}>Close</button>
          </header>

          <dl className="detail-grid">
            <dt>Subject</dt><dd>{caseSubjectLabel(selected)}</dd>
            {selected.subjectKind === "blocked_upload" ? (
              <>
                <dt>Material</dt>
                <dd data-blocked-upload="true">
                  Nothing is shown for this case, at any tier. The upload was refused before storage; its bytes are
                  sealed to the owner&apos;s offline key and are not readable through the portal or the API. Report from
                  the case metadata, then record the NCMEC report ID here.
                </dd>
              </>
            ) : null}
            <dt>State</dt><dd><Axis kind="state" value={selected.state} /><PendingClock row={selected} now={now} /></dd>
            {selected.ownerAlert ? (
              <>
                <dt>Owner alert</dt>
                <dd data-owner-alert={selected.ownerAlert.state}>{ownerAlertLabel(selected.ownerAlert)}</dd>
              </>
            ) : null}
            <dt>External report</dt><dd><Axis kind="external" value={selected.external_report_status} /></dd>
            <dt>Assessment reference</dt><dd className="mono">{selected.assessment_ref || "—"}</dd>
            {isLegacyDerivedCase(selected) ? (
              <>
                <dt>Origin</dt>
                <dd data-legacy-derived="true">
                  {LEGACY_DERIVED_LABEL}. Raised from a general adult-content score, which no longer opens
                  cases; it is kept as history and its hold stays restricted.
                </dd>
              </>
            ) : null}
            <dt>Opened</dt><dd>{formatDateTime(selected.opened_at)}</dd>
            {selected.external_reported_at && (
              <>
                <dt>Referral recorded</dt>
                <dd>{formatDateTime(selected.external_reported_at)} · <span className="mono">{selected.external_report_reference}</span></dd>
              </>
            )}
            {selected.ncmec_report_state && (
              <>
                <dt>Automated report</dt>
                <dd data-ncmec-state={selected.ncmec_report_state}>
                  {NCMEC_REPORT_LABEL[selected.ncmec_report_state] || selected.ncmec_report_state}
                  {selected.ncmec_environment === "test" ? " (NCMEC test environment: a real report is still required)" : ""}
                  {selected.ncmec_report_id ? <> · <span className="mono">{selected.ncmec_report_id}</span></> : null}
                </dd>
              </>
            )}
            {selected.resolved_at && (
              <><dt>Resolved</dt><dd>{formatDateTime(selected.resolved_at)} — {selected.resolution}</dd></>
            )}
          </dl>

          <h3>Evidence holds</h3>
          {selected.evidenceHolds?.length ? (
            <table className="data-table">
              <thead><tr><th>Object</th><th>Reported</th><th>Expires</th><th>Review by</th></tr></thead>
              <tbody>
                {selected.evidenceHolds.map((h) => (
                  <tr key={`${h.bucket}/${h.object_key}`}>
                    <td className="mono">{h.bucket}/{h.object_key}</td>
                    <td>{formatDateTime(h.reported_at)}</td>
                    <td>{formatDateTime(h.expires_at)}</td>
                    <td>{formatDateTime(h.review_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : <p>None. A hold blocks an account purge from completing, so one is never cleared to make a deletion succeed.</p>}

          {actionError && <p className="error">{actionError}</p>}
          {notice && <p className="notice">{notice}</p>}

          <div className="actions">
            {canAssign && (
              <form onSubmit={(e) => { e.preventDefault(); act("assign", { assigneeId: new FormData(e.target).get("assigneeId") }, "Assigned."); }}>
                <label>
                  Assign to
                  <select name="assigneeId" defaultValue={selected.assigned_to || ""} required>
                    <option value="" disabled>Choose an operator</option>
                    {operators.map((o) => <option key={o.id} value={o.id}>{o.username} ({o.tier})</option>)}
                  </select>
                </label>
                <button type="submit" disabled={busy}>Assign</button>
              </form>
            )}

            {canRecord && unreported && (
              <form onSubmit={(e) => {
                e.preventDefault();
                const data = new FormData(e.target);
                act("record-report", {
                  externalReference: data.get("externalReference"),
                  reportedAt: data.get("reportedAt"),
                }, "Referral recorded.");
              }}>
                <p className="form-note">
                  Record a referral that has <strong>already been made</strong> through the
                  established process. This does not submit anything. A time in the
                  future is refused.
                </p>
                <label>Reference<input name="externalReference" required maxLength={300} /></label>
                <label>Reported at<input name="reportedAt" type="datetime-local" required /></label>
                <button type="submit" disabled={busy}>Record referral</button>
              </form>
            )}

            {canAcknowledge && selected.external_report_status === "reported" && (
              <form onSubmit={(e) => { e.preventDefault(); act("acknowledge", { acknowledgmentReference: new FormData(e.target).get("acknowledgmentReference") }, "Acknowledgment recorded."); }}>
                <label>Acknowledgment reference<input name="acknowledgmentReference" required maxLength={300} /></label>
                <button type="submit" disabled={busy}>Record acknowledgment</button>
              </form>
            )}

            {canPreserve && (
              <form onSubmit={(e) => {
                e.preventDefault();
                const data = new FormData(e.target);
                act("preserve", {
                  objectId: data.get("objectId"),
                  assessmentRef: data.get("assessmentRef"),
                  reviewAt: data.get("reviewAt"),
                }, "Evidence hold placed.");
              }}>
                <p className="form-note">
                  {unreported
                    ? "Retention is derived from the recorded referral date, so a referral must be recorded first."
                    : "Retention is derived by the database from the referral date. There is no period to choose."}
                </p>
                <label>Object id<input name="objectId" required disabled={unreported} /></label>
                <label>Assessment reference<input name="assessmentRef" required maxLength={300} disabled={unreported} /></label>
                <label>Review by<input name="reviewAt" type="datetime-local" required disabled={unreported} /></label>
                <button type="submit" disabled={busy || unreported}>Place hold</button>
              </form>
            )}

            {canResolve && !selected.resolved_at && (
              <form onSubmit={(e) => {
                e.preventDefault();
                const data = new FormData(e.target);
                act("resolve", {
                  resolution: data.get("resolution"),
                  escalated: data.get("escalated") === "on",
                }, "Case resolved.");
              }}>
                <p className="form-note">
                  Resolving records an <strong>internal</strong> outcome. It does not
                  report anything to anyone, and it leaves the external report status
                  exactly as it is.
                </p>
                <label>Resolution<textarea name="resolution" required maxLength={2000} /></label>
                <label className="checkbox">
                  <input type="checkbox" name="escalated" /> Escalated internally
                </label>
                <button type="submit" disabled={busy}>Resolve</button>
              </form>
            )}
          </div>
        </section>
      )}
    </div>
  );
}

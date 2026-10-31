import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import InlineStepUpPanel from "../components/InlineStepUpPanel.jsx";
import JsonBlock from "../components/JsonBlock.jsx";
import PageHeading from "../components/PageHeading.jsx";
import StatusBadge from "../components/StatusBadge.jsx";
import { api } from "../lib/api.js";
import { formatDateTime } from "../lib/format.js";
import { obtainExecutionIntent } from "../lib/stepUp.js";
import {
  COPY_REVIEW_OUTCOMES, DELETION_REVIEW_DECISIONS, MAX_REVIEWS_PER_SUBMIT,
  decisionsFor, pendingItems, reasonDigest, reviewsDigest, summarizeRecords,
} from "../lib/deletionReview.js";

// PS-DEL-API-008: the two reviews every account purge needs, for the root
// account. The purge itself still runs through the scheduler, or Erase on the
// account's page, once the review says the gate will pass.
const ACTION = "review_account_deletion";
const VERDICT_TONE = { cleared: "success", exception: "info", review_required: "warning", erasure_or_hold_required: "danger" };

function intentFor(credentials, requestId, scope) {
  return obtainExecutionIntent({
    password: credentials.password, totpCode: credentials.totpCode, action: ACTION,
    targetType: "platform", targetId: `deletion-request:${requestId}`, scope,
  });
}

export default function DeletionRequestsScreen() {
  const [requests, setRequests] = useState([]);
  const [selected, setSelected] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const payload = await api.get("/deletion-requests");
      setRequests(Array.isArray(payload?.requests) ? payload.requests : []);
    } catch (loadError) {
      setError(loadError?.message || "Unable to load deletion requests.");
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => { load(); }, [load]);

  return (
    <section className="screen-panel">
      <PageHeading />
      <p className="muted">
        Open deletion requests and the reviews their purge waits for: the staff records that name the person, and the
        copy-review attestation you sign. Nothing here runs the purge.
      </p>
      {error ? <div className="inline-error" role="alert">{error}</div> : null}
      {loading ? <p className="muted">Loading…</p> : null}
      {!loading && !requests.length ? <div className="empty-state">No open deletion requests.</div> : null}
      {requests.length ? (
        <table className="data-table">
          <thead>
            <tr><th>Request</th><th>Account</th><th>Status</th><th>Due</th><th>Attempts</th><th>Last stop</th><th>Copy review</th><th /></tr>
          </thead>
          <tbody>
            {requests.map((r) => (
              <tr key={r.requestId}>
                <td className="mono">{r.requestId}</td>
                <td>{r.userId ? <Link to={`/users/${r.userId}`}>{r.userId}</Link> : "—"}</td>
                <td><StatusBadge tone={r.status === "purging" ? "warning" : "neutral"}>{r.status}</StatusBadge></td>
                <td>{r.due ? "due" : formatDateTime(r.purgeAfter)}</td>
                <td>{r.attempts}</td>
                <td className="mono">{r.lastErrorCode || "—"}</td>
                <td>{r.copyReview ? `${r.copyReview.outcome || "recorded"}${r.copyReview.current ? "" : " (lapsed)"}` : "none"}</td>
                <td><button type="button" className="button button--ghost" onClick={() => setSelected(r)}>Review</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : null}
      {selected ? <DeletionReview key={selected.requestId} request={selected} onChanged={load} onClose={() => setSelected(null)} /> : null}
    </section>
  );
}

function DeletionReview({ request, onChanged, onClose }) {
  const requestId = request.requestId;
  const [taskId, setTaskId] = useState("");
  const [review, setReview] = useState(null);
  const [step, setStep] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [decisions, setDecisions] = useState({});
  const [outcome, setOutcome] = useState(COPY_REVIEW_OUTCOMES.CLEARED);
  const [reason, setReason] = useState("");
  const [nextReviewDate, setNextReviewDate] = useState("");

  const reload = useCallback(async (task = taskId) => {
    if (!task) return;
    setError("");
    try {
      setReview(await api.get(`/deletion-requests/${requestId}/review`, { query: { taskId: task } }));
    } catch (loadError) {
      setError(loadError?.message || "Unable to load the review.");
    }
  }, [requestId, taskId]);

  async function openTask(credentials) {
    const intentToken = await intentFor(credentials, requestId, { requestId, step: "open" });
    const opened = await api.post(`/deletion-requests/${requestId}/review`, { intentToken });
    setTaskId(opened.taskId);
    setStep("");
    setNotice(opened.reused ? "Your open review task was reused." : "Review task opened for 72 hours.");
    await reload(opened.taskId);
  }

  const items = review?.records?.items || [];
  const pendingRecords = pendingItems(items).filter((item) => item.kind !== "audience");
  const pendingAudience = pendingItems(items, "audience");

  function chosenReviews() {
    const chosen = pendingRecords.filter((item) => decisions[`${item.kind}:${item.key}`])
      .map((item) => ({ kind: item.kind, key: item.key, hash: item.hash, decision: decisions[`${item.kind}:${item.key}`] }));
    if (decisions.audience) chosen.push(...decisionsFor(pendingAudience, DELETION_REVIEW_DECISIONS.RETAIN_CLEARED));
    return chosen.slice(0, MAX_REVIEWS_PER_SUBMIT);
  }

  async function applyRecords(credentials) {
    const reviews = chosenReviews();
    if (!reviews.length) throw new Error("Choose a decision for at least one record.");
    const intentToken = await intentFor(credentials, requestId, { requestId, taskId, step: "records", reviewsSha256: await reviewsDigest(reviews) });
    try {
      const result = await api.post(`/deletion-requests/${requestId}/records`, { taskId, reviews, intentToken });
      setNotice(`${result.applied} record decision(s) recorded.`);
    } finally {
      setDecisions({});
      setStep("");
      await reload();
    }
  }

  async function recordCopyReview(credentials) {
    const nextReviewAt = nextReviewDate ? `${nextReviewDate}T12:00:00.000Z` : null;
    const text = reason.trim();
    const intentToken = await intentFor(credentials, requestId,
      { requestId, taskId, step: "copy_review", outcome, nextReviewAt, reasonSha256: await reasonDigest(text) });
    await api.post(`/deletion-requests/${requestId}/copy-review`, { taskId, outcome, reason: text, nextReviewAt, intentToken });
    setStep("");
    setNotice(outcome === COPY_REVIEW_OUTCOMES.CLEARED ? "Copy review recorded: copies cleared." : "Copy review recorded as outstanding; the purge stays blocked.");
    await reload();
    onChanged();
  }

  return (
    <div className="detail-card">
      <div className="inline-actions">
        <h3>Deletion request {requestId}</h3>
        <button type="button" className="button button--ghost" onClick={onClose}>Close</button>
      </div>
      {error ? <div className="inline-error" role="alert">{error}</div> : null}
      {notice ? <div className="inline-notice" role="status">{notice}</div> : null}

      {!taskId ? (
        <>
          <p className="muted">Opening the review creates a 72-hour privacy-request task for this request's account, held by you. It shows the staff records that name the person.</p>
          {step === "open" ? (
            <InlineStepUpPanel title="Open the deletion review" confirmLabel="Verify and open" onSubmit={openTask} onCancel={() => setStep("")} />
          ) : <button type="button" className="button" onClick={() => setStep("open")}>Open review</button>}
        </>
      ) : null}

      {review ? (
        <>
          <p>
            <StatusBadge tone={review.ready ? "success" : "warning"}>{review.ready ? "Ready: the purge gate will pass" : "Not ready"}</StatusBadge>{" "}
            <span className="muted">Request {review.request.status}{review.request.due ? ", due" : ""}; {review.request.attempts} attempt(s); last stop {review.request.lastErrorCode || "none"}.</span>
          </p>
          {review.ready && request.userId ? (
            <p className="muted">Run cleanup with Erase on <Link to={`/users/${request.userId}`}>the account's page</Link>, or let the scheduler claim it. Review again if anything changes first: a later edit to a reviewed record needs a new review.</p>
          ) : null}

          <h4>Copy inventory (automated, evidence only)</h4>
          <table className="data-table">
            <tbody>
              {Object.entries(review.inventory.categories).map(([name, category]) => (
                <tr key={name}><td>{name}</td><td><StatusBadge tone={category.state === "empty" ? "success" : category.state === "unknown" ? "danger" : "warning"}>{category.state}</StatusBadge></td><td>{category.count ?? "—"}</td><td className="muted">{category.covers}</td></tr>
              ))}
            </tbody>
          </table>
          <p className="muted">{review.inventory.clean ? "Clean." : `Not clean: ${review.inventory.blockingReason}. A cleared attestation then needs your own reason.`}</p>

          <h4>Staff records that name the person ({review.records.pending} of {review.records.total} still need a decision)</h4>
          <ul>{summarizeRecords(items).map((g) => <li key={g.kind}>{g.kind}: {g.total} found, {g.pending} pending</li>)}</ul>
          {pendingAudience.length ? (
            <label className="field field--inline">
              <input type="checkbox" checked={Boolean(decisions.audience)} onChange={(e) => setDecisions((d) => ({ ...d, audience: e.target.checked }))} />
              <span>Retain the {pendingAudience.length} pending audience day(s), cleared for this erasure (daily aggregates; no individual contribution is recoverable)</span>
            </label>
          ) : null}
          {pendingRecords.map((item) => (
            <div key={`${item.kind}:${item.key}`} className="inline-confirm">
              <p><StatusBadge tone={VERDICT_TONE[item.verdict] || "neutral"}>{item.verdict}</StatusBadge> <span className="mono">{item.kind} {item.key}</span></p>
              <JsonBlock value={item.record} />
              <label className="field">
                <span>Decision</span>
                <select value={decisions[`${item.kind}:${item.key}`] || ""} onChange={(e) => setDecisions((d) => ({ ...d, [`${item.kind}:${item.key}`]: e.target.value }))}>
                  <option value="">No decision yet</option>
                  <option value={DELETION_REVIEW_DECISIONS.REMOVE}>Erase this record</option>
                  <option value={DELETION_REVIEW_DECISIONS.RETAIN_CLEARED}>Keep it, cleared for this erasure</option>
                </select>
              </label>
            </div>
          ))}
          {pendingRecords.length || pendingAudience.length ? (
            step === "records" ? (
              <InlineStepUpPanel title="Record these decisions" description={`${chosenReviews().length} decision(s). Erased records cannot be restored.`} confirmLabel="Verify and record" onSubmit={applyRecords} onCancel={() => setStep("")} />
            ) : <button type="button" className="button" disabled={!chosenReviews().length} onClick={() => setStep("records")}>Record decisions</button>
          ) : null}

          <h4>Copy-review attestation</h4>
          {review.copyReview ? <p className="muted">Recorded: {review.copyReview.outcome} on {formatDateTime(review.copyReview.reviewedAt)}; next review {formatDateTime(review.copyReview.nextReviewAt)}{review.copyReview.current ? "" : " (lapsed)"}.</p> : null}
          <details>
            <summary>Standing position you sign (sha256 <span className="mono">{review.policy.sha256.slice(0, 16)}…</span>)</summary>
            <JsonBlock value={review.policy.text} />
          </details>
          <fieldset className="field">
            <legend>Outcome</legend>
            <label><input type="radio" checked={outcome === COPY_REVIEW_OUTCOMES.CLEARED} onChange={() => setOutcome(COPY_REVIEW_OUTCOMES.CLEARED)} /> Copies cleared: the purge may proceed</label>
            <label><input type="radio" checked={outcome === COPY_REVIEW_OUTCOMES.OUTSTANDING} onChange={() => setOutcome(COPY_REVIEW_OUTCOMES.OUTSTANDING)} /> Copies outstanding: record it, the purge stays blocked</label>
          </fieldset>
          <label className="field">
            <span>Reason (stores, actions and references only; never the person's name, address or handle). Empty uses the standing position{review.inventory.clean ? "" : ", which is not allowed while the inventory is not clean"}.</span>
            <textarea value={reason} maxLength={2000} rows={3} onChange={(e) => setReason(e.target.value)} placeholder={review.policy.composedReason} />
          </label>
          <label className="field">
            <span>Next review date{review.policy.verifiedRetentionDays === null ? " (required: no verified backup retention window)" : ""}</span>
            <input type="date" value={nextReviewDate} onChange={(e) => setNextReviewDate(e.target.value)} />
          </label>
          {step === "copy" ? (
            <InlineStepUpPanel title="Sign the copy review" confirmLabel="Verify and sign" onSubmit={recordCopyReview} onCancel={() => setStep("")} />
          ) : <button type="button" className="button" onClick={() => setStep("copy")}>Sign copy review</button>}
        </>
      ) : null}
    </div>
  );
}

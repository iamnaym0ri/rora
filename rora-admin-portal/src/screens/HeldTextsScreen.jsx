import { useCallback, useEffect, useState } from "react";
import PageHeading from "../components/PageHeading.jsx";
import StatusBadge from "../components/StatusBadge.jsx";
import { api } from "../lib/api.js";
import { formatDateTime } from "../lib/format.js";
import { usePortal } from "../portal/PortalContext.jsx";

// PS-SAFE-API-011: text the filter held for review (borderline terms). Release
// performs the original write as the sender, after the sender's current
// account and the place are checked again; Refuse writes nothing. Undecided
// items expire after 14 days. A release whose outcome is unknown (the write
// may have happened) can never be refused: only the write's durable receipt
// or the database's write fence decides it, otherwise it closes "unresolved"
// at expiry. Every decision is taken by the database against the sender's own
// write of the same operation, so a decision can come back as "already sent"
// (operation_committed) or "the sender cancelled it". The screen says exactly
// what the server answered, including whether the sender's notice is sent or
// still pending.
const OUTCOME_COPY = {
  released: "Released: the write was performed as the sender.",
  release_failed: "Not released: the place or the sender's account refused it now. Nothing was written.",
  refused: "Refused: nothing was written.",
  withdrawn: "The sender cancelled it: nothing was written. No notice is sent.",
};
// The sender's own write of the same operation went through (before or while
// this decision was taken): the held copy was closed, never sent again.
const COMMITTED_COPY = "Not sent again: the sender's own write of this message already went through, so the held copy was closed. No notice is sent.";
const NOTICE_COPY = {
  sent: "The sender was told.",
  pending: "The sender's notice is pending; it is sent automatically.",
  none: "",
};
function errorCopy(error) {
  const code = error?.code || "";
  const payload = error?.payload || {};
  if (code === "held_text_release_in_doubt") {
    return payload.replayable
      ? "The release did not finish and the write may have happened. It can't be refused. Release again: the write's receipt makes a repeat write happen at most once."
      : "The release did not finish and the write may have happened. Nothing records whether it did, so it can't be released again or refused. It closes as unresolved when it expires, and the sender is told to check.";
  }
  if (code === "held_text_release_retry") return "Not released now: nothing was written (the sender's limit or a temporary check). Try again later.";
  if (code === "held_text_outcome_unrecorded") return "The release finished but its outcome could not be recorded. The item is checked against the write's record on the next release or at expiry.";
  if (code === "held_text_release_in_progress") return "A release of this item is running now.";
  if (code === "held_text_already_decided") return "This item was already decided.";
  if (code === "held_text_operation_committed") return "Not refused: the sender's own write of this message already went through, so the held copy was closed. No notice is sent.";
  return error?.message || "Unable to record the decision.";
}

export default function HeldTextsScreen() {
  const { can } = usePortal();
  const [items, setItems] = useState([]);
  const [error, setError] = useState("");
  const [loadError, setLoadError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState("");

  // A reload never clears the outcome or error of the last decision.
  const load = useCallback(async () => {
    setLoadError("");
    try {
      const payload = await api.get("/held-texts");
      setItems(Array.isArray(payload?.items) ? payload.items : []);
    } catch (failure) { setLoadError(failure?.message || "Unable to load held text."); }
  }, []);
  useEffect(() => { load(); }, [load]);

  async function decide(item, decision) {
    setError(""); setNotice(""); setBusy(item.heldId);
    try {
      const result = await api.post(`/held-texts/${item.heldId}/${decision}`, {});
      const outcome = result?.state === "released" && result?.detail === "operation_committed" ? COMMITTED_COPY
        : OUTCOME_COPY[result?.state] || `Recorded: ${result?.state || decision}.`;
      setNotice([outcome, NOTICE_COPY[result?.notice] ?? ""].filter(Boolean).join(" "));
    } catch (actionError) {
      setError(errorCopy(actionError));
    } finally { setBusy(""); await load(); }
  }

  const mayDecide = can("decide_held_text");
  return (
    <section className="screen-panel">
      <PageHeading />
      <p className="muted">Text held by the filter for review. It has not been delivered, except where a release did not finish (marked below: the write may have happened). Release sends it as the sender wrote it; Refuse keeps it from being sent. Items expire after 14 days.</p>
      {error ? <div className="inline-error" role="alert">{error}</div> : null}
      {loadError ? <div className="inline-error" role="alert">{loadError}</div> : null}
      {notice ? <div className="inline-notice" role="status">{notice}</div> : null}
      <div className="inline-actions">
        <button type="button" className="button button--ghost" onClick={load}>Refresh</button>
      </div>
      {!items.length ? <div className="empty-state">Nothing is held.</div> : (
        <table className="data-table">
          <thead><tr><th>Held</th><th>Where</th><th>Text</th><th>Terms</th><th>Expires</th><th>State</th><th /></tr></thead>
          <tbody>
            {items.map((item) => (
              <tr key={item.heldId}>
                <td>{formatDateTime(item.createdAt)}</td>
                <td className="mono">{item.surface} · {item.kind}<br />{item.target?.type} {item.target?.id}</td>
                <td className="preserve-whitespace">{item.text}</td>
                <td className="mono">{(item.termIds || []).join(", ")}</td>
                <td>{formatDateTime(item.expiresAt)}</td>
                <td>
                  {item.releaseInDoubt ? <StatusBadge tone="danger">{item.replayable ? "release did not finish: may have been written" : "outcome unknown: closes unresolved at expiry"}</StatusBadge>
                    : item.releaseRunning ? <StatusBadge tone="warning">releasing</StatusBadge>
                      : <StatusBadge tone="neutral">held</StatusBadge>}
                </td>
                <td>
                  {mayDecide ? (
                    <div className="inline-actions">
                      {!item.releaseRunning && (!item.releaseInDoubt || item.replayable) ? (
                        <button type="button" className="button" disabled={busy === item.heldId} onClick={() => decide(item, "release")}>
                          {item.releaseInDoubt ? "Release again" : "Release"}
                        </button>
                      ) : null}
                      {item.state === "held" ? (
                        <button type="button" className="button button--ghost" disabled={busy === item.heldId} onClick={() => decide(item, "refuse")}>Refuse</button>
                      ) : null}
                    </div>
                  ) : null}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}

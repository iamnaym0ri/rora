import { useCallback, useEffect, useState } from "react";
import PageHeading from "../components/PageHeading.jsx";
import StatusBadge from "../components/StatusBadge.jsx";
import { api } from "../lib/api.js";
import { formatDateTime } from "../lib/format.js";
import { usePortal } from "../portal/PortalContext.jsx";

// PS-SAFE-API-011: text the filter held for review (borderline terms). Nothing
// reached anyone. Release performs the original write as the sender, after the
// sender's current account and the place are checked again; Refuse writes
// nothing. Either way the sender is told. Undecided items expire after 14 days.
const OUTCOME_COPY = {
  released: "Released: the write was performed as the sender.",
  release_failed: "Not released: the place or the sender's account refused it now. The sender was told it can't be sent.",
  refused: "Refused: nothing was written. The sender was told.",
};

export default function HeldTextsScreen() {
  const { can } = usePortal();
  const [items, setItems] = useState([]);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState("");

  const load = useCallback(async () => {
    setError("");
    try {
      const payload = await api.get("/held-texts");
      setItems(Array.isArray(payload?.items) ? payload.items : []);
    } catch (loadError) { setError(loadError?.message || "Unable to load held text."); }
  }, []);
  useEffect(() => { load(); }, [load]);

  async function decide(item, decision) {
    setError(""); setNotice(""); setBusy(item.heldId);
    try {
      const result = await api.post(`/held-texts/${item.heldId}/${decision}`, {});
      setNotice(OUTCOME_COPY[result?.state] || `Recorded: ${result?.state || decision}.`);
    } catch (actionError) {
      setError(actionError?.message || "Unable to record the decision.");
    } finally { setBusy(""); await load(); }
  }

  const mayDecide = can("decide_held_text");
  return (
    <section className="screen-panel">
      <PageHeading />
      <p className="muted">Text held by the filter for review. Nobody else has seen it. Release sends it as the sender wrote it; Refuse keeps it from being sent. Items expire after 14 days.</p>
      {error ? <div className="inline-error" role="alert">{error}</div> : null}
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
                  {item.releaseInDoubt ? <StatusBadge tone="danger">release did not finish</StatusBadge>
                    : item.releaseRunning ? <StatusBadge tone="warning">releasing</StatusBadge>
                      : <StatusBadge tone="neutral">held</StatusBadge>}
                </td>
                <td>
                  {mayDecide ? (
                    <div className="inline-actions">
                      {!item.releaseRunning ? (
                        <button type="button" className="button" disabled={busy === item.heldId} onClick={() => decide(item, "release")}>
                          {item.releaseInDoubt ? "Retry release" : "Release"}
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

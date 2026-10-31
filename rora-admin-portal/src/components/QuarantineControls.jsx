import { useState } from "react";
import { api } from "../lib/api.js";

// PLATFORM-SWEEP owner B1 (29 Oct): media the classifier quarantined for nudity
// is served BLURRED by the server. Only root may reveal the original, and every
// reveal is audited by the server before a byte. "Looks like a minor" sends the
// item to the child-safety flow (a case), after which the media is withheld
// from every tier; nothing is downloaded.
export const NUDITY_REVEAL_QUERY = "reveal=nudity";

export function reviewPath(path, revealed) {
  if (!revealed) return path;
  return `${path}${path.includes("?") ? "&" : "?"}${NUDITY_REVEAL_QUERY}`;
}

export default function QuarantineControls({ mediaReview, subjectType, subjectId, revealed, onReveal, can, onEscalated }) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  if (!mediaReview?.blurred) return null;

  async function escalate() {
    setBusy(true); setError(""); setMessage("");
    try {
      await api.post("/safety/cases", { subjectType, subjectId: String(subjectId), assessmentRef: "looks-like-a-minor:portal-quarantine-view" });
      setMessage("Sent to the child-safety flow. Its media is now withheld from every tier.");
      onEscalated?.();
    } catch (escalateError) {
      setError(escalateError?.message || "The child-safety case could not be opened.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="inline-confirm" role="note">
      <p className="muted">
        Quarantined for nudity: shown blurred. {mediaReview.canReveal
          ? "You can reveal the original; every reveal is recorded."
          : "Only the root account can reveal the original."} A video has no blurred preview.
      </p>
      <div className="inline-actions">
        {mediaReview.canReveal && !revealed ? (
          <button type="button" className="button button--warning" onClick={onReveal} disabled={busy}>Reveal original (root, audited)</button>
        ) : null}
        {can?.("open_child_safety_case") ? (
          <button type="button" className="button button--danger" onClick={escalate} disabled={busy}>Looks like a minor</button>
        ) : null}
      </div>
      {message ? <div className="inline-success" role="status">{message}</div> : null}
      {error ? <div className="inline-error" role="alert">{error}</div> : null}
    </div>
  );
}

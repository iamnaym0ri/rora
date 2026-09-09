import { useEffect, useState } from "react";
import InfoLink from "../pages/legal/InfoLink.jsx";

export default function LegalConsentOverlay({
  visible,
  loading,
  accepting,
  error,
  onAccept,
  onRetry,
  onExit,
}) {
  const [confirmChecked, setConfirmChecked] = useState(false);
  const [exitError, setExitError] = useState("");
  const [exiting, setExiting] = useState(false);

  useEffect(() => {
    if (!visible) {
      setConfirmChecked(false);
      return;
    }
    const previousOverflow = document.body.style.overflow;
    const previousTouchAction = document.body.style.touchAction;
    document.body.style.overflow = "hidden";
    document.body.style.touchAction = "none";
    return () => {
      document.body.style.overflow = previousOverflow;
      document.body.style.touchAction = previousTouchAction;
    };
  }, [visible]);

  if (!visible) return null;

  const actionDisabled = loading || accepting || exiting || !confirmChecked;

  return (
    <div className="legal-gate-overlay" role="dialog" aria-modal="true" aria-labelledby="legal-gate-title">
      <div className="legal-gate-card">
        <p className="legal-gate-kicker">Rora Legal Update</p>
        <h2 id="legal-gate-title">Acceptance Required</h2>
        <p className="legal-gate-copy">
          To continue, agree to the Terms of Service and acknowledge the Privacy Policy. This acknowledgment does not give consent to every use of information.
        </p>

        <div className="legal-gate-links">
          <InfoLink className="legal-gate-link-btn" to="/terms">
            Read Terms of Service
          </InfoLink>
          <InfoLink className="legal-gate-link-btn" to="/privacy">
            Read Privacy Policy
          </InfoLink>
          <InfoLink className="legal-gate-link-btn" to="/legal/history">Legal history</InfoLink>
          <InfoLink className="legal-gate-link-btn" to="/contact">Help, reports and privacy requests</InfoLink>
        </div>

        {loading ? <p className="legal-gate-note">Checking acceptance status...</p> : null}
        {error ? (
          <p className="legal-gate-error">
            {error}
            <button type="button" className="legal-gate-inline-btn" onClick={onRetry}>
              Retry
            </button>
          </p>
        ) : null}

        <label className="legal-gate-check">
          <input
            type="checkbox"
            checked={confirmChecked}
            onChange={(event) => setConfirmChecked(event.target.checked)}
            disabled={loading || accepting || exiting}
          />
          <span>I agree to the Terms of Service and acknowledge the Privacy Policy.</span>
        </label>

        <button
          type="button"
          className="legal-gate-accept-btn"
          disabled={actionDisabled}
          onClick={onAccept}
        >
          {accepting ? "Accepting..." : "Accept and Continue"}
        </button>
        {onExit && <button type="button" className="legal-gate-inline-btn" disabled={accepting || exiting} onClick={async () => {
          setExiting(true);
          setExitError("");
          try { await onExit(); }
          catch { setExitError("We couldn’t log you out. Please try again or use Contact for help."); }
          finally { setExiting(false); }
        }}>{exiting ? "Logging out…" : "Log out"}</button>}
        {exitError && <p role="alert" className="legal-gate-error">{exitError}</p>}
      </div>
    </div>
  );
}

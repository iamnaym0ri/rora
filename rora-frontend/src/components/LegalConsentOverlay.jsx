import useDismissLayer from "../platform/useDismissLayer.js";
import { useEffect, useState } from "react";
import InfoLink from "../pages/legal/InfoLink.jsx";
import Galaxy from "../pages/auth/Galaxy.jsx";
import { acquireBodyScrollLock } from "../main/mobile/useBodyScrollLock.js";

export default function LegalConsentOverlay({
  visible,
  loading,
  accepting,
  error,
  onAccept,
  onRetry,
  onExit,
  statusUnavailable = false,
}) {
  const [confirmChecked, setConfirmChecked] = useState(false);
  const [exitError, setExitError] = useState("");
  const [exiting, setExiting] = useState(false);
  // A gate is not a layer to dismiss: a hardware back press must neither
  // close it nor reach whatever is registered beneath it.
  useDismissLayer(Boolean(visible), () => {});

  useEffect(() => {
    if (!visible) {
      setConfirmChecked(false);
      return;
    }
    // Release 2.2.17 (owner item 9): the shared, counted scroll lock (main/mobile/useBodyScrollLock.js).
    return acquireBodyScrollLock({ touchAction: false });
  }, [visible]);

  if (!visible) return null;

  const actionDisabled = loading || accepting || exiting || (!statusUnavailable && !confirmChecked);

  return (
    <div className="legal-gate-overlay" role="dialog" aria-modal="true" aria-labelledby="legal-gate-title">
      <div className="legal-gate-background" aria-hidden="true"><Galaxy /></div>
      <div className="legal-gate-card">
        <p className="legal-gate-kicker">{statusUnavailable ? "Rora" : "Rora Legal Update"}</p>
        <h2 id="legal-gate-title">{statusUnavailable ? "Unable to check account status" : "Acceptance Required"}</h2>
        <p className="legal-gate-copy">
          {statusUnavailable
            ? "Please try again to continue where you left off."
            : "To continue, agree to the Terms of Service and acknowledge the Privacy Policy. This acknowledgment does not give consent to every use of information."}
        </p>

        <div className="legal-gate-links">
          <InfoLink className="legal-gate-link-btn" to="/terms" aria-label="Read Terms of Service">
            <span className="legal-gate-link-full">Terms of Service</span>
            <span className="legal-gate-link-compact" aria-hidden="true">Terms</span>
          </InfoLink>
          <InfoLink className="legal-gate-link-btn" to="/privacy" aria-label="Read Privacy Policy">
            <span className="legal-gate-link-full">Privacy Policy</span>
            <span className="legal-gate-link-compact" aria-hidden="true">Privacy</span>
          </InfoLink>
          <InfoLink className="legal-gate-link-btn" to="/legal/history" aria-label="Legal history">History</InfoLink>
          <InfoLink className="legal-gate-link-btn" to="/contact" aria-label="Help, reports and privacy requests">Contact</InfoLink>
        </div>

        {loading ? <p className="legal-gate-note">Checking acceptance status...</p> : null}
        {error ? (
          <p className="legal-gate-error">
            {error}
            {!statusUnavailable && <button type="button" className="legal-gate-inline-btn" onClick={onRetry}>
              Retry
            </button>}
          </p>
        ) : null}
        {exitError && <p role="alert" className="legal-gate-error">{exitError}</p>}

        <div className="legal-gate-confirmation">
          {!statusUnavailable && <label className="legal-gate-check">
            <input
              type="checkbox"
              checked={confirmChecked}
              onChange={(event) => setConfirmChecked(event.target.checked)}
              disabled={loading || accepting || exiting}
            />
            <span>I agree to the Terms of Service and acknowledge the Privacy Policy.</span>
          </label>}

          <div className="legal-gate-actions">
            <button
              type="button"
              className="legal-gate-accept-btn"
              disabled={actionDisabled}
              onClick={statusUnavailable ? onRetry : onAccept}
            >
              {statusUnavailable ? "Try again" : accepting ? "Accepting..." : "Accept and Continue"}
            </button>
            {onExit && <button type="button" className="legal-gate-inline-btn" disabled={accepting || exiting} onClick={async () => {
              setExiting(true);
              setExitError("");
              try { await onExit(); }
              catch { setExitError("We couldn’t log you out. Please try again or use Contact for help."); }
              finally { setExiting(false); }
            }}>{exiting ? "Logging out…" : "Log out"}</button>}
          </div>
        </div>
      </div>
    </div>
  );
}

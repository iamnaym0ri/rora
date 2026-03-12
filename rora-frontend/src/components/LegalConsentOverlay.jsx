import { useEffect, useState } from "react";
import { Link } from "react-router-dom";

export default function LegalConsentOverlay({
  visible,
  loading,
  accepting,
  error,
  onAccept,
  onRetry,
}) {
  const [confirmChecked, setConfirmChecked] = useState(false);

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

  const actionDisabled = loading || accepting || !confirmChecked;

  return (
    <div className="legal-gate-overlay" role="dialog" aria-modal="true" aria-labelledby="legal-gate-title">
      <div className="legal-gate-card">
        <p className="legal-gate-kicker">Rora Legal Update</p>
        <h2 id="legal-gate-title">Acceptance Required</h2>
        <p className="legal-gate-copy">
          To continue using Rora, you must review and accept the Terms of Service and Privacy Policy.
        </p>

        <div className="legal-gate-links">
          <Link className="legal-gate-link-btn" to="/terms" target="_blank" rel="noopener noreferrer">
            Read Terms of Service
          </Link>
          <Link className="legal-gate-link-btn" to="/privacy" target="_blank" rel="noopener noreferrer">
            Read Privacy Policy
          </Link>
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
            disabled={loading || accepting}
          />
          <span>I have read and agree to both policies.</span>
        </label>

        <button
          type="button"
          className="legal-gate-accept-btn"
          disabled={actionDisabled}
          onClick={onAccept}
        >
          {accepting ? "Accepting..." : "Accept and Continue"}
        </button>
      </div>
    </div>
  );
}

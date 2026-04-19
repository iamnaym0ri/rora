import { Link } from "react-router-dom";

export default function SignupClosedOverlay({
  waitlistUrl,
  secondaryLabel = "I already have an account",
  secondaryTo = "/login",
  onSecondaryClick,
}) {
  return (
    <div
      className="signup-closed-overlay"
      role="dialog"
      aria-modal="true"
      aria-labelledby="signup-closed-overlay-title"
    >
      <div className="signup-closed-overlay__card">
        <span className="signup-closed-overlay__status" aria-hidden="true">
          <span className="signup-closed-overlay__status-dot" />
          Signups closed
        </span>

        <div className="signup-closed-overlay__header">
          <p className="auth-entry-kicker">Rora Main</p>
          <h2 id="signup-closed-overlay-title">New signups are temporarily closed</h2>
        </div>

        <div className="signup-closed-overlay__body">
          <p>
            We&apos;re finishing the next batch of improvements before opening
            the doors again. Existing accounts can still log in and use Rora
            normally.
          </p>
          <p className="signup-closed-overlay__body-muted">
            Join the waitlist and we&apos;ll email you the moment new signups
            reopen — no action needed from you in the meantime.
          </p>
        </div>

        <div className="signup-closed-overlay__actions">
          <a
            className="signup-closed-overlay__action signup-closed-overlay__action--primary"
            href={waitlistUrl}
            target="_blank"
            rel="noopener noreferrer"
          >
            Join the waitlist
          </a>

          {typeof onSecondaryClick === "function" ? (
            <button
              type="button"
              className="signup-closed-overlay__action signup-closed-overlay__action--secondary"
              onClick={onSecondaryClick}
            >
              {secondaryLabel}
            </button>
          ) : (
            <Link
              to={secondaryTo}
              className="signup-closed-overlay__action signup-closed-overlay__action--secondary"
            >
              {secondaryLabel}
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}

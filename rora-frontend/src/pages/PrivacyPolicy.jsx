import { Link, useLocation } from "react-router-dom";
import roraLogo from "../assets/1.png";
import { useAuth } from "../useAuth.js";

function formatAcceptedAt(value) {
  if (!value) return "";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return "";
  return parsed.toLocaleString();
}

export default function PrivacyPolicy() {
  const location = useLocation();
  const {
    user,
    legalStatus,
    legalLoading,
    legalAccepting,
    acceptLegalPolicies,
  } = useAuth();

  const privacyAccepted = legalStatus?.acceptedPrivacy?.isCurrent === true;
  const privacyAcceptedAt = formatAcceptedAt(legalStatus?.acceptedPrivacy?.acceptedAt);
  const from = String(new URLSearchParams(location.search || "").get("from") || "").trim().toLowerCase();
  const source = from === "register" || from === "register-complete" || from === "settings" ? from : "";
  const sourceQuery = source ? `?from=${encodeURIComponent(source)}` : "";
  const backTarget = source === "register"
    ? "/register"
    : source === "register-complete"
      ? "/register/complete"
      : (user ? "/app" : "/register");

  return (
    <div className="legal-doc-page">
      <header className="legal-doc-header">
        <img src={roraLogo} alt="Rora" className="legal-doc-logo" />
      </header>

      <main className="legal-doc-main">
        <article className="legal-doc-paper">
          <div className="legal-doc-meta">
            <p className="legal-doc-kicker">Rora Main</p>
            <h1>Privacy Policy</h1>
            <p>Last updated: March 12, 2026</p>
          </div>

          <div className="legal-doc-content" role="document" aria-label="Privacy Policy content">
            <section>
              <h2>1. Overview</h2>
              <p>
                This Privacy Policy explains how Rora collects, uses, and shares information when you use the service.
                We aim to minimize unnecessary data collection and reduce data leakage from embedded third-party media
                where feasible.
              </p>
            </section>

            <section>
              <h2>2. Information We Collect</h2>
              <ul>
                <li>Account information: email, username, display name, and authentication identifiers.</li>
                <li>Profile information: profile photo, banner/background images, and bio if provided.</li>
                <li>Content you create: posts, messages, attachments, and related metadata.</li>
                <li>Usage/device data: logs for security/debugging and basic device/browser data.</li>
                <li>Cookies: session cookies and security cookies (for example CSRF protection).</li>
              </ul>
            </section>

            <section>
              <h2>3. How We Use Information</h2>
              <ul>
                <li>Provide and operate the service (account access, content delivery, messaging).</li>
                <li>Secure the service (fraud prevention, abuse detection, and rate limiting).</li>
                <li>Improve performance and reliability (monitoring and debugging).</li>
                <li>Send transactional emails (verification codes and security notices).</li>
              </ul>
            </section>

            <section>
              <h2>4. How We Share Information</h2>
              <p>
                We share information only as needed to operate the service, including with service providers that help
                us run Rora.
              </p>
              <ul>
                <li>Infrastructure/hosting providers (application, database, and storage).</li>
                <li>Email delivery providers for verification and security emails.</li>
                <li>OAuth providers when you choose those sign-in methods.</li>
                <li>Real-time communications providers for voice/video features.</li>
                <li>GIF providers when you search for GIFs.</li>
              </ul>
              <p>
                We may also share information if required by law, or to protect the rights, safety, and security of
                Rora and its users.
              </p>
            </section>

            <section>
              <h2>5. Third-Party Content and Embedded Media</h2>
              <p>
                Some user content may include links or embedded media hosted by third parties. When media is loaded
                directly from third-party domains, that third party may receive your IP address and request metadata.
              </p>
              <p>
                Where feasible, we route certain discovery requests through our backend to reduce exposure.
              </p>
            </section>

            <section>
              <h2>6. Cookies and Similar Technologies</h2>
              <p>
                We use cookies to keep you signed in and protect your account and the service. Session cookies are
                typically required for core functionality.
              </p>
              <p>
                You can control cookies through browser settings, but disabling cookies may break login and other
                features.
              </p>
            </section>

            <section>
              <h2>7. Data Retention</h2>
              <p>
                We retain information as long as needed to provide the service and comply with legal obligations. We may
                delete or anonymize data when it is no longer needed.
              </p>
              <p>
                Beta note: certain event logs and activity streams may be retained for limited periods based on
                operational needs.
              </p>
            </section>

            <section>
              <h2>8. Security</h2>
              <p>
                We use reasonable security measures including HTTPS, access controls, and monitoring. However, no system
                is 100% secure.
              </p>
            </section>

            <section>
              <h2>9. Your Choices and Rights</h2>
              <ul>
                <li>You can update profile information in the app.</li>
                <li>You can request account deletion by contacting us (beta: manual processing).</li>
                <li>Depending on your location, you may have rights to access, correct, or delete personal data.</li>
              </ul>
            </section>

            <section>
              <h2>10. Children's Privacy</h2>
              <p>
                The service is not intended for children under 16. We do not knowingly collect personal information from
                children under 16. If you believe a child provided personal information, contact us and we will take
                steps to delete it.
              </p>
            </section>

            <section>
              <h2>11. Changes to this Policy</h2>
              <p>
                We may update this Privacy Policy over time. We will update the "Last updated" date and provide notice
                in-app if changes are material.
              </p>
            </section>

            <section>
              <h2>12. Contact</h2>
              <p>
                Privacy questions? Contact: <a href="mailto:rora.social77@gmail.com">rora.social77@gmail.com</a>.
              </p>
            </section>
          </div>
        </article>
      </main>

      <footer className="legal-doc-footer">
        <div className={`legal-doc-status${privacyAccepted ? " is-accepted" : " is-pending"}`}>
          <span>Privacy Status</span>
          {!user ? (
            <strong>Sign in to view acceptance status.</strong>
          ) : legalLoading ? (
            <strong>Checking acceptance status...</strong>
          ) : privacyAccepted ? (
            <strong>{privacyAcceptedAt ? `Accepted on ${privacyAcceptedAt}` : "Accepted"}</strong>
          ) : (
            <strong>Not accepted yet.</strong>
          )}
        </div>

        <div className="legal-doc-footer-actions">
          <Link className="legal-doc-btn" to={`/terms${sourceQuery}`}>Open Terms of Service</Link>
          <Link className="legal-doc-btn" to={backTarget}>Back</Link>
          {user && !privacyAccepted ? (
            <button
              type="button"
              className="legal-doc-btn is-primary"
              onClick={() => {
                void acceptLegalPolicies();
              }}
              disabled={legalLoading || legalAccepting}
            >
              {legalAccepting ? "Accepting..." : "Accept and Continue"}
            </button>
          ) : null}
        </div>
      </footer>
    </div>
  );
}

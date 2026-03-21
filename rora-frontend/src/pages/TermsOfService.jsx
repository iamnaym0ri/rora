import { Link, useLocation } from "react-router-dom";
import roraLogo from "../assets/1.png";
import { useAuth } from "../useAuth.js";

function formatAcceptedAt(value) {
  if (!value) return "";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return "";
  return parsed.toLocaleString();
}

export default function TermsOfService() {
  const location = useLocation();
  const {
    user,
    legalStatus,
    legalLoading,
    legalAccepting,
    acceptLegalPolicies,
  } = useAuth();

  const termsAccepted = legalStatus?.acceptedTerms?.isCurrent === true;
  const termsAcceptedAt = formatAcceptedAt(legalStatus?.acceptedTerms?.acceptedAt);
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
            <h1>Terms of Service</h1>
            <p>Last updated: March 12, 2026</p>
          </div>

          <div className="legal-doc-content" role="document" aria-label="Terms of Service content">
            <section>
              <h2>1. Acceptance of Terms</h2>
              <p>
                These Terms of Service govern your access to and use of Rora, including the website, apps, and related
                features such as posting, messaging, voice/video calling, and verses (sub-experiences).
              </p>
              <p>
                By creating an account, accessing, or using the service, you agree to these Terms. If you do not agree,
                do not use the service.
              </p>
            </section>

            <section>
              <h2>2. Eligibility</h2>
              <p>
                You must be at least 16 years old to use the service. If you are under 18, you represent that you have
                permission from a parent or legal guardian where required by law.
              </p>
              <p>
                You may not use the service if you are prohibited from doing so under applicable law.
              </p>
            </section>

            <section>
              <h2>3. Accounts and Security</h2>
              <p>
                You are responsible for your account and for maintaining the confidentiality of your credentials. You
                agree to provide accurate information, keep it up to date, and not impersonate others.
              </p>
              <ul>
                <li>Do not share your password.</li>
                <li>Notify us promptly if you suspect unauthorized access.</li>
                <li>We may suspend accounts that appear compromised or used abusively.</li>
              </ul>
            </section>

            <section>
              <h2>4. User Content</h2>
              <p>
                The service lets you create and share content, including text, images, videos, audio, GIFs, messages,
                and profile information.
              </p>
              <p>
                You retain ownership of your user content. However, you grant Rora a worldwide, non-exclusive,
                royalty-free license to host, store, reproduce, modify (for formatting/technical purposes), and display
                your content to operate and improve the service.
              </p>
              <p>
                You are responsible for your content and represent that you have all rights needed to post it.
              </p>
            </section>

            <section>
              <h2>5. Community Rules and Prohibited Conduct</h2>
              <p>Prohibited conduct includes:</p>
              <ul>
                <li>Harassment, hate speech, threats, or incitement of violence.</li>
                <li>Illegal content, sexual content involving minors, or non-consensual sexual content.</li>
                <li>Doxxing, stalking, or sharing personal information without consent.</li>
                <li>Spamming, scraping, or attempts to overload the service.</li>
                <li>Uploading malware or attempting to exploit security vulnerabilities.</li>
                <li>Circumventing blocks, privacy settings, or access controls.</li>
              </ul>
              <p>We may remove content, restrict features, or suspend/terminate accounts for violations.</p>
            </section>

            <section>
              <h2>6. Messaging, Calls, and Real-Time Features</h2>
              <p>
                Rora may provide real-time features such as direct messages and voice/video calling. Availability may vary
                and features may be disabled or rate-limited to protect users and system stability.
              </p>
              <p>
                You consent to collection and processing of technical data required to deliver real-time features
                (for example, connection metadata and call session identifiers).
              </p>
            </section>

            <section>
              <h2>7. Third-Party Services</h2>
              <p>
                Some features may rely on third-party services (for example OAuth providers, GIF providers, email
                delivery, or real-time media infrastructure). Your use of those services may be subject to their own
                terms and privacy policies.
              </p>
              <p>
                We are not responsible for third-party services, outages, or API changes.
              </p>
            </section>

            <section>
              <h2>8. Privacy</h2>
              <p>
                Our Privacy Policy explains how we collect, use, and share information. By using the service, you agree
                to the Privacy Policy.
              </p>
            </section>

            <section>
              <h2>9. Beta Disclaimer</h2>
              <p>
                The service is in beta. Features may change, break, or be removed at any time. We do not guarantee
                uninterrupted availability or that data will never be lost.
              </p>
              <p>Please keep backups of anything important.</p>
            </section>

            <section>
              <h2>10. Termination</h2>
              <p>
                You may stop using the service at any time. We may suspend or terminate access if we reasonably believe
                you violated these Terms, created risk or legal exposure, or used the service abusively.
              </p>
            </section>

            <section>
              <h2>11. Disclaimers</h2>
              <p>
                THE SERVICE IS PROVIDED "AS IS" AND "AS AVAILABLE." TO THE MAXIMUM EXTENT PERMITTED BY LAW, RORA
                DISCLAIMS ALL WARRANTIES, EXPRESS OR IMPLIED, INCLUDING WARRANTIES OF MERCHANTABILITY, FITNESS FOR A
                PARTICULAR PURPOSE, AND NON-INFRINGEMENT.
              </p>
            </section>

            <section>
              <h2>12. Limitation of Liability</h2>
              <p>
                TO THE MAXIMUM EXTENT PERMITTED BY LAW, RORA WILL NOT BE LIABLE FOR ANY INDIRECT, INCIDENTAL, SPECIAL,
                CONSEQUENTIAL, OR PUNITIVE DAMAGES, OR ANY LOSS OF PROFITS, DATA, OR GOODWILL, ARISING FROM OR RELATED
                TO YOUR USE OF THE SERVICE.
              </p>
              <p>
                IN NO EVENT WILL RORA'S TOTAL LIABILITY EXCEED THE GREATER OF (A) $100 USD OR (B) THE AMOUNT YOU PAID
                TO RORA (IF ANY) IN THE 12 MONTHS BEFORE THE EVENT GIVING RISE TO LIABILITY.
              </p>
            </section>

            <section>
              <h2>13. Changes to these Terms</h2>
              <p>
                We may update these Terms from time to time. If changes are material, we will provide reasonable notice
                (for example, in-app notice). Your continued use after changes means you accept the updated Terms.
              </p>
            </section>

            <section>
              <h2>14. Contact</h2>
              <p>
                Questions about these Terms? Contact: <a href="mailto:rora.social77@gmail.com">rora.social77@gmail.com</a>.
              </p>
            </section>
          </div>
        </article>
      </main>

      <footer className="legal-doc-footer">
        <div className={`legal-doc-status${termsAccepted ? " is-accepted" : " is-pending"}`}>
          <span>Terms Status</span>
          {!user ? (
            <strong>Sign in to view acceptance status.</strong>
          ) : legalLoading ? (
            <strong>Checking acceptance status...</strong>
          ) : termsAccepted ? (
            <strong>{termsAcceptedAt ? `Accepted on ${termsAcceptedAt}` : "Accepted"}</strong>
          ) : (
            <strong>Not accepted yet.</strong>
          )}
        </div>

        <div className="legal-doc-footer-actions">
          <Link className="legal-doc-btn" to={`/privacy${sourceQuery}`}>Open Privacy Policy</Link>
          <Link className="legal-doc-btn" to={backTarget}>Back</Link>
          {user && !termsAccepted ? (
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

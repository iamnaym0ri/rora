import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router";
import axios from "../axios.jsx";
import { fromScreen, stepBackTo } from "../platform/addAccountGestures.js";
import roraLogo from "../assets/1.png";

export default function Appeal() {
  const location = useLocation();
  const navigate = useNavigate();
  // #2744 (owner, 24 Nov): opened from Log in, the way back to it steps back instead of piling another Log in on top
  // (Back then alternated between the two).
  const backToLogin = (event) => { stepBackTo(event, location.state, "login", navigate); };
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [statement, setStatement] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [submitted, setSubmitted] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    if (submitting) return;

    setSubmitting(true);
    setError("");

    try {
      await axios.post("/rora/main/appeal/submit", {
        identifier: identifier.trim(),
        password,
        statement: statement.trim(),
      });
      setSubmitted(true);
    } catch (err) {
      const message = String(err?.response?.data?.error || "Unable to submit appeal right now.");
      setError(message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="legal-doc-page">
      <header className="legal-doc-header">
        <img src={roraLogo} alt="Rora" className="legal-doc-logo" />
      </header>

      <main className="legal-doc-main">
        <article className="legal-doc-paper">
          <div className="legal-doc-meta">
            <p className="legal-doc-kicker">Rora Main</p>
            <h1>Account Suspension Appeal</h1>
            <p>If your account has been suspended, you may submit an appeal for review.</p>
          </div>

          {submitted ? (
            <div className="legal-doc-content">
              <section>
                <h2>Appeal Submitted</h2>
                <p>
                  Your appeal has been received and will be reviewed by our moderation team.
                  You will not receive a direct notification — please attempt to log in again
                  after the review period. This may take up to 48 hours.
                </p>
                <p style={{ marginTop: "1.5rem" }}>
                  <Link to="/login" state={fromScreen("appeal")} onClick={backToLogin}>Return to login</Link>
                </p>
              </section>
            </div>
          ) : (
            <div className="legal-doc-content">
              <section>
                <h2>Before you submit</h2>
                <ul>
                  <li>Only suspended accounts are eligible for appeal. Permanent bans cannot be appealed.</li>
                  <li>You must verify your identity with your login credentials below.</li>
                  <li>You may only have one active appeal at a time.</li>
                  <li>Appeals are reviewed by the moderation team and the outcome is final.</li>
                </ul>
              </section>

              {error ? <p className="appeal-error">{error}</p> : null}

              <form className="appeal-form" onSubmit={handleSubmit}>
                <div className="appeal-field">
                  <label htmlFor="appeal-identifier">Email or Username</label>
                  <input
                    id="appeal-identifier"
                    type="text"
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    autoComplete="username"
                    required
                  />
                </div>

                <div className="appeal-field">
                  <label htmlFor="appeal-password">Password</label>
                  <input
                    id="appeal-password"
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    autoComplete="current-password"
                    required
                  />
                </div>

                <div className="appeal-field">
                  <label htmlFor="appeal-statement">Appeal Statement</label>
                  <textarea
                    id="appeal-statement"
                    value={statement}
                    onChange={(e) => setStatement(e.target.value)}
                    rows={6}
                    placeholder="Explain why you believe your suspension should be reviewed. Be specific and honest."
                    minLength={20}
                    required
                  />
                  <span className="appeal-hint">{statement.length}/20 characters minimum</span>
                </div>

                <div className="appeal-actions">
                  <button type="submit" disabled={submitting || statement.trim().length < 20}>
                    {submitting ? "Submitting..." : "Submit Appeal"}
                  </button>
                  <Link to="/login" state={fromScreen("appeal")} onClick={backToLogin}>Back to login</Link>
                </div>
              </form>
            </div>
          )}
        </article>
      </main>
    </div>
  );
}

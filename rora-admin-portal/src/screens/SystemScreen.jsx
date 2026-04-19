import { useEffect, useState } from "react";
import StatusBadge from "../components/StatusBadge.jsx";
import { api } from "../lib/api.js";

const SIGNUP_MODE_LABELS = {
  waitlist_only: "Waitlist only",
  public: "Public",
};

const BACKER_CLAIM_MODE_LABELS = {
  codes_only: "Codes only (one-time per backer)",
  hybrid: "Hybrid (codes + shared key fallback)",
  shared_key: "Shared key (all backers use one key)",
};

const EMAIL_SENDER_MODE_LABELS = {
  log: "Log (dry-run — never sends real email)",
  resend: "Resend (live transactional delivery)",
};

function describeSource(override, envFallback) {
  if (override) return "Admin portal override";
  if (envFallback) return `Env fallback (${envFallback})`;
  return "Compile-time default";
}

function SignupModePanel() {
  const [state, setState] = useState(null);
  const [pendingMode, setPendingMode] = useState(null);
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function load() {
    setLoading(true);
    setError("");
    try {
      const payload = await api.get("/system-settings/signup-mode");
      setState(payload || null);
    } catch (err) {
      setError(err?.message || "Unable to load signup mode.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { load(); }, []);

  async function confirm() {
    if (!pendingMode) return;
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const payload = await api.post("/system-settings/signup-mode", { mode: pendingMode });
      setNotice(`Signup mode set to ${SIGNUP_MODE_LABELS[payload?.mode || pendingMode]}.`);
      setPendingMode(null);
      await load();
    } catch (err) {
      setError(err?.message || "Unable to update signup mode.");
    } finally {
      setSaving(false);
    }
  }

  const mode = state?.mode;
  const override = state?.override || null;
  const envFallback = state?.envFallback || null;
  const tone = mode === "waitlist_only" ? "warning" : "accent";

  return (
    <div className="emergency-panel">
      <div className="emergency-panel__header">
        <div>
          <h2>Public signup mode</h2>
          <p>Accept new accounts or redirect to the waitlist. Takes effect immediately.</p>
        </div>
        <StatusBadge tone={tone}>
          {loading ? "Loading…" : (SIGNUP_MODE_LABELS[mode] || "Unknown").toUpperCase()}
        </StatusBadge>
      </div>

      {notice ? <div className="inline-success">{notice}</div> : null}
      {error ? <div className="inline-error">{error}</div> : null}

      <div className="detail-meta-grid">
        <div><span className="detail-meta-grid__label">Effective</span><span>{loading ? "—" : SIGNUP_MODE_LABELS[mode] || "—"}</span></div>
        <div><span className="detail-meta-grid__label">Source</span><span>{loading ? "—" : describeSource(override, envFallback)}</span></div>
        <div><span className="detail-meta-grid__label">Override</span><span>{override ? SIGNUP_MODE_LABELS[override] : "None"}</span></div>
        <div><span className="detail-meta-grid__label">Env fallback</span><span>{envFallback ? SIGNUP_MODE_LABELS[envFallback] : "Unset"}</span></div>
      </div>

      {!pendingMode ? (
        <div className="inline-actions inline-actions--wrap">
          <button type="button" className={`button ${mode === "public" ? "button--ghost" : "button--accent"}`} onClick={() => setPendingMode("public")} disabled={loading || saving || mode === "public"}>Set mode: Public</button>
          <button type="button" className={`button ${mode === "waitlist_only" ? "button--ghost" : "button--danger"}`} onClick={() => setPendingMode("waitlist_only")} disabled={loading || saving || mode === "waitlist_only"}>Set mode: Waitlist only</button>
        </div>
      ) : (
        <div className="batch-bar__confirm">
          <p>Change signup mode from <strong>{SIGNUP_MODE_LABELS[mode]}</strong> to <strong>{SIGNUP_MODE_LABELS[pendingMode]}</strong>?</p>
          <div className="inline-actions inline-actions--wrap">
            <button type="button" className="button button--accent" onClick={confirm} disabled={saving}>{saving ? "Saving…" : "Confirm"}</button>
            <button type="button" className="button button--ghost" onClick={() => setPendingMode(null)} disabled={saving}>Cancel</button>
          </div>
        </div>
      )}
    </div>
  );
}

function WaitlistUrlPanel() {
  const [state, setState] = useState(null);
  const [draft, setDraft] = useState("");
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function load() {
    setLoading(true);
    setError("");
    try {
      const payload = await api.get("/system-settings/waitlist-url");
      setState(payload || null);
      setDraft(payload?.override || payload?.url || "");
    } catch (err) {
      setError(err?.message || "Unable to load waitlist URL.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { load(); }, []);

  async function save() {
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const payload = await api.post("/system-settings/waitlist-url", { url: draft.trim() });
      setNotice(`Waitlist URL updated to ${payload.url}.`);
      await load();
    } catch (err) {
      setError(err?.message || "Unable to update waitlist URL.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="emergency-panel">
      <div className="emergency-panel__header">
        <div>
          <h2>Waitlist redirect URL</h2>
          <p>Where the public signup page sends visitors when signups are closed.</p>
        </div>
        <StatusBadge tone="neutral">{loading ? "Loading…" : "LIVE"}</StatusBadge>
      </div>

      {notice ? <div className="inline-success">{notice}</div> : null}
      {error ? <div className="inline-error">{error}</div> : null}

      <div className="detail-meta-grid">
        <div><span className="detail-meta-grid__label">Effective URL</span><span className="mono">{loading ? "—" : state?.url || "—"}</span></div>
        <div><span className="detail-meta-grid__label">Source</span><span>{loading ? "—" : describeSource(state?.override, state?.envFallback)}</span></div>
      </div>

      <label className="stacked-cell">
        <span className="detail-meta-grid__label">Override URL (must be http(s))</span>
        <input type="url" value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="https://join.rorasocial.com" disabled={loading || saving} />
      </label>

      <div className="inline-actions inline-actions--wrap">
        <button type="button" className="button button--accent" onClick={save} disabled={loading || saving || !draft.trim()}>{saving ? "Saving…" : "Save waitlist URL"}</button>
      </div>
    </div>
  );
}

function BackerClaimModePanel() {
  const [state, setState] = useState(null);
  const [pendingMode, setPendingMode] = useState(null);
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function load() {
    setLoading(true);
    setError("");
    try {
      const payload = await api.get("/system-settings/backer-claim-mode");
      setState(payload || null);
    } catch (err) {
      setError(err?.message || "Unable to load backer claim mode.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { load(); }, []);

  async function confirm() {
    if (!pendingMode) return;
    setSaving(true);
    setError("");
    setNotice("");
    try {
      await api.post("/system-settings/backer-claim-mode", { mode: pendingMode });
      setNotice(`Backer claim mode set to ${BACKER_CLAIM_MODE_LABELS[pendingMode]}.`);
      setPendingMode(null);
      await load();
    } catch (err) {
      setError(err?.message || "Unable to update backer claim mode.");
    } finally {
      setSaving(false);
    }
  }

  const modes = state?.allowedModes || ["codes_only", "hybrid", "shared_key"];
  const active = state?.mode;

  return (
    <div className="emergency-panel">
      <div className="emergency-panel__header">
        <div>
          <h2>Backer claim rollout mode</h2>
          <p>Controls how Kickstarter backers claim their badge during signup.</p>
        </div>
        <StatusBadge tone={active === "shared_key" ? "warning" : "accent"}>
          {loading ? "Loading…" : (active || "—").toUpperCase()}
        </StatusBadge>
      </div>

      {notice ? <div className="inline-success">{notice}</div> : null}
      {error ? <div className="inline-error">{error}</div> : null}

      <div className="detail-meta-grid">
        <div><span className="detail-meta-grid__label">Effective</span><span>{loading ? "—" : BACKER_CLAIM_MODE_LABELS[active] || "—"}</span></div>
        <div><span className="detail-meta-grid__label">Source</span><span>{loading ? "—" : describeSource(state?.override, state?.envFallback)}</span></div>
      </div>

      {!pendingMode ? (
        <div className="inline-actions inline-actions--wrap">
          {modes.map((m) => (
            <button key={m} type="button" className={`button ${active === m ? "button--ghost" : "button--accent"}`} disabled={loading || saving || active === m} onClick={() => setPendingMode(m)}>
              {BACKER_CLAIM_MODE_LABELS[m] || m}
            </button>
          ))}
        </div>
      ) : (
        <div className="batch-bar__confirm">
          <p>Switch backer claim mode to <strong>{BACKER_CLAIM_MODE_LABELS[pendingMode]}</strong>?</p>
          <div className="inline-actions inline-actions--wrap">
            <button type="button" className="button button--accent" onClick={confirm} disabled={saving}>{saving ? "Saving…" : "Confirm"}</button>
            <button type="button" className="button button--ghost" onClick={() => setPendingMode(null)} disabled={saving}>Cancel</button>
          </div>
        </div>
      )}
    </div>
  );
}

function EmailSenderModePanel() {
  const [state, setState] = useState(null);
  const [pendingMode, setPendingMode] = useState(null);
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [testTo, setTestTo] = useState("");
  const [testResult, setTestResult] = useState(null);
  const [testing, setTesting] = useState(false);

  async function load() {
    setLoading(true);
    setError("");
    try {
      const payload = await api.get("/system-settings/email-sender-mode");
      setState(payload || null);
    } catch (err) {
      setError(err?.message || "Unable to load email sender mode.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { load(); }, []);

  async function confirm() {
    if (!pendingMode) return;
    setSaving(true);
    setError("");
    setNotice("");
    try {
      await api.post("/system-settings/email-sender-mode", { mode: pendingMode });
      setNotice(`Email sender mode set to ${EMAIL_SENDER_MODE_LABELS[pendingMode]}.`);
      setPendingMode(null);
      await load();
    } catch (err) {
      setError(err?.message || "Unable to update email sender mode.");
    } finally {
      setSaving(false);
    }
  }

  async function sendTest() {
    setTesting(true);
    setTestResult(null);
    setError("");
    try {
      await api.post("/mail/test-send", { to: testTo.trim() });
      setTestResult({ ok: true, msg: `Test email dispatched to ${testTo.trim()}.` });
    } catch (err) {
      setTestResult({ ok: false, msg: err?.message || "Test send failed." });
    } finally {
      setTesting(false);
    }
  }

  const modes = state?.allowedModes || ["log", "resend"];
  const active = state?.mode;
  const health = state?.mailHealth || {};

  return (
    <div className="emergency-panel">
      <div className="emergency-panel__header">
        <div>
          <h2>Email sender mode + mail health</h2>
          <p>Controls transactional email delivery. "Log" mode never sends real email.</p>
        </div>
        <StatusBadge tone={active === "resend" ? "accent" : "warning"}>
          {loading ? "Loading…" : (active || "—").toUpperCase()}
        </StatusBadge>
      </div>

      {notice ? <div className="inline-success">{notice}</div> : null}
      {error ? <div className="inline-error">{error}</div> : null}

      <div className="detail-meta-grid">
        <div><span className="detail-meta-grid__label">Effective</span><span>{loading ? "—" : EMAIL_SENDER_MODE_LABELS[active] || "—"}</span></div>
        <div><span className="detail-meta-grid__label">Source</span><span>{loading ? "—" : describeSource(state?.override, state?.envFallback)}</span></div>
        <div><span className="detail-meta-grid__label">Resend key</span><span>{health.hasResendKey ? "Present" : "Missing"}</span></div>
        <div><span className="detail-meta-grid__label">From address</span><span className="mono">{health.fromAddress || "Missing"}</span></div>
      </div>

      {!pendingMode ? (
        <div className="inline-actions inline-actions--wrap">
          {modes.map((m) => (
            <button key={m} type="button" className={`button ${active === m ? "button--ghost" : "button--accent"}`} disabled={loading || saving || active === m} onClick={() => setPendingMode(m)}>
              {EMAIL_SENDER_MODE_LABELS[m] || m}
            </button>
          ))}
        </div>
      ) : (
        <div className="batch-bar__confirm">
          <p>Switch email sender mode to <strong>{EMAIL_SENDER_MODE_LABELS[pendingMode]}</strong>?</p>
          {pendingMode === "resend" && (!health.hasResendKey || !health.hasFromAddress) ? (
            <p className="inline-error">Warning: Resend key or from-address is missing. Delivery will fail.</p>
          ) : null}
          <div className="inline-actions inline-actions--wrap">
            <button type="button" className="button button--accent" onClick={confirm} disabled={saving}>{saving ? "Saving…" : "Confirm"}</button>
            <button type="button" className="button button--ghost" onClick={() => setPendingMode(null)} disabled={saving}>Cancel</button>
          </div>
        </div>
      )}

      <hr />
      <h3>Test send</h3>
      <p className="screen-note">Sends a throwaway test email using the current mode. "Log" mode will only log to the server.</p>
      <div className="inline-actions inline-actions--wrap">
        <input type="email" placeholder="recipient@example.com" value={testTo} onChange={(e) => setTestTo(e.target.value)} disabled={testing} />
        <button type="button" className="button button--accent" onClick={sendTest} disabled={testing || !testTo.trim()}>{testing ? "Sending…" : "Send test email"}</button>
      </div>
      {testResult ? (
        <div className={testResult.ok ? "inline-success" : "inline-error"}>{testResult.msg}</div>
      ) : null}
    </div>
  );
}

export default function SystemScreen() {
  return (
    <section className="screen-panel screen-panel--system">
      <div className="panel-header">
        <div>
          <p className="eyebrow">Root only</p>
          <h1>System Controls</h1>
        </div>
      </div>

      <div className="emergency-stack">
        <SignupModePanel />
        <WaitlistUrlPanel />
        <BackerClaimModePanel />
        <EmailSenderModePanel />
      </div>
    </section>
  );
}

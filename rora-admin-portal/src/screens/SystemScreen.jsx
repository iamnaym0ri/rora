import { useEffect, useState } from "react";
import StatusBadge from "../components/StatusBadge.jsx";
import InlineStepUpPanel from "../components/InlineStepUpPanel.jsx";
import { api } from "../lib/api.js";
import { obtainExecutionIntent } from "../lib/stepUp.js";
import ConfirmDialog from "../components/ConfirmDialog.jsx";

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

  async function confirmWithStepUp({ password, totpCode, reason, typedAck }) {
    if (!pendingMode) return;
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const approval = { typedAck, reason };
      const intentToken = await obtainExecutionIntent({
        password, totpCode,
        action: "configure_signup_mode",
        targetType: "platform_setting",
        targetId: "signup_mode",
        scope: { setting: "signup_mode", mode: pendingMode, approval },
      });
      const payload = await api.post("/system-settings/signup-mode", { mode: pendingMode, intentToken, reason, typedAck });
      setNotice(`Signup mode set to ${SIGNUP_MODE_LABELS[payload?.mode || pendingMode]}.`);
      setPendingMode(null);
      await load();
    } catch (err) {
      setError(err?.message || "Unable to update signup mode.");
      throw err;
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

      {notice ? <div className="inline-success" role="status">{notice}</div> : null}
      {error ? <div className="inline-error" role="alert">{error}</div> : null}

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
        <InlineStepUpPanel
          title={`Change signup mode to ${SIGNUP_MODE_LABELS[pendingMode]}`}
          description={`Current mode is ${SIGNUP_MODE_LABELS[mode] || "unknown"}. Re-enter your password to confirm this platform-wide change.`}
          confirmLabel={saving ? "Saving…" : "Confirm change"}
          reasonLabel="Reason"
          reasonPlaceholder="e.g. private beta capacity control"
          reasonRequired
          typedAckLabel="Type SET SIGNUP MODE"
          typedAckExpected="SET SIGNUP MODE"
          requireTotp
          onSubmit={confirmWithStepUp}
          onCancel={() => setPendingMode(null)}
        />
      )}
    </div>
  );
}

function WaitlistUrlPanel() {
  const [state, setState] = useState(null);
  const [draft, setDraft] = useState("");
  const [pendingSave, setPendingSave] = useState(false);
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

  async function saveWithStepUp({ password, totpCode, reason, typedAck }) {
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const url = draft.trim();
      const approval = { typedAck, reason };
      const intentToken = await obtainExecutionIntent({
        password, totpCode,
        action: "configure_waitlist_url",
        targetType: "platform_setting",
        targetId: "waitlist_url",
        scope: { setting: "waitlist_url", url, approval },
      });
      const payload = await api.post("/system-settings/waitlist-url", { url, intentToken, reason, typedAck });
      setNotice(`Waitlist URL updated to ${payload.url}.`);
      setPendingSave(false);
      await load();
    } catch (err) {
      setError(err?.message || "Unable to update waitlist URL.");
      throw err;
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

      {notice ? <div className="inline-success" role="status">{notice}</div> : null}
      {error ? <div className="inline-error" role="alert">{error}</div> : null}

      <div className="detail-meta-grid">
        <div><span className="detail-meta-grid__label">Effective URL</span><span className="mono">{loading ? "—" : state?.url || "—"}</span></div>
        <div><span className="detail-meta-grid__label">Source</span><span>{loading ? "—" : describeSource(state?.override, state?.envFallback)}</span></div>
      </div>

      <label className="stacked-cell">
        <span className="detail-meta-grid__label">Override URL (must be http(s))</span>
        <input type="url" value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="https://join.rorasocial.com" disabled={loading || saving || pendingSave} />
      </label>

      {!pendingSave ? (
        <div className="inline-actions inline-actions--wrap">
          <button type="button" className="button button--accent" onClick={() => setPendingSave(true)} disabled={loading || saving || !draft.trim()}>Save waitlist URL</button>
        </div>
      ) : (
        <InlineStepUpPanel
          title="Update waitlist URL"
          description={`Set waitlist redirect to ${draft.trim()}. Re-enter your password to confirm this platform-wide change.`}
          confirmLabel={saving ? "Saving…" : "Confirm update"}
          reasonLabel="Reason"
          reasonPlaceholder="e.g. waitlist campaign URL update"
          reasonRequired
          typedAckLabel="Type SET WAITLIST URL"
          typedAckExpected="SET WAITLIST URL"
          requireTotp
          onSubmit={saveWithStepUp}
          onCancel={() => setPendingSave(false)}
        />
      )}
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

  async function confirmWithStepUp({ password, totpCode, reason, typedAck }) {
    if (!pendingMode) return;
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const approval = { typedAck, reason };
      const intentToken = await obtainExecutionIntent({
        password, totpCode,
        action: "configure_backer_claim_mode",
        targetType: "platform_setting",
        targetId: "backer_claim_mode",
        scope: { setting: "backer_claim_mode", mode: pendingMode, approval },
      });
      await api.post("/system-settings/backer-claim-mode", { mode: pendingMode, intentToken, reason, typedAck });
      setNotice(`Backer claim mode set to ${BACKER_CLAIM_MODE_LABELS[pendingMode]}.`);
      setPendingMode(null);
      await load();
    } catch (err) {
      setError(err?.message || "Unable to update backer claim mode.");
      throw err;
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

      {notice ? <div className="inline-success" role="status">{notice}</div> : null}
      {error ? <div className="inline-error" role="alert">{error}</div> : null}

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
        <InlineStepUpPanel
          title={`Switch backer claim mode to ${BACKER_CLAIM_MODE_LABELS[pendingMode]}`}
          description={`Current mode is ${BACKER_CLAIM_MODE_LABELS[active] || "unknown"}. Re-enter your password to confirm this platform-wide change.`}
          confirmLabel={saving ? "Saving…" : "Confirm change"}
          reasonLabel="Reason"
          reasonPlaceholder="e.g. Kickstarter fulfillment rollout"
          reasonRequired
          typedAckLabel="Type SET BACKER CLAIM MODE"
          typedAckExpected="SET BACKER CLAIM MODE"
          requireTotp
          onSubmit={confirmWithStepUp}
          onCancel={() => setPendingMode(null)}
        />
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
  // C-2 — this sends REAL outbound mail in `resend` mode and had no
  // confirmation at all, on a page where every other action requires a typed
  // acknowledgement, a password and a TOTP code. The recon's judgement stands:
  // it is Root-only and deliberately not in STEP_UP_REQUIRED, so this does not
  // add a step-up the tiering withheld. It adds what was actually missing —
  // the recipient and the mode, stated before anything leaves the building.
  const [confirmingTest, setConfirmingTest] = useState(false);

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

  async function confirmWithStepUp({ password, totpCode, reason, typedAck }) {
    if (!pendingMode) return;
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const approval = { typedAck, reason };
      const intentToken = await obtainExecutionIntent({
        password, totpCode,
        action: "configure_email_sender_mode",
        targetType: "platform_setting",
        targetId: "email_sender_mode",
        scope: { setting: "email_sender_mode", mode: pendingMode, approval },
      });
      await api.post("/system-settings/email-sender-mode", { mode: pendingMode, intentToken, reason, typedAck });
      setNotice(`Email sender mode set to ${EMAIL_SENDER_MODE_LABELS[pendingMode]}.`);
      setPendingMode(null);
      await load();
    } catch (err) {
      setError(err?.message || "Unable to update email sender mode.");
      throw err;
    } finally {
      setSaving(false);
    }
  }

  async function sendTest() {
    setConfirmingTest(false);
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

      {notice ? <div className="inline-success" role="status">{notice}</div> : null}
      {error ? <div className="inline-error" role="alert">{error}</div> : null}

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
        <>
          {pendingMode === "resend" && (!health.hasResendKey || !health.hasFromAddress) ? (
            <div className="inline-error" role="alert">Warning: Resend key or from-address is missing. Delivery will fail.</div>
          ) : null}
          <InlineStepUpPanel
            title={`Switch email sender mode to ${EMAIL_SENDER_MODE_LABELS[pendingMode]}`}
            description={`Current mode is ${EMAIL_SENDER_MODE_LABELS[active] || "unknown"}. Re-enter your password to confirm this platform-wide change.`}
            confirmLabel={saving ? "Saving…" : "Confirm change"}
            reasonLabel="Reason"
            reasonPlaceholder="e.g. live transactional delivery cutover"
            reasonRequired
            typedAckLabel="Type SET EMAIL SENDER MODE"
            typedAckExpected="SET EMAIL SENDER MODE"
            requireTotp
            onSubmit={confirmWithStepUp}
            onCancel={() => setPendingMode(null)}
          />
        </>
      )}

      <hr />
      <h3>Test send</h3>
      <p className="screen-note">Sends a throwaway test email using the current mode. "Log" mode will only log to the server.</p>
      <div className="control-row">
        <label className="field control-row__grow">
          <span>Recipient</span>
          <input type="email" placeholder="recipient@example.com" value={testTo} onChange={(e) => setTestTo(e.target.value)} disabled={testing} />
        </label>
        <button
          type="button"
          className={`button ${active === "resend" ? "button--warning" : "button--secondary"}`}
          onClick={() => setConfirmingTest(true)}
          disabled={testing || !testTo.trim()}
          aria-busy={testing}
        >
          {testing ? "Sending…" : active === "resend" ? "Send real email" : "Send test (log only)"}
        </button>
      </div>
      {testResult ? (
        <div className={testResult.ok ? "inline-success" : "inline-error"} role={testResult.ok ? "status" : "alert"}>{testResult.msg}</div>
      ) : null}

      <ConfirmDialog
        open={confirmingTest}
        eyebrow="Outbound mail"
        title={active === "resend" ? "Send a real email now?" : "Send a test through the log sender?"}
        description={
          active === "resend"
            ? `Sender mode is RESEND, so this delivers a real message to ${testTo.trim()} from ${health.fromAddress || "the configured address"}. Email cannot be recalled once sent.`
            : `Sender mode is LOG, so nothing is delivered — the message is written to the server log and ${testTo.trim()} receives nothing.`
        }
        confirmLabel={active === "resend" ? "Send it" : "Write to the log"}
        tone={active === "resend" ? "warning" : "accent"}
        onConfirm={sendTest}
        onCancel={() => setConfirmingTest(false)}
      />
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

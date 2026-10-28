import { Fragment, useEffect, useMemo, useState } from "react";
import InlineConfirmPanel from "../components/InlineConfirmPanel.jsx";
import InlineStepUpPanel from "../components/InlineStepUpPanel.jsx";
import PasswordInput from "../components/PasswordInput.jsx";
import QrSecretPanel from "../components/QrSecretPanel.jsx";
import StatusBadge from "../components/StatusBadge.jsx";
import { api } from "../lib/api.js";
import { obtainExecutionIntent } from "../lib/stepUp.js";
import { normalizeAccountResetResult, parseDelimitedList, shortId } from "../lib/format.js";
import { PASSWORD_POLICY_HINT, passwordPolicyErrors } from "../lib/passwordPolicy.js";
import PortalTime from "../components/PortalTime.jsx";
import { usePortal } from "../portal/PortalContext.jsx";
import PageHeading from "../components/PageHeading.jsx";

const ROOT_TABS = ["mod", "admin", "root"];
const ADMIN_TABS = ["mod"];

export default function AccountsScreen() {
  const { account, can } = usePortal();
  const [activeTab, setActiveTab] = useState(can("manage_admins") ? "admin" : "mod");
  const [accounts, setAccounts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [createForm, setCreateForm] = useState({
    username: "",
    password: "",
    tier: can("manage_admins") ? "admin" : "mod",
    ipAllowlist: "",
  });
  const [createBusy, setCreateBusy] = useState(false);
  const [revealedSecret, setRevealedSecret] = useState(null);
  const [stepUpRequest, setStepUpRequest] = useState(null);
  const [busyAccountId, setBusyAccountId] = useState("");
  const [resetDraft, setResetDraft] = useState(null);
  const [pendingConfirm, setPendingConfirm] = useState(null);
  const [includeInactive, setIncludeInactive] = useState(false);
  const [allowlistDraft, setAllowlistDraft] = useState(null);
  const [sessionsView, setSessionsView] = useState(null);
  const [pendingSessionRevoke, setPendingSessionRevoke] = useState(null);

  const visibleTabs = can("manage_admins") ? ROOT_TABS : ADMIN_TABS;

  useEffect(() => {
    if (activeTab === "root") return;
    setCreateForm((current) => ({
      ...current,
      tier: activeTab,
    }));
  }, [activeTab]);

  async function loadAccounts() {
    setLoading(true);
    setError("");

    try {
      const payload = await api.get("/accounts", {
        query: {
          tier: activeTab,
          includeInactive: includeInactive ? "true" : undefined,
        },
      });
      setAccounts(Array.isArray(payload?.accounts) ? payload.accounts : []);
    } catch (loadError) {
      setError(loadError?.message || "Unable to load privileged accounts.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadAccounts();
  }, [activeTab, includeInactive]);

  const accountMap = useMemo(() => {
    const nextMap = new Map();
    accounts.forEach((entry) => {
      nextMap.set(entry.id, entry.username);
    });
    if (account?.id) {
      nextMap.set(account.id, account.username);
    }
    return nextMap;
  }, [account, accounts]);

  async function runCreateAccount(payload, intentToken = "", approval = {}) {
    setCreateBusy(true);
    setError("");
    setNotice("");

    try {
      const response = await api.post("/accounts/create", {
        ...payload,
        intentToken: intentToken || undefined,
        reason: approval.reason || undefined,
        typedAck: approval.typedAck || undefined,
      });

      setCreateForm({
        username: "",
        password: "",
        tier: activeTab === "root" ? "admin" : activeTab,
        ipAllowlist: "",
      });
      setRevealedSecret({
        username: response?.account?.username || payload.username,
        secret: response?.totpSecret || "",
        title: "New account TOTP secret",
      });
      setNotice(`Account ${response?.account?.username || payload.username} created.`);
      setStepUpRequest(null);
      await loadAccounts();
    } catch (createError) {
      setError(createError?.message || "Unable to create the account.");
      // Rethrown so the step-up panel shows the refusal beside its own fields
      // instead of clearing them as if the account had been created.
      throw createError;
    } finally {
      setCreateBusy(false);
    }
  }

  function handleCreateSubmit(event) {
    event.preventDefault();
    setError("");
    setNotice("");
    const payload = {
      username: createForm.username.trim(),
      password: createForm.password,
      tier: createForm.tier,
      ipAllowlist: parseDelimitedList(createForm.ipAllowlist),
    };

    if (!payload.username || !payload.password) {
      setError("Username and password are required.");
      return;
    }

    // Checked before the step-up, not after: the server refuses a weak
    // password only once the operator's password + TOTP have been spent.
    const policyErrors = passwordPolicyErrors(payload.password);
    if (policyErrors.length) {
      setStepUpRequest(null);
      setError(policyErrors.join("; "));
      return;
    }

    if (payload.tier === "admin" && account?.tier === "root") {
      setStepUpRequest({
        kind: "create-admin",
        payload,
      });
      return;
    }

    // The error is already on screen; nothing else waits on this promise.
    runCreateAccount(payload).catch(() => {});
  }

  async function runSuspend(entry) {
    setBusyAccountId(entry.id);
    setNotice("");
    setError("");

    try {
      await api.post(`/accounts/${entry.id}/suspend`, {});
      setNotice(`Account ${entry.username} suspended.`);
      setPendingConfirm(null);
      if (sessionsView?.accountId === entry.id) {
        setSessionsView(null);
        setPendingSessionRevoke(null);
      }
      await loadAccounts();
    } catch (actionError) {
      setError(actionError?.message || "Unable to suspend the account.");
    } finally {
      setBusyAccountId("");
    }
  }

  async function runReactivate(entry) {
    setBusyAccountId(entry.id);
    setNotice("");
    setError("");

    try {
      await api.post(`/accounts/${entry.id}/reactivate`, {});
      setNotice(`Account ${entry.username} reactivated.`);
      setPendingConfirm(null);
      await loadAccounts();
    } catch (actionError) {
      setError(actionError?.message || "Unable to reactivate the account.");
    } finally {
      setBusyAccountId("");
    }
  }

  async function runRevoke(entry, intentToken = "", approval = {}) {
    setBusyAccountId(entry.id);
    setNotice("");
    setError("");

    try {
      await api.post(`/accounts/${entry.id}/revoke`, {
        intentToken: intentToken || undefined,
        reason: approval.reason || undefined,
        typedAck: approval.typedAck || undefined,
      });
      setNotice(`Account ${entry.username} revoked.`);
      setStepUpRequest(null);
      setPendingConfirm(null);
      if (sessionsView?.accountId === entry.id) {
        setSessionsView(null);
        setPendingSessionRevoke(null);
      }
      await loadAccounts();
    } catch (actionError) {
      setError(actionError?.message || "Unable to revoke the account.");
    } finally {
      setBusyAccountId("");
    }
  }

  async function handleAllowlistSubmit(entry, { password, totpCode }) {
    setBusyAccountId(entry.id);
    setNotice("");
    setError("");
    try {
      const ipList = parseDelimitedList(allowlistDraft?.value || "");
      const scope = { targetAccountId: entry.id, ipAllowlist: ipList };
      const intentToken = await obtainExecutionIntent({
        password, totpCode,
        action: "set_ip_allowlist",
        targetType: "privileged_account",
        targetId: entry.id,
        scope,
      });
      const response = await api.post(`/accounts/${entry.id}/ip-allowlist`, {
        ipAllowlist: ipList,
        intentToken,
      });
      setNotice(`IP allowlist updated for ${entry.username}.`);
      setAllowlistDraft(null);
      await loadAccounts();
      if (sessionsView?.accountId === entry.id) {
        const refreshed = await api.get(`/accounts/${entry.id}/sessions`);
        setSessionsView({ accountId: entry.id, username: entry.username, sessions: refreshed?.sessions || [] });
      }
      return response;
    } catch (actionError) {
      setError(actionError?.message || "Unable to update allowlist.");
      throw actionError;
    } finally {
      setBusyAccountId("");
    }
  }

  async function loadSessionsFor(entry) {
    setBusyAccountId(entry.id);
    setError("");
    setNotice("");
    setPendingSessionRevoke(null);
    try {
      const response = await api.get(`/accounts/${entry.id}/sessions`);
      setSessionsView({ accountId: entry.id, username: entry.username, sessions: response?.sessions || [] });
    } catch (actionError) {
      setError(actionError?.message || "Unable to load sessions.");
      setSessionsView({ accountId: entry.id, username: entry.username, sessions: [] });
    } finally {
      setBusyAccountId("");
    }
  }

  async function handleRevokeSession(entry, sessionId, { password, totpCode }) {
    setBusyAccountId(entry.id);
    setError("");
    setNotice("");
    try {
      const intentToken = await obtainExecutionIntent({
        password, totpCode,
        action: "revoke_sessions",
        targetType: "privileged_session",
        targetId: sessionId,
        scope: { targetAccountId: entry.id, targetSessionId: String(sessionId) },
      });
      await api.post(`/sessions/${sessionId}/revoke`, { intentToken });
      setNotice(`Session revoked for ${entry.username}.`);
      setPendingSessionRevoke(null);
      const refreshed = await api.get(`/accounts/${entry.id}/sessions`);
      setSessionsView({ accountId: entry.id, username: entry.username, sessions: refreshed?.sessions || [] });
    } catch (actionError) {
      setError(actionError?.message || "Unable to revoke session.");
      throw actionError;
    } finally {
      setBusyAccountId("");
    }
  }

  function handleResetArm(event) {
    event.preventDefault();
    if (!resetDraft) return;
    if (!resetDraft.newPassword && !resetDraft.resetTotp) return;
    if (resetDraft.newPassword) {
      const policyErrors = passwordPolicyErrors(resetDraft.newPassword);
      if (policyErrors.length) {
        setNotice("");
        setError(policyErrors.join("; "));
        return;
      }
    }
    setError("");
    setResetDraft((current) => current ? { ...current, armed: true } : current);
  }

  async function handleResetStepUp(entry, { password, totpCode, reason, typedAck }) {
    if (!resetDraft) return;

    setBusyAccountId(entry.id);
    setNotice("");
    setError("");

    try {
      const approval = { typedAck, reason };
      const scope = {
        targetAccountId: entry.id,
        passwordReset: Boolean(resetDraft.newPassword),
        totpReset: Boolean(resetDraft.resetTotp),
        approval,
      };
      const intentToken = await obtainExecutionIntent({
        password, totpCode,
        action: "reset_privileged_credentials",
        targetType: "privileged_account",
        targetId: entry.id,
        scope,
      });
      const response = await api.post(`/accounts/${entry.id}/reset-credentials`, {
        newPassword: resetDraft.newPassword || undefined,
        resetTotp: resetDraft.resetTotp,
        intentToken,
        reason,
        typedAck,
      });

      const normalized = normalizeAccountResetResult(response, {
        passwordProvided: Boolean(resetDraft.newPassword),
        resetTotp: resetDraft.resetTotp,
      });

      if (normalized.newTotpSecret) {
        setRevealedSecret({
          username: entry.username,
          secret: normalized.newTotpSecret,
          title: "Reset TOTP secret",
        });
      }

      setNotice(`Credentials updated for ${entry.username}.`);
      setResetDraft(null);
      await loadAccounts();
      if (sessionsView?.accountId === entry.id) {
        const refreshed = await api.get(`/accounts/${entry.id}/sessions`);
        setSessionsView({ accountId: entry.id, username: entry.username, sessions: refreshed?.sessions || [] });
        setPendingSessionRevoke(null);
      }
    } catch (actionError) {
      setError(actionError?.message || "Unable to reset credentials.");
      throw actionError;
    } finally {
      setBusyAccountId("");
    }
  }

  return (
    <section className="screen-panel">
      <PageHeading />

      <div className="tabs">
        {visibleTabs.map((tab) => (
          <button
            key={tab}
            type="button"
            className={`tab${activeTab === tab ? " tab--active" : ""}`}
            onClick={() => {
              setActiveTab(tab);
              setNotice("");
              setError("");
            }}
          >
            {tab.toUpperCase()}
          </button>
        ))}
      </div>

      {revealedSecret ? (
        <QrSecretPanel
          username={revealedSecret.username}
          secret={revealedSecret.secret}
          title={revealedSecret.title}
          onDismiss={() => setRevealedSecret(null)}
        />
      ) : null}

      {activeTab !== "root" ? (
        <>
        <form className="form-panel" onSubmit={handleCreateSubmit}>
          <div className="panel-header panel-header--compact">
            <div>
              <h2>Create account</h2>
              <p>New {createForm.tier} account credentials are generated and shown once.</p>
            </div>
          </div>

          <div className="field-grid field-grid--three">
            <label className="field">
              <span>Username</span>
              <input
                type="text"
                value={createForm.username}
                onChange={(event) => setCreateForm((current) => ({ ...current, username: event.target.value }))}
                required
              />
            </label>

            {/* The hint sits outside the <label> so the field's name stays "Password". */}
            <div className="field">
              <label htmlFor="create-account-password"><span>Password</span></label>
              <PasswordInput
                id="create-account-password"
                autoComplete="new-password"
                value={createForm.password}
                onChange={(event) => setCreateForm((current) => ({ ...current, password: event.target.value }))}
                required
                inputProps={{ "aria-describedby": "create-account-password-hint" }}
              />
              <small id="create-account-password-hint" className="field__hint">{PASSWORD_POLICY_HINT}</small>
            </div>

            <label className="field">
              <span>Tier</span>
              <select
                value={createForm.tier}
                onChange={(event) => setCreateForm((current) => ({ ...current, tier: event.target.value }))}
                disabled={!can("manage_admins") && activeTab === "mod"}
              >
                <option value="mod">Mod</option>
                {can("manage_admins") ? <option value="admin">Admin</option> : null}
              </select>
            </label>
          </div>

          <label className="field">
            <span>IP allowlist</span>
            <input
              type="text"
              placeholder="Comma-separated IPs or CIDR blocks"
              value={createForm.ipAllowlist}
              onChange={(event) => setCreateForm((current) => ({ ...current, ipAllowlist: event.target.value }))}
            />
          </label>

          <div className="inline-actions">
            <button type="submit" className="button button--accent" disabled={createBusy}>
              {createBusy ? "Creating…" : "Create account"}
            </button>
          </div>
        </form>

        {/* A sibling of the create form, never inside it: the panel is its own
            <form>, and a nested form is submitted natively — the page reloads
            and the admin account is never created. */}
        {stepUpRequest?.kind === "create-admin" ? (
          <InlineStepUpPanel
            title="Confirm admin account creation"
            description="Creating an Admin account requires step-up authentication and an operator reason."
            confirmLabel="Verify and create"
            reasonLabel="Reason"
            reasonPlaceholder="e.g. approved admin coverage change"
            reasonRequired
            typedAckLabel="Type CREATE ADMIN ACCOUNT"
            typedAckExpected="CREATE ADMIN ACCOUNT"
            onCancel={() => setStepUpRequest(null)}
            onSubmit={async (credentials) => {
              const approval = { typedAck: credentials.typedAck, reason: credentials.reason };
              const payload = stepUpRequest.payload;
              const scope = {
                username: payload.username.trim(),
                tier: payload.tier,
                linkedUserId: payload.linkedUserId || null,
                ipAllowlist: payload.ipAllowlist,
                passwordProvided: Boolean(payload.password),
                approval,
              };
              const intentToken = await obtainExecutionIntent({
                ...credentials,
                action: "promote_admin",
                targetType: "privileged_account",
                targetId: `new:${scope.username}`,
                scope,
              });
              await runCreateAccount(payload, intentToken, credentials);
            }}
          />
        ) : null}
        </>
      ) : (
        <div className="empty-state">Root accounts are read-only in this UI. Creation is intentionally disabled.</div>
      )}

      {notice ? <div className="inline-success" role="status">{notice}</div> : null}
      {error ? <div className="inline-error" role="alert">{error}</div> : null}

      <div className="table-shell">
        <div className="table-meta">
          <span>
            {loading
              ? "Loading privileged accounts…"
              : `${accounts.length} ${includeInactive ? "accounts (including suspended/revoked)" : "active accounts"}`}
          </span>
          <div className="table-meta__actions">
            <label className="checkbox-field checkbox-field--inline">
              <input
                type="checkbox"
                checked={includeInactive}
                onChange={(event) => setIncludeInactive(event.target.checked)}
              />
              <span>Include inactive</span>
            </label>
            <button type="button" className="button button--ghost" onClick={loadAccounts} disabled={loading}>
              {loading ? "Refreshing…" : "Refresh"}
            </button>
          </div>
        </div>

        <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr>
                <th>Username</th>
                <th>Status</th>
                <th>Promoted by</th>
                <th>Created</th>
                <th>Last login</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {!loading && !accounts.length ? (
                <tr>
                  <td colSpan={6}>
                    <div className="empty-state">No active accounts are visible for this tier.</div>
                  </td>
                </tr>
              ) : null}

              {accounts.map((entry) => {
                const stepUpVisible = stepUpRequest?.kind === "revoke-admin" && stepUpRequest.target?.id === entry.id;
                const isBusy = busyAccountId === entry.id;
                const confirmVisible = pendingConfirm?.target?.id === entry.id;

                return (
                  <Fragment key={entry.id}>
                    <tr>
                      <td>
                        <div className="stacked-cell">
                          <span>{entry.username}</span>
                          <span className="mono">{shortId(entry.id)}</span>
                        </div>
                      </td>
                      <td>
                        <StatusBadge tone={entry.status === "active" ? "accent" : entry.status === "revoked" ? "danger" : "warning"}>
                          {entry.status}
                        </StatusBadge>
                      </td>
                      <td className="mono">{accountMap.get(entry.promoted_by) || shortId(entry.promoted_by)}</td>
                      <td><PortalTime value={entry.created_at} /></td>
                      <td><PortalTime value={entry.last_login_at} absentLabel="Never" /></td>
                      <td>
                        <div className="inline-actions inline-actions--wrap">
                          {entry.status === "suspended" ? (
                            <button
                              type="button"
                              className="button button--accent"
                              onClick={() => setPendingConfirm({ kind: "reactivate", target: entry })}
                              disabled={isBusy || entry.id === account?.id}
                            >
                              Reactivate
                            </button>
                          ) : entry.status === "active" ? (
                            <button
                              type="button"
                              className="button button--warning"
                              onClick={() => setPendingConfirm({ kind: "suspend", target: entry })}
                              disabled={isBusy || entry.id === account?.id}
                            >
                              Suspend
                            </button>
                          ) : null}
                          {entry.status !== "revoked" ? (
                            <button
                              type="button"
                              className="button button--danger"
                              onClick={() => {
                                if (entry.id === account?.id) return;
                                if (entry.tier === "admin" && account?.tier === "root") {
                                  setStepUpRequest({
                                    kind: "revoke-admin",
                                    target: entry,
                                  });
                                  return;
                                }
                                setPendingConfirm({ kind: "revoke", target: entry });
                              }}
                              disabled={isBusy || entry.id === account?.id}
                            >
                              Revoke
                            </button>
                          ) : null}
                          <button
                            type="button"
                            className="button button--ghost"
                            onClick={() =>
                              setResetDraft({
                                accountId: entry.id,
                                newPassword: "",
                                resetTotp: false,
                              })
                            }
                            disabled={isBusy || entry.id === account?.id || entry.status === "revoked"}
                          >
                            Reset credentials
                          </button>
                          <button
                            type="button"
                            className="button button--ghost"
                            onClick={() =>
                              setAllowlistDraft({
                                accountId: entry.id,
                                value: Array.isArray(entry.ip_allowlist) ? entry.ip_allowlist.join(", ") : "",
                                armed: false,
                              })
                            }
                            disabled={isBusy || entry.status === "revoked"}
                          >
                            IP allowlist
                          </button>
                          <button
                            type="button"
                            className="button button--ghost"
                            onClick={() => {
                              if (sessionsView?.accountId === entry.id) {
                                setSessionsView(null);
                              } else {
                                loadSessionsFor(entry);
                              }
                            }}
                            disabled={isBusy}
                          >
                            {sessionsView?.accountId === entry.id ? "Hide sessions" : "Sessions"}
                          </button>
                        </div>
                      </td>
                    </tr>

                    {confirmVisible ? (
                      <tr>
                        <td colSpan={6}>
                          <InlineConfirmPanel
                            title={
                              pendingConfirm.kind === "suspend"
                                ? `Suspend ${entry.username}?`
                                : pendingConfirm.kind === "reactivate"
                                  ? `Reactivate ${entry.username}?`
                                  : `Revoke ${entry.username}?`
                            }
                            description={
                              pendingConfirm.kind === "suspend"
                                ? "Locks this privileged account. Sessions end and login is blocked until reactivated."
                                : pendingConfirm.kind === "reactivate"
                                  ? "Restores this suspended account to active. The operator can sign in again with their existing credentials."
                                  : "Permanently ends this privileged account's access. This cannot be undone from this screen."
                            }
                            confirmLabel={
                              pendingConfirm.kind === "suspend"
                                ? "Confirm suspension"
                                : pendingConfirm.kind === "reactivate"
                                  ? "Confirm reactivation"
                                  : "Confirm revocation"
                            }
                            tone={
                              pendingConfirm.kind === "suspend"
                                ? "warning"
                                : pendingConfirm.kind === "reactivate"
                                  ? "accent"
                                  : "danger"
                            }
                            busy={isBusy}
                            onSubmit={() => {
                              if (pendingConfirm.kind === "suspend") return runSuspend(entry);
                              if (pendingConfirm.kind === "reactivate") return runReactivate(entry);
                              return runRevoke(entry);
                            }}
                            onCancel={() => setPendingConfirm(null)}
                          />
                        </td>
                      </tr>
                    ) : null}

                    {stepUpVisible ? (
                      <tr>
                        <td colSpan={6}>
                          <InlineStepUpPanel
                            title={`Confirm revocation for ${entry.username}`}
                            description="Revoking an Admin account requires step-up authentication and an operator reason."
                            confirmLabel="Verify and revoke"
                            reasonLabel="Reason"
                            reasonPlaceholder="e.g. access no longer required"
                            reasonRequired
                            typedAckLabel="Type REVOKE ADMIN ACCOUNT"
                            typedAckExpected="REVOKE ADMIN ACCOUNT"
                            onCancel={() => setStepUpRequest(null)}
                            onSubmit={async (credentials) => {
                              const approval = { typedAck: credentials.typedAck, reason: credentials.reason };
                              const scope = {
                                targetAccountId: entry.id,
                                targetTier: entry.tier,
                                targetUsername: entry.username,
                                approval,
                              };
                              const intentToken = await obtainExecutionIntent({
                                ...credentials,
                                action: "revoke_admin",
                                targetType: "privileged_account",
                                targetId: entry.id,
                                scope,
                              });
                              await runRevoke(entry, intentToken, credentials);
                            }}
                          />
                        </td>
                      </tr>
                    ) : null}

                    {resetDraft?.accountId === entry.id ? (
                      <tr>
                        <td colSpan={6}>
                          {!resetDraft.armed ? (
                            <form className="form-panel form-panel--compact" onSubmit={handleResetArm}>
                              <div className="field-grid field-grid--two">
                                <div className="field">
                                  <label htmlFor={`reset-password-${entry.id}`}><span>New password</span></label>
                                  <PasswordInput
                                    id={`reset-password-${entry.id}`}
                                    autoComplete="new-password"
                                    value={resetDraft.newPassword}
                                    onChange={(event) =>
                                      setResetDraft((current) => ({ ...current, newPassword: event.target.value }))
                                    }
                                    inputProps={{ "aria-describedby": `reset-password-hint-${entry.id}` }}
                                  />
                                  <small id={`reset-password-hint-${entry.id}`} className="field__hint">{PASSWORD_POLICY_HINT}</small>
                                </div>

                                <label className="checkbox-field checkbox-field--inline">
                                  <input
                                    type="checkbox"
                                    checked={resetDraft.resetTotp}
                                    onChange={(event) =>
                                      setResetDraft((current) => ({ ...current, resetTotp: event.target.checked }))
                                    }
                                  />
                                  <span>Reset TOTP secret</span>
                                </label>
                              </div>

                              <div className="inline-actions">
                                <button
                                  type="submit"
                                  className="button button--accent"
                                  disabled={isBusy || (!resetDraft.newPassword && !resetDraft.resetTotp)}
                                >
                                  Continue
                                </button>
                                <button
                                  type="button"
                                  className="button button--ghost"
                                  onClick={() => setResetDraft(null)}
                                  disabled={isBusy}
                                >
                                  Cancel
                                </button>
                              </div>
                            </form>
                          ) : (
                            <InlineStepUpPanel
                              title={`Apply credential reset for ${entry.username}`}
                              description="Credential resets end all active sessions and require step-up confirmation."
                              confirmLabel={isBusy ? "Applying…" : "Verify and apply"}
                              reasonLabel="Reason"
                              reasonPlaceholder="e.g. operator lockout recovery"
                              reasonRequired
                              typedAckLabel="Type RESET CREDENTIALS"
                              typedAckExpected="RESET CREDENTIALS"
                              onSubmit={(credentials) => handleResetStepUp(entry, credentials)}
                              onCancel={() => setResetDraft(null)}
                            />
                          )}
                        </td>
                      </tr>
                    ) : null}

                    {allowlistDraft?.accountId === entry.id ? (
                      <tr>
                        <td colSpan={6}>
                          {!allowlistDraft.armed ? (
                            <form
                              className="form-panel form-panel--compact"
                              onSubmit={(event) => {
                                event.preventDefault();
                                setAllowlistDraft((current) => current ? { ...current, armed: true } : current);
                              }}
                            >
                              <label className="field">
                                <span>IP allowlist (comma or newline separated, exact IPs or /24, /32 CIDR)</span>
                                <textarea
                                  rows={3}
                                  value={allowlistDraft.value}
                                  onChange={(event) => setAllowlistDraft((current) => ({ ...current, value: event.target.value }))}
                                  placeholder="Leave empty to remove restriction"
                                />
                              </label>
                              <p className="screen-note">An empty list removes the allowlist entirely. Admin and Root logins enforce this; Mod accounts ignore it.</p>
                              <div className="inline-actions">
                                <button type="submit" className="button button--accent" disabled={isBusy}>Continue</button>
                                <button type="button" className="button button--ghost" onClick={() => setAllowlistDraft(null)} disabled={isBusy}>Cancel</button>
                              </div>
                            </form>
                          ) : (
                            <InlineStepUpPanel
                              title={`Update IP allowlist for ${entry.username}`}
                              description="Changing the allowlist can lock accounts out of future logins. Step-up required."
                              confirmLabel={isBusy ? "Saving…" : "Verify and save"}
                              onSubmit={(credentials) => handleAllowlistSubmit(entry, credentials)}
                              onCancel={() => setAllowlistDraft(null)}
                            />
                          )}
                        </td>
                      </tr>
                    ) : null}

                    {sessionsView?.accountId === entry.id ? (
                      <tr>
                        <td colSpan={6}>
                          <div className="emergency-panel">
                            <h3>Active sessions for {entry.username}</h3>
                            {sessionsView.sessions.length === 0 ? (
                              <div className="empty-state">No active privileged sessions.</div>
                            ) : (
                              <table className="data-table">
                                <thead>
                                  <tr><th>Session id</th><th>Tier</th><th>IP</th><th>Last active</th><th>Expires</th><th /></tr>
                                </thead>
                                <tbody>
                                  {sessionsView.sessions.map((s) => (
                                    <Fragment key={s.id}>
                                      <tr>
                                        <td className="mono">{shortId(s.id)}</td>
                                        <td className="mono">{s.tier_at_creation}</td>
                                        <td className="mono">{s.ip_address || "—"}</td>
                                        <td><PortalTime value={s.last_activity_at} /></td>
                                        <td><PortalTime value={s.expires_at} /></td>
                                        <td>
                                          <button
                                            type="button"
                                            className="button button--danger"
                                            onClick={() => setPendingSessionRevoke({ accountId: entry.id, sessionId: s.id })}
                                            disabled={isBusy}
                                          >
                                            Revoke
                                          </button>
                                        </td>
                                      </tr>
                                      {pendingSessionRevoke?.sessionId === s.id ? (
                                        <tr>
                                          <td colSpan={6}>
                                            <InlineStepUpPanel
                                              title={`Revoke session ${shortId(s.id)} for ${entry.username}`}
                                              description="Session is invalidated immediately and the operator is signed out."
                                              confirmLabel={isBusy ? "Revoking…" : "Verify and revoke"}
                                              onSubmit={(credentials) => handleRevokeSession(entry, s.id, credentials)}
                                              onCancel={() => setPendingSessionRevoke(null)}
                                            />
                                          </td>
                                        </tr>
                                      ) : null}
                                    </Fragment>
                                  ))}
                                </tbody>
                              </table>
                            )}
                          </div>
                        </td>
                      </tr>
                    ) : null}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}

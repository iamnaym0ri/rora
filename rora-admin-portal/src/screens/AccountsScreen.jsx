import { Fragment, useEffect, useMemo, useState } from "react";
import InlineStepUpPanel from "../components/InlineStepUpPanel.jsx";
import QrSecretPanel from "../components/QrSecretPanel.jsx";
import StatusBadge from "../components/StatusBadge.jsx";
import { api } from "../lib/api.js";
import { formatDateTime, normalizeAccountResetResult, parseDelimitedList, shortId } from "../lib/format.js";
import { usePortal } from "../portal/PortalContext.jsx";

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
  }, [activeTab]);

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

  async function runCreateAccount(payload, stepUpToken = "") {
    setCreateBusy(true);
    setError("");
    setNotice("");

    try {
      const response = await api.post("/accounts/create", {
        ...payload,
        stepUpToken: stepUpToken || undefined,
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
    } finally {
      setCreateBusy(false);
    }
  }

  function handleCreateSubmit(event) {
    event.preventDefault();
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

    if (payload.tier === "admin" && account?.tier === "root") {
      setStepUpRequest({
        kind: "create-admin",
        payload,
      });
      return;
    }

    runCreateAccount(payload);
  }

  async function handleSuspend(entry) {
    if (!window.confirm(`Suspend ${entry.username}?`)) return;

    setBusyAccountId(entry.id);
    setNotice("");
    setError("");

    try {
      await api.post(`/accounts/${entry.id}/suspend`, {});
      setNotice(`Account ${entry.username} suspended.`);
      await loadAccounts();
    } catch (actionError) {
      setError(actionError?.message || "Unable to suspend the account.");
    } finally {
      setBusyAccountId("");
    }
  }

  async function runRevoke(entry, stepUpToken = "") {
    setBusyAccountId(entry.id);
    setNotice("");
    setError("");

    try {
      await api.post(`/accounts/${entry.id}/revoke`, {
        stepUpToken: stepUpToken || undefined,
      });
      setNotice(`Account ${entry.username} revoked.`);
      setStepUpRequest(null);
      await loadAccounts();
    } catch (actionError) {
      setError(actionError?.message || "Unable to revoke the account.");
    } finally {
      setBusyAccountId("");
    }
  }

  async function handleResetSubmit(entry, event) {
    event.preventDefault();
    if (!resetDraft) return;

    setBusyAccountId(entry.id);
    setNotice("");
    setError("");

    try {
      const response = await api.post(`/accounts/${entry.id}/reset-credentials`, {
        newPassword: resetDraft.newPassword || undefined,
        resetTotp: resetDraft.resetTotp,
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
    } catch (actionError) {
      setError(actionError?.message || "Unable to reset credentials.");
    } finally {
      setBusyAccountId("");
    }
  }

  return (
    <section className="screen-panel">
      <div className="panel-header">
        <div>
          <p className="eyebrow">Privileged accounts</p>
          <h1>Account Management</h1>
        </div>
      </div>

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

            <label className="field">
              <span>Password</span>
              <input
                type="password"
                value={createForm.password}
                onChange={(event) => setCreateForm((current) => ({ ...current, password: event.target.value }))}
                required
              />
            </label>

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

          {stepUpRequest?.kind === "create-admin" ? (
            <InlineStepUpPanel
              title="Confirm admin account creation"
              description="Creating an Admin account requires step-up authentication."
              confirmLabel="Verify and create"
              onCancel={() => setStepUpRequest(null)}
              onSubmit={async (credentials) => {
                const stepUp = await api.post("/auth/step-up", credentials, { suppressUnauthorized: true });
                await runCreateAccount(stepUpRequest.payload, stepUp.stepUpToken);
              }}
            />
          ) : null}
        </form>
      ) : (
        <div className="empty-state">Root accounts are read-only in this UI. Creation is intentionally disabled.</div>
      )}

      {notice ? <div className="inline-success">{notice}</div> : null}
      {error ? <div className="inline-error">{error}</div> : null}

      <div className="table-shell">
        <div className="table-meta">
          <span>{loading ? "Loading privileged accounts…" : `${accounts.length} active accounts`}</span>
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
                      <td className="mono">{formatDateTime(entry.created_at)}</td>
                      <td className="mono">{formatDateTime(entry.last_login_at)}</td>
                      <td>
                        <div className="inline-actions inline-actions--wrap">
                          <button
                            type="button"
                            className="button button--warning"
                            onClick={() => handleSuspend(entry)}
                            disabled={isBusy || entry.id === account?.id}
                          >
                            Suspend
                          </button>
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

                              if (window.confirm(`Revoke ${entry.username}?`)) {
                                runRevoke(entry);
                              }
                            }}
                            disabled={isBusy || entry.id === account?.id}
                          >
                            Revoke
                          </button>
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
                            disabled={isBusy || entry.id === account?.id}
                          >
                            Reset credentials
                          </button>
                        </div>
                      </td>
                    </tr>

                    {stepUpVisible ? (
                      <tr>
                        <td colSpan={6}>
                          <InlineStepUpPanel
                            title={`Confirm revocation for ${entry.username}`}
                            description="Revoking an Admin account requires step-up authentication."
                            confirmLabel="Verify and revoke"
                            onCancel={() => setStepUpRequest(null)}
                            onSubmit={async (credentials) => {
                              const stepUp = await api.post("/auth/step-up", credentials, { suppressUnauthorized: true });
                              await runRevoke(entry, stepUp.stepUpToken);
                            }}
                          />
                        </td>
                      </tr>
                    ) : null}

                    {resetDraft?.accountId === entry.id ? (
                      <tr>
                        <td colSpan={6}>
                          <form className="form-panel form-panel--compact" onSubmit={(event) => handleResetSubmit(entry, event)}>
                            <div className="field-grid field-grid--two">
                              <label className="field">
                                <span>New password</span>
                                <input
                                  type="password"
                                  value={resetDraft.newPassword}
                                  onChange={(event) =>
                                    setResetDraft((current) => ({ ...current, newPassword: event.target.value }))
                                  }
                                />
                              </label>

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
                                {isBusy ? "Applying…" : "Apply reset"}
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

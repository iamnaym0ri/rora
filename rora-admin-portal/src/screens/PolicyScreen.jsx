import { useEffect, useMemo, useState } from "react";
import InlineStepUpPanel from "../components/InlineStepUpPanel.jsx";
import JsonBlock from "../components/JsonBlock.jsx";
import StatusBadge from "../components/StatusBadge.jsx";
import { api } from "../lib/api.js";
import { formatDateTime } from "../lib/format.js";
import { obtainExecutionIntent } from "../lib/stepUp.js";
import { usePortal } from "../portal/PortalContext.jsx";
import { checkDraftAgainstContract, diffAgainstActive, parseDraftConfig } from "../lib/policyDraft.js";

export default function PolicyScreen() {
  const { can } = usePortal();
  const [activePolicy, setActivePolicy] = useState(null);
  const [versions, setVersions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [expandedVersionId, setExpandedVersionId] = useState(0);
  const [showCreateEditor, setShowCreateEditor] = useState(false);
  const [createForm, setCreateForm] = useState({
    version: "",
    configText: "",
  });
  const [contract, setContract] = useState(null);
  const [draftErrors, setDraftErrors] = useState([]);
  const [stepUpRequest, setStepUpRequest] = useState(null);

  async function loadPolicy() {
    setLoading(true);
    setError("");

    try {
      const [activePayload, versionsPayload] = await Promise.all([
        api.get("/policy/active"),
        api.get("/policy/versions"),
      ]);

      setActivePolicy(activePayload?.policy || null);
      // F-24 — the field spec is the SERVER's, sent with the active policy, so
      // the editor validates against the same contract the route enforces.
      setContract(activePayload?.contract || null);
      setVersions(Array.isArray(versionsPayload?.versions) ? versionsPayload.versions : []);
    } catch (loadError) {
      setError(loadError?.message || "Unable to load policy data.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadPolicy();
  }, []);

  // F-32 — the curated preview used to sit directly above the full config, and
  // it was a strict subset of it: the same data printed twice. One inspectable
  // complete source now, and the DIFF carries the interpretation.
  const draft = useMemo(() => parseDraftConfig(createForm.configText), [createForm.configText]);
  const contractErrors = useMemo(
    () => (draft.ok ? checkDraftAgainstContract(draft.config, contract) : []),
    [draft, contract],
  );
  const draftDiff = useMemo(
    () => (draft.ok ? diffAgainstActive(activePolicy?.policy_config, draft.config, contract || {}) : null),
    [draft, activePolicy, contract],
  );
  const allDraftErrors = [...draft.errors, ...contractErrors, ...draftErrors];
  const draftReady = draft.ok && contractErrors.length === 0;

  function cloneActiveVersion() {
    if (!activePolicy?.policy_config) return;
    setDraftErrors([]);
    setCreateForm((current) => ({
      ...current,
      configText: JSON.stringify(activePolicy.policy_config, null, 2),
    }));
  }

  async function handleCreateStepUp(credentials) {
    if (!stepUpRequest?.payload) return;
    const approval = { typedAck: credentials.typedAck, reason: credentials.reason };
    const scope = { ...stepUpRequest.payload, approval };
    const intentToken = await obtainExecutionIntent({
      ...credentials,
      action: "create_policy_version",
      targetType: "policy",
      targetId: stepUpRequest.payload.version,
      scope,
    });
    try {
      await api.post("/policy/create", {
        ...stepUpRequest.payload,
        intentToken,
        reason: credentials.reason,
        typedAck: credentials.typedAck,
      });
    } catch (createError) {
      // The route validates independently; show its field errors rather than a
      // single opaque message.
      const serverErrors = createError?.payload?.errors;
      if (Array.isArray(serverErrors) && serverErrors.length) {
        setDraftErrors(serverErrors);
        setStepUpRequest(null);
      }
      throw createError;
    }
    setNotice(
      `Policy version ${stepUpRequest.payload.version} created. It is INACTIVE — `
      + "review the difference and activate it separately when you are ready.",
    );
    setStepUpRequest(null);
    setShowCreateEditor(false);
    await loadPolicy();
  }

  async function handleActivateStepUp(credentials) {
    if (!stepUpRequest?.policyId) return;
    const policyId = String(stepUpRequest.policyId);
    const approval = { typedAck: credentials.typedAck, reason: credentials.reason };
    const intentToken = await obtainExecutionIntent({
      ...credentials,
      action: "activate_policy",
      targetType: "policy",
      targetId: policyId,
      scope: { policyId, approval },
    });
    // F-24 — the activation states which active version the operator compared
    // against. If another Root activated something meanwhile, the server
    // refuses with the current difference instead of applying a decision made
    // against a basis that no longer exists.
    let response;
    try {
      response = await api.post(`/policy/${stepUpRequest.policyId}/activate`, {
        intentToken,
        reason: credentials.reason,
        typedAck: credentials.typedAck,
        expectedActivePolicyId: stepUpRequest.expectedActivePolicyId ?? null,
      });
    } catch (activateError) {
      if (activateError?.code === "comparison_basis_stale") {
        setStepUpRequest(null);
        await loadPolicy();
        setError(
          `${activateError.message} Now active: ${activateError.payload?.activeVersion || "unknown"}.`,
        );
      }
      throw activateError;
    }
    const changed = response?.appliedDiff?.entries?.length ?? 0;
    setNotice(
      `Policy version ${stepUpRequest.version} activated`
      + (changed ? `, changing ${changed} section${changed === 1 ? "" : "s"}.` : " with no effective change."),
    );
    setStepUpRequest(null);
    await loadPolicy();
  }

  function queueCreateRequest() {
    setError("");
    setNotice("");
    setDraftErrors([]);

    if (!createForm.version.trim()) {
      setDraftErrors([{ path: "version", message: "A version label is required, in the form 1.4.3." }]);
      return;
    }

    // F-24 — `JSON.parse(configText || "{}")` lived here. An untouched editor
    // became `{}`, which is not "no change": it discards every tuned value and
    // reverts the platform to compile-time defaults on activation. The draft is
    // now parsed and checked against the server's contract first, and the
    // server validates again before it creates anything.
    if (!draft.ok) { setDraftErrors(draft.errors); return; }
    if (contractErrors.length) { setDraftErrors(contractErrors); return; }

    setStepUpRequest({
      kind: "create",
      payload: {
        version: createForm.version.trim(),
        policyConfig: draft.config,
      },
    });
  }

  return (
    <section className="screen-panel">
      <div className="panel-header">
        <div>
          <p className="eyebrow">Moderation policy</p>
          <h1>Platform Policy</h1>
        </div>
      </div>

      {notice ? <div className="inline-success" role="status">{notice}</div> : null}
      {error ? <div className="inline-error" role="alert">{error}</div> : null}

      <div className="detail-layout">
        <div className="detail-panel">
          <div className="detail-panel__section">
            <h2>Active policy</h2>
            {loading && !activePolicy ? <div className="empty-state empty-state--compact">Loading active policy…</div> : null}
            {activePolicy ? (
              <>
                <div className="detail-meta-grid">
                  <div>
                    <span className="detail-meta-grid__label">Version</span>
                    <span>{activePolicy.version}</span>
                  </div>
                  <div>
                    <span className="detail-meta-grid__label">Activated</span>
                    <span>{formatDateTime(activePolicy.activated_at)}</span>
                  </div>
                  <div>
                    <span className="detail-meta-grid__label">Created</span>
                    <span>{formatDateTime(activePolicy.created_at)}</span>
                  </div>
                </div>
                <details className="policy-source">
                  <summary>Complete active configuration</summary>
                  <JsonBlock value={activePolicy.policy_config} emptyLabel="No policy config." />
                </details>
              </>
            ) : null}
          </div>

          {can("create_policy_version") ? (
            <div className="detail-panel__section">
              <div className="panel-header panel-header--compact">
                <div>
                  <h2>Create version</h2>
                  <p>New policy versions are created inactive and require step-up authentication.</p>
                </div>
                <button type="button" className="button button--accent" onClick={() => setShowCreateEditor((current) => !current)}>
                  {showCreateEditor ? "Hide editor" : "Create new version"}
                </button>
              </div>

              {showCreateEditor ? (
                <div className="form-panel form-panel--compact">
                  <label className="field">
                    <span>Version</span>
                    <input
                      type="text"
                      value={createForm.version}
                      onChange={(event) => setCreateForm((current) => ({ ...current, version: event.target.value }))}
                      placeholder="1.4.3"
                    />
                  </label>

                  <div className="inline-actions inline-actions--wrap">
                    {/* F-24 — a real value to edit. The old editor showed the
                        active config as a PLACEHOLDER, which looks pre-filled
                        and is not, and submitting it untouched created `{}`. */}
                    <button
                      type="button"
                      className="button button--secondary"
                      onClick={cloneActiveVersion}
                      disabled={!activePolicy?.policy_config}
                    >
                      Clone active version{activePolicy?.version ? ` (${activePolicy.version})` : ""}
                    </button>
                    <button
                      type="button"
                      className="button button--ghost"
                      onClick={() => { setCreateForm((current) => ({ ...current, configText: "" })); setDraftErrors([]); }}
                      disabled={!createForm.configText}
                    >
                      Clear editor
                    </button>
                  </div>

                  <label className="field">
                    <span>Policy config JSON</span>
                    <textarea
                      rows={16}
                      className="mono"
                      value={createForm.configText}
                      onChange={(event) => { setCreateForm((current) => ({ ...current, configText: event.target.value })); setDraftErrors([]); }}
                      placeholder='Empty. Use "Clone active version" to load the current configuration for editing.'
                      aria-invalid={allDraftErrors.length > 0}
                    />
                  </label>

                  {allDraftErrors.length ? (
                    <div className="inline-error" role="alert">
                      <strong>This draft was not accepted.</strong>
                      <ul className="policy-error-list">
                        {allDraftErrors.map((entry, index) => (
                          <li key={`${entry.path}-${index}`}>
                            <code>{entry.path}</code> — {entry.message}
                          </li>
                        ))}
                      </ul>
                    </div>
                  ) : null}

                  {draftReady && draftDiff ? (
                    draftDiff.changed ? (
                      <div className="policy-diff">
                        <h3>What activating this draft would change</h3>
                        <p className="screen-note">
                          Against the active version{activePolicy?.version ? ` ${activePolicy.version}` : ""}. Creating
                          the version does not activate it — that is a separate, separately authorised step.
                        </p>
                        <ul className="policy-diff__list">
                          {draftDiff.entries.map((entry) => (
                            <li key={entry.path} className={`policy-diff__entry policy-diff__entry--${entry.kind}`}>
                              <StatusBadge tone={entry.kind === "removed" ? "warning" : entry.kind === "added" ? "accent" : "neutral"}>
                                {entry.kind}
                              </StatusBadge>
                              <div>
                                <strong>{entry.label}</strong>
                                <div className="policy-diff__values">
                                  <span className="policy-diff__before">{entry.before}</span>
                                  <span aria-hidden="true"> → </span>
                                  <span className="policy-diff__after">{entry.after}</span>
                                </div>
                                {entry.kind === "removed" ? (
                                  <p className="screen-note">
                                    The active policy sets this and the draft does not, so activating reverts it to the
                                    compile-time default.
                                  </p>
                                ) : null}
                              </div>
                            </li>
                          ))}
                        </ul>
                      </div>
                    ) : (
                      <div className="inline-hint">
                        This draft is identical to the active configuration. Creating it is allowed — it records a
                        version — but activating it would change nothing.
                      </div>
                    )
                  ) : null}

                  <div className="inline-actions">
                    <button
                      type="button"
                      className="button button--accent"
                      onClick={queueCreateRequest}
                      disabled={!draftReady || !createForm.version.trim()}
                    >
                      Create inactive version
                    </button>
                  </div>
                </div>
              ) : null}

              {stepUpRequest?.kind === "create" ? (
                <InlineStepUpPanel
                  title="Confirm policy version creation"
                  description="Creating a policy version requires step-up authentication."
                  confirmLabel="Verify and create"
                  reasonLabel="Reason"
                  reasonPlaceholder="e.g. moderation threshold update"
                  reasonRequired
                  typedAckLabel="Type CREATE POLICY"
                  typedAckExpected="CREATE POLICY"
                  onCancel={() => setStepUpRequest(null)}
                  onSubmit={handleCreateStepUp}
                />
              ) : null}
            </div>
          ) : null}
        </div>

        <div className="detail-panel detail-panel--rail">
          <div className="detail-panel__section">
            <h2>Version history</h2>
            {!versions.length && !loading ? <div className="empty-state empty-state--compact">No policy versions available.</div> : null}
            <div className="list-column">
              {versions.map((version) => {
                const activatePromptVisible = stepUpRequest?.kind === "activate" && stepUpRequest.policyId === version.id;

                return (
                  <div key={version.id} className="list-card">
                    <div className="list-card__header">
                      <div className="stacked-cell">
                        <strong>{version.version}</strong>
                        <span className="mono">{formatDateTime(version.created_at)}</span>
                      </div>
                      <StatusBadge tone={version.is_active ? "accent" : "neutral"}>
                        {version.is_active ? "Active" : "Inactive"}
                      </StatusBadge>
                    </div>

                    <div className="inline-actions">
                      <button
                        type="button"
                        className="button button--ghost"
                        onClick={() => setExpandedVersionId((current) => (current === version.id ? 0 : version.id))}
                      >
                        {expandedVersionId === version.id ? "Hide config" : "Show config"}
                      </button>
                      {!version.is_active && can("activate_policy") ? (
                        <button
                          type="button"
                          className="button button--accent"
                          onClick={() =>
                            setStepUpRequest({
                              kind: "activate",
                              policyId: version.id,
                              version: version.version,
                              expectedActivePolicyId: activePolicy?.id ?? null,
                            })
                          }
                        >
                          Activate
                        </button>
                      ) : null}
                    </div>

                    {expandedVersionId === version.id ? <JsonBlock value={version.policy_config} emptyLabel="No policy config." /> : null}

                    {activatePromptVisible ? (
                      <InlineStepUpPanel
                        title={`Activate ${version.version}`}
                        description="Activating a policy version requires step-up authentication."
                        confirmLabel="Verify and activate"
                        reasonLabel="Reason"
                        reasonPlaceholder="e.g. approved policy rollout"
                        reasonRequired
                        typedAckLabel="Type ACTIVATE POLICY"
                        typedAckExpected="ACTIVATE POLICY"
                        onCancel={() => setStepUpRequest(null)}
                        onSubmit={handleActivateStepUp}
                      />
                    ) : null}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

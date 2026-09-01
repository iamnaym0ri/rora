import { useEffect, useMemo, useState } from "react";
import InlineStepUpPanel from "../components/InlineStepUpPanel.jsx";
import JsonBlock from "../components/JsonBlock.jsx";
import StatusBadge from "../components/StatusBadge.jsx";
import { api } from "../lib/api.js";
import { formatDateTime } from "../lib/format.js";
import { obtainExecutionIntent } from "../lib/stepUp.js";
import { usePortal } from "../portal/PortalContext.jsx";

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

  const activeConfigPreview = useMemo(() => {
    if (!activePolicy?.policy_config) return null;

    return {
      version: activePolicy.version,
      autoFlagThresholds: activePolicy.policy_config.autoFlagThresholds,
      autoQuarantineThresholds: activePolicy.policy_config.autoQuarantineThresholds,
      rateLimits: activePolicy.policy_config.rateLimits,
    };
  }, [activePolicy]);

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
    await api.post("/policy/create", {
      ...stepUpRequest.payload,
      intentToken,
      reason: credentials.reason,
      typedAck: credentials.typedAck,
    });
    setNotice(`Policy version ${stepUpRequest.payload.version} created.`);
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
    await api.post(`/policy/${stepUpRequest.policyId}/activate`, {
      intentToken,
      reason: credentials.reason,
      typedAck: credentials.typedAck,
    });
    setNotice(`Policy version ${stepUpRequest.version} activated.`);
    setStepUpRequest(null);
    await loadPolicy();
  }

  function queueCreateRequest() {
    setError("");
    setNotice("");

    if (!createForm.version.trim()) {
      setError("Version is required.");
      return;
    }

    let parsedConfig = null;
    try {
      parsedConfig = JSON.parse(createForm.configText || "{}");
    } catch {
      setError("Policy config must be valid JSON.");
      return;
    }

    setStepUpRequest({
      kind: "create",
      payload: {
        version: createForm.version.trim(),
        policyConfig: parsedConfig,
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

      {notice ? <div className="inline-success">{notice}</div> : null}
      {error ? <div className="inline-error">{error}</div> : null}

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
                <JsonBlock value={activeConfigPreview} emptyLabel="No active policy config." />
                <JsonBlock value={activePolicy.policy_config} emptyLabel="No policy config." />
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
                    />
                  </label>

                  <label className="field">
                    <span>Policy config JSON</span>
                    <textarea
                      rows={16}
                      value={createForm.configText}
                      onChange={(event) => setCreateForm((current) => ({ ...current, configText: event.target.value }))}
                      placeholder={JSON.stringify(activePolicy?.policy_config || {}, null, 2)}
                    />
                  </label>

                  <div className="inline-actions">
                    <button type="button" className="button button--accent" onClick={queueCreateRequest}>
                      Verify and create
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

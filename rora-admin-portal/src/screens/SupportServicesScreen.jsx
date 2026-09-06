import { useEffect, useMemo, useState } from "react";
import StatusBadge from "../components/StatusBadge.jsx";
import { api } from "../lib/api.js";
import { formatDateTime } from "../lib/format.js";

const IMPLEMENTATION_TONES = {
  active: "accent",
  partial: "warning",
  future: "neutral",
  unavailable: "danger",
};

const SERVICE_STATE_TONES = {
  enabled: "accent",
  disabled: "neutral",
  degraded: "warning",
  future: "neutral",
  unavailable: "danger",
};

function formatLabel(value) {
  return String(value || "unknown").replaceAll("_", " ");
}

function formatCount(value) {
  if (value == null) return "—";
  const next = Number(value);
  return Number.isFinite(next) ? next.toLocaleString() : "—";
}

function countsLabel(counts) {
  if (!counts || counts.available === false) return "Unavailable";
  return `${formatCount(counts.attachedTotal)} / ${formatCount(counts.totalVerses)}`;
}

function policyStoreTone(policyStore) {
  if (!policyStore) return "warning";
  return policyStore.available === false ? "danger" : "accent";
}

function policyStoreLabel(policyStore) {
  if (!policyStore) return "Unknown";
  if (policyStore.available === false) return `Unavailable: ${policyStore.source || "fallback"}`;
  return "Durable store";
}

function Badge({ value, tones = {}, fallback = "neutral" }) {
  const safeValue = String(value || "unknown");
  return <StatusBadge tone={tones[safeValue] || fallback}>{formatLabel(safeValue)}</StatusBadge>;
}

function DetailRow({ label, value, className = "" }) {
  return (
    <div className={className}>
      <span className="detail-meta-grid__label">{label}</span>
      <span>{value || "—"}</span>
    </div>
  );
}

function StringList({ title, values }) {
  const items = Array.isArray(values) ? values.filter(Boolean) : [];
  return (
    <div>
      <span className="detail-meta-grid__label">{title}</span>
      {items.length ? (
        <ul className="support-service-list">
          {items.map((item, index) => <li key={`${title}-${index}`}>{item}</li>)}
        </ul>
      ) : (
        <span>—</span>
      )}
    </div>
  );
}

export default function SupportServicesScreen() {
  const [snapshot, setSnapshot] = useState(null);
  const [selectedId, setSelectedId] = useState("");
  const [detail, setDetail] = useState(null);
  const [draft, setDraft] = useState({ platformEnabled: true, note: "" });
  const [loading, setLoading] = useState(true);
  const [detailLoading, setDetailLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [detailError, setDetailError] = useState("");

  const services = useMemo(
    () => (Array.isArray(snapshot?.services) ? snapshot.services : []),
    [snapshot],
  );
  const selectedListItem = useMemo(
    () => services.find((service) => service.id === selectedId) || null,
    [selectedId, services],
  );

  async function load({ preserveSelection = true } = {}) {
    setLoading(true);
    setError("");
    try {
      const payload = await api.get("/support-services");
      const nextServices = Array.isArray(payload?.services) ? payload.services : [];
      setSnapshot(payload || null);
      setSelectedId((current) => {
        if (preserveSelection && current && nextServices.some((service) => service.id === current)) return current;
        return nextServices[0]?.id || "";
      });
    } catch (err) {
      setError(err?.message || "Unable to load support services.");
      setSnapshot(null);
      setSelectedId("");
    } finally {
      setLoading(false);
    }
  }

  async function loadDetail(id) {
    if (!id) {
      setDetail(null);
      return;
    }
    setDetailLoading(true);
    setDetailError("");
    try {
      const payload = await api.get(`/support-services/${encodeURIComponent(id)}`);
      setDetail(payload || null);
      setDraft({
        platformEnabled: payload?.policy?.platformEnabled !== false,
        note: payload?.policy?.note || "",
      });
    } catch (err) {
      setDetailError(err?.message || "Unable to load support service detail.");
      setDetail(null);
    } finally {
      setDetailLoading(false);
    }
  }

  useEffect(() => { load({ preserveSelection: false }); }, []);

  useEffect(() => {
    if (selectedId) void loadDetail(selectedId);
  }, [selectedId]);

  async function savePolicy() {
    if (!selectedId) return;
    setSaving(true);
    setNotice("");
    setDetailError("");
    try {
      const patch = { note: draft.note };
      if (detailService?.runtimeControllable) patch.platformEnabled = draft.platformEnabled === true;
      await api.patch(`/support-services/${encodeURIComponent(selectedId)}/policy`, patch);
      setNotice(`Policy updated for ${selectedListItem?.label || selectedId}.`);
      await load({ preserveSelection: true });
      await loadDetail(selectedId);
    } catch (err) {
      setDetailError(err?.message || "Unable to update service policy.");
    } finally {
      setSaving(false);
    }
  }

  const countsSummary = snapshot?.countsSummary || {};
  const policyStore = detail?.policyStore || snapshot?.policyStore || null;
  const detailService = detail?.service || selectedListItem || null;
  const detailPolicy = detail?.policy || detailService?.policy || {};
  const detailCounts = detail?.verseCounts || detailService?.verseCounts || null;

  return (
    <section className="screen-panel">
      <div className="panel-header">
        <div>
          <p className="eyebrow">Rora platform support</p>
          <h1>Support Services</h1>
        </div>
        <button type="button" className="button button--ghost" onClick={() => load({ preserveSelection: true })} disabled={loading}>
          {loading ? "Refreshing…" : "Refresh"}
        </button>
      </div>

      <div className={policyStore?.available === false ? "inline-error" : "inline-hint"}>
        Support policy overlays are persisted in the production database. Current store: {policyStoreLabel(policyStore)}
        {policyStore?.available === false && policyStore.reason ? ` — ${policyStore.reason}` : "."}
      </div>

      {notice ? <div className="inline-success" role="status">{notice}</div> : null}
      {error ? <div className="inline-error" role="alert">{error}</div> : null}
      {loading && !snapshot ? <div className="empty-state">Loading support services…</div> : null}

      {snapshot ? (
        <div className="detail-layout">
          <div className="detail-panel">
            <div className="detail-panel__section">
              <div className="panel-header panel-header--compact">
                <div>
                  <h2>Catalog overview</h2>
                  <p className="screen-note">Every platform service is shown with its current policy overlay and honest verse-count state.</p>
                </div>
                <div className="panel-summary">
                  <div className="panel-summary__item">
                    <span>Total</span>
                    <strong>{formatCount(snapshot?.counts?.total)}</strong>
                  </div>
                  <div className="panel-summary__item">
                    <span>Enabled</span>
                    <strong>{formatCount(snapshot?.counts?.platformEnabled)}</strong>
                  </div>
                  <div className="panel-summary__item">
                    <span>Disabled</span>
                    <strong>{formatCount(snapshot?.counts?.platformDisabled)}</strong>
                  </div>
                </div>
              </div>

              <div className="detail-meta-grid support-count-summary">
                <DetailRow label="Policy store" value={<StatusBadge tone={policyStoreTone(policyStore)}>{policyStoreLabel(policyStore)}</StatusBadge>} />
                <DetailRow label="Policy source" value={formatLabel(policyStore?.source)} />
                <DetailRow label="Counts available" value={<StatusBadge tone={countsSummary.available ? "accent" : "warning"}>{countsSummary.available ? "Available" : "Unavailable"}</StatusBadge>} />
                <DetailRow label="Verses" value={formatCount(countsSummary.totalVerses)} />
                <DetailRow label="Self-verses" value={formatCount(countsSummary.totalSelfVerse)} />
                <DetailRow label="Predefined" value={formatCount(countsSummary.totalPredefined)} />
              </div>

              {/* R2 / F-35 — Mode and Authority moved OUT of the master and
                  into the rail, which already shows both. They are not what an
                  operator scans to choose a row, and keeping them here forced a
                  1,088px table into a 642px column with three columns
                  permanently off screen. */}
              <div className="table-scroll" data-rows style={{ "--table-rows": 10 }}>
                <table className="data-table support-services-table">
                  <thead>
                    <tr>
                      <th>Service</th>
                      <th>State</th>
                      <th>Implementation</th>
                      <th>Attached</th>
                    </tr>
                  </thead>
                  <tbody>
                    {!services.length ? (
                      <tr><td colSpan={4}><div className="empty-state empty-state--compact">No support services returned.</div></td></tr>
                    ) : null}
                    {services.map((service) => {
                      const countsUnavailable = service.verseCounts?.available === false;
                      return (
                        <tr
                          key={service.id}
                          className={`data-table__interactive-row${selectedId === service.id ? " is-selected" : ""}`}
                          onClick={() => setSelectedId(service.id)}
                        >
                          <td>
                            <div className="stacked-cell">
                              <strong>{service.label}</strong>
                              <span className="mono">{service.id}</span>
                            </div>
                          </td>
                          <td>
                            <div className="stacked-cell">
                              <Badge value={service.serviceState} tones={SERVICE_STATE_TONES} />
                              {service.policy?.platformEnabled === false ? <StatusBadge tone="danger">Platform disabled</StatusBadge> : null}
                            </div>
                          </td>
                          <td><Badge value={service.implementationStatus} tones={IMPLEMENTATION_TONES} /></td>
                          <td title={countsUnavailable ? service.verseCounts?.reason || "" : ""}>
                            <div className="stacked-cell">
                              <span>{countsLabel(service.verseCounts)}</span>
                              <span className="muted">self {formatCount(service.verseCounts?.attachedSelfVerse)} · pre {formatCount(service.verseCounts?.attachedPredefined)}</span>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          <aside className="detail-panel detail-panel--rail">
            <div className="detail-panel__section">
              <div className="panel-header panel-header--compact">
                <div>
                  <h2>{detailService?.label || "Service detail"}</h2>
                  <p className="screen-note">{detailService?.description || "Select a support service to inspect policy and failure modes."}</p>
                </div>
                {detailLoading ? <StatusBadge tone="neutral">Loading</StatusBadge> : null}
              </div>

              {detailError ? <div className="inline-error" role="alert">{detailError}</div> : null}

              {detailService ? (
                <>
                  <div className="detail-meta-grid">
                    <DetailRow label="Service state" value={<Badge value={detailService.serviceState || selectedListItem?.serviceState} tones={SERVICE_STATE_TONES} />} />
                    <DetailRow label="Implementation" value={<Badge value={detailService.implementationStatus} tones={IMPLEMENTATION_TONES} />} />
                    <DetailRow label="Runtime effect" value={<StatusBadge tone={detailService.runtimeControllable ? "accent" : "warning"}>{formatLabel(detailService.runtimeEffect)}</StatusBadge>} />
                    <DetailRow label="Runtime evidence" value={detailService.runtimeEvidence ? <span className="mono">{detailService.runtimeEvidence}</span> : "No runtime consumer verified"} className="support-detail-wide" />
                    <DetailRow label="Owner interaction" value={formatLabel(detailService.ownerInteraction)} />
                    <DetailRow label="Admin interaction" value={formatLabel(detailService.adminInteraction)} />
                    <DetailRow label="Mode" value={formatLabel(detailService.mode)} />
                    <DetailRow label="Authority" value={formatLabel(detailService.roraAuthority)} />
                    <DetailRow label="Attached counts" value={countsLabel(detailCounts)} />
                    <DetailRow label="Counts detail" value={`self ${formatCount(detailCounts?.attachedSelfVerse)} · predefined ${formatCount(detailCounts?.attachedPredefined)}`} />
                    <DetailRow label="Backing file" value={<span className="mono">{detailService.backingFile || "—"}</span>} className="support-detail-wide" />
                    <DetailRow label="Persisted policy" value={<StatusBadge tone={policyStoreTone(policyStore)}>{policyStoreLabel(policyStore)}</StatusBadge>} />
                    <DetailRow label="Policy source" value={formatLabel(policyStore?.source)} />
                    <DetailRow label="Policy note" value={detailPolicy.note || "None"} className="support-detail-wide" />
                    <DetailRow label="Updated" value={formatDateTime(detailPolicy.updatedAt)} />
                    <DetailRow label="Updated by" value={detailPolicy.updatedBy || "—"} />
                  </div>

                  <div>
                    <span className="detail-meta-grid__label">Permission scopes</span>
                    <div className="tag-list">
                      {(detailService.permissionScopes || []).map((scope) => (
                        <StatusBadge key={scope} tone="neutral" mono>{scope}</StatusBadge>
                      ))}
                      {!detailService.permissionScopes?.length ? <span>—</span> : null}
                    </div>
                  </div>

                  <StringList title="Current limitations" values={detailService.currentLimitations} />
                  <StringList title="Failure modes" values={detailService.failureModes} />

                  <div className="form-panel form-panel--compact support-policy-form">
                    <h3>Policy overlay</h3>
                    <p className="screen-note">{detailService.runtimeMessage}</p>
                    <label className="field">
                      <span>Platform enabled</span>
                      <select
                        value={draft.platformEnabled ? "true" : "false"}
                        onChange={(event) => setDraft((current) => ({ ...current, platformEnabled: event.target.value === "true" }))}
                        disabled={saving || !detailService.runtimeControllable}
                      >
                        <option value="true">Enabled</option>
                        <option value="false">Disabled</option>
                      </select>
                      {!detailService.runtimeControllable ? <span className="screen-note">Availability is read-only because this catalog policy has no verified runtime consumer.</span> : null}
                    </label>
                    <label className="field">
                      <span>Admin note</span>
                      <textarea
                        rows={4}
                        value={draft.note}
                        maxLength={500}
                        onChange={(event) => setDraft((current) => ({ ...current, note: event.target.value }))}
                        placeholder="Optional platform note"
                        disabled={saving}
                      />
                    </label>
                    <div className="inline-actions">
                      <button type="button" className="button button--accent" onClick={savePolicy} disabled={saving || detailLoading}>
                        {saving ? "Saving…" : "Save policy"}
                      </button>
                      <button
                        type="button"
                        className="button button--ghost"
                        onClick={() => setDraft({ platformEnabled: detailPolicy.platformEnabled !== false, note: detailPolicy.note || "" })}
                        disabled={saving || detailLoading}
                      >
                        Reset draft
                      </button>
                    </div>
                  </div>
                </>
              ) : (
                <div className="empty-state empty-state--compact">No service selected.</div>
              )}
            </div>
          </aside>
        </div>
      ) : null}
    </section>
  );
}

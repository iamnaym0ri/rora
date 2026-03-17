import { useEffect, useMemo, useState } from "react";
import { useLocation, useParams } from "react-router-dom";
import ReasonCodeField from "../components/ReasonCodeField.jsx";
import StatusBadge from "../components/StatusBadge.jsx";
import { api } from "../lib/api.js";
import { formatCount, formatDateTime, formatReasonCode, formatStatusLabel, formatSubjectType } from "../lib/format.js";
import { usePortal } from "../portal/PortalContext.jsx";

const USER_TABS = ["moderation", "restrictions", "bans", "appeals"];

function banTone(isBanned) {
  return isBanned ? "danger" : "accent";
}

export default function UserDetailScreen() {
  const { userId } = useParams();
  const location = useLocation();
  const { can } = usePortal();
  const [detail, setDetail] = useState(null);
  const [activeTab, setActiveTab] = useState("moderation");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState("");
  const [restrictionOpen, setRestrictionOpen] = useState(false);
  const [banOpen, setBanOpen] = useState(false);
  const [restrictionHours, setRestrictionHours] = useState("24");
  const [restrictionReasons, setRestrictionReasons] = useState([]);
  const [banReason, setBanReason] = useState([]);

  async function loadDetail() {
    setLoading(true);
    setError("");

    try {
      const payload = await api.get(`/users/${userId}/detail`);
      setDetail(payload);
    } catch (loadError) {
      setError(loadError?.message || "Unable to load user detail.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadDetail();
  }, [userId]);

  const user = detail?.user || location.state?.user || null;
  const moderationHistory = detail?.moderationHistory || [];
  const appealHistory = detail?.appealHistory || [];
  const canLongRestrict = can("temp_restrict_user_long");
  const canRestrict = can("temp_restrict_user_short") || canLongRestrict;
  const restrictionHistory = useMemo(() => {
    return moderationHistory.filter((entry) => String(entry.event_type || "").toLowerCase().includes("restrict"));
  }, [moderationHistory]);
  const banHistory = useMemo(() => {
    return moderationHistory.filter((entry) => String(entry.event_type || "").toLowerCase().includes("ban"));
  }, [moderationHistory]);

  async function runAction(actionKey, request) {
    setBusy(actionKey);
    setError("");
    setNotice("");

    try {
      await request();
      await loadDetail();
      setRestrictionOpen(false);
      setBanOpen(false);
      setRestrictionReasons([]);
      setBanReason([]);
      setNotice("User action applied.");
    } catch (actionError) {
      setError(actionError?.message || "Unable to update the user.");
    } finally {
      setBusy("");
    }
  }

  if (loading) {
    return <section className="screen-panel"><div className="empty-state">Loading user detail…</div></section>;
  }

  if (!user || error) {
    return <section className="screen-panel">{error ? <div className="inline-error">{error}</div> : <div className="empty-state">User not found.</div>}</section>;
  }

  return (
    <section className="screen-panel">
      <div className="panel-header">
        <div>
          <p className="eyebrow">User history</p>
          <h1>@{user.username}</h1>
        </div>
      </div>

      {notice ? <div className="inline-success">{notice}</div> : null}
      {error ? <div className="inline-error">{error}</div> : null}

      <div className="detail-layout">
        <div className="detail-panel">
          <div className="detail-panel__section">
            <div className="detail-meta-grid">
              <div>
                <span className="detail-meta-grid__label">User ID</span>
                <span className="mono">{user.user_id}</span>
              </div>
              <div>
                <span className="detail-meta-grid__label">Join date</span>
                <span className="mono">{formatDateTime(user.created_at)}</span>
              </div>
              <div>
                <span className="detail-meta-grid__label">Ban status</span>
                <StatusBadge tone={banTone(user.is_banned)}>{user.is_banned ? "Banned" : "Active"}</StatusBadge>
              </div>
              <div>
                <span className="detail-meta-grid__label">Removed content</span>
                <span>{formatCount(detail?.removedContentCount)}</span>
              </div>
              <div>
                <span className="detail-meta-grid__label">Active reports</span>
                <span>{formatCount(location.state?.user?.active_reports_against)}</span>
              </div>
            </div>
          </div>

          {(canRestrict || can("ban_user") || can("lift_own_ban") || can("lift_any_ban")) ? (
            <div className="detail-panel__section">
              <h2>Action bar</h2>
              <div className="inline-actions">
                {canRestrict ? (
                  <button type="button" className="button button--ghost" onClick={() => setRestrictionOpen((current) => !current)}>
                    Temp restrict
                  </button>
                ) : null}
                {can("ban_user") ? (
                  <button type="button" className="button button--danger" onClick={() => setBanOpen((current) => !current)} disabled={user.is_banned}>
                    Permanent ban
                  </button>
                ) : null}
                {(can("lift_own_ban") || can("lift_any_ban")) ? (
                  <button
                    type="button"
                    className="button button--accent"
                    onClick={() => runAction("lift-ban", () => api.post(`/users/${userId}/lift-ban`, {}))}
                    disabled={busy === "lift-ban" || !user.is_banned}
                  >
                    {busy === "lift-ban" ? "Lifting…" : "Lift ban"}
                  </button>
                ) : null}
              </div>

              {restrictionOpen ? (
                <div className="inline-confirm">
                  <div className="field-grid field-grid--two">
                    <label className="field">
                      <span>Duration (hours)</span>
                      <input
                        type="number"
                        min="1"
                        max={canLongRestrict ? "720" : "24"}
                        value={restrictionHours}
                        onChange={(event) => setRestrictionHours(event.target.value)}
                      />
                    </label>
                  </div>
                  <ReasonCodeField value={restrictionReasons} onChange={setRestrictionReasons} required />
                  <div className="inline-actions">
                    <button
                      type="button"
                      className="button button--accent"
                      onClick={() => runAction("restrict", () => api.post(`/users/${userId}/restrict`, { duration: restrictionHours, restrictions: { reasons: restrictionReasons } }))}
                      disabled={busy === "restrict" || !restrictionReasons.length}
                    >
                      {busy === "restrict" ? "Applying…" : "Confirm restriction"}
                    </button>
                    <button type="button" className="button button--ghost" onClick={() => setRestrictionOpen(false)} disabled={busy === "restrict"}>
                      Cancel
                    </button>
                  </div>
                </div>
              ) : null}

              {banOpen ? (
                <div className="inline-confirm">
                  <ReasonCodeField value={banReason} onChange={setBanReason} required />
                  <div className="inline-actions">
                    <button
                      type="button"
                      className="button button--danger"
                      onClick={() => runAction("ban", () => api.post(`/users/${userId}/ban`, { reason: banReason[0] || "other" }))}
                      disabled={busy === "ban" || !banReason.length}
                    >
                      {busy === "ban" ? "Banning…" : "Confirm ban"}
                    </button>
                    <button type="button" className="button button--ghost" onClick={() => setBanOpen(false)} disabled={busy === "ban"}>
                      Cancel
                    </button>
                  </div>
                </div>
              ) : null}
            </div>
          ) : null}
        </div>

        <div className="detail-panel detail-panel--rail">
          <div className="tabs tabs--stacked">
            {USER_TABS.map((tab) => (
              <button key={tab} type="button" className={`tab${activeTab === tab ? " tab--active" : ""}`} onClick={() => setActiveTab(tab)}>
                {tab}
              </button>
            ))}
          </div>

          {activeTab === "moderation" ? (
            <div className="detail-panel__section">
              <h2>Moderation history</h2>
              {!moderationHistory.length ? <div className="empty-state empty-state--compact">No moderation events available for this user.</div> : null}
              <div className="list-column">
                {moderationHistory.map((event) => (
                  <div key={event.id} className="list-card">
                    <div className="list-card__header">
                      <StatusBadge tone="neutral">{event.event_type}</StatusBadge>
                      <span className="mono">{formatDateTime(event.created_at)}</span>
                    </div>
                    <div className="tag-list">
                      {event.subject_type ? <StatusBadge tone="neutral">{formatSubjectType(event.subject_type)}</StatusBadge> : null}
                      {(event.reason_codes || []).map((reasonCode) => (
                        <StatusBadge key={reasonCode} tone="neutral">{formatReasonCode(reasonCode)}</StatusBadge>
                      ))}
                    </div>
                    <p className="muted">Actor tier: {event.actor_tier || "unknown"}</p>
                  </div>
                ))}
              </div>
            </div>
          ) : null}

          {activeTab === "restrictions" ? (
            <div className="detail-panel__section">
              <h2>Restrictions</h2>
              {restrictionHistory.length ? (
                <div className="list-column">
                  {restrictionHistory.map((entry) => (
                    <div key={entry.id} className="list-card">
                      <div className="list-card__header">
                        <StatusBadge tone="warning">{entry.event_type}</StatusBadge>
                        <span className="mono">{formatDateTime(entry.created_at)}</span>
                      </div>
                      <JsonRestriction entry={entry} />
                    </div>
                  ))}
                </div>
              ) : (
                <div className="empty-state empty-state--compact">Restriction history is not available from the current backend detail payload.</div>
              )}
            </div>
          ) : null}

          {activeTab === "bans" ? (
            <div className="detail-panel__section">
              <h2>Bans</h2>
              {banHistory.length ? (
                <div className="list-column">
                  {banHistory.map((entry) => (
                    <div key={entry.id} className="list-card">
                      <div className="list-card__header">
                        <StatusBadge tone="danger">{entry.event_type}</StatusBadge>
                        <span className="mono">{formatDateTime(entry.created_at)}</span>
                      </div>
                      <p>{entry.notes || "No notes available."}</p>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="list-card">
                  <div className="list-card__header">
                    <StatusBadge tone={banTone(user.is_banned)}>{user.is_banned ? "Currently banned" : "No active ban"}</StatusBadge>
                    <span className="mono">{formatDateTime(detail?.user?.created_at)}</span>
                  </div>
                  <p>{user.is_banned ? "This user currently has an active ban." : "No ban history is available from the current detail payload."}</p>
                </div>
              )}
            </div>
          ) : null}

          {activeTab === "appeals" ? (
            <div className="detail-panel__section">
              <h2>Appeals</h2>
              {!appealHistory.length ? <div className="empty-state empty-state--compact">No appeals submitted by this user.</div> : null}
              <div className="list-column">
                {appealHistory.map((appeal) => (
                  <div key={appeal.id} className="list-card">
                    <div className="list-card__header">
                      <StatusBadge tone="neutral">{formatStatusLabel(appeal.status)}</StatusBadge>
                      <span className="mono">{formatDateTime(appeal.created_at)}</span>
                    </div>
                    <p className="mono">{appeal.subject_type}:{appeal.subject_id}</p>
                    <p>{appeal.review_notes || appeal.appellant_statement}</p>
                  </div>
                ))}
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </section>
  );
}

function JsonRestriction({ entry }) {
  const payload = entry?.payload || {};
  return (
    <div className="detail-meta-grid">
      <div>
        <span className="detail-meta-grid__label">Duration</span>
        <span>{payload.durationHours || "—"}h</span>
      </div>
      <div>
        <span className="detail-meta-grid__label">Reason</span>
        <span>{Array.isArray(payload?.restrictions?.reasons) && payload.restrictions.reasons.length ? payload.restrictions.reasons.map(formatReasonCode).join(", ") : "—"}</span>
      </div>
    </div>
  );
}

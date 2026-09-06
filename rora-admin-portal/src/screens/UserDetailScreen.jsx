import { useEffect, useMemo, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import InlineStepUpPanel from "../components/InlineStepUpPanel.jsx";
import ReasonCodeField from "../components/ReasonCodeField.jsx";
import StatusBadge from "../components/StatusBadge.jsx";
import { api } from "../lib/api.js";
import PortalTime from "../components/PortalTime.jsx";
import ConfirmDialog from "../components/ConfirmDialog.jsx";
import { describeCount, formatDateTime, formatReasonCode, formatStatusLabel, formatSubjectType } from "../lib/format.js";
import { obtainExecutionIntent } from "../lib/stepUp.js";
import { usePortal } from "../portal/PortalContext.jsx";
import PageHeading from "../components/PageHeading.jsx";

const USER_TABS = ["moderation", "restrictions", "bans", "appeals", "notes"];
const ERASE_CONFIRM_TEXT = "ERASE ACCOUNT";
const PURGE_CONFIRM_TEXT = "PURGE RECORDS";

function banTone(isBanned) {
  return isBanned ? "danger" : "accent";
}

export default function UserDetailScreen() {
  const { userId } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const { can } = usePortal();
  const [detail, setDetail] = useState(null);
  const [activeTab, setActiveTab] = useState("moderation");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState("");
  const [restrictionOpen, setRestrictionOpen] = useState(false);
  const [banOpen, setBanOpen] = useState(false);
  const [eraseOpen, setEraseOpen] = useState(false);
  const [eraseConfirm, setEraseConfirm] = useState("");
  const [eraseStepUpOpen, setEraseStepUpOpen] = useState(false);
  const [accountErased, setAccountErased] = useState(false);
  const [purgeOpen, setPurgeOpen] = useState(false);
  const [purgeConfirm, setPurgeConfirm] = useState("");
  const [purgeStepUpOpen, setPurgeStepUpOpen] = useState(false);
  const [restrictionHours, setRestrictionHours] = useState("24");
  const [restrictionReasons, setRestrictionReasons] = useState([]);
  // CLOSURE PHASE — `moderated_subject_mutation` requires a stated reason. The
  // reason CODES above are a taxonomy; this is the sentence a reviewer reads
  // six months later, and the server refuses the operation without it.
  const [restrictionNote, setRestrictionNote] = useState("");
  const [banReason, setBanReason] = useState([]);
  const [suspendOpen, setSuspendOpen] = useState(false);
  const [suspendDays, setSuspendDays] = useState("7");
  const [suspendReason, setSuspendReason] = useState([]);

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
  const removedContent = describeCount(detail?.removedContentCount);
  const activeReports = describeCount(detail?.activeReportsAgainst);
  const canLongRestrict = can("temp_restrict_user_long");
  const canRestrict = can("temp_restrict_user_short") || canLongRestrict;
  // R3 / F-27 — the server answers this with a real query over the restriction
  // event types. `null` means it could not be read; an empty array means there
  // are none. The old client-side substring filter over the generic event list
  // could not tell those apart, and matched "unrestricted" as well.
  const restrictionHistory = detail?.restrictionHistory ?? null;
  const restrictionHistoryUnavailable = Boolean(detail) && restrictionHistory === null;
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
      setSuspendOpen(false);
      setBanOpen(false);
      setEraseOpen(false);
      setEraseConfirm("");
      setEraseStepUpOpen(false);
      setPurgeStepUpOpen(false);
      setRestrictionReasons([]);
      setSuspendReason([]);
      setBanReason([]);
      setNotice("User action applied.");
    } catch (actionError) {
      setError(actionError?.message || "Unable to update the user.");
    } finally {
      setBusy("");
    }
  }

  async function eraseAccount({ password, totpCode, reason, typedAck }) {
    setBusy("erase");
    setError("");
    setNotice("");
    try {
      const numericUserId = Number.parseInt(userId, 10);
      const approval = { typedAck, reason };
      const intentToken = await obtainExecutionIntent({
        password, totpCode,
        action: "erase_user",
        targetType: "user",
        targetId: String(numericUserId),
        scope: { userId: numericUserId, mode: "erase", approval },
      });
      await api.post(`/users/${userId}/erase`, { intentToken, reason, typedAck });
      setNotice("Account permanently erased. Moderation records preserved.");
      setEraseOpen(false);
      setEraseConfirm("");
      setEraseStepUpOpen(false);
      setAccountErased(true);
    } catch (actionError) {
      setError(actionError?.message || "Unable to erase account.");
      throw actionError;
    } finally {
      setBusy("");
    }
  }

  async function purgeRecords({ password, totpCode, reason, typedAck }) {
    setBusy("purge");
    setError("");
    try {
      const numericUserId = Number.parseInt(userId, 10);
      const approval = { typedAck, reason };
      const intentToken = await obtainExecutionIntent({
        password, totpCode,
        action: "erase_user",
        targetType: "user",
        targetId: String(numericUserId),
        scope: { userId: numericUserId, mode: "purge_records", approval },
      });
      await api.post(`/users/${userId}/purge-records`, { intentToken, reason, typedAck });
      setNotice("Moderation records purged.");
      setPurgeStepUpOpen(false);
      setTimeout(() => navigate("/users"), 1500);
    } catch (actionError) {
      setError(actionError?.message || "Unable to purge records.");
      throw actionError;
    } finally {
      setBusy("");
    }
  }

  if (loading) {
    return <section className="screen-panel"><div className="empty-state">Loading user detail…</div></section>;
  }

  if (!user) {
    return <section className="screen-panel">{error ? <div className="inline-error" role="alert">{error}</div> : <div className="empty-state">User not found.</div>}</section>;
  }

  return (
    <section className="screen-panel">
      <PageHeading title={user?.username ? `@${user.username}` : `User ${userId}`}>
        {/* R5 — the audit link carries this user's scope with it, prefilled on
            arrival and then stripped from the URL so the identifier is not
            retained in browser history. */}
        {can("view_own_audit") || can("view_mod_audit") || can("view_full_audit") ? (
          <Link
            className="button button--ghost"
            to={`/audit?targetType=user&targetId=${encodeURIComponent(userId)}`}
          >
            Audit trail
          </Link>
        ) : null}
      </PageHeading>

      {notice ? <div className="inline-success" role="status">{notice}</div> : null}
      {error ? <div className="inline-error" role="alert">{error}</div> : null}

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
                <StatusBadge tone={banTone(user.is_banned)}>
                  {user.is_banned
                    ? user.ban_type === "suspension"
                      ? <>Suspended until <PortalTime value={user.suspended_until} /></>
                      : "Permanently banned"
                    : "Active"}
                </StatusBadge>
              </div>
              <div>
                <span className="detail-meta-grid__label">Removed content</span>
                <span className={removedContent.known ? "" : "detail-meta-grid__unknown"}>
                  {removedContent.text}
                </span>
              </div>
              <div>
                {/* Was read out of React Router navigation state, so it existed
                    only when you arrived from the search list and rendered a
                    confident "0" on any deep link or refresh. It comes from the
                    detail payload now, and says so when it is missing. */}
                <span className="detail-meta-grid__label">Active reports</span>
                <span
                  className={activeReports.known ? "" : "detail-meta-grid__unknown"}
                  title={activeReports.known ? "" : "This count could not be loaded. It is not a statement that there are none."}
                >
                  {activeReports.text}
                </span>
              </div>
            </div>
          </div>

          {/* R2 / F-08 — the actions stay in reach while the history rail scrolls
              past. Sticky used to be on the rail instead, so the action bar
              scrolled off at y=-1670 and the operator had to scroll back up to
              act on what they had just read. */}
          {(canRestrict || can("suspend_user") || can("ban_user") || can("lift_own_ban") || can("lift_any_ban") || can("erase_user")) ? (
            <div className="detail-panel__section detail-panel__section--sticky">
              <h2>Action bar</h2>
              <div className="inline-actions">
                {canRestrict ? (
                  <button type="button" className="button button--ghost" onClick={() => setRestrictionOpen((current) => !current)}>
                    Temp restrict
                  </button>
                ) : null}
                {can("suspend_user") ? (
                  <button type="button" className="button button--warning" onClick={() => setSuspendOpen((current) => !current)} disabled={user.is_banned}>
                    Suspend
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
                {can("erase_user") ? (
                  <button
                    type="button"
                    className="button button--danger"
                    onClick={() => { setEraseOpen((current) => !current); setEraseConfirm(""); setEraseStepUpOpen(false); }}
                  >
                    Erase account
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
                  <label className="field">
                    <span>Reason (recorded permanently)</span>
                    <input
                      type="text"
                      value={restrictionNote}
                      onChange={(event) => setRestrictionNote(event.target.value)}
                      placeholder="What happened, in the words a reviewer will read later"
                    />
                  </label>
                  <div className="inline-actions">
                    <button
                      type="button"
                      className="button button--accent"
                      onClick={() => runAction("restrict", () => api.post(`/users/${userId}/restrict`, {
                        duration: restrictionHours,
                        restrictions: { reasons: restrictionReasons },
                        reason: restrictionNote.trim(),
                      }))}
                      disabled={busy === "restrict" || !restrictionReasons.length || !restrictionNote.trim()}
                    >
                      {busy === "restrict" ? "Applying…" : "Confirm restriction"}
                    </button>
                    <button type="button" className="button button--ghost" onClick={() => setRestrictionOpen(false)} disabled={busy === "restrict"}>
                      Cancel
                    </button>
                  </div>
                </div>
              ) : null}

              {suspendOpen ? (
                <div className="inline-confirm">
                  <p style={{ fontSize: "0.84rem", opacity: 0.8, margin: "0 0 8px" }}>
                    Suspend this account for a set duration. The user will be unable to log in but may submit an appeal.
                  </p>
                  <div className="field-grid field-grid--two">
                    <label className="field">
                      <span>Duration (days)</span>
                      <input
                        type="number"
                        min="1"
                        max="365"
                        value={suspendDays}
                        onChange={(event) => setSuspendDays(event.target.value)}
                      />
                    </label>
                  </div>
                  <ReasonCodeField value={suspendReason} onChange={setSuspendReason} required />
                  <div className="inline-actions">
                    <button
                      type="button"
                      className="button button--warning"
                      onClick={() => runAction("suspend", () => api.post(`/users/${userId}/suspend`, { reason: suspendReason[0] || "other", duration_days: suspendDays }))}
                      disabled={busy === "suspend" || !suspendReason.length}
                    >
                      {busy === "suspend" ? "Suspending…" : "Confirm suspension"}
                    </button>
                    <button type="button" className="button button--ghost" onClick={() => setSuspendOpen(false)} disabled={busy === "suspend"}>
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

              {eraseOpen && !accountErased ? (
                <div className="inline-confirm inline-confirm--destructive">
                  <p className="inline-confirm__warning">
                    This will permanently delete all data for <strong>@{user.username}</strong> (ID {user.user_id}).
                    Posts, messages, likes, friends, verse sub-accounts, settings — everything.
                    Moderation records will be preserved. This action cannot be undone.
                  </p>
                  <label className="field">
                    <span>Type <strong>{ERASE_CONFIRM_TEXT}</strong> to confirm</span>
                    <input
                      type="text"
                      value={eraseConfirm}
                      onChange={(event) => setEraseConfirm(event.target.value)}
                      placeholder={ERASE_CONFIRM_TEXT}
                      autoComplete="off"
                    />
                  </label>
                  <div className="inline-actions">
                    <button
                      type="button"
                      className="button button--danger"
                      onClick={() => setEraseStepUpOpen(true)}
                      disabled={busy === "erase" || eraseConfirm !== ERASE_CONFIRM_TEXT}
                    >
                      Continue to step-up
                    </button>
                    <button type="button" className="button button--ghost" onClick={() => { setEraseOpen(false); setEraseConfirm(""); setEraseStepUpOpen(false); }} disabled={busy === "erase"}>
                      Cancel
                    </button>
                  </div>
                  {eraseStepUpOpen ? (
                    <InlineStepUpPanel
                      title={`Erase @${user.username}`}
                      description="This permanently deletes account data and records the operator reason."
                      confirmLabel={busy === "erase" ? "Erasing…" : "Verify and erase"}
                      reasonLabel="Reason"
                      reasonPlaceholder="e.g. legal erasure request"
                      reasonRequired
                      typedAckLabel="Type ERASE USER"
                      typedAckExpected="ERASE USER"
                      onSubmit={eraseAccount}
                      onCancel={() => setEraseStepUpOpen(false)}
                    />
                  ) : null}
                </div>
              ) : null}

              {accountErased ? (
                <div className="inline-confirm inline-confirm--destructive">
                  <p className="inline-confirm__warning">
                    Account erased. Moderation records (reports, decisions, appeals, events) are still on file.
                  </p>
                  {!purgeOpen ? (
                    <div className="inline-actions">
                      <button type="button" className="button button--danger" onClick={() => { setPurgeOpen(true); setPurgeStepUpOpen(false); }}>
                        Purge moderation records
                      </button>
                      <button type="button" className="button button--ghost" onClick={() => navigate("/users")}>
                        Done — return to users
                      </button>
                    </div>
                  ) : (
                    <>
                      <p style={{ fontSize: "0.82rem", opacity: 0.8 }}>
                        This will delete all moderation states, content reports filed by this user, moderation events, and appeals.
                        The audit log entry for the erasure itself is retained.
                      </p>
                      <label className="field">
                        <span>Type <strong>{PURGE_CONFIRM_TEXT}</strong> to confirm</span>
                        <input
                          type="text"
                          value={purgeConfirm}
                          onChange={(event) => setPurgeConfirm(event.target.value)}
                          placeholder={PURGE_CONFIRM_TEXT}
                          autoComplete="off"
                        />
                      </label>
                      <div className="inline-actions">
                        <button
                          type="button"
                          className="button button--danger"
                          onClick={() => setPurgeStepUpOpen(true)}
                          disabled={busy === "purge" || purgeConfirm !== PURGE_CONFIRM_TEXT}
                        >
                          Continue to step-up
                        </button>
                        <button type="button" className="button button--ghost" onClick={() => { setPurgeOpen(false); setPurgeConfirm(""); setPurgeStepUpOpen(false); }} disabled={busy === "purge"}>
                          Cancel
                        </button>
                      </div>
                      {purgeStepUpOpen ? (
                        <InlineStepUpPanel
                          title={`Purge moderation records for @${user.username}`}
                          description="This removes moderation records for the erased account and records the operator reason."
                          confirmLabel={busy === "purge" ? "Purging…" : "Verify and purge"}
                          reasonLabel="Reason"
                          reasonPlaceholder="e.g. approved data cleanup request"
                          reasonRequired
                          typedAckLabel="Type PURGE USER RECORDS"
                          typedAckExpected="PURGE USER RECORDS"
                          onSubmit={purgeRecords}
                          onCancel={() => setPurgeStepUpOpen(false)}
                        />
                      ) : null}
                    </>
                  )}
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
              {restrictionHistoryUnavailable ? (
                <p className="inline-hint inline-hint--warning">
                  The restriction history could not be read. This is not a statement that there are none.
                </p>
              ) : restrictionHistory?.length ? (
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
                <div className="empty-state empty-state--compact">No restriction has ever been applied to this account.</div>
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

          {activeTab === "notes" ? <CaseNotes userId={userId} /> : null}
        </div>
      </div>
    </section>
  );
}

function CaseNotes({ userId }) {
  const { can } = usePortal();
  const canAdd = can("add_user_case_note");
  const canPin = can("pin_user_case_note");
  const canDelete = can("delete_user_case_note");

  const [notes, setNotes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [draft, setDraft] = useState("");
  const [pinned, setPinned] = useState(false);
  const [busy, setBusy] = useState(false);

  async function load() {
    setLoading(true);
    setError("");
    try {
      const payload = await api.get(`/users/${userId}/case-notes`);
      setNotes(payload?.notes || []);
    } catch (err) {
      setError(err?.message || "Notes load failed.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { load(); }, [userId]);

  async function submit(event) {
    event.preventDefault();
    if (!draft.trim()) return;
    setBusy(true);
    setError("");
    try {
      await api.post(`/users/${userId}/case-notes`, { body: draft.trim(), pinned });
      setDraft("");
      setPinned(false);
      await load();
    } catch (err) {
      setError(err?.message || "Add note failed.");
    } finally {
      setBusy(false);
    }
  }

  async function togglePin(note) {
    setBusy(true);
    try {
      await api.post(`/users/${userId}/case-notes/${note.id}/pin`, { pinned: !note.pinned });
      await load();
    } catch (err) {
      setError(err?.message || "Pin update failed.");
    } finally {
      setBusy(false);
    }
  }

  // F-45 — this used `window.confirm`, which is unstyled, unlabelled and
  // blocked in some contexts, in a portal that has its own confirmation
  // pattern. A case note is an operator's continuity record for a person; its
  // deletion is admin-only and now records a reason like every other
  // consequential action here.
  const [pendingDelete, setPendingDelete] = useState(null);

  async function deleteNote(note, { reason }) {
    setBusy(true);
    setError("");
    try {
      await api.delete(`/users/${userId}/case-notes/${note.id}`, { reason });
      setPendingDelete(null);
      await load();
    } catch (err) {
      setError(err?.message || "Delete failed.");
      throw err;
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="detail-panel__section">
      <h2>Case notes</h2>
      <p className="screen-note">Operator-only continuity notes. Never shown to end users. Pinned notes appear at the top.</p>
      {error ? <div className="inline-error" role="alert">{error}</div> : null}

      {canAdd ? (
        <form className="form-panel form-panel--compact" onSubmit={submit}>
          <label className="field">
            <span>New note (max 4000 chars)</span>
            <textarea rows={3} value={draft} onChange={(e) => setDraft(e.target.value)} disabled={busy} />
          </label>
          <label className="checkbox-field checkbox-field--inline">
            <input type="checkbox" checked={pinned} onChange={(e) => setPinned(e.target.checked)} disabled={busy} />
            <span>Pin this note</span>
          </label>
          <div className="inline-actions">
            <button type="submit" className="button button--accent" disabled={busy || !draft.trim()}>
              {busy ? "Saving…" : "Add note"}
            </button>
          </div>
        </form>
      ) : null}

      {loading ? <div className="empty-state empty-state--compact">Loading notes…</div> : null}
      {!loading && !notes.length ? <div className="empty-state empty-state--compact">No notes yet.</div> : null}

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        eyebrow="Case note"
        title="Delete this case note?"
        description={
          "The note is removed for every operator. The moderation record it refers to is untouched, and this "
          + "deletion is itself recorded in the audit log."
        }
        confirmLabel="Delete note"
        tone="danger"
        reasonLabel="Reason"
        reasonPlaceholder="e.g. duplicate of the note above"
        reasonRequired
        onConfirm={({ reason }) => deleteNote(pendingDelete, { reason })}
        onCancel={() => setPendingDelete(null)}
      />

      <div className="list-column">
        {notes.map((note) => (
          <div key={note.id} className="list-card">
            <div className="list-card__header">
              <div className="stacked-cell">
                <strong>@{note.author_username}</strong>
                <span className="mono">{note.author_tier}</span>
              </div>
              <div className="tag-list">
                {note.pinned ? <StatusBadge tone="accent">Pinned</StatusBadge> : null}
                <span className="mono">{formatDateTime(note.created_at)}</span>
              </div>
            </div>
            <p style={{ whiteSpace: "pre-wrap" }}>{note.body}</p>
            <div className="inline-actions inline-actions--wrap">
              {canPin ? (
                <button type="button" className="button button--ghost" onClick={() => togglePin(note)} disabled={busy}>
                  {note.pinned ? "Unpin" : "Pin"}
                </button>
              ) : null}
              {canDelete ? (
                <button type="button" className="button button--danger" onClick={() => setPendingDelete(note)} disabled={busy}>
                  Delete
                </button>
              ) : null}
            </div>
          </div>
        ))}
      </div>
    </div>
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

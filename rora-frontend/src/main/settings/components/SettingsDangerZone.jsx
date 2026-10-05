import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import useModalFocus from "../../mobile/useModalFocus.js";
import { AlertTriangle, ArrowRightLeft, Check, PauseCircle, Trash2, X } from "lucide-react";
import toast from "react-hot-toast";
import axios from "../../../axios.jsx";
import { useAuth } from "../../../useAuth.js";
import SettingsSectionCard from "./SettingsSectionCard.jsx";
import SettingsRow from "./SettingsRow.jsx";

const LIFECYCLE_REASONS = [
  ["taking_a_break", "Taking a break"],
  ["not_useful", "Rora is not useful to me"],
  ["privacy", "Privacy concerns"],
  ["too_many_notifications", "Too many notifications"],
  ["community_issues", "Community or social issues"],
  ["technical_problems", "Technical problems"],
  ["other", "Other"],
];

const DEACTIVATION_DURATIONS = [1, 7, 14, 30, 60, 90];

function TransferConfirmationModal({ question, verseCount, recipientName, busy, onClose, onConfirm }) {
  // The shared focus contract: focus moves in, the page behind is inert, focus
  // returns on close, and Escape closes as the close button does (not while
  // busy, when the close button is unavailable too).
  const modalRef = useRef(null);
  useModalFocus({ active: true, containerRef: modalRef, onEscape: () => { if (!busy) onClose?.(); } });
  return (
    <div className="main-settings-lifecycle-overlay" role="presentation" onMouseDown={busy ? undefined : onClose}>
      <div ref={modalRef} className="main-settings-lifecycle-modal main-settings-transfer-confirm" role="dialog" aria-modal="true" aria-labelledby="verse-transfer-confirm-title" onMouseDown={(event) => event.stopPropagation()}>
        <header>
          <div>
            <p className="main-settings-lifecycle-eyebrow">Ownership handover</p>
            <h3 id="verse-transfer-confirm-title">Confirm transfer offer</h3>
          </div>
          <button type="button" className="main-settings-lifecycle-close" onClick={onClose} disabled={busy} aria-label="Close"><X size={17} /></button>
        </header>
        <div className="main-settings-lifecycle-warning">
          <AlertTriangle size={17} />
          <p>{question}</p>
        </div>
        <p className="main-settings-transfer-confirm-note">
          {recipientName} will receive one inbox request for {verseCount === 1 ? "this Verse" : `all ${verseCount} Verses`}. Existing members stay unchanged; if accepted, the recipient automatically joins every transferred Verse as its owner.
        </p>
        <footer>
          <button type="button" className="main-settings-session-btn" onClick={onClose} disabled={busy}>Cancel</button>
          <button type="button" className="main-settings-connected-btn" onClick={onConfirm} disabled={busy}>
            <ArrowRightLeft size={14} />
            <span>{busy ? "Sending…" : "Send handover offer"}</span>
          </button>
        </footer>
      </div>
    </div>
  );
}

function TransferActionBox({ verses, emptyVerses }) {
  const [target, setTarget] = useState("");
  const [candidates, setCandidates] = useState([]);
  const [heir, setHeir] = useState("");
  const [includeEmpty, setIncludeEmpty] = useState(false);
  const [loadingCandidates, setLoadingCandidates] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [summary, setSummary] = useState("");

  const selectedPopulatedVerses = useMemo(() => (
    target === "all" ? verses : verses.filter((verse) => String(verse.verseId) === String(target))
  ), [target, verses]);

  const selectedVerses = useMemo(() => (
    target === "all" && includeEmpty
      ? [...selectedPopulatedVerses, ...emptyVerses]
      : selectedPopulatedVerses
  ), [emptyVerses, includeEmpty, selectedPopulatedVerses, target]);

  const selectedCandidate = useMemo(() => (
    candidates.find((candidate) => String(candidate.userId) === String(heir)) || null
  ), [candidates, heir]);
  const recipientName = selectedCandidate?.displayName
    || (selectedCandidate?.username ? `@${selectedCandidate.username}` : `User ${heir}`);

  const resetTarget = useCallback((nextTarget) => {
    setTarget(nextTarget);
    setCandidates([]);
    setHeir("");
    setIncludeEmpty(false);
    setError("");
    setSummary("");
  }, []);

  useEffect(() => {
    let cancelled = false;
    if (!target || selectedPopulatedVerses.length === 0) return undefined;
    setLoadingCandidates(true);
    setCandidates([]);
    setHeir("");
    setError("");
    axios.get(`/rora/main/verses/${selectedPopulatedVerses[0].verseId}/transfer-candidates`)
      .then((response) => {
        if (cancelled) return;
        const nextCandidates = Array.isArray(response?.data?.candidates) ? response.data.candidates : [];
        setCandidates(nextCandidates);
        if (nextCandidates.length === 0) {
          setError("You do not have any friends available to receive this handover.");
        }
      })
      .catch((err) => {
        if (!cancelled) setError(err?.response?.data?.message || "Could not load your friends.");
      })
      .finally(() => {
        if (!cancelled) setLoadingCandidates(false);
      });
    return () => { cancelled = true; };
  }, [selectedPopulatedVerses, target]);

  const transfer = useCallback(async () => {
    if (!heir || selectedVerses.length === 0) return;
    setBusy(true);
    setError("");
    try {
      const response = await axios.post("/rora/main/verses/ownership-transfers", {
        heirUserId: Number(heir),
        verseIds: selectedVerses.map((verse) => Number(verse.verseId)),
      });
      const message = response?.data?.message || "Ownership offer sent.";
      toast.success(message);
      setConfirmOpen(false);
      resetTarget("");
      setSummary(message);
    } catch (err) {
      setError(err?.response?.data?.message || "Could not complete the handover.");
    } finally {
      setBusy(false);
    }
  }, [heir, resetTarget, selectedVerses]);

  const confirmationQuestion = target === "all"
    ? includeEmpty
      ? `Are you sure you want to transfer ownership of all your Verses to ${recipientName}?`
      : `Are you sure you want to transfer ownership of all your populated Verses to ${recipientName}?`
    : `Are you sure you want to transfer ownership of ${selectedVerses[0]?.name || "this Verse"} to ${recipientName}?`;

  return (
    <div className="main-settings-action-box main-settings-transfer-box">
      <div className="main-settings-action-box-controls">
        <select className="main-settings-select" value={target} disabled={busy} onChange={(event) => resetTarget(event.target.value)} aria-label="Choose Verse or all populated Verses">
          <option value="">Choose Verse(s)</option>
          <option value="all">All populated Verses ({verses.length})</option>
          {verses.map((verse) => <option key={verse.verseId} value={verse.verseId}>{verse.name}</option>)}
        </select>
        <select className="main-settings-select" value={heir} disabled={busy || loadingCandidates || !target || candidates.length === 0} onChange={(event) => setHeir(event.target.value)} aria-label="Choose the new owner">
          <option value="">{loadingCandidates ? "Loading friends…" : "Choose a friend"}</option>
          {candidates.map((candidate) => (
            <option key={candidate.userId} value={candidate.userId}>
              {candidate.displayName || candidate.username || `User ${candidate.userId}`}
            </option>
          ))}
        </select>
        <button
          type="button"
          className="main-settings-connected-btn main-settings-handover-btn"
          disabled={busy || loadingCandidates || !target || !heir || selectedVerses.length === 0}
          onClick={() => setConfirmOpen(true)}
        >
          <ArrowRightLeft size={14} />
          <span>Hand over</span>
        </button>
      </div>
      {target === "all" && emptyVerses.length > 0 ? (
        <label className="main-settings-force-check main-settings-transfer-include">
          <input type="checkbox" checked={includeEmpty} disabled={busy} onChange={(event) => setIncludeEmpty(event.target.checked)} />
          <span className="main-settings-force-check-box"><Check size={12} /></span>
          <span>Include all {emptyVerses.length} non-populated Verse{emptyVerses.length === 1 ? "" : "s"} in this handover.</span>
        </label>
      ) : null}
      {error ? <p className="main-settings-inline-error">{error}</p> : null}
      {summary ? <p className="main-settings-action-box-success">{summary}</p> : null}
      <p className="main-settings-action-box-summary">Both selections are required. Any friend can receive the offer; accepting automatically adds them to every transferred Verse as its owner.</p>
      {confirmOpen ? (
        <TransferConfirmationModal
          question={confirmationQuestion}
          verseCount={selectedVerses.length}
          recipientName={recipientName}
          busy={busy}
          onClose={() => setConfirmOpen(false)}
          onConfirm={transfer}
        />
      ) : null}
    </div>
  );
}

function LifecycleModal({ kind, blockers, force, busy, error, proofMethod, onSendCode, codeSent, sendingCode, onClose, onSubmit }) {
  const isDeactivate = kind === "deactivate";
  // The shared focus contract, as for the transfer confirmation above.
  const modalRef = useRef(null);
  useModalFocus({ active: true, containerRef: modalRef, onEscape: () => { if (!busy) onClose?.(); } });
  const [durationDays, setDurationDays] = useState("7");
  const [reason, setReason] = useState("taking_a_break");
  const [additionalInfo, setAdditionalInfo] = useState("");
  const [password, setPassword] = useState("");
  const [reauthCode, setReauthCode] = useState("");
  const affectedCount = Array.isArray(blockers) ? blockers.length : 0;
  // An account created through Google or Discord has no password to confirm.
  // Deactivation still takes a password everywhere, so the code path is only
  // offered where it is actually implemented.
  const usesCode = !isDeactivate && proofMethod === "email_code";
  const proofReady = usesCode ? reauthCode.trim().length === 6 : Boolean(password);

  return (
    <div className="main-settings-lifecycle-overlay" role="presentation" onMouseDown={busy ? undefined : onClose}>
      <div ref={modalRef} className="main-settings-lifecycle-modal" role="dialog" aria-modal="true" aria-labelledby={`${kind}-account-title`} onMouseDown={(event) => event.stopPropagation()}>
        <header>
          <div>
            <p className="main-settings-lifecycle-eyebrow">Account lifecycle</p>
            <h3 id={`${kind}-account-title`}>{isDeactivate ? "Deactivate your account?" : "Schedule account deletion?"}</h3>
          </div>
          <button type="button" className="main-settings-lifecycle-close" onClick={onClose} disabled={busy} aria-label="Close"><X size={17} /></button>
        </header>

        <div className="main-settings-lifecycle-warning">
          <AlertTriangle size={17} />
          <p>
            {isDeactivate
              ? `Your account and owned Verses become unavailable immediately. Members inside are returned to a darkened Verse preview and notified when you return.${force && affectedCount ? ` ${affectedCount} untransferred Verse${affectedCount === 1 ? "" : "s"} will be forced dormant.` : ""}`
              : "Your content is hidden immediately and still-owned Verses close. Members receive an in-app closure notice. You have 30 days to explicitly restore before the server deadline; then permanent cleanup begins. A completed handover is not reversed, and your personal work still follows deletion."}
          </p>
        </div>

        <div className="main-settings-lifecycle-fields">
          {isDeactivate ? (
            <label>
              <span>Time away</span>
              <select value={durationDays} onChange={(event) => setDurationDays(event.target.value)} disabled={busy}>
                {DEACTIVATION_DURATIONS.map((days) => <option key={days} value={days}>{days} day{days === 1 ? "" : "s"}</option>)}
              </select>
            </label>
          ) : null}
          <label>
            <span>Reason</span>
            <select value={reason} onChange={(event) => setReason(event.target.value)} disabled={busy}>
              {LIFECYCLE_REASONS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
          <label>
            <span>Additional information or feedback <small>Optional</small></span>
            <textarea rows={4} maxLength={2000} value={additionalInfo} onChange={(event) => setAdditionalInfo(event.target.value)} disabled={busy} placeholder="Tell us what influenced your decision." />
          </label>
          {usesCode ? (
            <label>
              <span>Confirm with an email code</span>
              <p className="main-settings-lifecycle-hint">
                You sign in with Google or Discord, so there is no password to confirm.
                We will email a 6-digit code to the address on your account instead.
              </p>
              <div className="main-settings-lifecycle-coderow">
                <input
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  placeholder="000000"
                  value={reauthCode}
                  onChange={(event) => setReauthCode(event.target.value.replace(/\D/g, "").slice(0, 6))}
                  disabled={busy || !codeSent}
                  aria-label="Six-digit confirmation code"
                />
                <button type="button" className="main-settings-session-btn" onClick={onSendCode} disabled={busy || sendingCode}>
                  {sendingCode ? "Sending…" : codeSent ? "Resend code" : "Send code"}
                </button>
              </div>
            </label>
          ) : (
            <label>
              <span>Confirm your password</span>
              <input type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} disabled={busy} />
            </label>
          )}
        </div>

        {error ? <p className="main-settings-inline-error">{error}</p> : null}
        <footer>
          <button type="button" className="main-settings-session-btn" onClick={onClose} disabled={busy}>Cancel</button>
          <button
            type="button"
            className={isDeactivate ? "main-settings-connected-btn" : "main-settings-danger-btn"}
            disabled={busy || !proofReady || !reason}
            onClick={() => onSubmit({
              ...(usesCode ? { reauthCode: reauthCode.trim() } : { password }),
              reason,
              additionalInfo: additionalInfo.trim(),
              ...(isDeactivate ? { durationDays: Number(durationDays) } : {}),
            })}
          >
            {busy ? "Processing…" : isDeactivate ? "Deactivate account" : "Schedule deletion"}
          </button>
        </footer>
      </div>
    </div>
  );
}

export default function SettingsDangerZone({ innerRef, sectionKey }) {
  const [status, setStatus] = useState(null);
  const [loading, setLoading] = useState(true);
  const [modalKind, setModalKind] = useState("");
  const { refreshLegalStatus } = useAuth();
  const [forceDeactivate, setForceDeactivate] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [codeSent, setCodeSent] = useState(false);
  const [sendingCode, setSendingCode] = useState(false);

  const sendDeletionCode = useCallback(async () => {
    setSendingCode(true);
    setError("");
    try {
      const response = await axios.post("/rora/main/account/deletion/reauth", {});
      toast.success(response?.data?.message || "We sent a confirmation code to your email.");
      setCodeSent(true);
    } catch (err) {
      setError(err?.response?.data?.message || "Could not send a confirmation code.");
    } finally {
      setSendingCode(false);
    }
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await axios.get("/rora/main/account/deletion");
      setStatus(response?.data || null);
    } catch (err) {
      setError(err?.response?.data?.message || "Could not check your account.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const requestDeletion = useCallback(async (form) => {
    setBusy(true);
    setError("");
    try {
      const response = await axios.post("/rora/main/account/deletion", form);
      toast.success(response?.data?.message || "Deletion scheduled.");
      setModalKind("");
      await refreshLegalStatus();
      await load();
    } catch (err) {
      setError(err?.response?.data?.message || "Could not schedule deletion.");
    } finally {
      setBusy(false);
    }
  }, [refreshLegalStatus, load]);

  const requestDeactivation = useCallback(async (form) => {
    setBusy(true);
    setError("");
    try {
      const response = await axios.post("/rora/main/account/deactivation", { ...form, force: forceDeactivate });
      toast.success(response?.data?.message || "Account deactivated.");
      setModalKind("");
      window.location.assign("/login?account=deactivated");
    } catch (err) {
      setError(err?.response?.data?.message || "Could not deactivate your account.");
    } finally {
      setBusy(false);
    }
  }, [forceDeactivate]);

  const cancelDeletion = useCallback(async () => {
    setBusy(true);
    setError("");
    try {
      await axios.delete("/rora/main/account/deletion");
      toast.success("Deletion cancelled.");
      await load();
    } catch (err) {
      setError(err?.response?.data?.message || "Could not cancel.");
    } finally {
      setBusy(false);
    }
  }, [load]);

  const pending = status?.pending;
  const blockers = status?.blockers || [];
  const willArchive = status?.willArchive || [];
  const willErase = willArchive.filter(verse => !blockers.some(blocker => blocker.verseId === verse.verseId));

  return (
    <SettingsSectionCard
      id="settings-danger"
      sectionKey={sectionKey}
      title="Deactivate or Delete Account"
      description={`Step away temporarily or permanently remove your account after a ${status?.holdDays ?? 30}-day recovery hold.`}
      innerRef={innerRef}
    >
      {loading ? (
        <p className="main-settings-connected-note">Checking your account…</p>
      ) : pending ? (
        <SettingsRow
          label="Scheduled for deletion"
          description={`Your content is hidden and still-owned Verses are closed. Recovery ends ${new Date(pending.purgeAfter).toLocaleString()}. Purge begins after that deadline.`}
          error={error}
        >
          <button type="button" className="main-settings-connected-btn" disabled={busy || pending.status !== "pending" || new Date(pending.purgeAfter).getTime() <= Date.now()} onClick={cancelDeletion}>{busy ? "Cancelling…" : "Keep my account"}</button>
        </SettingsRow>
      ) : (
        <>
          {willArchive.length > 0 ? (
            <SettingsRow label="Verse handover" description="Choose the Verse scope and new owner. Nothing changes until the recipient accepts the inbox offer.">
              <TransferActionBox verses={blockers} emptyVerses={willErase} />
            </SettingsRow>
          ) : null}

          {willArchive.length > 0 ? (
            <SettingsRow label="Still-owned Verses will be archived" description={willArchive.map((verse) => `${verse.name} (${verse.status})`).join(", ")}>
              <span className="main-settings-danger-flag"><Trash2 size={14} /><span>{willArchive.length}</span></span>
            </SettingsRow>
          ) : null}

          <SettingsRow
            label="Deactivate my account"
            description={blockers.length > 0 && !forceDeactivate
              ? "Handover is recommended. Enable force deactivation to make untransferred Verses dormant."
              : "Temporarily hides your account and makes owned Verses dormant while retaining all data."}
          >
            <div className="main-settings-danger-actions">
              {blockers.length > 0 ? (
                <label className="main-settings-force-check">
                  <input type="checkbox" checked={forceDeactivate} onChange={(event) => setForceDeactivate(event.target.checked)} />
                  <span className="main-settings-force-check-box"><Check size={12} /></span><span>Force deactivate</span>
                </label>
              ) : null}
              <button type="button" className="main-settings-connected-btn" disabled={blockers.length > 0 && !forceDeactivate} onClick={() => { setError(""); setModalKind("deactivate"); }}>
                <PauseCircle size={14} /><span>Deactivate account</span>
              </button>
            </div>
          </SettingsRow>

          <SettingsRow
            label="Delete my account"
            description="Hides your content and closes still-owned Verses immediately. Recovery lasts 30 days. Signing in does not cancel deletion; choose Restore before the exact deadline. Transferred Verses continue, while your authored content follows deletion."
            error={!modalKind ? error : ""}
          >
            <div className="main-settings-danger-actions">
              <button type="button" className="main-settings-danger-btn" disabled={busy} onClick={() => { setError(""); setModalKind("delete"); }}>
                <Trash2 size={14} /><span>Delete account</span>
              </button>
            </div>
          </SettingsRow>
        </>
      )}

      {modalKind ? (
        <LifecycleModal
          key={modalKind}
          kind={modalKind}
          blockers={blockers}
          force={modalKind === "deactivate" && forceDeactivate}
          busy={busy}
          error={error}
          proofMethod={status?.proofMethod}
          onSendCode={sendDeletionCode}
          codeSent={codeSent}
          sendingCode={sendingCode}
          onClose={() => { setModalKind(""); setError(""); setCodeSent(false); }}
          onSubmit={modalKind === "delete" ? requestDeletion : requestDeactivation}
        />
      ) : null}
    </SettingsSectionCard>
  );
}

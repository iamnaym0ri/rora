import { useCallback, useEffect, useState } from "react";
import { AlertTriangle, ArrowRightLeft, Trash2 } from "lucide-react";
import toast from "react-hot-toast";
import axios from "../../../axios.jsx";
import SettingsSectionCard from "./SettingsSectionCard.jsx";
import SettingsRow from "./SettingsRow.jsx";

/**
 * Account deletion.
 *
 * A Verse with other people in it is not the owner's to take with them, so an
 * active Verse with members BLOCKS deletion outright. The card leads with what
 * is blocking and makes each blocker actionable, rather than offering a delete
 * button that returns an error.
 */

function TransferControl({ verse, onTransferred }) {
  const [open, setOpen] = useState(false);
  const [candidates, setCandidates] = useState([]);
  const [heir, setHeir] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setBusy(true); setError("");
    try {
      const res = await axios.get(`/rora/main/verses/${verse.verseId}/transfer-candidates`);
      const list = Array.isArray(res?.data?.candidates) ? res.data.candidates : [];
      setCandidates(list);
      setHeir(list[0] ? String(list[0].userId) : "");
      setOpen(true);
    } catch (err) {
      setError(err?.response?.data?.message || "Could not load members.");
    } finally { setBusy(false); }
  }, [verse.verseId]);

  const transfer = useCallback(async () => {
    setBusy(true); setError("");
    try {
      await axios.post(`/rora/main/verses/${verse.verseId}/transfer`, { heirUserId: Number(heir) });
      toast.success(`${verse.name} handed over.`);
      setOpen(false);
      onTransferred();
    } catch (err) {
      setError(err?.response?.data?.message || "Could not transfer this Verse.");
    } finally { setBusy(false); }
  }, [verse, heir, onTransferred]);

  if (!open) {
    return (
      <div className="main-settings-password-form">
        <button type="button" className="main-settings-connected-btn" disabled={busy} onClick={load}>
          <ArrowRightLeft size={14} />
          <span>{busy ? "Loading…" : "Hand over"}</span>
        </button>
        {error ? <p className="main-settings-inline-error">{error}</p> : null}
      </div>
    );
  }

  return (
    <div className="main-settings-password-form">
      {candidates.length === 0 ? (
        <p className="main-settings-connected-note">No other members to hand this to.</p>
      ) : (
        <select
          className="main-settings-select"
          value={heir}
          disabled={busy}
          onChange={(e) => setHeir(e.target.value)}
        >
          {candidates.map((c) => (
            <option key={c.userId} value={c.userId}>
              {c.displayName || c.username || `User ${c.userId}`}{c.role === "mod" ? " (mod)" : ""}
            </option>
          ))}
        </select>
      )}
      {error ? <p className="main-settings-inline-error">{error}</p> : null}
      <div className="main-settings-password-actions">
        <button
          type="button"
          className="main-settings-connected-btn"
          disabled={busy || !heir}
          onClick={transfer}
        >
          {busy ? "Handing over…" : "Confirm handover"}
        </button>
        <button type="button" className="main-settings-session-btn" disabled={busy} onClick={() => setOpen(false)}>
          Cancel
        </button>
      </div>
    </div>
  );
}

export default function SettingsDangerZone({ innerRef, sectionKey }) {
  const [status, setStatus] = useState(null);
  const [loading, setLoading] = useState(true);
  const [confirming, setConfirming] = useState(false);
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await axios.get("/rora/main/account/deletion");
      setStatus(res?.data || null);
    } catch (err) {
      setError(err?.response?.data?.message || "Could not check your account.");
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const requestDeletion = useCallback(async () => {
    setBusy(true); setError("");
    try {
      const res = await axios.post("/rora/main/account/deletion", { password });
      toast.success(res?.data?.message || "Deletion scheduled.");
      setConfirming(false); setPassword("");
      await load();
    } catch (err) {
      setError(err?.response?.data?.message || "Could not schedule deletion.");
    } finally { setBusy(false); }
  }, [password, load]);

  const cancelDeletion = useCallback(async () => {
    setBusy(true); setError("");
    try {
      await axios.delete("/rora/main/account/deletion");
      toast.success("Deletion cancelled.");
      await load();
    } catch (err) {
      setError(err?.response?.data?.message || "Could not cancel.");
    } finally { setBusy(false); }
  }, [load]);

  const pending = status?.pending;
  const blockers = status?.blockers || [];
  const willErase = status?.willErase || [];

  return (
    <SettingsSectionCard
      id="settings-danger"
      sectionKey={sectionKey}
      title="Delete Account"
      description={`Permanently remove your account. You get ${status?.holdDays ?? 30} days to change your mind.`}
      innerRef={innerRef}
    >
      {loading ? (
        <p className="main-settings-connected-note">Checking your account…</p>
      ) : pending ? (
        <SettingsRow
          label="Scheduled for deletion"
          description={`Your account will be removed in ${pending.daysRemaining} day${pending.daysRemaining === 1 ? "" : "s"}. Nothing has been deleted yet.`}
          error={error}
        >
          <button type="button" className="main-settings-connected-btn" disabled={busy} onClick={cancelDeletion}>
            {busy ? "Cancelling…" : "Keep my account"}
          </button>
        </SettingsRow>
      ) : (
        <>
          {blockers.length > 0 ? (
            <>
              <SettingsRow
                label="Hand these over first"
                description="A Verse with members in it can't be deleted with your account. Hand each one to someone, or wait until everyone has left."
              >
                <span className="main-settings-danger-flag">
                  <AlertTriangle size={14} />
                  <span>{blockers.length} blocking</span>
                </span>
              </SettingsRow>

              {blockers.map((verse) => (
                <SettingsRow
                  key={verse.verseId}
                  label={verse.name}
                  description={`${verse.otherMemberCount} other member${verse.otherMemberCount === 1 ? "" : "s"}`}
                >
                  <TransferControl verse={verse} onTransferred={load} />
                </SettingsRow>
              ))}
            </>
          ) : null}

          {willErase.length > 0 ? (
            <SettingsRow
              label="These will be removed"
              description={willErase.map((v) => `${v.name} (${v.status})`).join(", ")}
            >
              <span className="main-settings-danger-flag">
                <Trash2 size={14} />
                <span>{willErase.length}</span>
              </span>
            </SettingsRow>
          ) : null}

          <SettingsRow
            label="Delete my account"
            description={
              blockers.length > 0
                ? "Available once nothing is blocking."
                : "Your account, your Verses and your data are removed after the hold. This cannot be undone once it completes."
            }
            error={!confirming ? error : ""}
          >
            {confirming ? (
              <div className="main-settings-password-form">
                <input
                  type="password"
                  className="main-settings-text-input"
                  placeholder="Confirm your password"
                  autoComplete="current-password"
                  value={password}
                  disabled={busy}
                  onChange={(e) => { setPassword(e.target.value); setError(""); }}
                />
                {error ? <p className="main-settings-inline-error">{error}</p> : null}
                <div className="main-settings-password-actions">
                  <button
                    type="button"
                    className="main-settings-danger-btn"
                    disabled={busy || !password}
                    onClick={requestDeletion}
                  >
                    {busy ? "Scheduling…" : "Delete my account"}
                  </button>
                  <button
                    type="button"
                    className="main-settings-session-btn"
                    disabled={busy}
                    onClick={() => { setConfirming(false); setPassword(""); setError(""); }}
                  >
                    Cancel
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                className="main-settings-danger-btn"
                disabled={blockers.length > 0}
                onClick={() => setConfirming(true)}
              >
                <Trash2 size={14} />
                <span>Delete account</span>
              </button>
            )}
          </SettingsRow>
        </>
      )}
    </SettingsSectionCard>
  );
}

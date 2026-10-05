import { useCallback, useEffect, useState } from "react";
import toast from "react-hot-toast";
import axios from "../../../axios.jsx";

export default function SettingsUsernameInput({ value, disabled = false, onUpdated = null }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value ?? "");
  const [saving, setSaving] = useState(false);
  const [cooldown, setCooldown] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    setDraft(value ?? "");
  }, [value]);

  const loadCooldown = useCallback(async () => {
    try {
      const res = await axios.get("/rora/main/account/username-cooldown");
      setCooldown(res.data);
    } catch {
      setCooldown(null);
    }
  }, []);

  useEffect(() => {
    loadCooldown();
  }, [loadCooldown]);

  const canChange = cooldown?.canChange !== false;
  const daysLeft = cooldown?.daysLeft || 0;

  const handleSave = useCallback(async () => {
    const trimmed = draft.trim();
    if (!trimmed || trimmed === value) {
      setEditing(false);
      setError("");
      return;
    }

    setSaving(true);
    setError("");
    try {
      const res = await axios.post("/rora/main/account/change-username", { username: trimmed });
      toast.success("Username updated!");
      setEditing(false);
      setDraft(res.data.username);
      await loadCooldown();
      if (typeof onUpdated === "function") {
        await onUpdated({ username: res.data.username });
      }
    } catch (err) {
      const msg = err?.response?.data?.message || "Failed to change username.";
      setError(msg);
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  }, [draft, value, loadCooldown, onUpdated]);

  const handleCancel = useCallback(() => {
    setEditing(false);
    setDraft(value ?? "");
    setError("");
  }, [value]);

  if (!editing) {
    return (
      <div className="main-settings-username-control">
        <span className="main-settings-username-value">{value || "—"}</span>
        <button
          type="button"
          className="main-settings-username-edit-btn"
          disabled={disabled || !canChange}
          onClick={() => { setEditing(true); setError(""); }}
        >
          {canChange ? "Change" : `${daysLeft}d cooldown`}
        </button>
      </div>
    );
  }

  return (
    <div className="main-settings-username-control">
      <input
        className="main-settings-input"
        aria-label="New username"
        value={draft}
        disabled={saving}
        onChange={(e) => setDraft(e.target.value)}
        autoFocus
        maxLength={30}
      />
      <div className="main-settings-username-actions">
        <button
          type="button"
          className="main-settings-username-save-btn"
          disabled={saving || !draft.trim() || draft.trim() === value}
          onClick={handleSave}
        >
          {saving ? "Saving..." : "Save"}
        </button>
        <button
          type="button"
          className="main-settings-username-cancel-btn"
          disabled={saving}
          onClick={handleCancel}
        >
          Cancel
        </button>
      </div>
      {error ? <p className="main-settings-username-error">{error}</p> : null}
    </div>
  );
}

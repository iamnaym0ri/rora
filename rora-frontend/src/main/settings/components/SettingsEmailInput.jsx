import { useCallback, useState } from "react";
import toast from "react-hot-toast";
import axios from "../../../axios.jsx";

export default function SettingsEmailInput({ value, disabled = false, onUpdated = null }) {
  const [step, setStep] = useState("idle"); // idle | editing | verifying
  const [draft, setDraft] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const handleStartEdit = useCallback(() => {
    setStep("editing");
    setDraft(value ?? "");
    setCode("");
    setError("");
  }, [value]);

  const handleCancel = useCallback(() => {
    setStep("idle");
    setDraft("");
    setCode("");
    setError("");
  }, []);

  const handleSendCode = useCallback(async () => {
    const trimmed = draft.trim().toLowerCase();
    if (!trimmed) return;
    if (trimmed === String(value || "").trim().toLowerCase()) {
      setError("That is already your email.");
      return;
    }

    setBusy(true);
    setError("");
    try {
      await axios.post("/rora/main/account/change-email", { email: trimmed });
      toast.success("Verification code sent!");
      setStep("verifying");
    } catch (err) {
      const msg = err?.response?.data?.message || "Failed to send verification code.";
      setError(msg);
      toast.error(msg);
    } finally {
      setBusy(false);
    }
  }, [draft, value]);

  const handleVerify = useCallback(async () => {
    const trimmed = draft.trim().toLowerCase();
    const trimmedCode = code.trim();
    if (!trimmedCode || trimmedCode.length !== 6) {
      setError("Enter the 6-digit code.");
      return;
    }

    setBusy(true);
    setError("");
    try {
      await axios.post("/rora/main/account/confirm-email", { email: trimmed, code: trimmedCode });
      toast.success("Email updated!");
      setStep("idle");
      setDraft("");
      setCode("");
      if (typeof onUpdated === "function") {
        await onUpdated({ email: trimmed });
      }
    } catch (err) {
      const msg = err?.response?.data?.message || "Verification failed.";
      setError(msg);
      toast.error(msg);
    } finally {
      setBusy(false);
    }
  }, [draft, code, onUpdated]);

  if (step === "idle") {
    return (
      <div className="main-settings-username-control">
        <span className="main-settings-username-value">{value || "—"}</span>
        <button
          type="button"
          className="main-settings-username-edit-btn"
          disabled={disabled}
          onClick={handleStartEdit}
        >
          Change
        </button>
      </div>
    );
  }

  if (step === "editing") {
    return (
      <div className="main-settings-username-control">
        <input
          className="main-settings-input"
          type="email"
          value={draft}
          disabled={busy}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="New email address"
          aria-label="New email address"
          autoFocus
        />
        <div className="main-settings-username-actions">
          <button
            type="button"
            className="main-settings-username-save-btn"
            disabled={busy || !draft.trim()}
            onClick={handleSendCode}
          >
            {busy ? "Sending..." : "Send Code"}
          </button>
          <button
            type="button"
            className="main-settings-username-cancel-btn"
            disabled={busy}
            onClick={handleCancel}
          >
            Cancel
          </button>
        </div>
        {error ? <p className="main-settings-username-error">{error}</p> : null}
      </div>
    );
  }

  // step === "verifying"
  return (
    <div className="main-settings-username-control">
      <p className="main-settings-email-verify-label">
        Code sent to <strong>{draft}</strong>
      </p>
      <input
        className="main-settings-input"
        value={code}
        disabled={busy}
        onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
        placeholder="6-digit code"
        aria-label="6-digit code"
        maxLength={6}
        inputMode="numeric"
        autoFocus
      />
      <div className="main-settings-username-actions">
        <button
          type="button"
          className="main-settings-username-save-btn"
          disabled={busy || code.trim().length !== 6}
          onClick={handleVerify}
        >
          {busy ? "Verifying..." : "Verify"}
        </button>
        <button
          type="button"
          className="main-settings-username-cancel-btn"
          disabled={busy}
          onClick={handleCancel}
        >
          Cancel
        </button>
      </div>
      {error ? <p className="main-settings-username-error">{error}</p> : null}
    </div>
  );
}

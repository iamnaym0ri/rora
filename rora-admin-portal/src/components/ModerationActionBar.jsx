import { useEffect, useMemo, useState } from "react";
import ReasonCodeField from "./ReasonCodeField.jsx";

const ACTIONS = {
  clear: {
    label: "Clear",
    permission: "clear_content",
    tone: "neutral",
  },
  softHide: {
    label: "Soft-hide",
    permission: "soft_hide_content",
    requestKey: "soft-hide",
    tone: "neutral",
  },
  quarantine: {
    label: "Quarantine",
    permission: "quarantine_content",
    requestKey: "quarantine",
    tone: "warning",
    requiresConfirm: true,
    requiresReasons: true,
    message: "This will quarantine this content platform-wide.",
  },
  remove: {
    label: "Remove",
    permission: "remove_content",
    requestKey: "remove",
    tone: "danger",
    requiresConfirm: true,
    requiresReasons: true,
    message: "This will remove this content platform-wide.",
  },
  restore: {
    label: "Restore",
    permission: "restore_content",
    requestKey: "restore",
    tone: "accent",
  },
};

export default function ModerationActionBar({
  item,
  can,
  onAction,
  onViewDetail,
  allowRestore = false,
  fullWidth = false,
}) {
  const [reasonCodes, setReasonCodes] = useState([]);
  const [confirmAction, setConfirmAction] = useState("");
  const [busyAction, setBusyAction] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    setReasonCodes([]);
    setConfirmAction("");
    setError("");
  }, [item?.id, item?.subject_id, item?.updated_at]);

  const visibleActions = useMemo(() => {
    const entries = [];

    if (onViewDetail) {
      entries.push({
        key: "view",
        label: "View Detail",
        tone: "accent",
      });
    }

    if (can("clear_content")) entries.push({ key: "clear", ...ACTIONS.clear });
    if (can("soft_hide_content")) entries.push({ key: "softHide", ...ACTIONS.softHide });
    if (can("quarantine_content")) entries.push({ key: "quarantine", ...ACTIONS.quarantine });
    if (can("remove_content")) entries.push({ key: "remove", ...ACTIONS.remove });
    if (allowRestore && item?.visibility_state !== "visible" && can("restore_content")) {
      entries.push({ key: "restore", ...ACTIONS.restore });
    }

    return entries;
  }, [allowRestore, can, item?.visibility_state, onViewDetail]);

  async function invokeAction(actionKey) {
    const action = ACTIONS[actionKey];
    if (!action) return;

    setBusyAction(actionKey);
    setError("");

    try {
      await onAction(action.requestKey || actionKey, {
        reasonCodes: reasonCodes.length ? reasonCodes : undefined,
      });
      setConfirmAction("");
    } catch (actionError) {
      setError(actionError?.message || "Action failed.");
    } finally {
      setBusyAction("");
    }
  }

  async function handleActionClick(actionKey) {
    if (actionKey === "view") {
      onViewDetail();
      return;
    }

    const action = ACTIONS[actionKey];
    if (!action) return;

    if (action.requiresConfirm) {
      setReasonCodes([]);
      setConfirmAction(actionKey);
      setError("");
      return;
    }

    await invokeAction(actionKey);
  }

  const confirmMeta = ACTIONS[confirmAction];

  return (
    <div className={`moderation-actions${fullWidth ? " moderation-actions--full" : ""}`}>
      <div className="moderation-actions__buttons">
        {visibleActions.map((action) => (
          <button
            key={action.key}
            type="button"
            className={`button button--${action.tone || "neutral"}`}
            onClick={() => handleActionClick(action.key)}
            disabled={busyAction === action.key}
          >
            {busyAction === action.key ? "Working…" : action.label}
          </button>
        ))}
      </div>

      {error ? <div className="inline-error">{error}</div> : null}

      {confirmMeta ? (
        <div className="inline-confirm">
          <p>{confirmMeta.message}</p>
          {confirmMeta.requiresReasons ? (
            <ReasonCodeField value={reasonCodes} onChange={setReasonCodes} required />
          ) : null}
          <div className="inline-actions">
            <button
              type="button"
              className={`button button--${confirmMeta.tone || "neutral"}`}
              onClick={() => invokeAction(confirmAction)}
              disabled={busyAction === confirmAction || (confirmMeta.requiresReasons && !reasonCodes.length)}
            >
              {busyAction === confirmAction ? "Working…" : "Confirm"}
            </button>
            <button
              type="button"
              className="button button--ghost"
              onClick={() => setConfirmAction("")}
              disabled={busyAction === confirmAction}
            >
              Cancel
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
